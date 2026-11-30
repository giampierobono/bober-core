import { afterEach, describe, expect, it, vi } from 'vitest';

import { callService } from '../src/services';
import { hass } from './helpers';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('callService', () => {
  it('calls hass.callService once with domain, service and data', () => {
    const h = hass({});
    const spy = vi.spyOn(h, 'callService');
    callService(h, 'fan', 'turn_on', { entity_id: 'fan.x' });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith('fan', 'turn_on', { entity_id: 'fan.x' });
  });

  it('does nothing without hass', () => {
    expect(() => {
      callService(undefined, 'fan', 'turn_on', { entity_id: 'fan.x' });
    }).not.toThrow();
  });

  it('logs a rejected call with console.warn and never throws', async () => {
    const error = new Error('boom');
    const h = hass({}, { callService: () => Promise.reject(error) });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(() => {
      callService(h, 'fan', 'turn_on', { entity_id: 'fan.x' });
    }).not.toThrow();
    await vi.waitFor(() => {
      expect(warn).toHaveBeenCalledTimes(1);
    });
    expect(warn.mock.calls[0]).toContain(error);
  });

  it('logs a synchronous throw and never throws', () => {
    const error = new Error('sync');
    const h = hass(
      {},
      {
        callService: () => {
          throw error;
        },
      },
    );
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(() => {
      callService(h, 'fan', 'turn_on', { entity_id: 'fan.x' });
    }).not.toThrow();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]).toContain(error);
  });

  it('accepts a callService that returns a non-promise', async () => {
    const h = hass({}, { callService: () => undefined as unknown as Promise<unknown> });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(() => {
      callService(h, 'fan', 'turn_on', { entity_id: 'fan.x' });
    }).not.toThrow();
    await Promise.resolve();
    expect(warn).not.toHaveBeenCalled();
  });
});
