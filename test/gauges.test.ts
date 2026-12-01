import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  type BoberGaugesConfig,
  gaugeFooterModel,
  gaugeLevel,
  gaugeModel,
  gaugePct,
  GaugesCardLogic,
} from '../src/cards/gauges';
import type { HomeAssistant } from '../src/types';
import { collectActions, ent, hass, mountCard } from './helpers';

class T extends GaugesCardLogic {
  static override cardType = 'x-gauges';
  protected renderBody() {
    return html``;
  }
}
customElements.define('x-gauges', T);

const mount = (config: Partial<BoberGaugesConfig>, h?: HomeAssistant) =>
  mountCard<T>('x-gauges', config, h);

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const item = (extra: Record<string, unknown> = {}) => ({
  entity: 'sensor.a',
  label: 'A',
  ...extra,
});

describe('gaugeLevel / gaugePct', () => {
  it('uses warn and bad as lower bounds', () => {
    const it_ = item({ warn: 70, bad: 90 });
    expect(gaugeLevel(85, it_)).toBe('warn');
    expect(gaugeLevel(90, it_)).toBe('bad');
    expect(gaugeLevel(50, it_)).toBe('ok');
  });
  it('inverts the comparison', () => {
    const it_ = item({ invert: true, warn: 30, bad: 10 });
    expect(gaugeLevel(15, it_)).toBe('warn');
    expect(gaugeLevel(10, it_)).toBe('bad');
    expect(gaugeLevel(50, it_)).toBe('ok');
  });
  it('ignores blank (null) thresholds', () => {
    const it_ = item({ warn: null, bad: null });
    expect(gaugeLevel(50, it_)).toBe('ok');
    expect(gaugeLevel(50, { ...it_, invert: true })).toBe('ok');
  });
  it('is off without a value', () => {
    expect(gaugeLevel(null, item({ warn: 1 }))).toBe('off');
  });
  it('clamps the percentage', () => {
    expect(gaugePct(150)).toBe(1);
    expect(gaugePct(-5)).toBe(0);
    expect(gaugePct(45, 90)).toBe(0.5);
    expect(gaugePct(null)).toBe(0);
  });
});

describe('gaugeModel', () => {
  it('rounds the value, keeps unit and label, and computes level and pct', () => {
    const h = hass({ 'sensor.a': ent('75', {}, 'sensor.a') });
    expect(gaugeModel(item({ warn: 70, bad: 90, unit: '°C', max: 150 }), h)).toEqual({
      level: 'warn',
      pct: 0.5,
      valueText: '75',
      unit: '°C',
      label: 'A',
    });
  });
  it('has no value, no unit and an empty label when unset or not numeric', () => {
    const h = hass({ 'sensor.a': ent('unavailable', {}, 'sensor.a') });
    expect(gaugeModel({ entity: 'sensor.a' }, h)).toEqual({
      level: 'off',
      pct: 0,
      valueText: null,
      unit: null,
      label: '',
    });
    expect(gaugeModel(item({ entity: 'sensor.zz' }), h).valueText).toBeNull();
    expect(gaugeModel(item(), undefined).valueText).toBeNull();
  });
  it('the value follows the profile', () => {
    const h = (locale: Record<string, unknown>) =>
      hass(
        { 'sensor.a': ent('1234.4', {}, 'sensor.a') },
        { locale: { language: 'it', ...locale } },
      );
    expect(gaugeModel(item(), h({})).valueText).toBe('1.234');
    expect(gaugeModel(item(), h({ language: 'en' })).valueText).toBe('1,234');
    expect(gaugeModel(item(), h({ number_format: 'none' })).valueText).toBe('1234');
  });
});

describe('gaugeFooterModel', () => {
  const h = hass({
    'sensor.r': ent('1536', {}, 'sensor.r'),
    'sensor.l1': ent('0.456', {}, 'sensor.l1'),
    'sensor.l2': ent('1.2', {}, 'sensor.l2'),
    'sensor.t': ent('hello', {}, 'sensor.t'),
    'sensor.inf': ent('Infinity', {}, 'sensor.inf'),
  });
  it('formats rates, decimals and text; null for nothing to show', () => {
    expect(
      gaugeFooterModel({ label: 'NET', entity: 'sensor.r', format: 'rate', cls: 'c' }, h),
    ).toEqual({ label: 'NET', values: ['1.5 KB/s'], unit: '', cls: 'c' });
    expect(
      gaugeFooterModel({ label: 'LOAD', entities: ['sensor.l1', 'sensor.l2'], decimals: 2 }, h),
    ).toEqual({ label: 'LOAD', values: ['0.46', '1.20'], unit: '', cls: null });
    expect(gaugeFooterModel({ entity: 'sensor.t', unit: '!' }, h)).toEqual({
      label: '',
      values: ['hello'],
      unit: '!',
      cls: null,
    });
    expect(gaugeFooterModel({ entity: 'sensor.none' }, h).values).toEqual([null]);
    expect(gaugeFooterModel({ entity: 'sensor.t', format: 'rate' }, h).values).toEqual([null]);
    expect(gaugeFooterModel({ entity: 'sensor.inf', format: 'rate' }, h).values).toEqual([null]);
    expect(gaugeFooterModel({ entity: 'sensor.t', decimals: 1 }, h).values).toEqual(['hello']);
    expect(gaugeFooterModel({ label: 'X' }, h).values).toEqual([]);
  });
});

describe('GaugesCardLogic', () => {
  it('watches item and footer entities only', async () => {
    const a = ent('10', {}, 'sensor.a');
    const f = ent('1', {}, 'sensor.f');
    const o = ent('1', {}, 'sensor.o');
    const h = hass({ 'sensor.a': a, 'sensor.f': f, 'sensor.o': o });
    const c = await mount(
      {
        items: [item()],
        footer: [
          { label: 'F', entity: 'sensor.f' },
          { label: 'G', entities: ['sensor.g'] },
        ],
      },
      h,
    );
    const watched = (c as unknown as { watchedEntities(): string[] }).watchedEntities();
    expect(watched).toEqual(['sensor.a', 'sensor.f', 'sensor.g']);
    const spy = vi.spyOn(c as unknown as { renderBody(): unknown }, 'renderBody');
    c.hass = hass({ ...h.states, 'sensor.o': ent('9', {}, 'sensor.o') });
    await c.updateComplete;
    expect(spy).toHaveBeenCalledTimes(0);
    c.hass = hass({ ...h.states, 'sensor.f': ent('2', {}, 'sensor.f') });
    await c.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
    const footer = (c as unknown as { footer(): { values: unknown[] }[] }).footer();
    expect(footer[0].values).toEqual(['2']);
  });

  it('gives one gauge per item and skips empty footer entries', async () => {
    const c = await mount(
      { items: [item(), item({ entity: 'sensor.b' })], footer: [null as never, { label: 'F' }] },
      hass({ 'sensor.a': ent('5', {}, 'sensor.a') }),
    );
    const view = c as unknown as {
      gauges(): { valueText: string | null }[];
      footer(): { label: string }[];
    };
    expect(view.gauges().map((g) => g.valueText)).toEqual(['5', null]);
    expect(view.footer().map((f) => f.label)).toEqual(['F']);
  });

  it('has an editor schema and a stub config', () => {
    const form = T.getConfigForm();
    expect(form.schema.map((f) => f.name)).toEqual(['title', 'source']);
    expect(form.computeHelper?.({ name: 'title' })).toMatch(/YAML/);
    expect(form.computeHelper?.({ name: 'source' })).toBeUndefined();
    const stub = T.getStubConfig(
      hass({ 'light.k': ent('on', {}, 'light.k'), 'sensor.t': ent('1', {}, 'sensor.t') }),
    );
    expect(stub).toMatchObject({
      type: 'custom:x-gauges',
      items: [{ entity: 'sensor.t' }],
    });
    const empty = T.getStubConfig(hass({}));
    expect(empty).toMatchObject({ items: [{ entity: 'sensor.example' }] });
  });

  it('rejects a missing items list and tolerates empty items', async () => {
    const card = new T();
    expect(() => card.setConfig({ type: 'x-gauges' } as never)).toThrow(/items/);
    expect(() => card.setConfig({ type: 'x-gauges', items: [null] } as never)).toThrow(/entity/);
    expect(() =>
      card.setConfig({ type: 'x-gauges', items: [item()], footer: 'x' } as never),
    ).toThrow(/footer/);
    const c = await mount({ items: [item()] });
    expect(collectActions(c)).toEqual([]);
  });

  it('exposes sizes', async () => {
    const c = await mount({ items: [] });
    expect(c.getCardSize()).toBe(3);
    expect(c.getGridOptions()).toEqual({ columns: 12, rows: 'auto' });
  });
});
