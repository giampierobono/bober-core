import { html } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  type BoberClockConfig,
  ClockCardLogic,
  formatClockTokens,
  NIGHT_HIDE_MS,
} from '../src/cards/clock';
import type { HassConnection, HomeAssistant } from '../src/types';
import { ent, hass, mountCard } from './helpers';

class T extends ClockCardLogic {
  static override cardType = 'x-clock';
  protected renderBody() {
    return html``;
  }
}
customElements.define('x-clock', T);

interface View {
  showNight(): boolean;
  onNightClick(ev: MouseEvent): void;
  onNightKey(ev: KeyboardEvent): void;
  timeText(): string;
  dateText(): string;
  hasBody(): boolean;
  bodyText(): string;
  watchedEntities(): string[];
}
const view = (c: T) => c as unknown as View;

const NIGHT = 'input_boolean.night';

const mount = (config: Partial<BoberClockConfig>, h: HomeAssistant = hass({})) =>
  mountCard<T>('x-clock', config, h);

const night = (state: string) => hass({ [NIGHT]: ent(state, {}, NIGHT) });

type Callback = (msg: unknown) => void;

/** A mocked `hass.connection`: one callback per subscribed template. */
function mockConnection() {
  const subs = new Map<string, Callback>();
  const subscribe = vi.fn((cb: Callback, msg: Record<string, unknown>) => {
    subs.set(msg.template as string, cb);
    return Promise.resolve(() => Promise.resolve());
  });
  const connection = { subscribeMessage: subscribe } as unknown as HassConnection;
  return { connection, subs, subscribe };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 1, 7, 5, 0));
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('formatClockTokens', () => {
  const d = new Date(2026, 11, 1, 17, 5, 9);
  it.each([
    ['HH:mm', '17:05'],
    ['H:mm', '17:05'],
    ['hh:mm A', '05:05 PM'],
    ['h:mm', '5:05'],
    ['ddd D MMMM', 'Tue 1 December'],
    ['dddd DD/MM/YYYY', 'Tuesday 01/12/2026'],
    ['D MMM', '1 Dec'],
    ['[at] HH[h]', 'at 17h'],
    ['M', '12'],
  ])('%s -> %s', (fmt, out) => {
    expect(formatClockTokens(d, fmt)).toBe(out);
  });
  it('formats midnight and noon on the 12-hour clock', () => {
    expect(formatClockTokens(new Date(2026, 0, 5, 0, 0), 'h A')).toBe('12 AM');
    expect(formatClockTokens(new Date(2026, 0, 5, 12, 0), 'h A')).toBe('12 PM');
    expect(formatClockTokens(new Date(2026, 0, 5, 0, 0), 'HH')).toBe('00');
  });
});

describe('ClockCardLogic', () => {
  it('time and date texts: defaults and configured formats', async () => {
    const card = await mount({});
    expect(view(card).timeText()).toBe('07:05');
    expect(view(card).dateText()).toBe('Tue 1 December');
    const custom = await mount({ time_format: 'h:mm A', date_format: 'dddd D MMM YYYY' });
    expect(view(custom).timeText()).toBe('7:05 AM');
    expect(view(custom).dateText()).toBe('Tuesday 1 Dec 2026');
  });

  it('re-renders every 10 s', async () => {
    const card = await mount({});
    const spy = vi.spyOn(card as unknown as { renderBody: () => unknown }, 'renderBody');
    await vi.advanceTimersByTimeAsync(9_999);
    expect(spy).not.toHaveBeenCalled();
    vi.setSystemTime(new Date(2026, 11, 1, 7, 6, 0));
    await vi.advanceTimersByTimeAsync(1);
    await card.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
    expect(view(card).timeText()).toBe('07:06');
  });

  it('body: plain text as is, a template its latest result', async () => {
    expect(view(await mount({})).hasBody()).toBe(false);
    const plain = await mount({ body: 'plain' });
    expect(view(plain).hasBody()).toBe(true);
    expect(view(plain).bodyText()).toBe('plain');
    const { connection, subs } = mockConnection();
    const tpl = '{{ 1 }}';
    const card = await mount({ body: tpl }, hass({}, { connection }));
    await vi.advanceTimersByTimeAsync(0);
    subs.get(tpl)!({ result: '21°' });
    await card.updateComplete;
    expect(view(card).bodyText()).toBe('21°');
  });

  it('watches night_entity; unrelated entities do not re-render', async () => {
    const h = hass({ [NIGHT]: ent('off', {}, NIGHT), 'sensor.y': ent('1', {}, 'sensor.y') });
    const card = await mount({ night_entity: NIGHT }, h);
    const spy = vi.spyOn(card as unknown as { renderBody: () => unknown }, 'renderBody');
    card.hass = hass({ ...h.states, 'sensor.y': ent('2', {}, 'sensor.y') });
    await card.updateComplete;
    expect(spy).not.toHaveBeenCalled();
    card.hass = hass({ ...h.states, [NIGHT]: ent('on', {}, NIGHT) });
    await card.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
    expect(view(card).watchedEntities()).toEqual([NIGHT]);
    const bare = await mount({});
    expect(view(bare).watchedEntities()).toEqual([]);
  });

  it('rejects non-string formats and accepts null', () => {
    const set = (c: Record<string, unknown>) => () => new T().setConfig({ type: 'x-clock', ...c });
    expect(set({ time_format: 5 })).toThrow('x-clock: time_format must be text');
    expect(set({ date_format: ['x'] })).toThrow('x-clock: date_format must be text');
    expect(set({ time_format: null, date_format: null })).not.toThrow();
  });

  it('opens no subscription for a plain body', async () => {
    const { connection, subs, subscribe } = mockConnection();
    await mount({ body: 'plain <b>text</b>' }, hass({}, { connection }));
    await vi.advanceTimersByTimeAsync(0);
    expect(subscribe).not.toHaveBeenCalled();
    expect(subs.size).toBe(0);
  });

  it('connects before setConfig without throwing', () => {
    const card = document.createElement('x-clock');
    expect(() => document.body.appendChild(card)).not.toThrow();
  });
});

describe('night overlay logic', () => {
  it('shows while the entity is on, never without night_entity or while off', async () => {
    expect(view(await mount({ night_entity: NIGHT }, night('on'))).showNight()).toBe(true);
    expect(view(await mount({ night_entity: NIGHT }, night('off'))).showNight()).toBe(false);
    expect(view(await mount({}, night('on'))).showNight()).toBe(false);
  });

  it('a click hides it for NIGHT_HIDE_MS and stops the event', async () => {
    const card = await mount({ night_entity: NIGHT }, night('on'));
    const ev = new MouseEvent('click');
    const stop = vi.spyOn(ev, 'stopPropagation');
    view(card).onNightClick(ev);
    expect(stop).toHaveBeenCalled();
    expect(view(card).showNight()).toBe(false);
    await vi.advanceTimersByTimeAsync(NIGHT_HIDE_MS - 1);
    expect(view(card).showNight()).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(view(card).showNight()).toBe(true);
  });

  it('Enter and Space hide it; other keys do not', async () => {
    for (const key of ['Enter', ' ']) {
      const card = await mount({ night_entity: NIGHT }, night('on'));
      const ev = new KeyboardEvent('keydown', { key, cancelable: true });
      view(card).onNightKey(ev);
      expect(ev.defaultPrevented).toBe(true);
      expect(view(card).showNight()).toBe(false);
    }
    const card = await mount({ night_entity: NIGHT }, night('on'));
    const ev = new KeyboardEvent('keydown', { key: 'a', cancelable: true });
    view(card).onNightKey(ev);
    expect(ev.defaultPrevented).toBe(false);
    expect(view(card).showNight()).toBe(true);
  });

  it('turning off drops a pending hide, so the next on shows it at once', async () => {
    const card = await mount({ night_entity: NIGHT }, night('on'));
    const baseline = vi.getTimerCount();
    view(card).onNightClick(new MouseEvent('click'));
    expect(vi.getTimerCount()).toBe(baseline + 1);
    card.hass = night('off');
    await card.updateComplete;
    expect(vi.getTimerCount()).toBe(baseline);
    card.hass = night('on');
    await card.updateComplete;
    expect(view(card).showNight()).toBe(true);
  });

  it('disconnecting clears the clock interval and the hide timeout', async () => {
    const card = await mount({ night_entity: NIGHT }, night('on'));
    view(card).onNightClick(new MouseEvent('click'));
    card.remove();
    expect(vi.getTimerCount()).toBe(0);
    document.body.appendChild(card);
    await card.updateComplete;
    expect(view(card).showNight()).toBe(true);
  });
});

describe('editor', () => {
  it('edits body, night_entity, time_format and date_format', () => {
    const form = T.getConfigForm();
    expect(form.schema.map((f) => f.name)).toEqual([
      'body',
      'night_entity',
      'time_format',
      'date_format',
    ]);
    const field = (name: string) => form.schema.find((f) => f.name === name)!.selector;
    expect(field('body')).toEqual({ text: { multiline: true } });
    expect(field('night_entity')).toEqual({
      entity: { domain: ['input_boolean', 'binary_sensor'] },
    });
    expect(field('time_format')).toEqual({ text: {} });
    expect(form.computeHelper!({ name: 'body' })).toContain('t-xs t-s');
    expect(form.computeHelper!({ name: 'time_format' })).toContain('HH:mm');
    expect(form.computeHelper!({ name: 'date_format' })).toContain('ddd D MMMM');
  });

  it('stub needs no entity', () => {
    expect(T.getStubConfig()).toEqual({ type: 'custom:x-clock' });
  });

  it('exposes sizes', async () => {
    const card = await mount({});
    expect(card.getGridOptions()).toEqual({ columns: 6, rows: 'auto' });
    expect(card.getCardSize()).toBe(5);
  });
});
