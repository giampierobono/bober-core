import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  type BoberSetpointConfig,
  SetpointCardLogic,
  setpointLevel,
  setpointModel,
} from '../src/cards/setpoint';
import type { HassEntity } from '../src/types';
import { collectActions, ent, hass, mountCard } from './helpers';

class T extends SetpointCardLogic {
  static override cardType = 'x-setpoint';
  protected renderBody() {
    return html``;
  }
  get shown() {
    return this.model();
  }
}
customElements.define('x-setpoint', T);

const E = 'sensor.rh';
const TG = 'select.target';
const st = (v: string, t: string | null = '50', attrs: Record<string, unknown> = {}) => ({
  [E]: ent(v, { unit_of_measurement: '%', ...attrs }, E),
  ...(t === null ? {} : { [TG]: ent(t, {}, TG) }),
});
const mount = (cfg: Record<string, unknown> = {}, h = hass(st('58'))) =>
  mountCard<T>('x-setpoint', { entity: E, target_entity: TG, ...cfg }, h);
const model = (
  cfg: Omit<BoberSetpointConfig, 'type'>,
  states: Record<string, HassEntity> = st('58'),
  h = hass(states),
) => setpointModel({ entity: E, target_entity: TG, ...cfg }, states[E], states[TG], h);

afterEach(() => {
  document.body.replaceChildren();
});

describe('setpointLevel', () => {
  const below = { direction: 'below', tolerance: 5 } as const;
  it('below: over the target by more than the tolerance', () => {
    expect(setpointLevel(58, 50, below)).toEqual({ level: 'warn', off: 8, verdict: 'above' });
    expect(setpointLevel(61, 50, below).level).toBe('bad');
    expect(setpointLevel(45, 50, below)).toEqual({ level: 'ok', off: 0, verdict: 'on-target' });
  });
  it('both: distance either way', () => {
    expect(setpointLevel(40, 50, { direction: 'both', tolerance: 5 })).toEqual({
      level: 'bad',
      off: 10,
      verdict: 'below',
    });
  });
  it('above: only under the target counts', () => {
    expect(setpointLevel(60, 50, { direction: 'above', tolerance: 5 }).level).toBe('ok');
    expect(setpointLevel(40, 50, { direction: 'above', tolerance: 5 }).level).toBe('bad');
  });
  it('missing target or value', () => {
    expect(setpointLevel(40, null, below)).toMatchObject({ level: 'ok', verdict: 'no-target' });
    expect(setpointLevel(null, 50, below)).toMatchObject({ level: 'off', verdict: 'no-data' });
  });
  it('tolerance null (a blank key) is 5; junk or negative is 0', () => {
    expect(setpointLevel(54, 50, { tolerance: null }).level).toBe('ok');
    expect(setpointLevel(54, 50, {}).level).toBe('ok');
    for (const tolerance of ['abc', -5]) {
      expect(setpointLevel(50.5, 50, { tolerance } as never).level).toBe('bad');
      expect(setpointLevel(50, 50, { tolerance } as never).level).toBe('ok');
    }
  });
});

describe('setpointModel', () => {
  it('value, target, unit, texts and verdict', () => {
    expect(model({ direction: 'below' })).toEqual({
      value: 58,
      valueText: '58',
      target: 50,
      targetText: '50',
      range: null,
      unit: '%',
      level: 'warn',
      verdict: 'above',
      minText: '0',
      maxText: '100',
      valuePos: 58,
      targetPos: 50,
      band: { left: 0, width: 55 },
    });
  });

  it('a fixed target wins over target_entity; null falls back', () => {
    expect(model({ target: 70 }, st('70', '10'))).toMatchObject({
      target: 70,
      verdict: 'on-target',
    });
    expect(model({ target: null }, st('70', '10')).target).toBe(10);
  });

  it('reads attributes for value and target', () => {
    const s = { [E]: ent('x', { rh: 33 }, E), [TG]: ent('x', { goal: 30 }, TG) };
    expect(model({ attribute: 'rh', target_attribute: 'goal' }, s)).toMatchObject({
      value: 33,
      target: 30,
    });
    expect(model({ attribute: 'nope' }).verdict).toBe('no-data');
  });

  describe('range-only thermostat (heat_cool)', () => {
    const range = (attrs: Record<string, unknown>, cfg: Record<string, unknown> = {}) =>
      model(
        { attribute: 'current_temperature', target_attribute: 'temperature', ...cfg },
        {
          [E]: ent('heat_cool', { current_temperature: 21, ...attrs }, E),
          [TG]: ent('heat_cool', { ...attrs }, TG),
        },
      );

    it('uses the midpoint, carries the range, and the whole range is on target', () => {
      expect(range({ target_temp_low: 20, target_temp_high: 24 })).toMatchObject({
        target: 22,
        range: { lowText: '20', highText: '24' },
        verdict: 'on-target',
      });
      const hot = range({ target_temp_low: 20, target_temp_high: 22, current_temperature: 30 });
      expect(hot.verdict).toBe('above');
    });

    it('keeps an explicit tolerance; prefers the plain target', () => {
      const tight = range({ target_temp_low: 20, target_temp_high: 24 }, { tolerance: 0 });
      expect(tight.verdict).toBe('below');
      const plain = range({ temperature: 19, target_temp_low: 20, target_temp_high: 24 });
      expect(plain).toMatchObject({ target: 19, range: null });
    });

    it('needs both limits, and only applies to the temperature attribute', () => {
      expect(range({ target_temp_low: 20 }).verdict).toBe('no-target');
      const other = range({ target_temp_low: 20, target_temp_high: 24 }, { target_attribute: 'g' });
      expect(other.verdict).toBe('no-target');
    });
  });

  it('band per direction, and clamping', () => {
    const opts = { min: 20, max: 80, tolerance: 5 };
    expect(model({ ...opts, direction: 'below' }).band).toEqual({ left: 0, width: 58.333 });
    expect(model({ ...opts, direction: 'above' }).band).toEqual({ left: 41.667, width: 58.333 });
    expect(model({ ...opts, direction: 'both' }).band).toEqual({ left: 41.667, width: 16.666 });
    const out = model({ min: 60, max: 80 }, st('10', '200'));
    expect(out).toMatchObject({ valuePos: 0, targetPos: 100 });
  });

  it('min/max null use 0 and 100; max <= min collapses to 0', () => {
    const m = model({ min: null, max: null, tolerance: null }, st('55', '50'));
    expect(m).toMatchObject({ valuePos: 55, minText: '0', maxText: '100', verdict: 'on-target' });
    for (const cfg of [
      { min: 50, max: 50 },
      { min: 80, max: 20 },
    ]) {
      expect(model(cfg)).toMatchObject({ valuePos: 0, targetPos: 0, band: { left: 0, width: 0 } });
    }
  });

  it('a junk tolerance gives a zero-width band', () => {
    expect(model({ tolerance: 'abc' as never }, st('52', '50')).band?.width).toBe(0);
  });

  it('decimals and locale format the numbers', () => {
    const s = st('58.456');
    const h = hass(s, { locale: { language: 'it', number_format: 'language' } });
    expect(model({ decimals: 1 }, s, h)).toMatchObject({ valueText: '58,5', targetText: '50,0' });
  });

  it('no target: no target text, no band, no position', () => {
    const m = setpointModel({ entity: E }, st('42', null)[E], undefined);
    expect(m).toMatchObject({
      verdict: 'no-target',
      targetText: null,
      band: null,
      targetPos: null,
    });
  });

  it('dead states: missing or unavailable value', () => {
    const none = setpointModel({ entity: E }, undefined, undefined);
    expect(none).toMatchObject({ valueText: null, valuePos: null, verdict: 'no-data', unit: '' });
    expect(model({}, st('unavailable')).verdict).toBe('no-data');
  });

  it('a direction outside the enum acts as both', () => {
    expect(model({ direction: 'sideways' as never }, st('40'))).toMatchObject({
      level: 'bad',
      verdict: 'below',
    });
  });

  it('unit: config, else (also when empty) the entity unit', () => {
    expect(model({ unit: 'RH' }).unit).toBe('RH');
    expect(model({ unit: '' }).unit).toBe('%');
  });
});

describe('setpoint card logic', () => {
  it('models the entity against target_entity', async () => {
    const c = await mount();
    expect(c.shown).toMatchObject({ value: 58, target: 50 });
    const bare = await mountCard<T>('x-setpoint', { entity: E }, hass(st('42')));
    expect(bare.shown.verdict).toBe('no-target');
  });

  it('is read-only: no default action', async () => {
    const c = await mount();
    const events = collectActions(c);
    c.shadowRoot!.querySelector<HTMLElement>('ha-card')!.click();
    expect(events).toEqual([]);
  });

  it('re-renders for entity and target_entity only', async () => {
    const h = hass({ ...st('58'), 'sensor.other': ent('1', {}, 'sensor.other') });
    const c = await mount({}, h);
    const spy = vi.spyOn(c as unknown as { renderBody(): unknown }, 'renderBody');
    c.hass = { ...h, states: { ...h.states, 'sensor.other': ent('2', {}, 'sensor.other') } };
    await c.updateComplete;
    expect(spy).not.toHaveBeenCalled();
    c.hass = { ...h, states: { ...h.states, [TG]: ent('60', {}, TG) } };
    await c.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
    c.hass = { ...h, states: { ...h.states, [E]: ent('61', {}, E) } };
    await c.updateComplete;
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('has a three-row card size and a full-width grid', async () => {
    const c = await mount();
    expect(c.getCardSize()).toBe(3);
    expect(c.getGridOptions()).toEqual({ columns: 12, rows: 'auto' });
  });

  it('editor: scalar fields in template order, direction select, stub', () => {
    const form = T.getConfigForm();
    expect(form.schema.map((s) => s.name)).toEqual([
      'entity',
      'target_entity',
      'title',
      'source',
      'attribute',
      'target_attribute',
      'target',
      'min',
      'max',
      'unit',
      'tolerance',
      'decimals',
      'direction',
    ]);
    const dir = form.schema.find((s) => s.name === 'direction')!;
    expect(dir.selector).toEqual({
      select: { mode: 'dropdown', options: ['below', 'above', 'both'] },
    });
    const h = hass({ 'light.k': ent('on', {}, 'light.k'), [E]: ent('1', {}, E) });
    expect(T.getStubConfig(h)).toEqual({ type: 'custom:x-setpoint', entity: E, target: 50 });
    expect(T.getStubConfig(hass({})).entity).toBe('sensor.example');
  });
});
