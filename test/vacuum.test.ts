import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { VacuumCardLogic, type VacuumCommand, vacuumFlags, vacuumModel } from '../src/cards/vacuum';
import type { HassEntity } from '../src/types';
import { ent, hass, mountCard } from './helpers';

class T extends VacuumCardLogic {
  static override cardType = 'x-vacuum';
  protected renderBody() {
    return html``;
  }
  get shown() {
    return this.model();
  }
  run(cmd: VacuumCommand) {
    const m = this.model();
    if (m) this.command(m, cmd);
  }
}
customElements.define('x-vacuum', T);

const ID = 'vacuum.robot';
const BAT = 'sensor.robot_battery';
const CHG = 'sensor.robot_charging';
const vac = (state: string, attrs: Record<string, unknown> = {}) => ({
  [ID]: ent(state, { battery_level: 80, ...attrs }, ID),
});
const mount = (cfg: Record<string, unknown> = {}, h = hass(vac('cleaning'))) =>
  mountCard<T>('x-vacuum', { entity: ID, ...cfg }, h);
const model = (
  cfg: Record<string, unknown>,
  states: Record<string, HassEntity>,
  h = hass(states),
) => vacuumModel({ entity: ID, ...cfg }, states[ID], states[BAT], states[CHG], h)!;

afterEach(() => {
  document.body.replaceChildren();
});

describe('vacuumFlags', () => {
  it('battery level', () => {
    const lv = (b: number | null) => vacuumFlags('docked', b).batteryLevel;
    expect(lv(12)).toBe('bad');
    expect(lv(15)).toBe('bad');
    expect(lv(30)).toBe('warn');
    expect(lv(35)).toBe('warn');
    expect(lv(80)).toBe('ok');
    expect(lv(null)).toBe('off');
    expect(lv(NaN)).toBe('off');
  });

  it('state flags and status', () => {
    expect(vacuumFlags('cleaning', 50)).toMatchObject({
      cleaning: true,
      returning: false,
      status: 'cleaning',
    });
    expect(vacuumFlags('mopping', 50).status).toBe('cleaning');
    expect(vacuumFlags('returning', 50)).toMatchObject({ returning: true, status: 'returning' });
    expect(vacuumFlags('return_to_base', 50).status).toBe('returning');
    expect(vacuumFlags('charging', 50)).toMatchObject({ docked: true, status: 'docked' });
    expect(vacuumFlags('docked', 50).status).toBe('docked');
    expect(vacuumFlags('paused', 50).status).toBe('other');
    expect(vacuumFlags('error', 50)).toMatchObject({ err: true, status: 'error' });
    expect(vacuumFlags('problem', 50).status).toBe('error');
    expect(vacuumFlags('unavailable', null)).toMatchObject({ dead: true, status: 'offline' });
    expect(vacuumFlags('unknown', null).status).toBe('offline');
  });

  it('button availability', () => {
    expect(vacuumFlags('cleaning', 50).disabled).toEqual({
      start: true,
      pause: false,
      dock: false,
      stop: false,
      locate: false,
    });
    expect(vacuumFlags('docked', 50).disabled).toEqual({
      start: false,
      pause: true,
      dock: true,
      stop: true,
      locate: false,
    });
    expect(vacuumFlags('paused', 50).disabled.pause).toBe(true);
    expect(vacuumFlags('returning', 50).disabled.pause).toBe(false);
    expect(vacuumFlags('unavailable', null).disabled).toEqual({
      start: true,
      pause: true,
      dock: true,
      stop: true,
      locate: true,
    });
  });
});

describe('vacuumModel', () => {
  it('is null without an entity or its state', () => {
    expect(vacuumModel({}, vac('docked')[ID], undefined, undefined)).toBeNull();
    expect(vacuumModel({ entity: ID }, undefined, undefined, undefined)).toBeNull();
  });

  it('battery from battery_entity, else the attribute', () => {
    const s = { ...vac('docked', { battery_level: 80 }), [BAT]: ent('40', {}, BAT) };
    expect(model({ battery_entity: BAT }, s)).toMatchObject({ battery: 40, batteryText: '40' });
    expect(model({}, s)).toMatchObject({ battery: 80, batteryText: '80' });
    expect(model({}, { [ID]: ent('docked', {}, ID) })).toMatchObject({
      battery: null,
      batteryText: null,
      batteryLevel: 'off',
    });
    expect(model({}, vac('docked', { battery_level: '45.6' })).batteryText).toBe('46');
  });

  it('writes the battery level in the digits of the profile', () => {
    const s = vac('docked', { battery_level: 40 });
    expect(model({}, s, hass(s, { locale: { language: 'fa' } })).batteryText).toBe('۴۰');
  });

  it('unset battery_entity / charging_entity do not borrow the card entity', () => {
    const s = vac('docked', { battery_level: 55 });
    expect(model({ battery_entity: null, charging_entity: null }, s)).toMatchObject({
      battery: 55,
      charging: null,
    });
    expect(model({ battery_entity: BAT }, s).battery).toBeNull();
  });

  it('charging state, null when empty; locate and raw state', () => {
    const s = { ...vac('docked'), [CHG]: ent('charging', {}, CHG) };
    expect(model({ charging_entity: CHG }, s)).toMatchObject({
      charging: 'charging',
      state: 'docked',
      locate: false,
    });
    expect(model({}, { ...vac('docked'), [CHG]: ent('', {}, CHG) }).charging).toBeNull();
    expect(model({ locate: true }, vac('docked')).locate).toBe(true);
  });
});

describe('vacuum card logic', () => {
  it('commands call their services', async () => {
    const h = hass(vac('returning'));
    const spy = vi.spyOn(h, 'callService');
    const c = await mount({}, h);
    for (const cmd of ['start', 'pause', 'dock', 'stop', 'locate'] as const) c.run(cmd);
    expect(spy.mock.calls).toEqual([
      ['vacuum', 'start', { entity_id: ID }],
      ['vacuum', 'pause', { entity_id: ID }],
      ['vacuum', 'return_to_base', { entity_id: ID }],
      ['vacuum', 'stop', { entity_id: ID }],
      ['vacuum', 'locate', { entity_id: ID }],
    ]);
  });

  it('disabled commands never call', async () => {
    const h = hass(vac('docked'));
    const spy = vi.spyOn(h, 'callService');
    const c = await mount({}, h);
    for (const cmd of ['pause', 'dock', 'stop'] as const) c.run(cmd);
    expect(spy).not.toHaveBeenCalled();
    const dh = hass(vac('unavailable'));
    const dspy = vi.spyOn(dh, 'callService');
    const dead = await mount({}, dh);
    for (const cmd of ['start', 'pause', 'dock', 'stop', 'locate'] as const) dead.run(cmd);
    expect(dspy).not.toHaveBeenCalled();
  });

  it('models the configured entities', async () => {
    const h = hass({ ...vac('docked'), [BAT]: ent('40', {}, BAT), [CHG]: ent('idle', {}, CHG) });
    const c = await mount({ battery_entity: BAT, charging_entity: CHG }, h);
    expect(c.shown).toMatchObject({ battery: 40, charging: 'idle', status: 'docked' });
  });

  it('watches the entity, battery and charging; ignores others', async () => {
    const h = hass({
      ...vac('docked'),
      [BAT]: ent('40', {}, BAT),
      [CHG]: ent('charging', {}, CHG),
      'sensor.other': ent('1', {}, 'sensor.other'),
    });
    const c = await mount({ battery_entity: BAT, charging_entity: CHG }, h);
    const spy = vi.spyOn(c as unknown as { renderBody(): unknown }, 'renderBody');
    const set = async (id: string, state: string) => {
      c.hass = hass({ ...h.states, [id]: ent(state, {}, id) });
      await c.updateComplete;
    };
    await set('sensor.other', '2');
    expect(spy).not.toHaveBeenCalled();
    await set(BAT, '39');
    expect(spy).toHaveBeenCalledTimes(1);
    await set(CHG, 'idle');
    expect(spy).toHaveBeenCalledTimes(2);
    await set(ID, 'cleaning');
    expect(spy).toHaveBeenCalledTimes(3);
  });

  it('has a four-row card size and a full-width grid', async () => {
    const c = await mount();
    expect(c.getCardSize()).toBe(4);
    expect(c.getGridOptions()).toEqual({ columns: 12, rows: 'auto' });
  });

  it('editor: fields, stub', () => {
    const form = T.getConfigForm();
    expect(form.schema.map((s) => s.name)).toEqual([
      'entity',
      'title',
      'source',
      'battery_entity',
      'charging_entity',
      'locate',
    ]);
    expect(form.schema[0].selector).toEqual({ entity: { domain: 'vacuum' } });
    expect(form.schema[3].selector).toEqual({ entity: {} });
    expect(form.schema[5].selector).toEqual({ boolean: {} });
    const h = hass({ 'light.k': ent('on', {}, 'light.k'), [ID]: ent('docked', {}, ID) });
    expect(T.getStubConfig(h)).toEqual({ type: 'custom:x-vacuum', entity: ID });
    expect(T.getStubConfig(hass({})).entity).toBe('vacuum.example');
  });
});
