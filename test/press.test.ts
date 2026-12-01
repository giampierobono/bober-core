import { html, LitElement, render } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ActionController, fireAction } from '../src/actions';
import { press } from '../src/press';
import { collectActions, pointer } from './helpers';

/** A plain element with one `press` button; `withHold` decides whether a hold handler is passed. */
class PressHost extends LitElement {
  withHold = true;
  disabled = false;
  calls: string[] = [];
  override render() {
    return html`<button
      id="b"
      ?disabled=${this.disabled}
      ${press({
        tap: () => this.calls.push('tap'),
        hold: this.withHold ? () => this.calls.push('hold') : undefined,
      })}
    >
      GO
    </button>`;
  }
}
customElements.define('bober-press-host', PressHost);

/** A card-like element with its own tap action (ActionController) and an inner `press` button. */
class CardHost extends LitElement {
  taps = 0;
  config = { entity: 'fan.x', tap_action: { action: 'more-info' as const } };
  controller = new ActionController(this, {
    getTarget: () => this.shadowRoot?.querySelector<HTMLElement>('#card') ?? null,
    onAction: (a) => fireAction(this, this.config, a),
  });
  override render() {
    return html`<div id="card">
      <button id="inner" ${press({ tap: () => this.taps++ })}>+</button>
    </div>`;
  }
}
customElements.define('bober-press-card-host', CardHost);

/** A `press` on a plain <div> (a row or thumbnail), which is not focusable by itself. */
class DivHost extends LitElement {
  calls: string[] = [];
  override render() {
    return html`<div id="d" class="row" ${press({ tap: () => this.calls.push('tap') })}>ROW</div>`;
  }
}
customElements.define('bober-press-div-host', DivHost);

async function mount<T extends LitElement>(el: T): Promise<T> {
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

const button = (h: LitElement, sel = '#b') => h.shadowRoot!.querySelector<HTMLElement>(sel)!;

/** A primary-pointer press of `ms` milliseconds on `el`, released `dx` px from where it started. */
function pressFor(el: Element, ms: number, dx = 0): void {
  pointer(el, 'pointerdown', 0, 0);
  if (dx) pointer(el, 'pointermove', dx, 0);
  vi.advanceTimersByTime(ms);
  pointer(el, 'pointerup', dx, 0);
}

describe('press directive', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it('a short press taps once', async () => {
    const h = await mount(new PressHost());
    pressFor(button(h), 100);
    expect(h.calls).toEqual(['tap']);
  });

  it('a 600 ms press with a hold handler holds once and does not tap', async () => {
    const h = await mount(new PressHost());
    pressFor(button(h), 600);
    expect(h.calls).toEqual(['hold']);
  });

  it('a 600 ms press without a hold handler taps', async () => {
    const h = new PressHost();
    h.withHold = false;
    await mount(h);
    pressFor(button(h), 600);
    expect(h.calls).toEqual(['tap']);
  });

  it('moving 15 px cancels the press', async () => {
    const h = await mount(new PressHost());
    pressFor(button(h), 100, 15);
    pressFor(button(h), 600, 15);
    expect(h.calls).toEqual([]);
  });

  it('ignores a second finger', async () => {
    const h = await mount(new PressHost());
    const b = button(h);
    pointer(b, 'pointerdown', 0, 0, { isPrimary: false, pointerId: 2 });
    vi.advanceTimersByTime(600);
    pointer(b, 'pointerup', 0, 0, { isPrimary: false, pointerId: 2 });
    expect(h.calls).toEqual([]);
  });

  it('suppresses contextmenu during a press and the click after a hold', async () => {
    const h = await mount(new PressHost());
    const b = button(h);
    pointer(b, 'pointerdown');
    const ctx = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, composed: true });
    b.dispatchEvent(ctx);
    vi.advanceTimersByTime(500);
    pointer(b, 'pointerup');
    const click = new MouseEvent('click', { bubbles: true, cancelable: true, composed: true });
    b.dispatchEvent(click);
    expect(ctx.defaultPrevented).toBe(true);
    expect(click.defaultPrevented).toBe(true);
    expect(h.calls).toEqual(['hold']);
  });

  it('Space and Enter tap', async () => {
    const h = await mount(new PressHost());
    for (const key of [' ', 'Enter', 'a']) {
      button(h).dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }),
      );
    }
    expect(h.calls).toEqual(['tap', 'tap']);
  });

  it('a disabled element neither taps nor holds', async () => {
    const h = new PressHost();
    h.disabled = true;
    await mount(h);
    pressFor(button(h), 100);
    pressFor(button(h), 600);
    button(h).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(h.calls).toEqual([]);
  });

  it('marks its element with data-bober-own-action', async () => {
    const h = await mount(new PressHost());
    expect(button(h).hasAttribute('data-bober-own-action')).toBe(true);
  });

  it('calls the handlers of the latest render', async () => {
    const h = await mount(new PressHost());
    h.withHold = false;
    h.requestUpdate();
    await h.updateComplete;
    pressFor(button(h), 600);
    expect(h.calls).toEqual(['tap']);
  });

  it('stops listening when disconnected and resumes when reconnected', async () => {
    const h = await mount(new PressHost());
    const b = button(h);
    h.remove();
    pressFor(b, 100);
    expect(h.calls).toEqual([]);
    document.body.appendChild(h);
    pressFor(b, 100);
    expect(h.calls).toEqual(['tap']);
  });

  it('pointercancel mid-press fires nothing', async () => {
    const h = await mount(new PressHost());
    const b = button(h);
    pointer(b, 'pointerdown');
    vi.advanceTimersByTime(200);
    pointer(b, 'pointercancel');
    vi.advanceTimersByTime(600);
    pointer(b, 'pointerup');
    expect(h.calls).toEqual([]);
  });

  it('makes a plain element focusable as a button, and Enter taps', async () => {
    const h = await mount(new DivHost());
    const d = button(h, '#d');
    expect(d.getAttribute('tabindex')).toBe('0');
    expect(d.getAttribute('role')).toBe('button');
    expect(d.classList.contains('row')).toBe(true);
    d.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    );
    expect(h.calls).toEqual(['tap']);
  });

  it('leaves a natively focusable element without tabindex and role', async () => {
    const h = await mount(new PressHost());
    expect(button(h).hasAttribute('tabindex')).toBe(false);
    expect(button(h).hasAttribute('role')).toBe(false);
  });

  it('adds the hold class only while a hold handler is set', async () => {
    const h = await mount(new PressHost());
    expect(button(h).classList.contains('hold')).toBe(true);
    h.withHold = false;
    h.requestUpdate();
    await h.updateComplete;
    expect(button(h).classList.contains('hold')).toBe(false);
  });

  it('only works in element position', () => {
    const el = document.createElement('div');
    expect(() => {
      render(html`<p>${press({})}</p>`, el);
    }).toThrow(/element position/);
  });
});

describe('press inside a card with its own tap action', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it('pressing the inner element runs its tap and fires no hass-action', async () => {
    const h = await mount(new CardHost());
    const events = collectActions(h);
    const inner = button(h, '#inner');
    pressFor(inner, 100);
    inner.click();
    pressFor(inner, 600);
    expect(h.taps).toBe(2);
    expect(events).toEqual([]);
    pressFor(button(h, '#card'), 100);
    expect(events.length).toBe(1);
  });
});
