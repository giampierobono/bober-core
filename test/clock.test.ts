import { html, type TemplateResult } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BoberBaseCard } from '../src/base-card';
import { CLOCK_MS, subscribeClock } from '../src/clock';
import { ent, hass, mountCard } from './helpers';

interface TickConfig {
  type: string;
  tick?: boolean;
}

class TickCard extends BoberBaseCard<TickConfig> {
  renders = 0;
  protected override tickMs(): number | null {
    return this.config.tick ? CLOCK_MS : null;
  }
  renderBody(): TemplateResult {
    this.renders++;
    return html`<span>${this.renders}</span>`;
  }
}
customElements.define('bober-tick-test-card', TickCard);

const mount = (tick: boolean) => mountCard<TickCard>('bober-tick-test-card', { tick }, hass({}));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('subscribeClock', () => {
  it('shares one interval between subscribers and stops it with the last one', () => {
    const a = vi.fn();
    const b = vi.fn();
    const offA = subscribeClock(a);
    const offB = subscribeClock(b);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(CLOCK_MS);
    expect([a.mock.calls.length, b.mock.calls.length]).toEqual([1, 1]);
    offA();
    vi.advanceTimersByTime(CLOCK_MS);
    expect([a.mock.calls.length, b.mock.calls.length]).toEqual([1, 2]);
    expect(vi.getTimerCount()).toBe(1);
    offB();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('ClockController in BoberBaseCard', () => {
  it('does not subscribe when the card does not opt in', async () => {
    await mount(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not subscribe while not connected', () => {
    const card = new TickCard();
    card.setConfig({ type: 'x', tick: true });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('re-renders on every tick while connected, with one interval for all cards', async () => {
    const a = await mount(true);
    const b = await mount(true);
    expect(vi.getTimerCount()).toBe(1);
    const before = [a.renders, b.renders];
    vi.advanceTimersByTime(CLOCK_MS);
    await a.updateComplete;
    await b.updateComplete;
    expect([a.renders, b.renders]).toEqual([before[0] + 1, before[1] + 1]);
    a.remove();
    expect(vi.getTimerCount()).toBe(1);
    b.remove();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(CLOCK_MS);
    expect(a.renders).toBe(before[0] + 1);
  });

  it('a tick coalesced with an unrelated hass update still renders', async () => {
    const card = await mount(true);
    const before = card.renders;
    vi.advanceTimersByTime(CLOCK_MS);
    card.hass = hass({ 'sensor.z': ent('2', {}, 'sensor.z') });
    await card.updateComplete;
    expect(card.renders).toBe(before + 1);
    card.hass = hass({ 'sensor.z': ent('3', {}, 'sensor.z') });
    await card.updateComplete;
    expect(card.renders).toBe(before + 1);
  });

  it('follows config changes', async () => {
    const card = await mount(true);
    expect(vi.getTimerCount()).toBe(1);
    card.setConfig({ type: 'x', tick: false });
    await card.updateComplete;
    expect(vi.getTimerCount()).toBe(0);
  });
});
