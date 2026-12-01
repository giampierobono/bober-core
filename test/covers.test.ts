import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { coverModel, CoversCardLogic } from '../src/cards/covers';
import { ent, hass, mountCard } from './helpers';

class T extends CoversCardLogic {
  static override cardType = 'x-covers';
  protected renderBody() {
    return html``;
  }
}
customElements.define('x-covers', T);

const COV = 'cover.living';
const AUTO = 'input_boolean.follow';
const LOCK = 'switch.lock';
const COV2 = 'cover.south';
const states = (extra: Record<string, ReturnType<typeof ent>> = {}) =>
  hass({
    [COV]: ent('open', { current_position: 40 }, COV),
    [AUTO]: ent('on', {}, AUTO),
    [LOCK]: ent('off', {}, LOCK),
    [COV2]: ent('closed', {}, COV2),
    ...extra,
  });
const rows = [
  { label: 'LIVING', entity: COV, auto_entity: AUTO, lock_entity: LOCK },
  { label: 'SOUTH', entity: COV2 },
];
const mount = (cfg: Record<string, unknown> = {}, h = states()) =>
  mountCard<T>('x-covers', { rows, ...cfg }, h);

afterEach(() => {
  document.body.replaceChildren();
});

describe('coverModel', () => {
  const m = (state: string, attrs: Record<string, unknown> = {}, locked = false) =>
    coverModel(ent(state, attrs, COV), locked);

  it('position: current_position, else open/closed, else null', () => {
    expect(m('open', { current_position: 40 }).pos).toBe(40);
    expect(m('open').pos).toBe(100);
    expect(m('closed').pos).toBe(0);
    expect(m('stopped').pos).toBeNull();
    expect(m('open', { current_position: null }).pos).toBe(100);
    expect(coverModel(undefined, false).pos).toBeNull();
  });

  it('OPEN disabled at 100, CLOSE at 0, nothing disabled in between', () => {
    expect(m('open').disabled).toEqual({ open: true, stop: false, close: false });
    expect(m('closed').disabled).toEqual({ open: false, stop: false, close: true });
    expect(m('open', { current_position: 40 }).disabled).toEqual({
      open: false,
      stop: false,
      close: false,
    });
    expect(m('stopped').disabled).toEqual({ open: false, stop: false, close: false });
  });

  it('locked or dead disables all three', () => {
    const all = { open: true, stop: true, close: true };
    expect(m('open', { current_position: 40 }, true).disabled).toEqual(all);
    expect(m('unavailable').disabled).toEqual(all);
    expect(m('unknown').disabled).toEqual(all);
    expect(coverModel(undefined, false).disabled).toEqual(all);
  });

  it('writes the position in the digits of the profile', () => {
    const fa = hass({}, { locale: { language: 'fa' } });
    expect(coverModel(ent('open', { current_position: 40 }, COV), false, fa).posText).toBe('۴۰');
    expect(m('open', { current_position: 40.6 }).posText).toBe('41');
    expect(m('stopped').posText).toBeNull();
  });

  it('status: offline, moving, open, closed', () => {
    expect(m('unavailable')).toMatchObject({ status: 'offline', state: 'unavailable' });
    expect(m('unknown').status).toBe('offline');
    expect(coverModel(undefined, false)).toMatchObject({
      status: 'offline',
      state: 'unavailable',
    });
    expect(m('opening', { current_position: 10 })).toMatchObject({
      status: 'moving',
      state: 'opening',
    });
    expect(m('closing').status).toBe('moving');
    expect(m('open', { current_position: 40 })).toMatchObject({
      status: 'open',
      state: 'open',
      posText: '40',
    });
    expect(m('closed')).toMatchObject({ status: 'closed', state: 'closed', posText: '0' });
    expect(m('stopped')).toMatchObject({ status: 'closed', state: 'stopped' });
  });
});

describe('CoversCardLogic', () => {
  it('validates rows', () => {
    const c = document.createElement('x-covers') as unknown as {
      setConfig(cfg: unknown): void;
    };
    expect(() => c.setConfig({ type: 'x' })).toThrow(/rows/);
    expect(() => c.setConfig({ type: 'x', rows: 'a' })).toThrow(/rows/);
    expect(() => c.setConfig({ type: 'x', rows: [null] })).toThrow();
    expect(() => c.setConfig({ type: 'x', rows: [{ label: 'a' }] })).toThrow(/entity/);
  });

  it('watches cover, auto and lock entities only', async () => {
    const h = states({ 'sensor.other': ent('1', {}, 'sensor.other') });
    const c = await mount({}, h);
    const spy = vi.spyOn(c as unknown as { renderBody(): unknown }, 'renderBody');
    const set = async (id: string, state: string) => {
      c.hass = hass({ ...h.states, [id]: ent(state, {}, id) });
      await c.updateComplete;
    };
    await set('sensor.other', '2');
    expect(spy).not.toHaveBeenCalled();
    await set(COV, 'closed');
    expect(spy).toHaveBeenCalledTimes(1);
    await set(AUTO, 'off');
    expect(spy).toHaveBeenCalledTimes(2);
    await set(LOCK, 'on');
    expect(spy).toHaveBeenCalledTimes(3);
  });

  it('unset auto/lock never fall back to the card entity', async () => {
    const h = states({ 'cover.main': ent('on', {}, 'cover.main') });
    const c = await mount({ entity: 'cover.main', rows: [{ label: 'X', entity: COV2 }] }, h);
    const watched = (c as unknown as { watchedEntities(): string[] }).watchedEntities();
    expect(watched).toEqual([COV2]);
  });

  it('rowModel: the cover model plus locked and autoOn', async () => {
    interface Rows {
      rowModel(r: (typeof rows)[number]): Record<string, unknown>;
    }
    const c = await mount();
    const rm = (r: (typeof rows)[number]) => (c as unknown as Rows).rowModel(r);
    expect(rm(rows[0])).toEqual({
      ...coverModel(c.hass!.states[COV], false, c.hass),
      locked: false,
      autoOn: true,
    });
    expect(rm(rows[1])).toEqual({
      ...coverModel(c.hass!.states[COV2], false, c.hass),
      locked: false,
      autoOn: false,
    });
    c.hass = states({ [LOCK]: ent('on', {}, LOCK), [AUTO]: ent('off', {}, AUTO) });
    const locked = rm(rows[0]);
    expect(locked).toMatchObject({ locked: true, autoOn: false });
    expect(locked.disabled).toEqual({ open: true, stop: true, close: true });
    c.hass = hass({});
    expect(rm(rows[0])).toMatchObject({ status: 'offline', locked: false, autoOn: false });
  });

  it('coverCommand calls the cover service on the given entity', async () => {
    const h = states();
    const spy = vi.spyOn(h, 'callService');
    const c = await mount({}, h);
    interface Cmd {
      coverCommand(e: string, cmd: 'open' | 'stop' | 'close'): void;
    }
    for (const cmd of ['open', 'stop', 'close'] as const) {
      (c as unknown as Cmd).coverCommand(COV2, cmd);
    }
    expect(spy.mock.calls).toEqual([
      ['cover', 'open_cover', { entity_id: COV2 }],
      ['cover', 'stop_cover', { entity_id: COV2 }],
      ['cover', 'close_cover', { entity_id: COV2 }],
    ]);
  });

  it('toggle: switch.toggle for switches, else homeassistant.toggle', async () => {
    const h = states();
    const spy = vi.spyOn(h, 'callService');
    const c = await mount({}, h);
    const t = c as unknown as { toggle(id: string): void };
    t.toggle(LOCK);
    t.toggle(AUTO);
    expect(spy.mock.calls).toEqual([
      ['switch', 'toggle', { entity_id: LOCK }],
      ['homeassistant', 'toggle', { entity_id: AUTO }],
    ]);
  });

  it('the grid options: full width, auto rows, two units per row', async () => {
    const c = await mount();
    expect(c.getGridOptions()).toEqual({ columns: 12, rows: 'auto' });
    expect(c.getCardSize()).toBe(5);
  });

  it('editor: fields, helper, stub', () => {
    const form = T.getConfigForm();
    expect(form.schema.map((s) => s.name)).toEqual(['title', 'source']);
    expect(form.computeHelper?.({ name: 'title' })).toMatch(/YAML/);
    const h = hass({ 'sensor.t': ent('1', {}, 'sensor.t'), 'cover.k': ent('open', {}, 'cover.k') });
    const stub = T.getStubConfig(h) as { type: string; rows: { entity: string }[] };
    expect(stub.type).toBe('custom:x-covers');
    expect(stub.rows[0].entity).toBe('cover.k');
    const empty = T.getStubConfig(hass({})) as { rows: { entity: string }[] };
    expect(empty.rows[0].entity).toBe('cover.example');
  });
});
