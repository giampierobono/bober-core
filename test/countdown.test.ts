import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  type BoberCountdownConfig,
  CountdownCardLogic,
  countdownModel,
  countdownRowModel,
} from '../src/cards/countdown';
import type { HomeAssistant } from '../src/types';
import { ent, hass, mountCard } from './helpers';

class T extends CountdownCardLogic {
  static override cardType = 'x-countdown';
  protected renderBody() {
    return html``;
  }
}
customElements.define('x-countdown', T);

const REM = 'sensor.rem';
const TOT = 'number.tot';
const STA = 'sensor.status';
const MODE = 'select.mode';
const WEIGHT = 'number.weight';
const IDLE = ['off', 'idle', 'standby'];

const st = (status: string, rem: string | null = '30', tot: string | null = '60') => ({
  [STA]: ent(status, {}, STA),
  ...(rem === null ? {} : { [REM]: ent(rem, {}, REM) }),
  ...(tot === null ? {} : { [TOT]: ent(tot, {}, TOT) }),
  [MODE]: ent('air fry', {}, MODE),
  [WEIGHT]: ent('450', { unit_of_measurement: 'g' }, WEIGHT),
});
const CFG = { remaining_entity: REM, total_entity: TOT, status_entity: STA };
const mount = (cfg: Partial<BoberCountdownConfig> = {}, h: HomeAssistant = hass(st('cooking'))) =>
  mountCard<T>('x-countdown', { ...CFG, ...cfg }, h);

interface View {
  model(): ReturnType<typeof countdownModel>;
  rows(): ReturnType<typeof countdownRowModel>[];
  openRow(entity: string): void;
}
const view = (c: T) => c as unknown as View;

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('countdownModel', () => {
  it('running in minutes', () => {
    expect(countdownModel('running', 30, 60, IDLE)).toEqual({
      status: 'running',
      pct: 0.5,
      remainingText: '30',
      hours: false,
      state: 'running',
    });
  });
  it('running over an hour shows H:MM', () => {
    expect(countdownModel('running', 125, 180, IDLE)).toMatchObject({
      remainingText: '2:05',
      hours: true,
    });
  });
  it('never shows 1:60 for 119.6 minutes', () => {
    expect(countdownModel('running', 119.6, 180, IDLE).remainingText).toBe('2:00');
  });
  it('idle states are trimmed and case-insensitive', () => {
    expect(countdownModel(' Standby ', 30, 60, IDLE)).toEqual({
      status: 'idle',
      pct: 0,
      remainingText: null,
      hours: false,
      state: 'Standby',
    });
  });
  it('unavailable and unknown are offline', () => {
    expect(countdownModel('unavailable', 30, 60, IDLE)).toMatchObject({
      status: 'offline',
      pct: 0,
      remainingText: null,
    });
    expect(countdownModel('unknown', null, null, IDLE).status).toBe('offline');
  });
  it('finished: nothing left and not idle', () => {
    expect(countdownModel('finished', 0, 60, IDLE)).toEqual({
      status: 'done',
      pct: 0,
      remainingText: null,
      hours: false,
      state: 'finished',
    });
    expect(countdownModel('finished', null, null, IDLE).status).toBe('done');
  });
  it('without a total the arc is empty; over total is clamped', () => {
    expect(countdownModel('running', 30, null, IDLE).pct).toBe(0);
    expect(countdownModel('running', 90, 60, IDLE).pct).toBe(1);
  });
  it('a total of 0 leaves the arc empty', () => {
    expect(countdownModel('running', 30, 0, IDLE)).toMatchObject({ status: 'running', pct: 0 });
  });
  it('59.5 minutes rounds to 1:00 in H:MM', () => {
    expect(countdownModel('running', 59.5, 120, IDLE)).toMatchObject({
      remainingText: '1:00',
      hours: true,
    });
    expect(countdownModel('running', 59.4, 120, IDLE)).toMatchObject({
      remainingText: '59',
      hours: false,
    });
  });
  it('negative remaining time is not running', () => {
    expect(countdownModel('finished', -3, 60, IDLE)).toMatchObject({
      status: 'done',
      pct: 0,
      remainingText: null,
    });
  });
});

describe('countdownRowModel', () => {
  it('numeric states follow the profile, text states stay as they are', () => {
    const h = hass({}, { locale: { language: 'it' } });
    const w = ent('1234.5', { unit_of_measurement: 'g' }, WEIGHT);
    expect(countdownRowModel({ label: 'W', entity: WEIGHT }, w, h)).toEqual({
      entity: WEIGHT,
      label: 'W',
      value: '1.234,5',
      unit: 'g',
    });
    const y = ent('2026', {}, 'sensor.year');
    expect(countdownRowModel({ entity: 'sensor.year' }, y, h)).toEqual({
      entity: 'sensor.year',
      label: '',
      value: '2026',
      unit: '',
    });
  });
  it('a configured unit wins; missing, unavailable and unknown have no value', () => {
    const w = ent('450', { unit_of_measurement: 'g' }, WEIGHT);
    expect(countdownRowModel({ entity: WEIGHT, unit: 'oz' }, w, undefined).unit).toBe('oz');
    expect(countdownRowModel({ entity: 'x' }, undefined, undefined).value).toBeNull();
    for (const s of ['unavailable', 'unknown']) {
      expect(countdownRowModel({ entity: MODE }, ent(s, {}, MODE), undefined).value).toBeNull();
    }
    expect(countdownRowModel({ entity: MODE }, ent(' air fry ', {}, MODE), undefined).value).toBe(
      'air fry',
    );
  });
});

describe('CountdownCardLogic', () => {
  it('rows: null is no rows; non-array rows and idle are rejected', async () => {
    const c = await mount({ rows: null });
    expect(view(c).rows()).toEqual([]);
    const card = new T();
    const bad = (cfg: object) => () => {
      card.setConfig({ type: 'x-countdown', ...cfg });
    };
    expect(bad({ rows: 'x' })).toThrow('rows must be a list');
    expect(bad({ idle: 'off' })).toThrow('idle must be a list');
    expect(bad({ rows: [{ label: 'x' }] })).toThrow('each row needs an entity');
  });

  it('watches remaining, total, status and every row; unrelated entities do not re-render', async () => {
    const h = hass({ ...st('cooking'), 'sensor.other': ent('1', {}, 'sensor.other') });
    const c = await mount({ rows: [{ label: 'P', entity: MODE }] }, h);
    const spy = vi.spyOn(c as unknown as { renderBody: () => unknown }, 'renderBody');
    let states = h.states;
    const next = (id: string, state: string) => {
      states = { ...states, [id]: ent(state, {}, id) };
      c.hass = hass(states);
    };
    for (const id of [REM, TOT, STA, MODE]) {
      spy.mockClear();
      next(id, '42');
      await c.updateComplete;
      expect(spy, id).toHaveBeenCalledTimes(1);
    }
    spy.mockClear();
    next('sensor.other', '2');
    await c.updateComplete;
    expect(spy).not.toHaveBeenCalled();
  });

  it('an unset remaining entity does not borrow the card entity', async () => {
    const c = await mountCard<T>(
      'x-countdown',
      { entity: STA, status_entity: STA },
      hass({ [STA]: ent('7', {}, STA) }),
    );
    expect(view(c).model().status).toBe('done');
  });

  it('model: a missing status is offline; idle null falls back to the default list', async () => {
    expect(view(await mountCard<T>('x-countdown', {}, hass({}))).model().status).toBe('offline');
    expect(view(await mount({ idle: null }, hass(st('Standby')))).model().status).toBe('idle');
    const custom = await mount({ idle: ['Cooking Completed'] }, hass(st('cooking completed', '0')));
    expect(view(custom).model().status).toBe('idle');
    expect(view(await mount({ idle: [] }, hass(st('standby', '0')))).model().status).toBe('done');
    expect(view(await mount()).model()).toMatchObject({ status: 'running', pct: 0.5 });
  });

  it('openRow fires more-info for the entity', async () => {
    const c = await mount({ rows: [{ label: 'PROGRAM', entity: MODE }] });
    const events: CustomEvent<{ entityId: string }>[] = [];
    c.addEventListener('hass-more-info', (e) =>
      events.push(e as CustomEvent<{ entityId: string }>),
    );
    view(c).openRow(MODE);
    expect(events.map((e) => e.detail.entityId)).toEqual([MODE]);
  });

  it('editor: scalar fields in template order, YAML helper, stub', () => {
    const form = T.getConfigForm();
    expect(form.schema.map((s) => s.name)).toEqual([
      'title',
      'source',
      'remaining_entity',
      'total_entity',
      'status_entity',
    ]);
    expect(form.schema[2].selector).toEqual({ entity: {} });
    expect(form.computeHelper?.({ name: 'title' })).toContain('YAML');
    const h = hass({ 'light.k': ent('on', {}, 'light.k'), [REM]: ent('1', {}, REM) });
    expect(T.getStubConfig(h)).toEqual({
      type: 'custom:x-countdown',
      remaining_entity: REM,
      status_entity: REM,
    });
    expect(T.getStubConfig(hass({})).status_entity).toBe('sensor.example');
  });

  it('exposes sizes', async () => {
    const c = await mount();
    expect(c.getCardSize()).toBe(3);
    expect(c.getGridOptions()).toEqual({ columns: 12, rows: 'auto' });
  });
});
