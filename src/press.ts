import { type ElementPart, noChange } from 'lit';
import { AsyncDirective } from 'lit/async-directive.js';
import { directive, type PartInfo, PartType } from 'lit/directive.js';

import { type ActionKind, OWN_ACTION_ATTR, PressTracker } from './actions';

/** Handlers of a {@link press} element. A missing `hold` makes any press length a tap. */
export interface PressHandlers {
  tap?: () => void;
  hold?: () => void;
}

/** Elements that are focusable and announced as controls without help. */
const NATIVELY_FOCUSABLE = 'button, a[href], input, select, textarea';

/**
 * Gives a plain element (a row, a thumbnail) `tabindex="0"` and `role="button"`
 * unless it already has them, so Enter/Space reach it and assistive technology
 * announces it as a button.
 */
function makeFocusable(el: HTMLElement): void {
  if (el.matches(NATIVELY_FOCUSABLE)) return;
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
  if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
}

class PressDirective extends AsyncDirective {
  private handlers: PressHandlers = {};
  private element: HTMLElement | null = null;
  private readonly tracker = new PressTracker({
    onAction: (a: ActionKind) => {
      (a === 'tap' ? this.handlers.tap : this.handlers.hold)?.();
    },
    hasHold: () => this.handlers.hold !== undefined,
  });

  constructor(partInfo: PartInfo) {
    super(partInfo);
    if (partInfo.type !== PartType.ELEMENT) {
      throw new Error('press() must be used in element position: <button ${press({...})}>');
    }
  }

  render(_handlers: PressHandlers): typeof noChange {
    return noChange;
  }

  override update(part: ElementPart, [handlers]: [PressHandlers]): typeof noChange {
    // Read at action time, so the handlers of the latest render always run.
    this.handlers = handlers;
    if (part.element !== this.element) {
      this.element = part.element as HTMLElement;
      this.element.setAttribute(OWN_ACTION_ATTR, '');
      makeFocusable(this.element);
    }
    this.element.classList.toggle('hold', handlers.hold !== undefined);
    if (this.isConnected) this.tracker.attach(this.element);
    return noChange;
  }

  protected override disconnected(): void {
    this.tracker.attach(null);
  }

  protected override reconnected(): void {
    this.tracker.attach(this.element);
  }
}

/**
 * Tap and hold on an inner element, with the same rules as a card's own action
 * (see `PressTracker`: 500 ms hold, 10 px cancel, primary pointer only,
 * contextmenu and the click after a hold suppressed, Enter/Space tap, nothing
 * on a disabled element):
 *
 * ```ts
 * html`<button class="btn" ?disabled=${atMax} ${press({ tap: () => this.step(1) })}>+</button>`
 * ```
 *
 * It sets `data-bober-own-action` on the element, so the card's own tap or hold
 * never fires as well. A plain element (not a button, link or form control)
 * also gets `tabindex="0"` and `role="button"` when it has none. With a `hold`
 * handler the element gets the `hold` class (no iOS callout or text selection,
 * styled by the card set); with a dynamic `class` binding, put `press` after it.
 * Listeners are removed when the element leaves the DOM.
 */
export const press = directive(PressDirective);
