import { describe, expect, it } from 'vitest';

import { firstEntityOf, firstEntityWithAttribute } from '../src/editor';
import { ent, hass } from './helpers';

const full = hass({
  'camera.a': ent('idle', {}, 'camera.a'),
  'sensor.t': ent('21', {}, 'sensor.t'),
  'light.k': ent('on', {}, 'light.k'),
});

describe('firstEntityOf', () => {
  it('returns the first entity of the domains, else undefined', () => {
    expect(firstEntityOf(full, ['light', 'sensor'])).toBe('sensor.t');
    expect(firstEntityOf(full, ['fan'])).toBeUndefined();
    expect(firstEntityOf(undefined, ['fan'])).toBeUndefined();
  });
});

describe('firstEntityWithAttribute', () => {
  const states = hass({
    'sensor.plain': ent('1', {}, 'sensor.plain'),
    'sensor.nul': ent('1', { containers: null }, 'sensor.nul'),
    'light.l': ent('on', { containers: [] }, 'light.l'),
    'sensor.docker': ent('1', { containers: [] }, 'sensor.docker'),
  });
  it('returns the first entity of the domain that has the attribute', () => {
    expect(firstEntityWithAttribute(states, 'sensor', 'containers')).toBe('sensor.docker');
    expect(firstEntityWithAttribute(states, 'light', 'containers')).toBe('light.l');
  });
  it('is undefined without a match or without hass', () => {
    expect(firstEntityWithAttribute(states, 'sensor', 'events')).toBeUndefined();
    expect(firstEntityWithAttribute(states, 'fan', 'containers')).toBeUndefined();
    expect(firstEntityWithAttribute(undefined, 'sensor', 'containers')).toBeUndefined();
  });
});
