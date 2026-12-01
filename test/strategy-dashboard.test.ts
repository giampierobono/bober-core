import { describe, expect, it, vi } from 'vitest';

import { defineDashboardStrategy } from '../src/strategy/dashboard';
import type { StrategyCopy } from '../src/strategy/view';
import type { HassEntity, HomeAssistant } from '../src/types';
import { ent, hass } from './helpers';

const TAG = 'll-strategy-dashboard-x-set';

interface StrategyClass {
  generate(
    config: { type: string; prompt?: unknown },
    hass: HomeAssistant,
  ): Promise<{
    title: string;
    views: { title: string; path: string; sections: { cards: unknown[] }[] }[];
  }>;
}

function load(): StrategyClass {
  defineDashboardStrategy(SET);
  return customElements.get(TAG) as unknown as StrategyClass;
}

const COPY: StrategyCopy = {
  prompt: 'set>',
  homeTitle: 'Home',
  otherName: 'Other',
  homeCommand: 'home',
  groupCommand: (id) => `area ${id}`,
  sections: {
    controls: 'CONTROLS',
    climate: 'CLIMATE',
    fansVacuums: 'FANS / VACUUMS',
    covers: 'COVERS',
    sensors: 'SENSORS',
    cameras: 'CAMERAS',
  },
  climateTitle: (name) => `${name} climate`,
  entityCount: (n) => `${n} ${n === 1 ? 'entity' : 'entities'}`,
  areaSummary: (active, count) => `${active} on · ${count}`,
  noDevices: {
    title: 'No devices',
    body: 'Add devices or areas, then reload.',
  },
};

const SET = {
  type: 'x-set',
  cardPrefix: 'x-set',
  docsUrl: 'https://example.invalid/x-set',
  name: 'X Set',
  description: 'A dashboard generated from areas and devices',
  copy: COPY,
};

const CONFIG = { type: 'custom:x-set' };

const promptOf = (view: { sections: { cards: unknown[] }[] }): unknown =>
  (view.sections[0]?.cards[0] as { prompt?: unknown }).prompt;

describe('x-set dashboard strategy', () => {
  it('defines the strategy element', () => {
    const cls = load();
    expect(cls).toBeDefined();
    expect(typeof cls.generate).toBe('function');
  });

  it('registers one customStrategies entry, even when imported twice', () => {
    load();
    vi.resetModules();
    load();
    defineDashboardStrategy(SET);
    const entries = (window.customStrategies ?? []).filter((s) => s.type === 'x-set');
    expect(entries).toEqual([
      {
        type: 'x-set',
        strategyType: 'dashboard',
        name: 'X Set',
        description: 'A dashboard generated from areas and devices',
        documentationURL: 'https://example.invalid/x-set#strategy',
      },
    ]);
  });

  it('returns home, the areas, then other', async () => {
    const cls = load();
    const h = hass(
      {
        'light.a': ent('on', {}, 'light.a'),
        'light.b': ent('on', {}, 'light.b'),
        'light.loose': ent('on', {}, 'light.loose'),
      },
      {
        areas: {
          zeta: { area_id: 'zeta', name: 'Zeta' },
          alpha: { area_id: 'alpha', name: 'Alpha' },
        },
        entities: {
          'light.a': { entity_id: 'light.a', area_id: 'zeta' },
          'light.b': { entity_id: 'light.b', area_id: 'alpha' },
        },
      },
    );
    const out = await cls.generate(CONFIG, h);
    expect(out.title).toBe('X Set');
    expect(out.views.map((v) => v.path)).toEqual(['home', 'area-alpha', 'area-zeta', 'other']);
    expect(promptOf(out.views[0])).toBe('set>');
  });

  it('leaves out other when every entity has an area', async () => {
    const cls = load();
    const h = hass(
      { 'light.a': ent('on', {}, 'light.a') },
      {
        areas: { alpha: { area_id: 'alpha', name: 'Alpha' } },
        entities: { 'light.a': { entity_id: 'light.a', area_id: 'alpha' } },
      },
    );
    const out = await cls.generate(CONFIG, h);
    expect(out.views.map((v) => v.path)).toEqual(['home', 'area-alpha']);
  });

  it('passes the temperature unit of the instance to climate cards', async () => {
    const cls = load();
    const states = { 'climate.h': ent('heat', { min_temp: 5, max_temp: 30 }, 'climate.h') };
    const withUnit = hass(states, {
      config: { unit_system: { temperature: '°F' } },
    });
    const out = await cls.generate(CONFIG, withUnit);
    const climate = (o: typeof out) => JSON.stringify(o.views[1]?.sections);
    expect(climate(out)).toContain('"unit":"°F"');
    expect(climate(out)).toContain('"min":5,"max":30');
    expect(climate(await cls.generate(CONFIG, hass(states)))).not.toContain('"unit"');
    const junk = hass(states, { config: { unit_system: { temperature: 5 } } });
    expect(climate(await cls.generate(CONFIG, junk))).not.toContain('"unit"');
  });

  it('uses a string prompt and falls back to the default otherwise', async () => {
    const cls = load();
    const h = hass({});
    const custom = await cls.generate({ ...CONFIG, prompt: 'me@box:~$' }, h);
    expect(promptOf(custom.views[0])).toBe('me@box:~$');
    for (const prompt of [42, null, { a: 1 }, '']) {
      const out = await cls.generate({ ...CONFIG, prompt }, h);
      expect(promptOf(out.views[0])).toBe('set>');
    }
  });

  it('builds a home view from states alone (no registries)', async () => {
    const cls = load();
    const h = { states: { 'light.a': ent('on', {}, 'light.a') } } as unknown as HomeAssistant;
    const out = await cls.generate(CONFIG, h);
    expect(out.views.map((v) => v.path)).toEqual(['home', 'other']);
    const empty = await cls.generate(CONFIG, { states: {} } as unknown as HomeAssistant);
    expect(empty.views.map((v) => v.path)).toEqual(['home']);
  });

  it('gives 2000 entities in 50 areas 52 views in under 100 ms', async () => {
    const cls = load();
    const domains = ['light', 'switch', 'sensor', 'binary_sensor', 'cover', 'fan', 'number'];
    const states: Record<string, HassEntity> = {};
    const entities: Record<string, { entity_id: string; area_id?: string }> = {};
    const areas: Record<string, { area_id: string; name: string }> = {};
    for (let a = 0; a < 50; a++) areas[`area_${a}`] = { area_id: `area_${a}`, name: `Area ${a}` };
    for (let i = 0; i < 2000; i++) {
      const id = `${domains[i % domains.length]}.e${i}`;
      states[id] = ent('on', { unit_of_measurement: 'W', friendly_name: `Entity ${i}` }, id);
      // Every 40th entity has no area, so the other view exists too.
      entities[id] =
        i % 40 === 0 ? { entity_id: id } : { entity_id: id, area_id: `area_${i % 50}` };
    }
    const h = hass(states, { areas, entities });
    let best = Infinity;
    let out: Awaited<ReturnType<StrategyClass['generate']>> | undefined;
    for (let run = 0; run < 3; run++) {
      const t0 = performance.now();
      out = await cls.generate(CONFIG, h);
      best = Math.min(best, performance.now() - t0);
    }
    expect(out!.views).toHaveLength(52);
    expect(new Set(out!.views.map((v) => v.path)).size).toBe(52);
    expect(best).toBeLessThan(100);
  });

  it('defines the strategy element and picker entry for the given type', async () => {
    defineDashboardStrategy({
      type: 'x-test',
      cardPrefix: 'xt',
      docsUrl: 'https://example.com/docs',
      name: 'X Test',
      description: 'A test dashboard',
      copy: { ...COPY, prompt: 'x>', homeTitle: 'Start' },
    });
    const cls = customElements.get('ll-strategy-dashboard-x-test') as unknown as StrategyClass;
    expect(typeof cls.generate).toBe('function');
    const entries = (window.customStrategies ?? []).filter((s) => s.type === 'x-test');
    expect(entries).toEqual([
      {
        type: 'x-test',
        strategyType: 'dashboard',
        name: 'X Test',
        description: 'A test dashboard',
        documentationURL: 'https://example.com/docs#strategy',
      },
    ]);
    const out = await cls.generate({ type: 'custom:x-test' }, hass({ 'light.a': ent('on') }));
    expect(out.title).toBe('X Test');
    expect(JSON.stringify(out.views)).toContain('custom:xt-header');
    expect(JSON.stringify(out.views)).not.toContain('x-set');
    expect(out.views[0]?.title).toBe('Start');
    expect(promptOf(out.views[0])).toBe('x>');
  });

  it('header cards carry the headerExtras of the set, and nothing more without them', async () => {
    const headers = (out: Awaited<ReturnType<StrategyClass['generate']>>) =>
      out.views.map((v) => v.sections[0]?.cards[0]);
    const h = hass(
      { 'light.a': ent('on', {}, 'light.a'), 'light.b': ent('on', {}, 'light.b') },
      {
        areas: { alpha: { area_id: 'alpha', name: 'Alpha' } },
        entities: { 'light.a': { entity_id: 'light.a', area_id: 'alpha' } },
      },
    );
    defineDashboardStrategy({ ...SET, type: 'x-extras', headerExtras: { sweep: true } });
    const withExtras = customElements.get(
      'll-strategy-dashboard-x-extras',
    ) as unknown as StrategyClass;
    const a = headers(await withExtras.generate({ type: 'custom:x-extras' }, h));
    expect(a.map((c) => JSON.stringify(c))).toEqual([
      '{"type":"custom:x-set-header","prompt":"set>","command":"home","sweep":true}',
      '{"type":"custom:x-set-header","prompt":"set>","command":"area alpha","sweep":true}',
      '{"type":"custom:x-set-header","prompt":"set>","command":"area other","sweep":true}',
    ]);
    const b = headers(await load().generate(CONFIG, h));
    expect(b.map((c) => JSON.stringify(c))).toEqual([
      '{"type":"custom:x-set-header","prompt":"set>","command":"home"}',
      '{"type":"custom:x-set-header","prompt":"set>","command":"area alpha"}',
      '{"type":"custom:x-set-header","prompt":"set>","command":"area other"}',
    ]);
  });
});
