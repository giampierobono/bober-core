import { html, type TemplateResult } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BoberBaseCard } from '../src/base-card';
import type { ActionConfig, HomeAssistant } from '../src/types';
import { collectActions as collect, ent, haCard, hass, mountCard, pointer } from './helpers';

interface TestConfig {
  type: string;
  entity?: string;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  fill?: boolean;
}

class TestCard extends BoberBaseCard<TestConfig> {
  protected override validateConfig(config: Partial<TestConfig>): void {
    if (config.entity === 'bad') throw new Error('bad entity');
  }
  protected override defaultActions(): { tap_action?: ActionConfig; hold_action?: ActionConfig } {
    return { tap_action: { action: 'more-info' }, hold_action: { action: 'toggle' } };
  }
  protected override cardClass(): string {
    return 'test';
  }
  renderBody(): TemplateResult {
    return html`<span class="state">${this.stateObj()?.state}</span>
      <button data-bober-own-action>inner</button>`;
  }
}
customElements.define('bober-base-test-card', TestCard);

class NoFillCard extends BoberBaseCard<TestConfig> {
  protected override fillsCell(): boolean {
    return false;
  }
  renderBody(): TemplateResult {
    return html``;
  }
}
customElements.define('bober-nofill-test-card', NoFillCard);

const on = ent('on', {}, 'light.a');
const off = ent('off', {}, 'light.a');
const v1 = ent('1');
const v2 = ent('2');

const mount = (config: TestConfig, h?: HomeAssistant): Promise<TestCard> =>
  mountCard<TestCard>('bober-base-test-card', { ...config }, h);

describe('BoberBaseCard', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it('renders ha-card with class bober-card', async () => {
    const card = await mount({ type: 'custom:test', entity: 'light.a' }, hass({ 'light.a': on }));
    const el = haCard(card);
    expect(el).not.toBeNull();
    expect(el.classList.contains('bober-card')).toBe(true);
    expect(el.classList.contains('test')).toBe(true);
    expect(card.shadowRoot!.querySelector('.state')!.textContent).toBe('on');
  });

  it('setConfig validates and stores a copy', () => {
    const card = new TestCard();
    expect(() => card.setConfig({ type: 'custom:test', entity: 'bad' })).toThrow('bad entity');
    const cfg = { type: 'custom:test', entity: 'light.a' };
    card.setConfig(cfg);
    cfg.entity = 'light.b';
    expect((card as unknown as { config: TestConfig }).config.entity).toBe('light.a');
  });

  it('stateObj() reads the card entity, an explicit id never falls back to it', async () => {
    const card = await mount(
      { type: 'custom:test', entity: 'light.a' },
      hass({ 'light.a': on, 'sensor.x': v1 }),
    );
    const read = card as unknown as {
      stateObj(...args: [] | [string | null | undefined]): unknown;
    };
    expect(read.stateObj()).toBe(on);
    expect(read.stateObj('sensor.x')).toBe(v1);
    expect(read.stateObj(undefined)).toBeUndefined();
    expect(read.stateObj(null)).toBeUndefined();
    expect(read.stateObj('')).toBeUndefined();
    expect(read.stateObj('sensor.missing')).toBeUndefined();
  });

  it('has default size and grid options', () => {
    const card = new TestCard();
    expect(card.getCardSize()).toBe(2);
    expect(card.getGridOptions()).toEqual({ columns: 6, rows: 'auto' });
  });

  it('fills its grid cell by default', async () => {
    const card = await mount({ type: 'custom:test', entity: 'light.a' }, hass({ 'light.a': on }));
    expect(card.hasAttribute('data-bober-fill')).toBe(true);
  });

  it('fill: false removes the attribute from a card that fills by default', async () => {
    const card = await mount({ type: 'custom:test', fill: false });
    expect(card.hasAttribute('data-bober-fill')).toBe(false);
  });

  it('fill: true sets the attribute on a card that does not fill by default', async () => {
    const card = await mountCard<NoFillCard>('bober-nofill-test-card', { fill: true }, hass({}));
    expect(card.hasAttribute('data-bober-fill')).toBe(true);
  });

  it('rejects a non-boolean fill', () => {
    const card = new TestCard();
    expect(() => card.setConfig({ type: 'custom:test', fill: 'no' as unknown as boolean })).toThrow(
      'fill must be true or false',
    );
  });

  it('has no styles of its own', () => {
    expect(BoberBaseCard.styles).toEqual([]);
  });

  it('does not fill when fillsCell() is false', async () => {
    const card = await mountCard<NoFillCard>('bober-nofill-test-card', {}, hass({}));
    expect(card.hasAttribute('data-bober-fill')).toBe(false);
  });

  it('re-renders only when a watched entity changes', async () => {
    const card = await mount(
      { type: 'custom:test', entity: 'light.a' },
      hass({ 'light.a': on, 'sensor.x': v1 }),
    );
    const spy = vi.spyOn(card, 'renderBody');
    card.hass = hass({ 'light.a': on, 'sensor.x': v2 });
    await card.updateComplete;
    expect(spy).not.toHaveBeenCalled();
    card.hass = hass({ 'light.a': off, 'sensor.x': v2 });
    await card.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('renders on the first hass and on config changes', async () => {
    const card = await mount({ type: 'custom:test', entity: 'light.a' });
    const spy = vi.spyOn(card, 'renderBody');
    card.hass = hass({ 'light.a': on });
    await card.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
    card.setConfig({ type: 'custom:test', entity: 'light.a' });
    await card.updateComplete;
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('tap fires hass-action with merged default action', async () => {
    const card = await mount({ type: 'custom:test', entity: 'light.a' }, hass({ 'light.a': on }));
    const events = collect(card);
    pointer(haCard(card), 'pointerdown');
    pointer(haCard(card), 'pointerup');
    expect(events).toHaveLength(1);
    expect(events[0].bubbles).toBe(true);
    expect(events[0].composed).toBe(true);
    expect(events[0].detail.action).toBe('tap');
    expect(events[0].detail.config.entity).toBe('light.a');
    expect(events[0].detail.config.tap_action).toEqual({ action: 'more-info' });
  });

  it("config's own actions win over defaults", async () => {
    const card = await mount(
      { type: 'custom:test', entity: 'light.a', tap_action: { action: 'toggle' } },
      hass({ 'light.a': on }),
    );
    const events = collect(card);
    pointer(haCard(card), 'pointerdown');
    pointer(haCard(card), 'pointerup');
    expect(events[0].detail.config.tap_action).toEqual({ action: 'toggle' });
    expect(events[0].detail.config.hold_action).toEqual({ action: 'toggle' });
  });

  it('hold after 500 ms fires hold, not tap', async () => {
    const card = await mount({ type: 'custom:test', entity: 'light.a' }, hass({ 'light.a': on }));
    const events = collect(card);
    pointer(haCard(card), 'pointerdown');
    vi.advanceTimersByTime(499);
    expect(events).toHaveLength(0);
    vi.advanceTimersByTime(1);
    pointer(haCard(card), 'pointerup');
    expect(events.map((e) => e.detail.action)).toEqual(['hold']);
    expect(events[0].detail.config.hold_action).toEqual({ action: 'toggle' });
  });

  it('long press taps when there is no hold action', async () => {
    const card = await mount(
      { type: 'custom:test', entity: 'light.a', hold_action: { action: 'none' } },
      hass({ 'light.a': on }),
    );
    const events = collect(card);
    pointer(haCard(card), 'pointerdown');
    vi.advanceTimersByTime(1500);
    pointer(haCard(card), 'pointerup');
    expect(events.map((e) => e.detail.action)).toEqual(['tap']);
  });

  it('moving 20 px cancels the tap', async () => {
    const card = await mount({ type: 'custom:test', entity: 'light.a' }, hass({ 'light.a': on }));
    const events = collect(card);
    pointer(haCard(card), 'pointerdown', 10, 10);
    pointer(haCard(card), 'pointermove', 30, 10);
    pointer(haCard(card), 'pointerup', 30, 10);
    vi.advanceTimersByTime(1000);
    expect(events).toHaveLength(0);
  });

  it('click on [data-bober-own-action] does not fire the card action', async () => {
    const card = await mount({ type: 'custom:test', entity: 'light.a' }, hass({ 'light.a': on }));
    const events = collect(card);
    const btn = card.shadowRoot!.querySelector('button')!;
    pointer(btn, 'pointerdown');
    pointer(btn, 'pointerup');
    btn.click();
    vi.advanceTimersByTime(1000);
    expect(events).toHaveLength(0);
  });

  it('action "none" fires nothing', async () => {
    const card = await mount(
      {
        type: 'custom:test',
        entity: 'light.a',
        tap_action: { action: 'none' },
        hold_action: { action: 'none' },
      },
      hass({ 'light.a': on }),
    );
    const events = collect(card);
    pointer(haCard(card), 'pointerdown');
    pointer(haCard(card), 'pointerup');
    pointer(haCard(card), 'pointerdown');
    vi.advanceTimersByTime(600);
    pointer(haCard(card), 'pointerup');
    expect(events).toHaveLength(0);
    expect(haCard(card).hasAttribute('tabindex')).toBe(false);
    expect(haCard(card).hasAttribute('role')).toBe(false);
    expect(haCard(card).classList.contains('hold')).toBe(false);
  });

  it('adds the hold class when the card has an action', async () => {
    const card = await mount({ type: 'custom:test', entity: 'light.a' }, hass({ 'light.a': on }));
    expect(haCard(card).classList.contains('hold')).toBe(true);
    expect(haCard(card).classList.contains('bober-card')).toBe(true);
  });

  it('makes the card focusable when it has an action', async () => {
    const card = await mount({ type: 'custom:test', entity: 'light.a' }, hass({ 'light.a': on }));
    expect(haCard(card).getAttribute('tabindex')).toBe('0');
    expect(haCard(card).getAttribute('role')).toBe('button');
  });
});
