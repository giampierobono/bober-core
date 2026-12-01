import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type BoberTileConfig, resolveLevel, TileCardLogic, tileModel } from '../src/cards/tile';
import type { HassConnection } from '../src/types';
import { ent, flush, hass, mountCard } from './helpers';

class T extends TileCardLogic {
  static override cardType = 'x-tile';
  protected renderBody() {
    return html``;
  }
  resolvedConfig() {
    return this.resolved();
  }
  tileModel() {
    return this.model();
  }
}
customElements.define('x-tile', T);

const mount = (cfg: Partial<BoberTileConfig>, h = hass({})) => mountCard<T>('x-tile', cfg, h);

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

type Callback = (msg: unknown) => void;

/** A mocked `hass.connection`: one callback per subscribed template. */
function mockConnection() {
  const subs = new Map<string, Callback>();
  const connection: HassConnection = {
    subscribeMessage: (cb: Callback, msg: Record<string, unknown>) => {
      subs.set(msg.template as string, cb);
      return Promise.resolve(() => Promise.resolve());
    },
  };
  return { connection, subs };
}

describe('resolveLevel', () => {
  it.each([
    [{ warn: 70, bad: 90 }, '95', 'bad'],
    [{ warn: 70, bad: 90 }, '75', 'warn'],
    [{ warn: 70, bad: 90 }, '10', 'ok'],
    [{ warn: 20, bad: 10, invert: true }, '5', 'bad'],
    [{ warn: 20, bad: 10, invert: true }, '15', 'warn'],
    [{ bad_states: ['problem'] }, 'problem', 'bad'],
    [{ good_states: ['fine'] }, 'fine', 'ok'],
    [{}, 'unavailable', 'off'],
    [{ level: 'warn' }, '1', 'warn'],
  ])('resolveLevel %o %s -> %s', (cfg, state, level) => {
    const c = { type: 'x-tile', entity: 'sensor.x', ...cfg } as BoberTileConfig;
    expect(resolveLevel(c, ent(state))).toBe(level);
  });

  it('ignores a threshold set to null (an empty YAML value)', () => {
    const c = {
      type: 'x-tile',
      entity: 'sensor.x',
      warn: null,
      bad: 90,
    } as unknown as BoberTileConfig;
    expect(resolveLevel(c, ent('5'))).toBe('ok');
    expect(resolveLevel(c, ent('95'))).toBe('bad');
    const inv = { ...c, invert: true, warn: 20, bad: null } as unknown as BoberTileConfig;
    expect(resolveLevel(inv, ent('5'))).toBe('warn');
    expect(resolveLevel(inv, ent('-5'))).toBe('warn');
  });

  it('matches YAML 1.1 booleans and numbers in state lists', () => {
    const c = {
      type: 'x-tile',
      entity: 'sensor.x',
      bad_states: [true, 3],
      good_states: [false],
    } as unknown as BoberTileConfig;
    expect(resolveLevel(c, ent('on'))).toBe('bad');
    expect(resolveLevel(c, ent('3'))).toBe('bad');
    expect(resolveLevel(c, ent('off'))).toBe('ok');
  });

  it('is ok without entity and off when entity is missing', () => {
    expect(resolveLevel({ type: 'x-tile' })).toBe('ok');
    expect(resolveLevel({ type: 'x-tile', entity: 'sensor.x' }, undefined)).toBe('off');
  });
});

describe('tileModel', () => {
  const cfg = (c: Partial<BoberTileConfig> = {}): BoberTileConfig => ({
    type: 'x-tile',
    entity: 'sensor.x',
    ...c,
  });

  it('value is null without a value and with a missing or dead entity', () => {
    expect(tileModel(cfg(), undefined).value).toBeNull();
    expect(tileModel(cfg(), ent('unavailable')).value).toBeNull();
    expect(tileModel(cfg({ value: 'V' }), undefined).value).toBe('V');
  });

  it('joins the formatted number and the unit', () => {
    expect(tileModel(cfg(), ent('42', { unit_of_measurement: '%' })).value).toBe('42%');
    expect(tileModel(cfg({ decimals: 1, unit: 'kW' }), ent('3.25')).value).toBe('3.3 kW');
    expect(tileModel(cfg(), ent('heating')).value).toBe('heating');
    const it = hass({}, { locale: { language: 'it', number_format: 'language' } });
    expect(tileModel(cfg({ decimals: 1, unit: 'kW' }), ent('3.25'), it).value).toBe('3,3 kW');
  });

  it('label: config, friendly name, entity id, empty', () => {
    const s = ent('1', { friendly_name: 'CPU' });
    expect(tileModel(cfg({ label: 'L' }), s).label).toBe('L');
    expect(tileModel(cfg(), s).label).toBe('CPU');
    expect(tileModel(cfg(), ent('1')).label).toBe('sensor.x');
    expect(tileModel({ type: 'x-tile' }, undefined)).toEqual({
      level: 'ok',
      label: '',
      value: null,
      sub: '',
    });
  });
});

describe('TileCardLogic', () => {
  it('rejects an invalid level with a readable error', () => {
    const el = new T();
    expect(() => el.setConfig({ type: 'custom:x-tile', level: 'red' } as never)).toThrow(
      'level must be one of ok, warn, bad, off (got "red")',
    );
    expect(() => el.setConfig({ type: 'custom:x-tile', level: 'bad' })).not.toThrow();
  });

  it('edits icon_color as text right after the icon', () => {
    const schema = T.getConfigForm().schema;
    const i = schema.findIndex((f) => f.name === 'icon');
    expect(schema[i + 1]).toEqual({ name: 'icon_color', selector: { text: {} } });
  });

  it('bounds decimals in the editor schema', () => {
    const field = T.getConfigForm().schema.find((f) => f.name === 'decimals');
    expect(field!.selector).toEqual({ number: { mode: 'box', min: 0, max: 6, step: 1 } });
  });

  it('stub: the first sensor and a label', () => {
    expect(T.getStubConfig(hass({ 'sensor.a': ent('1', {}, 'sensor.a') }))).toEqual({
      type: 'custom:x-tile',
      entity: 'sensor.a',
      label: 'Tile',
    });
    expect(T.getStubConfig(hass({}))).toEqual({ type: 'custom:x-tile', label: 'Tile' });
  });

  it('exposes sizes', async () => {
    const card = await mount({});
    expect(card.getCardSize()).toBe(2);
    expect(card.getGridOptions()).toEqual({ columns: 6, rows: 2 });
  });

  it('opens no subscription for a plain config', async () => {
    const subscribe = vi.fn(() => Promise.resolve(() => Promise.resolve()));
    const connection = { subscribeMessage: subscribe } as unknown as HassConnection;
    await mount(
      { entity: 'sensor.x', label: 'L', value: 'V', sub: 'S', level: 'ok', icon: 'mdi:fan' },
      hass({ 'sensor.x': ent('1') }, { connection }),
    );
    await flush();
    expect(subscribe).not.toHaveBeenCalled();
  });

  it('resolves templated options, an unknown level as off, empty before a result', async () => {
    const { connection, subs } = mockConnection();
    const card = await mount(
      { entity: 'sensor.x', label: "{{ 'L' }}", level: "{{ 'x' }}" as never, sub: "{{ 's' }}" },
      hass({ 'sensor.x': ent('1') }, { connection }),
    );
    await flush();
    expect(card.resolvedConfig()).toMatchObject({ label: '', level: 'off', sub: '' });
    subs.get("{{ 'L' }}")!({ result: ' WAN ' });
    subs.get("{{ 'x' }}")!({ result: 'purple' });
    await card.updateComplete;
    expect(card.tileModel()).toMatchObject({ label: 'WAN', level: 'off', sub: '' });
    subs.get("{{ 'x' }}")!({ result: 'warn' });
    await card.updateComplete;
    expect(card.tileModel().level).toBe('warn');
  });
});
