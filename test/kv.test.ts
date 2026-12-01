import { html } from 'lit';
import { afterEach, describe, expect, it } from 'vitest';

import { KvCardLogic, type KvRow, kvRowModel } from '../src/cards/kv';
import { CLOCK_MS } from '../src/clock';
import type { HassEntity } from '../src/types';
import { collectActions, ent, hass, mountCard } from './helpers';

class T extends KvCardLogic {
  static override cardType = 'x-kv';
  protected renderBody() {
    return html``;
  }
  watched() {
    return this.watchedEntities();
  }
  tick() {
    return this.tickMs();
  }
  open(e: Event, row: KvRow) {
    this.openRow(e, row);
  }
  key(e: KeyboardEvent, row: KvRow) {
    this.onRowKey(e, row);
  }
}
customElements.define('x-kv', T);

const NOW = Date.parse('2026-11-29T12:00:00Z');
const st = (state: string, attrs: Record<string, unknown> = {}): HassEntity =>
  ent(state, attrs, 's.a');
const text = (row: KvRow, s: HassEntity | undefined, h?: ReturnType<typeof hass>) =>
  kvRowModel(row, s, NOW, h).text;

afterEach(() => {
  document.body.replaceChildren();
});

describe('kvRowModel', () => {
  it('formats ago, date, scale/decimals and plain states', () => {
    expect(
      kvRowModel({ entity: 's.a', label: 'L', format: 'ago' }, st('2026-11-29T11:55:00Z'), NOW),
    ).toMatchObject({
      text: '2026-11-29T11:55:00Z',
      kind: 'ago',
      ago: { value: 5, unit: 'm', justNow: false },
    });
    expect(
      kvRowModel({ entity: 's.a', label: 'L', scale: 0.001, decimals: 1 }, st('2500'), NOW),
    ).toMatchObject({ text: '2.5', kind: 'value', ago: null });
    expect(kvRowModel({ entity: 's.a', label: 'L' }, st('not_home'), NOW)).toMatchObject({
      text: 'not_home',
      kind: 'state',
    });
    expect(kvRowModel({ entity: 's.a', label: 'L', attribute: 'x' }, st('1'), NOW)).toEqual({
      text: null,
      kind: 'state',
      ago: null,
      unit: '',
      status: 'dead',
    });
    expect(kvRowModel({ entity: 's.a', label: 'L', bad: ['off'] }, st('off'), NOW).status).toBe(
      'bad',
    );
  });
  it('matches YAML 1.1 booleans in good/bad lists', () => {
    const row = { entity: 's.a', label: 'L', good: [true], bad: [false] } as unknown as KvRow;
    expect(kvRowModel(row, st('on'), NOW).status).toBe('good');
    expect(kvRowModel(row, st('off'), NOW).status).toBe('bad');
  });
  it('formats numbers with the locale and never throws on odd decimals', () => {
    const it_ = hass({}, { locale: { language: 'it', number_format: 'language' } });
    expect(text({ entity: 's.a', label: 'L', scale: 0.001, decimals: 1 }, st('2500'), it_)).toBe(
      '2,5',
    );
    expect(text({ entity: 's.a', label: 'L', decimals: -1 }, st('2.5'))).toBe('3');
    expect(text({ entity: 's.a', label: 'L', decimals: 200 }, st('2'))).toBe(
      '2.00000000000000000000',
    );
  });
  it('formats date rows with the date and time format of the profile', () => {
    const at = new Date(2026, 10, 30, 14, 5).toISOString();
    const row = { entity: 's.a', label: 'L', format: 'date' } as const;
    const prof = (locale: Record<string, unknown>) =>
      hass({}, { locale: { language: 'it', ...locale } });
    expect(text(row, st(at), prof({}))).toBe('30/11/2026 14:05');
    expect(text(row, st(at), prof({ language: 'en-US' }))).toBe('11/30/2026, 2:05 PM');
    expect(text(row, st(at), prof({ date_format: 'YMD', time_format: '12' }))).toBe(
      '2026/11/30 2:05 PM',
    );
    expect(text(row, st('garbage'), prof({}))).toBe('garbage');
  });
  it('formats numeric entity states with the number format of the profile', () => {
    const it_ = hass({}, { locale: { language: 'it' } });
    const none = hass({}, { locale: { language: 'it', number_format: 'none' } });
    const comma = hass({}, { locale: { language: 'it', number_format: 'comma_decimal' } });
    const row = { entity: 'sensor.a', label: 'L' };
    const num = (state: string) => ent(state, { unit_of_measurement: 'W' }, 'sensor.a');
    expect(text(row, num('21.5'), it_)).toBe('21,5');
    expect(text(row, num('1234'), it_)).toBe('1.234');
    expect(text(row, num('1234.5'), none)).toBe('1234.5');
    expect(text(row, num('1234.5'), comma)).toBe('1,234.5');
    expect(kvRowModel({ ...row, format: 'raw' }, num('21.5'), NOW, it_)).toMatchObject({
      text: '21.5',
      kind: 'value',
    });
    expect(text(row, num('not_home'), it_)).toBe('not_home');
    const cls = ent('7', { state_class: 'measurement' }, 'sensor.a');
    expect(text(row, cls, it_)).toBe('7');
    expect(text(row, ent('1234', {}, 'number.a'), it_)).toBe('1.234');
  });
  it('leaves text states that look like numbers alone', () => {
    const it_ = hass({}, { locale: { language: 'it' } });
    const row = { entity: 'sensor.a', label: 'L' };
    expect(text(row, ent('2026', {}, 'sensor.a'), it_)).toBe('2026');
    expect(text(row, ent('2025.11', {}, 'sensor.a'), it_)).toBe('2025.11');
    expect(text(row, ent('1.10', {}, 'sensor.a'), it_)).toBe('1.10');
    expect(text(row, ent('8080', {}, 'input_text.a'), it_)).toBe('8080');
  });
  it('formats number attributes, not numeric-looking strings', () => {
    const it_ = hass({}, { locale: { language: 'it' } });
    const row = { entity: 'sensor.a', label: 'L', attribute: 'x' };
    expect(text(row, ent('on', { x: 1234.5 }, 'sensor.a'), it_)).toBe('1.234,5');
    expect(text(row, ent('on', { x: '1234.5' }, 'sensor.a'), it_)).toBe('1234.5');
  });
  it('formats scale and decimals rows whatever the entity, and never twice', () => {
    const it_ = hass({}, { locale: { language: 'it' } });
    const plain = ent('1234.5', {}, 'sensor.a');
    expect(text({ entity: 'sensor.a', label: 'L', decimals: 1 }, plain, it_)).toBe('1.234,5');
    // Text that is already formatted passes through unchanged.
    const done = ent('1.234,5', { unit_of_measurement: 'W' }, 'sensor.a');
    expect(text({ entity: 'sensor.a', label: 'L' }, done, it_)).toBe('1.234,5');
  });
  it('handles epoch dates and missing attribute with ago', () => {
    expect(text({ entity: 's.a', label: 'L', format: 'date' }, st('1700000000'))).toMatch(
      /^11\/1\d\/2023, \d\d?:\d\d [AP]M$/,
    );
    expect(text({ entity: 's.a', label: 'L', format: 'date' }, st('1700000000.5'))).toBe(
      '1700000000.5',
    );
    expect(text({ entity: 's.a', label: 'L', format: 'ago', attribute: 'x' }, st('1'))).toBeNull();
  });
  it('keeps an unparseable or absent ago value apart from a parsed one', () => {
    const row = { entity: 's.a', label: 'L', format: 'ago' as const };
    expect(kvRowModel(row, st('never'), NOW)).toMatchObject({ text: 'never', ago: null });
    expect(kvRowModel(row, undefined, NOW)).toMatchObject({
      text: null,
      ago: null,
      status: 'dead',
    });
    expect(kvRowModel({ ...row, format: 'date' }, st('bogus'), NOW)).toMatchObject({
      text: 'bogus',
      kind: 'date',
    });
  });
  it('handles raw, good, missing entity, date and units', () => {
    expect(text({ entity: 's.a', label: 'L', format: 'raw' }, st('not_home'))).toBe('not_home');
    expect(kvRowModel({ entity: 's.a', label: 'L', good: ['on'] }, st('on'), NOW).status).toBe(
      'good',
    );
    expect(kvRowModel({ entity: 's.a', label: 'L' }, undefined, NOW)).toEqual({
      text: 'unavailable',
      kind: 'state',
      ago: null,
      unit: '',
      status: 'dead',
    });
    const w = st('1', { unit_of_measurement: 'W' });
    expect(kvRowModel({ entity: 's.a', label: 'L' }, w, NOW)).toMatchObject({
      unit: 'W',
      status: 'normal',
    });
    expect(kvRowModel({ entity: 's.a', label: 'L', unit: 'V' }, w, NOW).unit).toBe('V');
    expect(
      kvRowModel(
        { entity: 's.a', label: 'L', format: 'ago' },
        st('2026-11-29T11:55:00Z', { unit_of_measurement: 'W' }),
        NOW,
      ).unit,
    ).toBe('');
    expect(text({ entity: 's.a', label: 'L', format: 'date' }, st('garbage'))).toBe('garbage');
    expect(text({ entity: 's.a', label: 'L', format: 'date' }, st('0'))).toMatch(/^0$/);
  });
});

describe('KvCardLogic', () => {
  const cfg = {
    rows: [
      { entity: 's.a', label: 'A' },
      { entity: 's.b', label: 'B', format: 'ago' as const },
    ],
  };

  it('rows not a list throws', () => {
    const card = new T();
    expect(() => card.setConfig({ type: 'x-kv', rows: 'x' } as never)).toThrow(
      'rows must be a list',
    );
    expect(() => card.setConfig({ type: 'x-kv', rows: [{ entity: 'a' }] } as never)).toThrow(
      'each row needs entity and label',
    );
  });

  it('watches the row entities; ticks only with an ago row', async () => {
    const card = await mountCard<T>('x-kv', cfg, hass({}));
    expect(card.watched()).toEqual(['s.a', 's.b']);
    expect(card.tick()).toBe(CLOCK_MS);
    card.setConfig({ type: 'x-kv', rows: [{ entity: 's.a', label: 'A' }] });
    expect(card.tick()).toBeNull();
  });

  it('sizes, editor and stub', async () => {
    const card = await mountCard<T>('x-kv', cfg, hass({}));
    expect(card.getCardSize()).toBe(2);
    expect(card.getGridOptions()).toEqual({ columns: 12, rows: 'auto' });
    const form = T.getConfigForm();
    expect(form.schema.map((f) => f.name)).toEqual(['title', 'source']);
    expect(form.computeHelper!({ name: 'title' })).toContain('YAML');
    expect(T.getStubConfig(hass({ 'sensor.a': ent('1', {}, 'sensor.a') }))).toEqual({
      type: 'custom:x-kv',
      title: 'STATUS',
      rows: [{ entity: 'sensor.a', label: 'Value' }],
    });
    expect(T.getStubConfig(hass({})).rows).toEqual([]);
  });

  it('a row opens more-info for its entity, by click or Enter/Space', async () => {
    const card = await mountCard<T>('x-kv', cfg, hass({}));
    const events = collectActions(card);
    const el = document.createElement('div');
    card.shadowRoot!.appendChild(el);
    el.addEventListener('click', (e) => card.open(e, cfg.rows[1]));
    el.addEventListener('keydown', (e) => card.key(e, cfg.rows[0]));
    el.click();
    expect(events.map((e) => e.detail.config)).toEqual([
      { entity: 's.b', tap_action: { action: 'more-info' } },
    ]);
    const x = new KeyboardEvent('keydown', { key: 'x', bubbles: true, cancelable: true });
    el.dispatchEvent(x);
    expect(events.length).toBe(1);
    const space = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    el.dispatchEvent(space);
    expect(events.length).toBe(2);
    expect(events[1].detail.config.entity).toBe('s.a');
    expect(space.defaultPrevented).toBe(true);
  });
});
