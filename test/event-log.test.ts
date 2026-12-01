import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { eventLineModels, EventLogCardLogic, lastEventMinutes } from '../src/cards/event-log';
import { ent, hass, mountCard } from './helpers';

class T extends EventLogCardLogic {
  static override cardType = 'x-event-log';
  protected renderBody() {
    return html``;
  }
  log(now: number) {
    return this.logModel(now);
  }
}
customElements.define('x-event-log', T);

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

const E = 'sensor.event_log';
const states = (events: unknown) => hass({ [E]: ent('ok', { events }, E) });
const mount = (cfg: Record<string, unknown> = {}, h = states([])) =>
  mountCard<T>('x-event-log', { entity: E, ...cfg }, h);

/** Local-time ISO-less string the Date constructor parses as local time. */
const at = (y: number, mo: number, d: number, h = 0, mi = 0, s = 0) =>
  new Date(y, mo, d, h, mi, s).toISOString();

describe('eventLineModels', () => {
  const t = at(2026, 11, 5, 7, 3, 9);

  it('gives the time, the raw label, from and to, and the status', () => {
    expect(
      eventLineModels([{ t, id: 'a.b', name: 'Front  door', from: 'off', to: 'on' }], [], 25),
    ).toEqual([
      {
        at: new Date(t),
        newDay: true,
        label: 'Front  door',
        from: 'off',
        to: 'on',
        status: 'good',
      },
    ]);
  });

  it.each([
    ['on', 'good'],
    ['none', 'good'],
    ['home', 'good'],
    ['running', 'good'],
    ['ok', 'good'],
    ['OK', 'good'],
    ['off', 'bad'],
    ['OFF', 'bad'],
    ['unavailable', 'other'],
    ['5', 'other'],
    [5, 'other'],
    [undefined, 'other'],
  ])('status of %s is %s', (to, status) => {
    expect(eventLineModels([{ t, id: 'light.a', to }], [], 25)[0].status).toBe(status);
  });

  it('labels with name or id, null without either, and leaves missing from/to null', () => {
    const ev = [
      { t, id: 'a.b', name: 'Door', to: 'on' },
      { t, id: 'a.c', name: '', to: 'on' },
      { t, id: 7, to: 'on' },
      { t, name: { x: 1 }, to: 'on' },
      { t, to: 'on' },
    ];
    expect(eventLineModels(ev, [], 25).map((l) => l.label)).toEqual([
      'Door',
      'a.c',
      '7',
      null,
      null,
    ]);
    const [l] = eventLineModels([{ t, id: 'a.b', from: '', to: { x: 1 } }], [], 25);
    expect([l.from, l.to]).toEqual([null, null]);
  });

  it('formats numeric from and to with the profile, text untouched', () => {
    const it_ = hass({}, { locale: { language: 'it' } });
    const [l] = eventLineModels([{ t, id: 'x.a', from: 1234.5, to: 3.4 }], [], 25, it_);
    expect([l.from, l.to]).toEqual(['1.234,5', '3,4']);
    const [m] = eventLineModels([{ t, id: 'x.a', from: '1234.5', to: NaN }], [], 25, it_);
    expect([m.from, m.to]).toEqual(['1234.5', 'NaN']);
  });

  it('off is quiet for a quiet prefix, bad otherwise', () => {
    const ev = [
      { t, id: 'binary_sensor.vpn_phone', to: 'off' },
      { t, id: 'binary_sensor.door', to: 'off' },
    ];
    expect(eventLineModels(ev, ['binary_sensor.vpn_'], 25).map((l) => l.status)).toEqual([
      'quiet',
      'bad',
    ]);
  });

  it('starts a new day only when the day changes', () => {
    const ev = [
      { t: at(2026, 11, 5, 9), id: 'a.b', to: 'on' },
      { t: at(2026, 11, 5, 8), id: 'a.b', to: 'on' },
      { t: at(2026, 11, 4, 23), id: 'a.b', to: 'on' },
    ];
    expect(eventLineModels(ev, [], 25).map((l) => l.newDay)).toEqual([true, false, true]);
  });

  it('does not start a new day across an invalid line between same-day lines', () => {
    const ev = [
      { t: at(2026, 11, 5, 9), id: 'a.b', to: 'on' },
      { t: 'garbage', id: 'a.b', to: 'on' },
      { t: at(2026, 11, 5, 8), id: 'a.b', to: 'on' },
    ];
    expect(eventLineModels(ev, [], 25).map((l) => l.newDay)).toEqual([true, false]);
  });

  it('limits to rows lines, cut before invalid lines are dropped', () => {
    const ev = Array.from({ length: 5 }, (_, i) => ({
      t: at(2026, 11, 5, 9, i),
      id: 'a.b',
      to: 'on',
    }));
    expect(eventLineModels(ev, [], 2)).toHaveLength(2);
    expect(eventLineModels([{ t: 'x' }, ...ev], [], 2)).toHaveLength(1);
  });

  it('drops only the line with an invalid or missing t', () => {
    const ev = [
      { t: 'yesterday', id: 'a.b', to: 'on' },
      { id: 'a.b', to: 'on' },
      { t: 12345, id: 'a.b', to: 'on' },
      { t, id: 'a.keep', to: 'on' },
    ];
    expect(eventLineModels(ev, [], 25).map((l) => l.label)).toEqual(['a.keep']);
  });

  it.each([
    ['a string', 'oops'],
    ['an object', { 0: { t } }],
    ['null', null],
    ['a number', 3],
    ['undefined', undefined],
  ])('events as %s gives no lines', (_n, v) => {
    expect(eventLineModels(v, [], 25)).toEqual([]);
  });

  it('skips null, numeric, string and array items', () => {
    expect(eventLineModels([null, 4, 'x', [], { t, id: 'a.b', to: 'on' }], [], 25)).toHaveLength(1);
  });
});

describe('lastEventMinutes', () => {
  const now = new Date(2026, 11, 5, 12, 0, 0).getTime();
  const ago = (min: number) => [{ t: new Date(now - min * 60000).toISOString() }];

  it('is null without a valid event', () => {
    expect(lastEventMinutes([], now)).toBeNull();
    expect(lastEventMinutes('x', now)).toBeNull();
    expect(lastEventMinutes([{ t: 'bad' }], now)).toBeNull();
  });
  it('counts whole minutes from the newest valid event', () => {
    expect(lastEventMinutes(ago(5), now)).toBe(5);
    expect(lastEventMinutes([{ t: 'bad' }, ...ago(120), ...ago(10)], now)).toBe(120);
    expect(lastEventMinutes([{ t: new Date(now - 89_000).toISOString() }], now)).toBe(1);
  });
  it('never goes negative for a future event', () => {
    expect(lastEventMinutes(ago(-10), now)).toBe(0);
  });
});

describe('logModel', () => {
  const many = Array.from({ length: 30 }, (_, i) => ({
    t: at(2026, 11, 5, 10, 59 - i),
    id: 'binary_sensor.vpn_x',
    to: 'off',
  }));
  const now = new Date(2026, 11, 5, 11, 4).getTime();

  it('reads the events attribute with rows (default 25) and quiet', async () => {
    const c = await mount({ rows: 3, quiet: ['binary_sensor.vpn_'] }, states(many));
    const log = c.log(now);
    expect(log.lines).toHaveLength(3);
    expect(log.lines.map((l) => l.status)).toEqual(['quiet', 'quiet', 'quiet']);
    expect(log.lastMinutes).toBe(5);
    for (const rows of [null, 0, -1, undefined]) {
      const d = await mount({ rows }, states(many));
      expect(d.log(now).lines).toHaveLength(25);
      expect(d.log(now).lines[0].status).toBe('bad');
    }
  });

  it('is empty for a missing entity', async () => {
    const c = await mount({}, hass({}));
    expect(c.log(now)).toEqual({ lines: [], lastMinutes: null });
  });

  it('ticks every minute, with a fixed size', async () => {
    const c = await mount();
    expect((c as unknown as { tickMs(): number }).tickMs()).toBe(60_000);
    expect(c.getCardSize()).toBe(4);
    expect(c.getGridOptions()).toEqual({ columns: 12, rows: 'auto' });
  });
});

describe('config and watching', () => {
  const make = () =>
    document.createElement('x-event-log') as unknown as {
      setConfig(c: unknown): void;
    };
  it('requires entity with a readable error', () => {
    expect(() => {
      make().setConfig({ type: 'x-event-log' });
    }).toThrow('entity');
  });
  it.each([
    ['a string', 'x.'],
    ['an object', { a: 1 }],
    ['numbers', [1]],
    ['a number', 3],
  ])('rejects quiet as %s', (_n, v) => {
    expect(() => {
      make().setConfig({ type: 'x-event-log', entity: E, quiet: v });
    }).toThrow('quiet');
  });
  it('accepts quiet null or unset', () => {
    expect(() => {
      make().setConfig({ type: 'x-event-log', entity: E, quiet: null });
    }).not.toThrow();
  });

  it('watchedEntities returns [entity]', async () => {
    const card = await mount();
    expect((card as unknown as { watchedEntities(): string[] }).watchedEntities()).toEqual([E]);
  });

  it('re-renders only for its entity', async () => {
    const e = ent('ok', { events: [] }, E);
    const card = await mount({}, hass({ [E]: e }));
    const spy = vi.spyOn(card as unknown as { renderBody(): unknown }, 'renderBody');
    card.hass = hass({ [E]: e, 'sensor.other': ent('1', {}, 'sensor.other') });
    await card.updateComplete;
    expect(spy).not.toHaveBeenCalled();
    card.hass = hass({
      [E]: ent('ok', { events: [{ t: at(2026, 11, 5), id: 'a.b', to: 'on' }] }, E),
    });
    await card.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe('editor', () => {
  it('schema and stub', () => {
    const f = T.getConfigForm();
    expect(f.schema.map((s) => s.name)).toEqual(['title', 'entity', 'rows']);
    expect(f.schema[1].selector).toEqual({ entity: {} });
    expect(f.schema[2].selector).toHaveProperty('number');
    expect(f.computeHelper?.({ name: 'entity' })).toMatch(/events.*quiet.*YAML/s);
    expect(T.getStubConfig(hass({}))).toEqual({
      type: 'custom:x-event-log',
      entity: 'sensor.event_log',
    });
    const plain = hass({ 'sensor.t': ent('1', {}, 'sensor.t') });
    expect(T.getStubConfig(plain).entity).toBe('sensor.event_log');
    const withAttr = hass({
      'sensor.t': ent('1', {}, 'sensor.t'),
      'sensor.u': ent('1', { events: [] }, 'sensor.u'),
    });
    expect(T.getStubConfig(withAttr).entity).toBe('sensor.u');
  });
});
