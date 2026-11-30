import { describe, expect, it } from 'vitest';

import { collectGroups, kindOf } from '../src/strategy/collect';
import type { HomeAssistant } from '../src/types';
import { ent, hass } from './helpers';

const st = (id: string, attrs: Record<string, unknown> = {}, state = 'on') => ({
  [id]: ent(state, { ...attrs }, id),
});

describe('kindOf', () => {
  it.each([
    ['light.a', 'control'],
    ['switch.a', 'control'],
    ['input_boolean.a', 'control'],
    ['fan.a', 'fan'],
    ['cover.a', 'cover'],
    ['vacuum.a', 'vacuum'],
    ['climate.a', 'climate'],
    ['select.a', 'select'],
    ['input_select.a', 'select'],
    ['number.a', 'number'],
    ['input_number.a', 'number'],
    ['camera.a', 'camera'],
    ['image.a', 'image'],
    ['binary_sensor.a', 'binary'],
    ['lock.a', undefined],
    ['media_player.a', undefined],
    ['automation.a', undefined],
    ['weird.a', undefined],
    ['constructor.a', undefined],
  ])('%s -> %s', (id, kind) => {
    expect(kindOf(id, ent('on', {}, id))).toBe(kind);
  });

  it('classifies sensors by attributes', () => {
    expect(kindOf('sensor.a', ent('1', { unit_of_measurement: 'W' }))).toBe('measure');
    expect(kindOf('sensor.a', ent('1', { state_class: 'measurement' }))).toBe('measure');
    expect(kindOf('sensor.a', ent('hello'))).toBe('text');
    expect(kindOf('sensor.a', undefined)).toBe('text');
  });

  it('ignores the state value', () => {
    expect(kindOf('sensor.a', ent('unavailable', { unit_of_measurement: 'W' }))).toBe('measure');
    expect(kindOf('sensor.a', ent('unknown', { state_class: 'total' }))).toBe('measure');
  });
});

describe('collectGroups', () => {
  const base = (): HomeAssistant =>
    hass(
      {
        ...st('light.kitchen_ceiling', { friendly_name: 'Ceiling' }),
        ...st('switch.kitchen_plug'),
        ...st('sensor.hall_temp', { unit_of_measurement: 'C' }),
        ...st('light.loose'),
      },
      {
        areas: {
          kitchen: { area_id: 'kitchen', name: 'Kitchen', icon: 'mdi:stove' },
          hall: { area_id: 'hall', name: 'Hall' },
          empty: { area_id: 'empty', name: 'Empty' },
        },
        devices: { dev1: { id: 'dev1', area_id: 'hall' } },
        entities: {
          'light.kitchen_ceiling': { entity_id: 'light.kitchen_ceiling', area_id: 'kitchen' },
          'switch.kitchen_plug': {
            entity_id: 'switch.kitchen_plug',
            device_id: 'dev1',
            area_id: 'kitchen',
          },
          'sensor.hall_temp': { entity_id: 'sensor.hall_temp', device_id: 'dev1' },
        },
      },
    );

  it('resolves entity area, then device area, then other', () => {
    const { areas, other } = collectGroups(base(), 'Other');
    expect(areas.map((a) => a.id)).toEqual(['hall', 'kitchen']);
    expect(areas[1]?.entities.map((e) => e.entity_id)).toEqual([
      'light.kitchen_ceiling',
      'switch.kitchen_plug',
    ]);
    expect(areas[0]?.entities.map((e) => e.entity_id)).toEqual(['sensor.hall_temp']);
    expect(areas[1]?.icon).toBe('mdi:stove');
    expect(areas[0]?.icon).toBeUndefined();
    expect(other.entities.map((e) => e.entity_id)).toEqual(['light.loose']);
    expect(other.id).toBe('other');
    expect(other.name).toBe('Other');
  });

  it('sorts by kind order then name, and names from friendly_name or object id', () => {
    const h = hass(
      {
        ...st('sensor.z', { unit_of_measurement: 'W', friendly_name: 'Zed' }),
        ...st('binary_sensor.b'),
        ...st('light.b'),
        ...st('light.a', { friendly_name: 'Alpha' }),
      },
      {},
    );
    const { other } = collectGroups(h, 'Other');
    expect(other.entities.map((e) => [e.name, e.kind])).toEqual([
      ['Alpha', 'control'],
      ['b', 'control'],
      ['Zed', 'measure'],
      ['b', 'binary'],
    ]);
  });

  it('skips hidden, config, diagnostic, stateless and unsupported entities', () => {
    const h = hass(
      {
        ...st('light.hidden'),
        ...st('sensor.cfg'),
        ...st('sensor.diag'),
        ...st('lock.door'),
        ...st('light.ok'),
      },
      {
        entities: {
          'light.hidden': { entity_id: 'light.hidden', hidden: true },
          'sensor.cfg': { entity_id: 'sensor.cfg', entity_category: 'config' },
          'sensor.diag': { entity_id: 'sensor.diag', entity_category: 'diagnostic' },
          'light.nostate': { entity_id: 'light.nostate' },
        },
      },
    );
    expect(collectGroups(h, 'Other').other.entities.map((e) => e.entity_id)).toEqual(['light.ok']);
  });

  it('drops empty areas and ignores entities in unknown areas into other', () => {
    const h = hass(st('light.a'), {
      areas: { x: { area_id: 'x', name: 'X' } },
      entities: { 'light.a': { entity_id: 'light.a', area_id: 'gone' } },
    });
    const { areas, other } = collectGroups(h, 'Other');
    expect(areas).toEqual([]);
    expect(other.entities).toHaveLength(1);
  });

  it('survives missing or empty registries', () => {
    for (const extra of [{}, { areas: {}, devices: {}, entities: {} }]) {
      const { areas, other } = collectGroups(hass(st('light.a'), extra), 'Other');
      expect(areas).toEqual([]);
      expect(other.entities.map((e) => e.entity_id)).toEqual(['light.a']);
    }
  });

  it('ignores malformed registry values', () => {
    const h = hass(st('light.a'), {
      areas: 'nope' as never,
      devices: [] as never,
      entities: { 'light.a': null as never },
    });
    expect(() => collectGroups(h, 'Other')).not.toThrow();
    const h2 = hass(st('light.a'), {
      areas: { k: null as never },
      entities: { 'light.a': { entity_id: 'light.a', area_id: 'k' } },
    });
    expect(collectGroups(h2, 'Other').other.entities).toHaveLength(1);
  });

  it('records a string device_class and ignores other values', () => {
    const h = hass({
      ...st('binary_sensor.a', { device_class: 'smoke' }),
      ...st('binary_sensor.b', { device_class: 5 }),
      ...st('binary_sensor.c'),
    });
    const byId = Object.fromEntries(
      collectGroups(h, 'Other').other.entities.map((x) => [x.entity_id, x.device_class]),
    );
    expect(byId).toEqual({
      'binary_sensor.a': 'smoke',
      'binary_sensor.b': undefined,
      'binary_sensor.c': undefined,
    });
    expect(
      collectGroups(h, 'Other').other.entities.find((x) => x.entity_id === 'binary_sensor.b'),
    ).not.toHaveProperty('device_class');
  });

  it('records the climate scale when both limits are numbers', () => {
    const h = hass({
      ...st('climate.a', { min_temp: 7, max_temp: 35 }),
      ...st('climate.b', { min_temp: '7', max_temp: 35 }),
      ...st('climate.c', { min_temp: 7 }),
      ...st('fan.d', { min_temp: 7, max_temp: 35 }),
    });
    const byId = Object.fromEntries(
      collectGroups(h, 'Other').other.entities.map((x) => [x.entity_id, x]),
    );
    expect(byId['climate.a']).toMatchObject({ min: 7, max: 35 });
    for (const id of ['climate.b', 'climate.c', 'fan.d']) {
      expect(byId[id]).not.toHaveProperty('min');
      expect(byId[id]).not.toHaveProperty('max');
    }
  });

  it('marks only the unassigned group as other', () => {
    const { areas, other } = collectGroups(
      hass({ ...st('fan.a') }, { areas: { other: { area_id: 'other', name: 'Other' } } }),
      'Other',
    );
    expect(other.other).toBe(true);
    expect(areas).toEqual([]);
  });
});
