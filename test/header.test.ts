import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  type BoberHeaderConfig,
  HeaderCardLogic,
  headerHealthy,
  type HeaderIssue,
  headerIssues,
  type HeaderModel,
  headerModel,
} from '../src/cards/header';
import type { HassConnection, HassEntity } from '../src/types';
import { ent, flush, hass, mountCard } from './helpers';

class T extends HeaderCardLogic {
  static override cardType = 'x-header';
  protected renderBody() {
    return html``;
  }
}
customElements.define('x-header', T);

interface View {
  model(): HeaderModel;
  metaText(): string;
  healthDown(): boolean;
  watchedEntities(): string[];
}
const view = (c: T) => c as unknown as View;

const cfg = (c: Partial<BoberHeaderConfig>): BoberHeaderConfig => ({
  type: 'x-header',
  ...c,
});
const states = (s: Record<string, string>): Record<string, HassEntity> =>
  Object.fromEntries(Object.entries(s).map(([id, v]) => [id, ent(v, {}, id)]));
const h = (s: Record<string, string>) => hass(states(s));
const check = (text: string): HeaderIssue => ({ kind: 'check', text });
const limit = (text: string): HeaderIssue => ({ kind: 'limit', text });

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

type Callback = (msg: unknown) => void;

/** A mocked `hass.connection` whose subscriptions resolve with an unsubscribe spy. */
function mockConnection() {
  const subs: { cb: Callback; template: unknown; unsub: ReturnType<typeof vi.fn> }[] = [];
  const connection: HassConnection = {
    subscribeMessage: (cb: Callback, msg: Record<string, unknown>) => {
      const unsub = vi.fn(() => Promise.resolve());
      subs.push({ cb, template: msg.template, unsub });
      return Promise.resolve(unsub);
    },
  };
  return { connection, subs };
}

describe('headerIssues', () => {
  it('checks: entity must be in state ok (default on)', () => {
    const c = cfg({ checks: [{ entity: 'binary_sensor.a', message: 'A DOWN' }] });
    expect(headerIssues(h({ 'binary_sensor.a': 'off' }), c)).toEqual([check('A DOWN')]);
    expect(headerIssues(h({ 'binary_sensor.a': 'on' }), c)).toEqual([]);
    const home = cfg({ checks: [{ entity: 'person.a', ok: 'home', message: 'AWAY' }] });
    expect(headerIssues(h({ 'person.a': 'home' }), home)).toEqual([]);
    expect(headerIssues(h({ 'person.a': 'on' }), home)).toEqual([check('AWAY')]);
  });

  it('checks with bad: message only in a bad state; entity id without message', () => {
    const c = cfg({ checks: [{ entity: 'sensor.s', bad: ['problem'], message: 'S BAD' }] });
    expect(headerIssues(h({ 'sensor.s': 'ok' }), c)).toEqual([]);
    expect(headerIssues(h({ 'sensor.s': 'problem' }), c)).toEqual([check('S BAD')]);
    expect(
      headerIssues(h({ 'sensor.s': 'off' }), cfg({ checks: [{ entity: 'sensor.s' }] })),
    ).toEqual([check('sensor.s')]);
  });

  it('matches YAML 1.1 booleans in ok and bad', () => {
    const c = cfg({
      checks: [
        { entity: 'switch.a', ok: false, message: 'A' },
        { entity: 'switch.b', bad: [true], message: 'B' },
      ],
    } as unknown as Partial<BoberHeaderConfig>);
    expect(headerIssues(h({ 'switch.a': 'off', 'switch.b': 'off' }), c)).toEqual([]);
    expect(headerIssues(h({ 'switch.a': 'on', 'switch.b': 'on' }), c)).toEqual([
      check('A'),
      check('B'),
    ]);
  });

  it('limits: max is inclusive, non-numeric is ignored', () => {
    const c = cfg({ limits: [{ entity: 'sensor.t', max: 30, message: 'HOT' }] });
    expect(headerIssues(h({ 'sensor.t': '30' }), c)).toEqual([limit('HOT')]);
    expect(headerIssues(h({ 'sensor.t': '29.9' }), c)).toEqual([]);
    expect(headerIssues(h({ 'sensor.t': 'unavailable' }), c)).toEqual([]);
    expect(headerIssues(h({}), c)).toEqual([]);
  });

  it('limits: min from another entity plus offset', () => {
    const c = cfg({
      limits: [{ entity: 'sensor.h', min_entity: 'number.target', offset: -2, message: 'LOW' }],
    });
    expect(headerIssues(h({ 'sensor.h': '18', 'number.target': '20' }), c)).toEqual([limit('LOW')]);
    expect(headerIssues(h({ 'sensor.h': '18.5', 'number.target': '20' }), c)).toEqual([]);
    expect(headerIssues(h({ 'sensor.h': '1', 'number.target': 'unknown' }), c)).toEqual([]);
    const hi = cfg({ limits: [{ entity: 'sensor.h', max_entity: 'number.target', min: 5 }] });
    expect(headerIssues(h({ 'sensor.h': '20', 'number.target': '20' }), hi)).toEqual([
      limit('sensor.h'),
    ]);
    expect(headerIssues(h({ 'sensor.h': '5', 'number.target': '20' }), hi)).toEqual([
      limit('sensor.h'),
    ]);
    expect(headerIssues(h({ 'sensor.h': '6', 'number.target': '20' }), hi)).toEqual([]);
  });

  it('problems_entity: a fault with the raw state unless none/unknown/unavailable/empty', () => {
    const c = cfg({ problems_entity: 'sensor.p' });
    expect(headerIssues(h({ 'sensor.p': 'disk full' }), c)).toEqual([
      { kind: 'fault', state: 'disk full' },
    ]);
    for (const s of ['none', 'unknown', 'unavailable', '']) {
      expect(headerIssues(h({ 'sensor.p': s }), c)).toEqual([]);
    }
    expect(headerIssues(h({}), c)).toEqual([]);
  });

  it('lists checks, then limits, then the fault', () => {
    const c = cfg({
      problems_entity: 'sensor.p',
      limits: [{ entity: 'sensor.t', max: 1 }],
      checks: [{ entity: 'switch.a' }],
    });
    expect(headerIssues(h({ 'sensor.p': 'x', 'sensor.t': '2', 'switch.a': 'off' }), c)).toEqual([
      check('switch.a'),
      limit('sensor.t'),
      { kind: 'fault', state: 'x' },
    ]);
  });

  it('skips empty list items and returns nothing without hass states', () => {
    const c = cfg({ checks: [null], limits: [null] } as unknown as Partial<BoberHeaderConfig>);
    expect(headerIssues(h({}), c)).toEqual([]);
  });
});

describe('headerHealthy', () => {
  it('is healthy without a health entity or when it is on', () => {
    expect(headerHealthy(h({}), cfg({}))).toBe(true);
    expect(
      headerHealthy(h({ 'binary_sensor.h': 'on' }), cfg({ health_entity: 'binary_sensor.h' })),
    ).toBe(true);
    expect(
      headerHealthy(h({ 'binary_sensor.h': 'off' }), cfg({ health_entity: 'binary_sensor.h' })),
    ).toBe(false);
    expect(headerHealthy(h({}), cfg({ health_entity: 'binary_sensor.h' }))).toBe(false);
  });
});

describe('headerModel', () => {
  const now = new Date(2026, 10, 30, 14, 5, 9);
  it('ok only when healthy and without issues', () => {
    expect(headerModel(h({}), cfg({}), now).ok).toBe(true);
    const sick = cfg({ health_entity: 'binary_sensor.h' });
    expect(headerModel(h({ 'binary_sensor.h': 'off' }), sick, now)).toMatchObject({
      ok: false,
      issues: [],
    });
    const issue = cfg({ checks: [{ entity: 'switch.a' }] });
    expect(headerModel(h({ 'switch.a': 'off' }), issue, now)).toMatchObject({
      ok: false,
      issues: [check('switch.a')],
    });
  });
  it('uptime: the state, unknown when missing, null when unset', () => {
    const c = cfg({ uptime_entity: 'sensor.up' });
    expect(headerModel(h({ 'sensor.up': '3d 4h' }), c, now).uptime).toBe('3d 4h');
    expect(headerModel(h({}), c, now).uptime).toBe('unknown');
    expect(headerModel(h({}), cfg({}), now).uptime).toBeNull();
  });
  it('timeText follows the profile, with seconds', () => {
    const at = (locale: Record<string, unknown>) =>
      headerModel(hass({}, { locale: { language: 'it', ...locale } }), cfg({}), now).timeText;
    expect(at({})).toBe('30/11/2026 14:05:09');
    expect(at({ language: 'en-US', time_format: '12' })).toBe('11/30/2026, 2:05:09 PM');
  });
});

describe('HeaderCardLogic', () => {
  it('healthDown only when health_entity exists and is not on', async () => {
    const down = async (s: Record<string, string>, c: Partial<BoberHeaderConfig>) =>
      view(await mountCard<T>('x-header', c, h(s))).healthDown();
    expect(await down({}, {})).toBe(false);
    expect(await down({}, { health_entity: 'binary_sensor.h' })).toBe(false);
    expect(await down({ 'binary_sensor.h': 'on' }, { health_entity: 'binary_sensor.h' })).toBe(
      false,
    );
    expect(await down({ 'binary_sensor.h': 'off' }, { health_entity: 'binary_sensor.h' })).toBe(
      true,
    );
  });

  it('ticks every second and the model reads the time now', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date(2026, 10, 29, 9, 5, 7));
    const card = await mountCard<T>('x-header', {}, h({}));
    expect(view(card).model().timeText).toBe('11/29/2026, 9:05:07 AM');
    const spy = vi.spyOn(card as unknown as { renderBody(): unknown }, 'renderBody');
    vi.advanceTimersByTime(1000);
    await card.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
    expect(view(card).model().timeText).toBe('11/29/2026, 9:05:08 AM');
  });

  it('watches every entity it reads', async () => {
    const card = await mountCard<T>(
      'x-header',
      {
        health_entity: 'binary_sensor.h',
        problems_entity: 'sensor.p',
        uptime_entity: 'sensor.up',
        checks: [{ entity: 'binary_sensor.a' }],
        limits: [
          { entity: 'sensor.t', max: 3 },
          { entity: 'sensor.u', min_entity: 'number.lo', max_entity: 'number.hi' },
        ],
      },
      h({}),
    );
    expect(new Set(view(card).watchedEntities())).toEqual(
      new Set([
        'binary_sensor.h',
        'sensor.p',
        'sensor.up',
        'binary_sensor.a',
        'sensor.t',
        'sensor.u',
        'number.lo',
        'number.hi',
      ]),
    );
  });

  it('re-renders when a limit bound entity changes, not for unrelated ones', async () => {
    const c = { limits: [{ entity: 'sensor.h', min_entity: 'number.t', message: 'LOW' }] };
    const first = states({ 'sensor.h': '18', 'number.t': '10', 'sensor.z': '1' });
    const card = await mountCard<T>('x-header', c, hass(first));
    expect(view(card).model().ok).toBe(true);
    const spy = vi.spyOn(card as unknown as { renderBody(): unknown }, 'renderBody');
    card.hass = hass({ ...first, ...states({ 'sensor.z': '2' }) });
    await card.updateComplete;
    expect(spy).not.toHaveBeenCalled();
    card.hass = hass({ ...first, ...states({ 'number.t': '20' }) });
    await card.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
    expect(view(card).model().issues).toEqual([limit('LOW')]);
  });

  it('rejects checks or limits that are not lists', () => {
    const card = new T();
    expect(() => card.setConfig({ type: 'x-header', checks: 'x' } as never)).toThrow(
      'checks must be a list',
    );
    expect(() => card.setConfig({ type: 'x-header', limits: {} } as never)).toThrow(
      'limits must be a list',
    );
  });

  it('editor lists the scalar options with a YAML helper; stub and sizes', async () => {
    const form = T.getConfigForm();
    expect(form.schema.map((s) => s.name)).toEqual([
      'prompt',
      'command',
      'tagline',
      'meta',
      'health_entity',
      'problems_entity',
      'uptime_entity',
      'sweep',
    ]);
    expect(form.schema[4].selector).toEqual({ entity: {} });
    expect(form.schema[7].selector).toEqual({ boolean: {} });
    expect(form.computeHelper!({ name: 'prompt' })).toMatch(/YAML/);
    expect(form.computeHelper!({ name: 'command' })).toBeUndefined();
    expect(T.getStubConfig(h({ 'binary_sensor.ok': 'on' }))).toEqual({
      type: 'custom:x-header',
      health_entity: 'binary_sensor.ok',
    });
    expect(T.getStubConfig(h({})).health_entity).toBe('binary_sensor.healthy');
    const card = await mountCard<T>('x-header', {}, h({}));
    expect(card.getGridOptions()).toEqual({ columns: 'full', rows: 'auto' });
    expect(card.getCardSize()).toBe(3);
  });

  describe('meta template', () => {
    const TPL = "{{ states('weather.home') | upper }}";
    const hc = (connection: HassConnection, s: Record<string, string> = {}) =>
      hass(states(s), { connection });
    const mount = (meta: string, connection?: HassConnection) =>
      mountCard<T>('x-header', { meta }, connection ? hc(connection) : undefined);

    it('subscribes once for a template and gives the result', async () => {
      const { connection, subs } = mockConnection();
      const card = await mount(TPL, connection);
      await flush();
      expect(subs.length).toBe(1);
      expect(subs[0].template).toBe(TPL);
      expect(view(card).metaText()).toBe('');
      subs[0].cb({ result: 'SUNNY · 21°C', listeners: {} });
      await card.updateComplete;
      expect(view(card).metaText()).toBe('SUNNY · 21°C');
    });

    it('takes a result that arrives together with an unrelated hass update', async () => {
      const { connection, subs } = mockConnection();
      const card = await mount(TPL, connection);
      await flush();
      // What each render reads as meta, so the coalesced update must render the result.
      const seen: string[] = [];
      const body = card as unknown as { renderBody(): unknown };
      const original = body.renderBody.bind(card);
      vi.spyOn(body, 'renderBody').mockImplementation(() => {
        seen.push(view(card).metaText());
        return original();
      });
      card.hass = hc(connection, { 'sensor.z': '2' });
      subs[0].cb({ result: 'RAINY' });
      await card.updateComplete;
      expect(seen).toEqual(['RAINY']);
    });

    it('does not subscribe for plain text or without hass', async () => {
      const { connection, subs } = mockConnection();
      const plain = await mount('SUNNY', connection);
      const bare = await mount(TPL);
      await flush();
      expect(subs.length).toBe(0);
      expect(view(plain).metaText()).toBe('SUNNY');
      expect(view(bare).metaText()).toBe('');
    });

    it('an error result gives an empty meta and one warning', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const { connection, subs } = mockConnection();
      const card = await mount(TPL, connection);
      await flush();
      subs[0].cb({ result: 'SUNNY' });
      subs[0].cb({ error: "'weather' is undefined", level: 'ERROR' });
      await card.updateComplete;
      expect(view(card).metaText()).toBe('');
      expect(warn).toHaveBeenCalledTimes(1);
    });

    it('a WARNING event keeps the meta', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const { connection, subs } = mockConnection();
      const card = await mount(TPL, connection);
      await flush();
      subs[0].cb({ result: 'SUNNY' });
      subs[0].cb({ error: "'x' is undefined", level: 'WARNING' });
      await card.updateComplete;
      expect(view(card).metaText()).toBe('SUNNY');
    });

    it('unsubscribes on disconnect', async () => {
      const { connection, subs } = mockConnection();
      const card = await mount(TPL, connection);
      await flush();
      card.remove();
      expect(subs[0].unsub).toHaveBeenCalledTimes(1);
    });

    it('a change from template A to B unsubscribes A and subscribes B', async () => {
      const { connection, subs } = mockConnection();
      const card = await mount('{{ "A" }}', connection);
      await flush();
      subs[0].cb({ result: 'A' });
      card.setConfig({ type: 'x-header', meta: '{{ "B" }}' });
      await card.updateComplete;
      await flush();
      expect(subs[0].unsub).toHaveBeenCalledTimes(1);
      expect(subs.map((s) => s.template)).toEqual(['{{ "A" }}', '{{ "B" }}']);
      subs[1].cb({ result: 'B' });
      await card.updateComplete;
      expect(view(card).metaText()).toBe('B');
    });

    it('ten hass updates leave one subscription and do not re-render', async () => {
      // The 1 s clock must not tick into the render count.
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
      const { connection, subs } = mockConnection();
      const card = await mount(TPL, connection);
      await flush();
      const render = vi.spyOn(card as unknown as { renderBody(): unknown }, 'renderBody');
      for (let i = 0; i < 10; i++) {
        card.hass = hc(connection, { 'sensor.z': String(i) });
        await card.updateComplete;
      }
      expect(subs.length).toBe(1);
      expect(subs[0].unsub).not.toHaveBeenCalled();
      expect(render).not.toHaveBeenCalled();
    });
  });
});
