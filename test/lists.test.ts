import { describe, expect, it } from 'vitest';

import { attributeOf, isItem, namedItems } from '../src/lists';
import { ent, hass } from './helpers';

describe('isItem', () => {
  it('accepts plain objects only', () => {
    expect(isItem({})).toBe(true);
    expect(isItem({ a: 1 })).toBe(true);
    expect(isItem(null)).toBe(false);
    expect(isItem(undefined)).toBe(false);
    expect(isItem([])).toBe(false);
    expect(isItem('x')).toBe(false);
    expect(isItem(3)).toBe(false);
  });
});

describe('namedItems', () => {
  it('keeps objects with a non-empty string name', () => {
    const a = { name: 'a' };
    const b = { name: 'b', x: 1 };
    expect(namedItems([a, b])).toEqual([a, b]);
  });

  it('drops null, arrays, numbers, empty and non-string names', () => {
    expect(
      namedItems([null, [], 5, 'x', {}, { name: '' }, { name: 3 }, { name: null }, { name: 'ok' }]),
    ).toEqual([{ name: 'ok' }]);
  });

  it('is empty for anything that is not an array', () => {
    expect(namedItems(undefined)).toEqual([]);
    expect(namedItems(null)).toEqual([]);
    expect(namedItems('abc')).toEqual([]);
    expect(namedItems({ 0: { name: 'a' }, length: 1 })).toEqual([]);
  });
});

describe('attributeOf', () => {
  const h = hass({ 'sensor.a': ent('1', { list: [1], none: null }, 'sensor.a') });

  it('reads an attribute of an entity', () => {
    expect(attributeOf(h, 'sensor.a', 'list')).toEqual([1]);
    expect(attributeOf(h, 'sensor.a', 'none')).toBeNull();
  });

  it('is undefined for a missing attribute, entity, id or hass', () => {
    expect(attributeOf(h, 'sensor.a', 'nope')).toBeUndefined();
    expect(attributeOf(h, 'sensor.zz', 'list')).toBeUndefined();
    expect(attributeOf(h, undefined, 'list')).toBeUndefined();
    expect(attributeOf(h, '', 'list')).toBeUndefined();
    expect(attributeOf(undefined, 'sensor.a', 'list')).toBeUndefined();
  });

  it('is undefined when the attributes are null or an array', () => {
    const odd = hass({
      'sensor.n': { entity_id: 'sensor.n', state: '1', attributes: null },
      'sensor.r': { entity_id: 'sensor.r', state: '1', attributes: [] },
    } as never);
    expect(attributeOf(odd, 'sensor.n', 'list')).toBeUndefined();
    expect(attributeOf(odd, 'sensor.r', 'length')).toBeUndefined();
  });
});
