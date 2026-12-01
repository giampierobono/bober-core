import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { containerModel, RestartButtonCardLogic } from '../src/cards/restart-button';
import { collectActions, ent, haCard, hass, mountCard, pointer } from './helpers';

class T extends RestartButtonCardLogic {
  static override cardType = 'x-restart-button';
  protected renderBody() {
    return html``;
  }
  get shown() {
    return this.model();
  }
}
customElements.define('x-restart-button', T);

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

const C = 'sensor.containers';
const S = 'sensor.container_stats';
const info = [{ name: 'web', state: 'running', health: 'healthy', status: 'Up 3 days' }];
const stats = [{ name: 'web', cpu_percent: 1.234, memory_usage_mib: 41.6 }];
const states = (containers: unknown = info, st: unknown = stats) =>
  hass({
    [C]: ent('ok', { containers }, C),
    [S]: ent('ok', { containers: st }, S),
  });
const TAP = {
  action: 'perform-action',
  perform_action: 'rest_command.docker_restart',
  data: { name: 'web' },
  confirmation: { text: 'Restart web?' },
};
const mount = (cfg: Record<string, unknown> = {}, h = states()) =>
  mountCard<T>(
    'x-restart-button',
    { name: 'Web', containers_entity: C, stats_entity: S, container_name: 'web', ...cfg },
    h,
  );

describe('containerModel', () => {
  it('running with cpu, memory and uptime without the Up prefix', () => {
    expect(containerModel('web', info, stats)).toEqual({
      state: 'running',
      health: 'healthy',
      status: 'running',
      cpuText: '1.2',
      memText: '42',
      uptime: '3 days',
    });
  });

  it('cpu and memory follow the number format of the profile', () => {
    const big = [{ name: 'web', cpu_percent: 3.44, memory_usage_mib: 1234.4 }];
    const texts = (locale: Record<string, unknown>) => {
      const m = containerModel(
        'web',
        info,
        big,
        hass({}, { locale: { language: 'it', ...locale } }),
      );
      return [m.cpuText, m.memText];
    };
    expect(texts({})).toEqual(['3,4', '1234']);
    expect(texts({ language: 'en' })).toEqual(['3.4', '1234']);
    expect(texts({ number_format: 'none' })).toEqual(['3.4', '1234']);
    expect(texts({ number_format: 'comma_decimal' })).toEqual(['3.4', '1234']);
  });

  it('restarting or unhealthy is alarm', () => {
    expect(containerModel('a', [{ name: 'a', state: 'restarting' }], []).status).toBe('alarm');
    const u = containerModel('a', [{ name: 'a', state: 'running', health: 'unhealthy' }], []);
    expect(u).toMatchObject({ status: 'alarm', state: 'running', health: 'unhealthy' });
  });

  it('other states are other; health none is no health', () => {
    const d = containerModel('a', [{ name: 'a', state: 'exited', health: 'none' }], []);
    expect(d).toMatchObject({ status: 'other', state: 'exited', health: null });
  });

  it('cpu and memory are null without stats, and the state falls back to the stats', () => {
    const d = containerModel('a', [{ name: 'a', state: 'running' }], []);
    expect(d).toMatchObject({ cpuText: null, memText: null, uptime: null });
    expect(containerModel('a', [], [{ name: 'a', state: 'paused' }]).state).toBe('paused');
  });

  it.each([
    ['strings', 'x', 'y'],
    ['objects', { a: 1 }, { b: 2 }],
    ['nulls', null, undefined],
    ['junk items', [null, 5, 'x', { state: 'running' }], [null, 1, {}]],
    ['bad numbers', [], [{ name: 'a', cpu_percent: 'abc', memory_usage_mib: {} }]],
  ])('malformed %s give unknown and no numbers, no throw', (_n, c, s) => {
    expect(containerModel('a', c, s)).toEqual({
      state: 'unknown',
      health: null,
      status: 'other',
      cpuText: null,
      memText: null,
      uptime: null,
    });
  });
});

describe('restart-button card logic', () => {
  it('models the configured container', async () => {
    const card = await mount();
    expect(card.shown).toMatchObject({ state: 'running', status: 'running', cpuText: '1.2' });
  });

  it('takes the container from tap_action.data.name when container_name is unset', async () => {
    const card = await mount({ container_name: undefined, tap_action: TAP });
    expect(card.shown.state).toBe('running');
    const none = await mount({ container_name: undefined });
    expect(none.shown.state).toBe('unknown');
  });

  it('a tap without tap_action fires nothing and calls no service', async () => {
    const callService = vi.fn();
    const card = await mount({}, { ...states(), callService });
    const events = collectActions(card);
    pointer(haCard(card), 'pointerdown');
    pointer(haCard(card), 'pointerup');
    expect(events).toHaveLength(0);
    expect(callService).not.toHaveBeenCalled();
  });

  it('a tap with tap_action fires one hass-action carrying the confirmation, no service', async () => {
    const callService = vi.fn();
    const card = await mount({ tap_action: TAP }, { ...states(), callService });
    const events = collectActions(card);
    pointer(haCard(card), 'pointerdown');
    pointer(haCard(card), 'pointerup');
    expect(events).toHaveLength(1);
    expect(events[0].detail.config.tap_action?.confirmation).toEqual({ text: 'Restart web?' });
    expect(callService).not.toHaveBeenCalled();
  });

  it('a hold fires more-info of the containers sensor; hold_action overrides it', async () => {
    vi.useFakeTimers();
    const card = await mount({ tap_action: TAP });
    const events = collectActions(card);
    pointer(haCard(card), 'pointerdown');
    vi.advanceTimersByTime(600);
    pointer(haCard(card), 'pointerup');
    expect(events).toHaveLength(1);
    expect(events[0].detail.action).toBe('hold');
    expect(events[0].detail.config.hold_action).toEqual({ action: 'more-info', entity: C });
    const nav = await mount({ hold_action: { action: 'navigate', navigation_path: '/x' } });
    const navEvents = collectActions(nav);
    pointer(haCard(nav), 'pointerdown');
    vi.advanceTimersByTime(600);
    expect(navEvents[0].detail.config.hold_action?.action).toBe('navigate');
  });

  it('has a one-row card size and a half-width grid', async () => {
    const card = await mount();
    expect(card.getCardSize()).toBe(1);
    expect(card.getGridOptions()).toEqual({ columns: 6, rows: 1 });
  });

  it('requires both sensors with a readable error', () => {
    const el = new T();
    expect(() => el.setConfig({ type: 'x', stats_entity: S } as never)).toThrow(
      'containers_entity is required',
    );
    expect(() => el.setConfig({ type: 'x', containers_entity: C } as never)).toThrow(
      'stats_entity is required',
    );
  });

  it('watchedEntities covers both sensors and an unrelated entity does not re-render', async () => {
    const h = states();
    const card = await mount({}, h);
    const watched = (card as unknown as { watchedEntities(): string[] }).watchedEntities();
    expect(watched).toEqual([C, S]);
    const spy = vi.spyOn(card as unknown as { renderBody(): unknown }, 'renderBody');
    card.hass = { ...h, states: { ...h.states, 'sensor.other': ent('1', {}, 'sensor.other') } };
    await card.updateComplete;
    expect(spy).not.toHaveBeenCalled();
    card.hass = { ...h, states: { ...h.states, [S]: ent('ok', { containers: [] }, S) } };
    await card.updateComplete;
    expect(spy).toHaveBeenCalled();
  });

  it('editor: schema, helper text and stub', () => {
    const f = T.getConfigForm();
    expect(f.schema.map((s) => s.name)).toEqual([
      'name',
      'icon',
      'container_name',
      'containers_entity',
      'stats_entity',
      'icon_color',
      'border_color',
      'tap_action',
      'hold_action',
    ]);
    expect(f.schema[3].selector).toEqual({ entity: {} });
    expect(f.computeHelper?.({ name: 'tap_action' })).toMatch(/confirmation.*perform-action/s);
    expect(f.computeHelper?.({ name: 'name' })).toBeUndefined();
    expect(T.getStubConfig(hass({}))).toEqual({
      type: 'custom:x-restart-button',
      name: 'Restart',
      container_name: 'my-container',
      containers_entity: 'sensor.docker_containers',
      stats_entity: 'sensor.docker_container_stats',
    });
    const plain = hass({ 'sensor.t': ent('1', {}, 'sensor.t') });
    expect(T.getStubConfig(plain).containers_entity).toBe('sensor.docker_containers');
    const withAttr = hass({
      'sensor.t': ent('1', {}, 'sensor.t'),
      'sensor.u': ent('1', { containers: [] }, 'sensor.u'),
    });
    expect(T.getStubConfig(withAttr).containers_entity).toBe('sensor.u');
  });
});
