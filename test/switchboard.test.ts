import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  lightExtra,
  SwitchboardCardLogic,
  switchboardRowModel,
  toggleService,
} from '../src/cards/switchboard';
import { collectActions, ent, hass, mountCard } from './helpers';

class T extends SwitchboardCardLogic {
  static override cardType = 'x-switchboard';
  protected renderBody() {
    return html``;
  }
  get rowsShown() {
    return this.rowModels();
  }
  tapAt(row: number, i: number) {
    this.tapButton(this.rowModels()[row].buttons[i]);
  }
  holdAt(row: number, i: number) {
    this.holdButton(this.rowModels()[row].buttons[i]);
  }
}
customElements.define('x-switchboard', T);

const LIGHT = 'light.lamp';
const SW = 'switch.plug';
const BS = 'binary_sensor.door';
const ROW = 'sensor.row';
const INFO = 'input_datetime.until';
const states = (extra: Record<string, ReturnType<typeof ent>> = {}) =>
  hass({
    [LIGHT]: ent('on', { brightness: 128, rgb_color: [255, 0, 10] }, LIGHT),
    [SW]: ent('off', {}, SW),
    [BS]: ent('on', {}, BS),
    [ROW]: ent('online', {}, ROW),
    ...extra,
  });
const rows = [
  {
    label: 'LIVING',
    entity: ROW,
    buttons: [
      { label: 'LAMP', entity: LIGHT },
      { label: 'PLUG', entity: SW, hold_entity: INFO },
      { label: 'DOOR', entity: BS },
    ],
  },
  { label: 'BARE', buttons: [{ label: 'X', entity: 'cover.x' }] },
];
const mount = (cfg: Record<string, unknown> = {}, h = states()) =>
  mountCard<T>('x-switchboard', { rows, ...cfg }, h);
const moreInfo = (c: HTMLElement) => {
  const out: string[] = [];
  c.addEventListener('hass-more-info', (e) =>
    out.push((e as CustomEvent<{ entityId: string }>).detail.entityId),
  );
  return out;
};

afterEach(() => {
  document.body.replaceChildren();
});

describe('toggleService', () => {
  it('maps domains', () => {
    for (const d of ['switch', 'light', 'input_boolean', 'fan', 'siren']) {
      expect(toggleService(`${d}.x`)).toEqual([d, 'toggle']);
    }
    expect(toggleService('cover.x')).toEqual(['homeassistant', 'toggle']);
    expect(toggleService('binary_sensor.x')).toBeNull();
    expect(toggleService('sensor.x')).toBeNull();
  });
});

describe('lightExtra', () => {
  it('writes the brightness in the digits of the profile', () => {
    const fa = hass({}, { locale: { language: 'fa' } });
    expect(lightExtra(ent('on', { brightness: 128 }, LIGHT), fa).brightnessText).toBe('۵۰');
  });

  it('brightness and colour of a light that is on', () => {
    const none = { brightnessText: null, rgb: null };
    expect(lightExtra(ent('on', { brightness: 128 }, LIGHT))).toEqual({
      brightnessText: '50',
      rgb: null,
    });
    expect(lightExtra(ent('on', { rgb_color: [1, 2, 3] }, LIGHT)).rgb).toEqual([1, 2, 3]);
    expect(lightExtra(ent('on', { rgb_color: [1, 'x', 3] }, LIGHT)).rgb).toBeNull();
    expect(lightExtra(ent('on', { brightness: 0 }, LIGHT)).brightnessText).toBeNull();
    expect(lightExtra(ent('off', { brightness: 128 }, LIGHT))).toEqual(none);
    expect(lightExtra(ent('on', {}, SW))).toEqual(none);
    expect(lightExtra(undefined)).toEqual(none);
  });
});

describe('switchboardRowModel', () => {
  it('row tag: the state, offline when unavailable or missing, none without entity', () => {
    expect(switchboardRowModel(rows[0], states()).tag).toEqual({
      offline: false,
      state: 'online',
    });
    const dead = states({ [ROW]: ent('unavailable', {}, ROW) });
    expect(switchboardRowModel(rows[0], dead).tag?.offline).toBe(true);
    expect(switchboardRowModel(rows[0], hass({})).tag?.offline).toBe(true);
    expect(switchboardRowModel(rows[1], states()).tag).toBeNull();
  });

  it('buttons: on, dead, read-only, info entity and light extras', () => {
    const [lamp, plug, door] = switchboardRowModel(rows[0], states()).buttons;
    expect(lamp).toEqual({
      label: 'LAMP',
      entity: LIGHT,
      infoEntity: LIGHT,
      on: true,
      dead: false,
      readOnly: false,
      brightnessText: '50',
      rgb: [255, 0, 10],
    });
    expect(plug).toMatchObject({ on: false, infoEntity: INFO, rgb: null, readOnly: false });
    expect(door).toMatchObject({ on: true, readOnly: true });
    const gone = switchboardRowModel(rows[0], hass({})).buttons;
    expect(gone.every((b) => b.dead && !b.on)).toBe(true);
  });
});

describe('switchboard card logic', () => {
  it('validates rows and buttons', () => {
    const c = new T();
    expect(() => c.setConfig({ type: 'x' } as never)).toThrow(/rows/);
    expect(() => c.setConfig({ type: 'x', rows: 'a' } as never)).toThrow(/rows/);
    expect(() => c.setConfig({ type: 'x', rows: [{ label: 'a', buttons: 'b' }] } as never)).toThrow(
      /buttons/,
    );
    expect(() => c.setConfig({ type: 'x', rows: [null] } as never)).toThrow();
    expect(() =>
      c.setConfig({ type: 'x', rows: [{ label: 'a', buttons: [{ label: 'b' }] }] } as never),
    ).toThrow('each button needs an entity');
  });

  it('tap toggles by domain, a read-only tap opens more-info; no hass-action', async () => {
    const h = states({ 'cover.x': ent('closed', {}, 'cover.x') });
    const spy = vi.spyOn(h, 'callService');
    const c = await mount({}, h);
    const events = collectActions(c);
    const out = moreInfo(c);
    c.tapAt(0, 0);
    c.tapAt(0, 1);
    c.tapAt(1, 0);
    c.tapAt(0, 2);
    expect(spy.mock.calls).toEqual([
      ['light', 'toggle', { entity_id: LIGHT }],
      ['switch', 'toggle', { entity_id: SW }],
      ['homeassistant', 'toggle', { entity_id: 'cover.x' }],
    ]);
    expect(out).toEqual([BS]);
    expect(events).toEqual([]);
  });

  it('hold opens hold_entity, else the entity, and does not toggle', async () => {
    const h = states();
    const spy = vi.spyOn(h, 'callService');
    const c = await mount({}, h);
    const out = moreInfo(c);
    c.holdAt(0, 1);
    c.holdAt(0, 0);
    expect(out).toEqual([INFO, LIGHT]);
    expect(spy).not.toHaveBeenCalled();
  });

  it('models the configured rows', async () => {
    const c = await mount();
    expect(c.rowsShown.map((r) => r.label)).toEqual(['LIVING', 'BARE']);
  });

  it('watches row, button and hold entities only', async () => {
    const h = states({
      [INFO]: ent('x', {}, INFO),
      'sensor.other': ent('1', {}, 'sensor.other'),
    });
    const c = await mount({}, h);
    const spy = vi.spyOn(c as unknown as { renderBody(): unknown }, 'renderBody');
    const set = async (id: string, state: string) => {
      c.hass = hass({ ...h.states, [id]: ent(state, {}, id) });
      await c.updateComplete;
    };
    await set('sensor.other', '2');
    expect(spy).not.toHaveBeenCalled();
    await set(ROW, 'x');
    expect(spy).toHaveBeenCalledTimes(1);
    await set(SW, 'on');
    expect(spy).toHaveBeenCalledTimes(2);
    await set(INFO, 'y');
    expect(spy).toHaveBeenCalledTimes(3);
  });

  it('card size grows with the rows; full-width grid', async () => {
    const c = await mount();
    expect(c.getCardSize()).toBe(3);
    expect(c.getGridOptions()).toEqual({ columns: 12, rows: 'auto' });
  });

  it('editor: fields, helper, stub', () => {
    const form = T.getConfigForm();
    expect(form.schema.map((s) => s.name)).toEqual(['title', 'source', 'min']);
    expect(form.computeHelper?.({ name: 'title' })).toMatch(/YAML/);
    expect(form.computeHelper?.({ name: 'min' })).toBeUndefined();
    const h = hass({ 'sensor.t': ent('1', {}, 'sensor.t'), 'light.k': ent('on', {}, 'light.k') });
    expect(T.getStubConfig(h)).toEqual({
      type: 'custom:x-switchboard',
      rows: [{ label: 'LIGHTS', buttons: [{ label: 'MAIN', entity: 'light.k' }] }],
    });
    const empty = T.getStubConfig(hass({})) as { rows: { buttons: { entity: string }[] }[] };
    expect(empty.rows[0].buttons[0].entity).toBe('light.example');
  });
});
