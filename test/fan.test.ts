import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FanCardLogic, fanModel, speedPercent } from '../src/cards/fan';
import { ent, hass, mountCard } from './helpers';

class T extends FanCardLogic {
  static override cardType = 'x-fan';
  protected renderBody() {
    return html``;
  }
  power() {
    const m = this.model();
    if (m) this.togglePower(m);
  }
  speed(i: number) {
    const m = this.model();
    if (m) this.setSpeed(m, i);
  }
  presetTo(p: string) {
    const m = this.model();
    if (m) this.setPreset(m, p);
  }
}
customElements.define('x-fan', T);

const ID = 'fan.air';
const fan = (state: string, attrs: Record<string, unknown> = {}, id = ID) => ({
  [id]: ent(
    state,
    { percentage: 66, percentage_step: 33.33, preset_modes: ['auto_mode', 'sleep'], ...attrs },
    id,
  ),
});
const model = (state: string, attrs: Record<string, unknown> = {}, cfg = {}, h = hass({})) =>
  fanModel({ entity: ID, ...cfg }, fan(state, attrs)[ID], h)!;
const mount = (cfg: Record<string, unknown> = {}, h = hass(fan('on'))) =>
  mountCard<T>('x-fan', { entity: ID, ...cfg }, h);

afterEach(() => {
  document.body.replaceChildren();
});

describe('fanModel', () => {
  it('is null without an entity or its state', () => {
    expect(fanModel({}, fan('on')[ID])).toBeNull();
    expect(fanModel({ entity: ID }, undefined)).toBeNull();
  });

  it('counts the speed steps and the current level', () => {
    expect(model('on')).toMatchObject({ on: true, dead: false, pct: 66, n: 3, lvl: 2 });
    expect(model('on', { percentage_step: 0 }).n).toBe(0);
    expect(model('on', { percentage_step: 100 }).n).toBe(0);
    expect(model('on', { percentage_step: undefined }).n).toBe(0);
    expect(model('on', { percentage: 0 }).lvl).toBe(0);
  });

  it('status: on, standby, offline', () => {
    expect(model('on').status).toBe('on');
    expect(model('off').status).toBe('standby');
    expect(model('unavailable')).toMatchObject({ status: 'offline', dead: true, on: false });
    expect(model('unknown').status).toBe('offline');
  });

  it('mode: off, preset, manual, on', () => {
    expect(model('off').mode).toBe('off');
    expect(model('on', { preset_mode: 'auto_mode' })).toMatchObject({
      mode: 'preset',
      preset: 'auto_mode',
    });
    expect(model('on')).toMatchObject({ mode: 'manual', pctText: '66' });
    expect(model('on', { percentage: 0 }).mode).toBe('on');
    expect(model('unavailable').mode).toBe('off');
  });

  it('writes the percentage in the digits of the profile', () => {
    expect(model('on', {}, {}, hass({}, { locale: { language: 'fa' } })).pctText).toBe('۶۶');
  });

  it('presets: config, else the attribute list, as text', () => {
    expect(model('on').presets).toEqual(['auto_mode', 'sleep']);
    expect(model('on', {}, { presets: ['turbo'] }).presets).toEqual(['turbo']);
    expect(model('on', {}, { presets: [1, 2] }).presets).toEqual(['1', '2']);
    for (const bad of ['auto', 3, { a: 1 }, null]) {
      expect(model('on', { preset_modes: bad }).presets).toEqual([]);
    }
  });

  it('speeds need steps and speeds not false', () => {
    expect(model('on').speeds).toBe(true);
    expect(model('on', {}, { speeds: false }).speeds).toBe(false);
    expect(model('on', {}, { speeds: null }).speeds).toBe(true);
    expect(model('on', { percentage_step: 100 }).speeds).toBe(false);
  });

  it('maps every speed to its Home Assistant percentage even with a rounded step', () => {
    for (const step of [33.33, 100 / 3]) {
      expect([1, 2, 3].map((i) => speedPercent(i, step))).toEqual([33, 66, 100]);
    }
    expect([1, 2, 3, 4].map((i) => speedPercent(i, 25))).toEqual([25, 50, 75, 100]);
    expect(speedPercent(3, 16.67)).toBe(50);
    expect(speedPercent(7, 16.67)).toBe(100);
  });
});

describe('fan card logic', () => {
  it('rejects a presets value that is not a list; null is fine', () => {
    const el = new T();
    expect(() => {
      el.setConfig({ type: 'x-fan', presets: 'sleep' as unknown as string[] });
    }).toThrow(/presets/);
    expect(() => {
      el.setConfig({ type: 'x-fan', presets: null });
    }).not.toThrow();
  });

  it('power calls turn_off when on and turn_on when off', async () => {
    const h = hass(fan('on'));
    const spy = vi.spyOn(h, 'callService');
    (await mount({}, h)).power();
    expect(spy).toHaveBeenCalledExactlyOnceWith('fan', 'turn_off', { entity_id: ID });
    const h2 = hass(fan('off'));
    const spy2 = vi.spyOn(h2, 'callService');
    (await mount({}, h2)).power();
    expect(spy2).toHaveBeenCalledExactlyOnceWith('fan', 'turn_on', { entity_id: ID });
  });

  it('speed and preset services', async () => {
    const h = hass(fan('on'));
    const spy = vi.spyOn(h, 'callService');
    const c = await mount({}, h);
    c.speed(1);
    expect(spy).toHaveBeenLastCalledWith('fan', 'set_percentage', {
      entity_id: ID,
      percentage: 33,
    });
    c.speed(2);
    expect(spy).toHaveBeenLastCalledWith('fan', 'set_percentage', {
      entity_id: ID,
      percentage: 66,
    });
    c.speed(3);
    expect(spy).toHaveBeenLastCalledWith('fan', 'set_percentage', {
      entity_id: ID,
      percentage: 100,
    });
    c.presetTo('sleep');
    expect(spy).toHaveBeenLastCalledWith('fan', 'set_preset_mode', {
      entity_id: ID,
      preset_mode: 'sleep',
    });
  });

  it('never calls while the fan is offline', async () => {
    const h = hass(fan('unavailable'));
    const spy = vi.spyOn(h, 'callService');
    const c = await mount({}, h);
    c.power();
    c.speed(1);
    c.presetTo('sleep');
    expect(spy).not.toHaveBeenCalled();
  });

  it('re-renders only for its own entity', async () => {
    const own = fan('on');
    const c = await mount({}, hass(own));
    const spy = vi.spyOn(c as unknown as { renderBody(): unknown }, 'renderBody');
    c.hass = hass({ ...own, 'sensor.z': ent('1', {}, 'sensor.z') });
    await c.updateComplete;
    expect(spy).not.toHaveBeenCalled();
    c.hass = hass({ ...fan('off'), 'sensor.z': ent('1', {}, 'sensor.z') });
    await c.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('has a three-row card size and a full-width grid', async () => {
    const c = await mount();
    expect(c.getCardSize()).toBe(3);
    expect(c.getGridOptions()).toEqual({ columns: 12, rows: 'auto' });
  });

  it('editor: scalar fields, entity pick and fallback', () => {
    const form = T.getConfigForm();
    expect(form.schema.map((s) => s.name)).toEqual(['entity', 'title', 'source', 'speeds']);
    expect(form.schema[3].selector).toEqual({ boolean: {} });
    expect(form.computeHelper?.({ name: 'entity' })).toMatch(/YAML/);
    expect(form.computeHelper?.({ name: 'title' })).toBeUndefined();
    const h = hass({ 'light.k': ent('on', {}, 'light.k'), ...fan('on', {}, 'fan.f') });
    expect(T.getStubConfig(h)).toEqual({ type: 'custom:x-fan', entity: 'fan.f' });
    expect(T.getStubConfig(hass({})).entity).toBe('fan.example');
  });
});
