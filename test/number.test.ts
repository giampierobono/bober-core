import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { nextValue, NumberCardLogic, numberModel } from '../src/cards/number';
import { collectActions, ent, hass, mountCard } from './helpers';

class T extends NumberCardLogic {
  static override cardType = 'x-number';
  protected renderBody() {
    return html``;
  }
  stepping(delta: number) {
    const m = this.model();
    if (m) this.stepBy(m, delta);
  }
}
customElements.define('x-number', T);

const ID = 'number.target';
const st = (state: string, attrs: Record<string, unknown> = {}, id = ID) => ({
  [id]: ent(state, { friendly_name: 'Target', min: 16, max: 30, step: 0.5, ...attrs }, id),
});
const mount = (cfg: Record<string, unknown> = {}, h = hass(st('20.5'))) =>
  mountCard<T>('x-number', { entity: ID, ...cfg }, h);
const model = (state: string, attrs: Record<string, unknown> = {}, cfg = {}, h = hass({})) =>
  numberModel({ entity: ID, ...cfg }, st(state, attrs)[ID], h)!;

afterEach(() => {
  document.body.replaceChildren();
});

describe('nextValue', () => {
  it('clamps to the bounds and rounds to the decimals', () => {
    expect(nextValue(29.8, 0.5, 16, 30, 1)).toBe(30);
    expect(nextValue(16.2, -0.5, 16, 30, 1)).toBe(16);
    expect(nextValue(0.1, 0.2, -Infinity, Infinity, 1)).toBe(0.3);
  });
});

describe('numberModel', () => {
  it('is null without an entity or its state', () => {
    expect(numberModel({}, undefined)).toBeNull();
    expect(numberModel({}, st('1')[ID])).toBeNull();
    expect(numberModel({ entity: ID }, undefined)).toBeNull();
  });

  it('takes the step from config, then attribute, then 1; decimals follow the step', () => {
    expect(model('20.5')).toMatchObject({ step: 0.5, valueText: '20.5' });
    expect(model('20', {}, { step: 2 })).toMatchObject({ step: 2, valueText: '20' });
    expect(model('20.5', {}, { step: null })).toMatchObject({ step: 0.5, valueText: '20.5' });
    const bare = model('5', { step: undefined, min: undefined, max: undefined });
    expect(bare).toMatchObject({ step: 1, valueText: '5' });
    expect(model('20', {}, { step: 5 }).valueText).toBe('20');
    expect(model('20.5').next(0.5)).toBe(21);
    expect(model('20', {}, { step: 2 }).next(2)).toBe(22);
  });

  it('clamps the step at the bounds', () => {
    expect(model('29.8').next(0.5)).toBe(30);
    expect(model('16.2').next(-0.5)).toBe(16);
  });

  it('can decrease above min and increase below max only', () => {
    expect(model('16')).toMatchObject({ canDecrease: false, canIncrease: true });
    expect(model('30')).toMatchObject({ canDecrease: true, canIncrease: false });
    expect(model('20')).toMatchObject({ canDecrease: true, canIncrease: true });
  });

  it('the range needs both bounds finite; non-numeric or null bounds are unbounded', () => {
    expect(model('20').range).toEqual({ min: 16, max: 30 });
    expect(model('20', { max: undefined }).range).toBeNull();
    const open = model('20', { min: 'abc', max: null });
    expect(open.range).toBeNull();
    expect(open).toMatchObject({ canDecrease: true, canIncrease: true });
  });

  it('a non-numeric state has no value and cannot step', () => {
    const m = model('unavailable', { unit_of_measurement: 'min' });
    expect(m).toMatchObject({
      value: null,
      valueText: null,
      canDecrease: false,
      canIncrease: false,
      unit: 'min',
    });
    expect(m.next(0.5)).toBeNull();
  });

  it('formats the value with the locale, and carries the unit', () => {
    const h = hass({}, { locale: { language: 'it', number_format: 'language' } });
    const m = model('20.5', { unit_of_measurement: '°C' }, {}, h);
    expect(m).toMatchObject({ valueText: '20,5', unit: '°C', value: 20.5 });
    expect(model('20.5').unit).toBeNull();
  });

  it('names it: config, friendly name, entity id', () => {
    expect(model('1').name).toBe('Target');
    expect(model('1', {}, { name: 'TEMP' }).name).toBe('TEMP');
    expect(model('1', { friendly_name: undefined }).name).toBe(ID);
  });
});

describe('number card logic', () => {
  it('stepBy calls set_value on the entity domain and fires no hass-action', async () => {
    const h = hass(st('20.5', {}, 'input_number.t'));
    const spy = vi.spyOn(h, 'callService');
    const c = await mountCard<T>('x-number', { entity: 'input_number.t' }, h);
    const events = collectActions(c);
    c.stepping(-0.5);
    expect(spy).toHaveBeenCalledExactlyOnceWith('input_number', 'set_value', {
      entity_id: 'input_number.t',
      value: 20,
    });
    expect(events.length).toBe(0);
  });

  it('stepBy clamps at the bounds, and does nothing on a dead value', async () => {
    const h = hass(st('29.8'));
    const spy = vi.spyOn(h, 'callService');
    const c = await mount({}, h);
    c.stepping(0.5);
    expect(spy).toHaveBeenCalledWith('number', 'set_value', { entity_id: ID, value: 30 });
    const dead = hass(st('unavailable'));
    const spy2 = vi.spyOn(dead, 'callService');
    (await mount({}, dead)).stepping(0.5);
    expect(spy2).not.toHaveBeenCalled();
  });

  it('re-renders only for its own entity', async () => {
    const own = st('20.5');
    const c = await mount({}, hass(own));
    const spy = vi.spyOn(c as unknown as { renderBody(): unknown }, 'renderBody');
    c.hass = hass({ ...own, 'sensor.z': ent('1', {}, 'sensor.z') });
    await c.updateComplete;
    expect(spy).not.toHaveBeenCalled();
    c.hass = hass({ ...st('21'), 'sensor.z': ent('1', {}, 'sensor.z') });
    await c.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('has a two-row card size and a full-width grid', async () => {
    const c = await mount();
    expect(c.getCardSize()).toBe(2);
    expect(c.getGridOptions()).toEqual({ columns: 12, rows: 'auto' });
  });

  it('editor: scalar fields, entity pick and fallback', () => {
    expect(T.getConfigForm().schema.map((s) => s.name)).toEqual(['entity', 'name', 'step']);
    const h = hass({ 'light.k': ent('on', {}, 'light.k'), ...st('1', {}, 'input_number.i') });
    expect(T.getStubConfig(h)).toEqual({ type: 'custom:x-number', entity: 'input_number.i' });
    expect(T.getStubConfig(hass({})).entity).toBe('number.example');
  });
});
