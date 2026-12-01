import { html } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ControlCardLogic, controlModel } from '../src/cards/control';
import { collectActions, ent, hass, mountCard, pointer } from './helpers';

class T extends ControlCardLogic {
  static override cardType = 'x-control';
  protected renderBody() {
    return html``;
  }
}
customElements.define('x-control', T);

const mount = (cfg: Record<string, unknown>, h = hass({})) => mountCard<T>('x-control', cfg, h);

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('controlModel', () => {
  it('names it: config, friendly name, entity id', () => {
    const s = ent('on', { friendly_name: 'Lamp' }, 'light.a');
    expect(controlModel({ entity: 'light.a', name: 'MINE' }, s).name).toBe('MINE');
    expect(controlModel({ entity: 'light.a' }, s).name).toBe('Lamp');
    expect(controlModel({ entity: 'light.a' }, ent('on', {}, 'light.a')).name).toBe('light.a');
    expect(controlModel({ entity: 'sensor.gone' }, undefined).name).toBe('sensor.gone');
  });

  it('value and unit', () => {
    const m = controlModel(
      { entity: 'sensor.t' },
      ent('21.5', { unit_of_measurement: '°C' }, 'sensor.t'),
    );
    expect(m).toMatchObject({ state: '21.5', valueText: '21.5', unit: '°C' });
    expect(controlModel({ entity: 'light.a' }, ent('on', {}, 'light.a')).unit).toBeNull();
    expect(
      controlModel({ entity: 'light.a' }, ent('on', { unit_of_measurement: '' }, 'light.a')).unit,
    ).toBeNull();
  });

  it('formats a numeric state with the entity precision and locale', () => {
    const h = hass(
      { 'sensor.t': ent('21.46', { unit_of_measurement: '°C' }, 'sensor.t') },
      {
        locale: { language: 'it', number_format: 'language' },
        entities: { 'sensor.t': { entity_id: 'sensor.t', display_precision: 1 } },
      },
    );
    expect(controlModel({ entity: 'sensor.t' }, h.states['sensor.t'], h).valueText).toBe('21,5');
  });

  it('a missing entity is unavailable', () => {
    expect(controlModel({ entity: 'sensor.gone' }, undefined)).toMatchObject({
      state: 'unavailable',
      valueText: 'unavailable',
      unit: null,
    });
  });
});

describe('control card logic', () => {
  it('has a one-row grid size', async () => {
    const card = await mount({ entity: 'light.a' });
    expect(card.getGridOptions()).toEqual({ columns: 6, rows: 1 });
  });

  it('throws without entity', () => {
    const el = new T();
    expect(() => el.setConfig({ type: 'custom:x-control' } as never)).toThrow('entity is required');
  });

  it('tap toggles, hold opens more-info', async () => {
    const card = await mount({ entity: 'light.a' }, hass({ 'light.a': ent('on', {}, 'light.a') }));
    const events = collectActions(card);
    const target = card.shadowRoot!.querySelector('ha-card')!;
    pointer(target, 'pointerdown');
    pointer(target, 'pointerup');
    pointer(target, 'pointerdown');
    vi.advanceTimersByTime(500);
    pointer(target, 'pointerup');
    expect(events.map((e) => e.detail.action)).toEqual(['tap', 'hold']);
    expect(events[0].detail.config.tap_action).toEqual({ action: 'toggle' });
    expect(events[1].detail.config.hold_action).toEqual({ action: 'more-info' });
  });

  it('stub: first light, switch, input_boolean or fan, else light.example', () => {
    const h = hass({ 'sensor.s': ent('1', {}, 'sensor.s'), 'fan.f': ent('on', {}, 'fan.f') });
    expect(T.getStubConfig(h)).toEqual({ type: 'custom:x-control', entity: 'fan.f' });
    expect(T.getStubConfig(hass({})).entity).toBe('light.example');
  });
});
