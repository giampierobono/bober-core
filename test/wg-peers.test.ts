import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  ageOf,
  byteSize,
  wgPeerModel,
  wgPeers,
  WgPeersCardLogic,
  wgPeersModel,
} from '../src/cards/wg-peers';
import { ent, hass, mountCard } from './helpers';

class T extends WgPeersCardLogic {
  static override cardType = 'x-wg-peers';
  protected renderBody() {
    return html``;
  }
  model() {
    return this.peersModel();
  }
}
customElements.define('x-wg-peers', T);

afterEach(() => {
  document.body.replaceChildren();
});

const E = 'sensor.wireguard_peers';
const states = (interfaces: unknown) => hass({ [E]: ent('ok', { interfaces }, E) });
const mount = (cfg: Record<string, unknown> = {}, h = states([])) =>
  mountCard<T>('x-wg-peers', { entity: E, ...cfg }, h);

describe('wgPeers', () => {
  it('flattens the peers of every interface', () => {
    expect(
      wgPeers([{ peers: [{ name: 'a' }] }, { peers: [{ name: 'b' }, { name: 'c' }] }]),
    ).toEqual([{ name: 'a' }, { name: 'b' }, { name: 'c' }]);
  });
  it.each([
    ['a string', 'oops'],
    ['an object', { peers: [{ name: 'a' }] }],
    ['null', null],
    ['a number', 4],
    ['undefined', undefined],
  ])('interfaces as %s gives no peers', (_n, v) => {
    expect(wgPeers(v)).toEqual([]);
  });
  it('skips odd interfaces, non-array peers and non-object peers', () => {
    expect(
      wgPeers([
        null,
        3,
        'x',
        { peers: 'oops' },
        { peers: { a: 1 } },
        { peers: [null, 7, 'x', []] },
      ]),
    ).toEqual([]);
  });
});

describe('config and watching', () => {
  it('requires entity with a readable error', () => {
    const card = document.createElement('x-wg-peers') as unknown as {
      setConfig(c: unknown): void;
    };
    expect(() => {
      card.setConfig({ type: 'x-wg-peers' });
    }).toThrow('entity');
  });

  it('watchedEntities returns [entity]', async () => {
    const card = await mount();
    expect((card as unknown as { watchedEntities(): string[] }).watchedEntities()).toEqual([E]);
  });

  it('re-renders only for its entity', async () => {
    const e = ent('ok', { interfaces: [] }, E);
    const card = await mount({}, hass({ [E]: e }));
    const spy = vi.spyOn(card as unknown as { renderBody(): unknown }, 'renderBody');
    card.hass = hass({ [E]: e, 'sensor.other': ent('1', {}, 'sensor.other') });
    await card.updateComplete;
    expect(spy).not.toHaveBeenCalled();
    card.hass = hass({ [E]: ent('ok', { interfaces: [{ peers: [{ name: 'a' }] }] }, E) });
    await card.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe('editor', () => {
  it('schema and stub', () => {
    const f = T.getConfigForm();
    expect(f.schema.map((s) => s.name)).toEqual(['title', 'entity']);
    expect(f.schema[1].selector).toEqual({ entity: {} });
    expect(f.computeHelper?.({ name: 'entity' })).toMatch(/interfaces/);
    expect(T.getStubConfig(hass({}))).toEqual({
      type: 'custom:x-wg-peers',
      entity: 'sensor.wireguard_peers',
    });
    const plain = hass({ 'sensor.t': ent('1', {}, 'sensor.t') });
    expect(T.getStubConfig(plain).entity).toBe('sensor.wireguard_peers');
    const withAttr = hass({
      'sensor.t': ent('1', {}, 'sensor.t'),
      'sensor.u': ent('1', { interfaces: [] }, 'sensor.u'),
    });
    expect(T.getStubConfig(withAttr).entity).toBe('sensor.u');
  });
});

describe('byteSize', () => {
  it('scales by 1024 up to TiB, no decimals for bytes and one above', () => {
    expect(byteSize(undefined, 0)).toEqual({ power: 0, text: '0' });
    expect(byteSize(undefined, 1023)).toEqual({ power: 0, text: '1023' });
    expect(byteSize(undefined, 1536)).toEqual({ power: 1, text: '1.5' });
    expect(byteSize(undefined, 1024 ** 2)).toEqual({ power: 2, text: '1.0' });
    expect(byteSize(undefined, 5 * 1024 ** 3)).toEqual({ power: 3, text: '5.0' });
    expect(byteSize(undefined, 2 * 1024 ** 4)).toEqual({ power: 4, text: '2.0' });
    expect(byteSize(undefined, 1024 ** 6)).toEqual({ power: 4, text: '1048576.0' });
  });
  it('rolls over when the rounded value reaches 1024', () => {
    expect(byteSize(undefined, 1023.96 * 1024)).toEqual({ power: 2, text: '1.0' });
    expect(byteSize(undefined, 1023.94 * 1024)).toEqual({ power: 1, text: '1023.9' });
    expect(byteSize(undefined, 1023.6)).toEqual({ power: 1, text: '1.0' });
  });
  it('treats anything non-numeric as 0', () => {
    for (const v of [undefined, 'x', null, {}]) {
      expect(byteSize(undefined, v)).toEqual({ power: 0, text: '0' });
    }
  });
  it('follows the number format of the profile, without grouping', () => {
    const it_ = hass({}, { locale: { language: 'it' } });
    expect(byteSize(it_, 1536).text).toBe('1,5');
    expect(byteSize(it_, 1024 ** 6).text).toBe('1048576,0');
    const comma = hass({}, { locale: { language: 'it', number_format: 'comma_decimal' } });
    expect(byteSize(comma, 1536).text).toBe('1.5');
  });
});

describe('ageOf', () => {
  it('gives null for anything but a finite number', () => {
    for (const v of [undefined, null, '5', Number.NaN, Infinity, -Infinity]) {
      expect(ageOf(v)).toBeNull();
    }
  });
  it('gives seconds, minutes, hours or days, rounded', () => {
    expect(ageOf(0)).toEqual({ value: 0, unit: 'second' });
    expect(ageOf(59.4)).toEqual({ value: 59, unit: 'second' });
    expect(ageOf(90)).toEqual({ value: 2, unit: 'minute' });
    expect(ageOf(3599)).toEqual({ value: 60, unit: 'minute' });
    expect(ageOf(7200)).toEqual({ value: 2, unit: 'hour' });
    expect(ageOf(86400 * 3)).toEqual({ value: 3, unit: 'day' });
  });
  it('clamps negative ages at 0 seconds', () => {
    expect(ageOf(-5)).toEqual({ value: 0, unit: 'second' });
    expect(ageOf(-4000)).toEqual({ value: 0, unit: 'second' });
  });
});

describe('wgPeerModel', () => {
  it('gives the state, the name without peer_, the addresses, handshake and traffic', () => {
    expect(
      wgPeerModel(undefined, {
        name: 'peer_phone',
        connected: true,
        allowed_ips: '198.51.100.2/32',
        endpoint: '192.0.2.1:51820',
        latest_handshake_age_seconds: 90,
        transfer_rx: 1536,
        transfer_tx: 0,
      }),
    ).toEqual({
      connected: true,
      name: 'phone',
      ips: '198.51.100.2/32',
      endpoint: '192.0.2.1:51820',
      handshake: { value: 2, unit: 'minute' },
      rx: { power: 1, text: '1.5' },
      tx: { power: 0, text: '0' },
    });
  });
  it('gives null for missing or odd fields and the (none) endpoint', () => {
    expect(
      wgPeerModel(undefined, { name: 5, endpoint: '(none)', allowed_ips: '', connected: 0 }),
    ).toMatchObject({
      connected: false,
      name: null,
      ips: null,
      endpoint: null,
      handshake: null,
    });
    expect(wgPeerModel(undefined, { name: '', endpoint: {}, allowed_ips: 5 })).toMatchObject({
      name: null,
      ips: '5',
      endpoint: null,
    });
  });
});

describe('wgPeersModel', () => {
  it('counts the live peers', () => {
    const m = wgPeersModel([
      { peers: [{ name: 'a', connected: true }, { name: 'b' }] },
      { peers: [{ name: 'c', connected: 1 }] },
    ]);
    expect(m.peers.map((p) => p.name)).toEqual(['a', 'b', 'c']);
    expect(m.live).toBe(2);
  });
  it('is empty for malformed input', () => {
    expect(wgPeersModel('oops')).toEqual({ peers: [], live: 0 });
  });
  it('peersModel reads the configured sensor in its profile', async () => {
    const card = await mount(
      {},
      hass(
        { [E]: ent('ok', { interfaces: [{ peers: [{ name: 'a', transfer_rx: 1536 }] }] }, E) },
        { locale: { language: 'it' } },
      ),
    );
    expect(card.model().peers[0].rx.text).toBe('1,5');
    expect((await mount({}, hass({}))).model()).toEqual({ peers: [], live: 0 });
  });
  it('is 3 rows tall and 12 columns wide', async () => {
    const card = await mount();
    expect(card.getCardSize()).toBe(3);
    expect(card.getGridOptions()).toEqual({ columns: 12, rows: 'auto' });
  });
});
