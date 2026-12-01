import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  nodeSubParts,
  nodeValue,
  UplinkCardLogic,
  uplinkModel,
  type UplinkRoute,
} from '../src/cards/uplink';
import { ent, hass, mountCard } from './helpers';

class T extends UplinkCardLogic {
  static override cardType = 'x-uplink';
  protected renderBody() {
    return html``;
  }
  links() {
    return this.linkModel();
  }
}
customElements.define('x-uplink', T);

afterEach(() => {
  document.body.replaceChildren();
});

const h = hass({
  'sensor.ip': ent(
    '203.0.113.4',
    { org: 'Acme', city: 'Springfield', zero: 0, flag: false },
    'sensor.ip',
  ),
  'sensor.st': ent('connected', {}, 'sensor.st'),
  'binary_sensor.up': ent('on', {}, 'binary_sensor.up'),
  'binary_sensor.down': ent('off', {}, 'binary_sensor.down'),
});

describe('nodeValue / nodeSubParts', () => {
  it('text wins over attribute, then the state, else null', () => {
    expect(nodeValue(h, { text: 'T', entity: 'sensor.ip', attribute: 'org' })).toBe('T');
    expect(nodeValue(h, { text: '', entity: 'sensor.ip', attribute: 'org' })).toBe('Acme');
    expect(nodeValue(h, { entity: 'sensor.ip' })).toBe('203.0.113.4');
    expect(nodeValue(h, { entity: 'sensor.ip', attribute: 'missing' })).toBeNull();
    expect(nodeValue(h, { entity: 'sensor.ip', attribute: 'zero' })).toBeNull();
    expect(nodeValue(h, { entity: 'sensor.ip', attribute: 'flag' })).toBeNull();
    expect(nodeValue(h, { entity: 'sensor.none' })).toBeNull();
    expect(nodeValue(h, null)).toBeNull();
    expect(nodeValue(undefined, { entity: 'sensor.ip' })).toBeNull();
  });
  it('lists sub, sub_entity and sub_attributes, skipping empty values', () => {
    expect(
      nodeSubParts(h, {
        sub: 'lan',
        sub_entity: 'sensor.st',
        entity: 'sensor.ip',
        sub_attributes: ['org', 'nope', 'city', 'flag', 'zero', null as never],
      }),
    ).toEqual(['lan', 'connected', 'Acme', 'Springfield']);
    expect(nodeSubParts(h, { sub: '', sub_entity: 'sensor.none' })).toEqual([]);
    expect(nodeSubParts(h, null)).toEqual([]);
  });
});

describe('nodeValue / nodeSubParts numbers', () => {
  const nums = hass({
    'sensor.ping': ent(
      '12.5',
      { loss: 3.4, big: 1234, text: '1234', unit_of_measurement: 'ms' },
      'sensor.ping',
    ),
    'sensor.year': ent('2026', {}, 'sensor.year'),
  });
  const withLocale = (locale: Record<string, unknown>) => ({
    ...nums,
    locale: { language: 'it', ...locale },
  });
  it('formats numeric states and attributes with the profile', () => {
    expect(nodeValue(withLocale({}), { entity: 'sensor.ping' })).toBe('12,5');
    expect(nodeValue(withLocale({}), { entity: 'sensor.ping', attribute: 'big' })).toBe('1.234');
    expect(
      nodeSubParts(withLocale({}), {
        sub_entity: 'sensor.ping',
        entity: 'sensor.ping',
        sub_attributes: ['loss'],
      }),
    ).toEqual(['12,5', '3,4']);
    expect(
      nodeValue(withLocale({ language: 'en' }), { entity: 'sensor.ping', attribute: 'big' }),
    ).toBe('1,234');
    expect(
      nodeValue(withLocale({ number_format: 'none' }), { entity: 'sensor.ping', attribute: 'big' }),
    ).toBe('1234');
    expect(
      nodeValue(withLocale({ number_format: 'comma_decimal' }), { entity: 'sensor.ping' }),
    ).toBe('12.5');
  });
  it('leaves text states and numeric-looking strings alone', () => {
    expect(nodeValue(withLocale({}), { entity: 'sensor.year' })).toBe('2026');
    expect(nodeValue(withLocale({}), { entity: 'sensor.ping', attribute: 'text' })).toBe('1234');
  });
  it('leaves addresses and words alone', () => {
    expect(nodeValue(withLocale({}), { entity: 'sensor.none' })).toBeNull();
    expect(nodeValue({ ...h, locale: { language: 'it' } }, { entity: 'sensor.ip' })).toBe(
      '203.0.113.4',
    );
  });
});

describe('uplinkModel', () => {
  const route = (extra: Partial<UplinkRoute> = {}): UplinkRoute => ({
    ok_entity: 'binary_sensor.up',
    label: 'A',
    from: { title: 'NODE', text: 'me', sub: 'lan' },
    to: { entity: 'sensor.ip', sub_attributes: ['org', 'city'] },
    ...extra,
  });

  it('gives each route its state and its nodes', () => {
    const r = route();
    expect(uplinkModel({ routes: [r] }, h)).toEqual({
      routes: [
        {
          route: r,
          up: true,
          from: { title: 'NODE', value: 'me', subParts: ['lan'] },
          to: { title: '', value: '203.0.113.4', subParts: ['Acme', 'Springfield'] },
        },
      ],
      down: 0,
    });
  });

  it('counts routes that are off, missing or unknown as down, and skips empty items', () => {
    const m = uplinkModel(
      {
        routes: [
          route({ ok_entity: 'binary_sensor.down' }),
          null as never,
          route({ ok_entity: 'binary_sensor.none' }),
          route(),
        ],
      },
      h,
    );
    expect(m.routes.map((r) => r.up)).toEqual([false, false, true]);
    expect(m.down).toBe(2);
  });

  it('is empty without routes and handles missing nodes and hass', () => {
    expect(uplinkModel({}, h)).toEqual({ routes: [], down: 0 });
    const m = uplinkModel({ routes: [{ ok_entity: 'binary_sensor.up' }] }, undefined);
    expect(m.down).toBe(1);
    expect(m.routes[0].from).toEqual({ title: '', value: null, subParts: [] });
  });
});

describe('UplinkCardLogic', () => {
  const route = (extra: Record<string, unknown> = {}) => ({
    ok_entity: 'binary_sensor.up',
    from: { title: 'NODE', text: 'me', sub: 'lan' },
    to: { title: 'WAN', entity: 'sensor.ip', sub_attributes: ['org', 'city'] },
    ...extra,
  });

  it('linkModel reads the configured routes', async () => {
    const c = await mountCard<T>('x-uplink', { routes: [route(), null] }, h);
    expect(c.links().routes).toHaveLength(1);
    expect(c.links().routes[0].to.value).toBe('203.0.113.4');
  });

  it('watches route and node entities, and re-renders only for them', async () => {
    const c = await mountCard<T>(
      'x-uplink',
      {
        routes: [
          route({
            from: { sub_entity: 'sensor.st' },
            to: { entity: 'sensor.ip' },
          }),
        ],
      },
      h,
    );
    const watched = (c as unknown as { watchedEntities(): string[] }).watchedEntities();
    expect(watched).toEqual(['binary_sensor.up', 'sensor.st', 'sensor.ip']);
    const spy = vi.spyOn(c as unknown as { renderBody(): unknown }, 'renderBody');
    c.hass = hass({ ...h.states, 'sensor.other': ent('1', {}, 'sensor.other') });
    await c.updateComplete;
    expect(spy).toHaveBeenCalledTimes(0);
    c.hass = hass({ ...h.states, 'sensor.st': ent('down', {}, 'sensor.st') });
    await c.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
    expect(c.links().routes[0].from.subParts).toEqual(['down']);
  });

  it('has an editor schema and a stub config', () => {
    const form = T.getConfigForm();
    expect(form.schema.map((f) => f.name)).toEqual(['title', 'note']);
    expect(form.computeHelper?.({ name: 'title' })).toMatch(/YAML/);
    expect(form.computeHelper?.({ name: 'note' })).toBeUndefined();
    const stub = T.getStubConfig(
      hass({
        'light.k': ent('on', {}, 'light.k'),
        'binary_sensor.b': ent('on', {}, 'binary_sensor.b'),
      }),
    );
    expect(stub).toMatchObject({
      type: 'custom:x-uplink',
      routes: [{ ok_entity: 'binary_sensor.b' }],
    });
    expect(T.getStubConfig(hass({}))).toMatchObject({
      routes: [{ ok_entity: 'binary_sensor.internet_ok' }],
    });
  });

  it('rejects a non-list routes option', () => {
    const card = new T();
    expect(() => card.setConfig({ type: 'x-uplink', routes: 'x' } as never)).toThrow(/routes/);
    expect(() => card.setConfig({ type: 'x-uplink', routes: null } as never)).not.toThrow();
  });

  it('is 3 rows tall and 12 columns wide', () => {
    const card = new T();
    expect(card.getCardSize()).toBe(3);
    expect(card.getGridOptions()).toEqual({ columns: 12, rows: 'auto' });
  });
});
