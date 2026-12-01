import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MatrixCardLogic, matrixCell } from '../src/cards/matrix';
import { ent, hass, mountCard } from './helpers';

class T extends MatrixCardLogic {
  static override cardType = 'x-matrix';
  protected renderBody() {
    return html``;
  }
  cols() {
    return this.columnCount();
  }
}
customElements.define('x-matrix', T);

afterEach(() => {
  document.body.replaceChildren();
});

const cfg = {
  title: 'ACT',
  source: 'src',
  columns: ['TODAY', 'WEEK'],
  rows: [
    { label: 'A', entities: ['s.a', 's.b'], scale: 0.001, decimals: 2, unit: 'k', cls: 'g' },
    { label: 'B', entities: ['s.c', null] },
  ],
};
const h = () =>
  hass({
    's.a': ent('1234.5', {}, 's.a'),
    's.b': ent('unavailable', {}, 's.b'),
    's.c': ent('7', {}, 's.c'),
  });

describe('matrixCell', () => {
  it('scales, formats with locale, falls back on null scale/decimals', () => {
    const it_ = hass(
      { 's.a': ent('1234.5', {}, 's.a') },
      { locale: { language: 'it', number_format: 'language' } },
    );
    expect(matrixCell({ label: 'x', entities: [], scale: 0.001, decimals: 2 }, 's.a', it_)).toBe(
      '1,23',
    );
    expect(matrixCell({ label: 'x', entities: [], scale: null, decimals: null }, 's.a', h())).toBe(
      '1,235',
    );
  });
  it('is null for non numeric, missing, null and empty ids', () => {
    const row = { label: 'x', entities: [] };
    expect(matrixCell(row, 's.b', h())).toBeNull();
    expect(matrixCell(row, 's.zz', h())).toBeNull();
    expect(matrixCell(row, null, h())).toBeNull();
    expect(matrixCell(row, '', h())).toBeNull();
    expect(matrixCell(row, 's.a', undefined)).toBeNull();
  });
});

describe('MatrixCardLogic', () => {
  it('watchedEntities covers every cell, skipping empty ids', async () => {
    const card = await mountCard<T>('x-matrix', cfg, h());
    expect((card as unknown as { watchedEntities(): string[] }).watchedEntities()).toEqual([
      's.a',
      's.b',
      's.c',
    ]);
  });

  it('re-renders on a cell entity change, not on an unrelated one', async () => {
    const base = h();
    const card = await mountCard<T>('x-matrix', cfg, base);
    const spy = vi.spyOn(card as never, 'renderBody');
    card.hass = { ...base, states: { ...base.states, 'x.y': ent('1', {}, 'x.y') } };
    await card.updateComplete;
    expect(spy).not.toHaveBeenCalled();
    card.hass = { ...base, states: { ...base.states, 's.a': ent('2000', {}, 's.a') } };
    await card.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('validates lists', () => {
    const c = new T();
    expect(() => c.setConfig({ type: 'x', columns: 'a', rows: [] } as never)).toThrow(
      'columns must be a list',
    );
    expect(() => c.setConfig({ type: 'x', columns: [], rows: 'a' } as never)).toThrow(
      'rows must be a list',
    );
    expect(() =>
      c.setConfig({ type: 'x', columns: [], rows: [{ label: 'a', entities: 's.a' }] } as never),
    ).toThrow('entities list');
    expect(() => c.setConfig({ type: 'x', columns: [], rows: [null] } as never)).toThrow(
      'entities list',
    );
  });

  it('sizes and the column count (min 1)', async () => {
    const card = await mountCard<T>('x-matrix', cfg, h());
    expect(card.getCardSize()).toBe(3);
    expect(card.getGridOptions()).toEqual({ columns: 12, rows: 'auto' });
    expect(card.cols()).toBe(2);
    card.setConfig({ type: 'x-matrix', columns: [], rows: [] });
    expect(card.cols()).toBe(1);
    expect(card.getCardSize()).toBe(2);
  });

  it('editor schema and stub', () => {
    const f = T.getConfigForm();
    expect(f.schema.map((s: { name: string }) => s.name)).toEqual(['title', 'source']);
    expect(f.computeHelper!({ name: 'title' })).toContain('YAML');
    expect(T.getStubConfig()).toEqual({
      type: 'custom:x-matrix',
      title: 'STATS',
      columns: ['TODAY', 'WEEK'],
      rows: [],
    });
  });
});
