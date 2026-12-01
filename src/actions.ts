import type { ReactiveController, ReactiveControllerHost } from 'lit';

import type { ActionConfig } from './types';

export type ActionKind = 'tap' | 'hold';

export interface ActionsConfig {
  entity?: string;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
}

/** `detail` of the `hass-action` event that Home Assistant handles. */
export interface HassActionDetail {
  config: ActionsConfig;
  action: ActionKind;
}

/** Hold threshold in milliseconds. */
export const HOLD_MS = 500;
/** Maximum pointer travel (Euclidean distance, px) before a press is cancelled. */
export const MOVE_TOLERANCE_PX = 10;
/** Attribute marking inner elements that handle their own actions. */
export const OWN_ACTION_ATTR = 'data-bober-own-action';

/** Opens Home Assistant's more-info dialog for `entityId` (the `hass-more-info` event). */
export function fireMoreInfo(node: HTMLElement, entityId: string): void {
  node.dispatchEvent(
    new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId } }),
  );
}

/** Dispatches the standard Home Assistant `hass-action` event, unless the action is missing or `none`. */
export function fireAction(node: HTMLElement, config: ActionsConfig, action: ActionKind): void {
  const chosen = action === 'tap' ? config.tap_action : config.hold_action;
  if (!chosen || chosen.action === 'none') return;
  node.dispatchEvent(
    new CustomEvent<HassActionDetail>('hass-action', {
      bubbles: true,
      composed: true,
      detail: { config, action },
    }),
  );
}

/** Callbacks of a {@link PressTracker}. */
export interface PressTrackerOptions {
  /** Called with `tap` or `hold`. */
  onAction: (a: ActionKind) => void;
  /**
   * Whether a hold action exists, read on every press. When false the hold
   * timer is never armed, so a press of any length is a tap.
   */
  hasHold: () => boolean;
}

/**
 * The press rules shared by {@link ActionController} (a card's own tap/hold) and
 * the `press` directive (`./press`, inner buttons). It turns pointer and keyboard
 * input on one element into tap/hold actions:
 *
 * - A press held for {@link HOLD_MS} fires `hold` immediately; releasing earlier
 *   fires `tap`. When `hasHold()` is false there is no timer and any press length
 *   is a tap.
 * - Moving more than {@link MOVE_TOLERANCE_PX} (Euclidean distance) or
 *   `pointercancel` (e.g. the browser starting a scroll) cancels the press.
 * - Only the primary pointer counts: events with `isPrimary === false` (a second
 *   finger, a pen next to a mouse) are ignored.
 * - During a press and after a hold, `contextmenu` is suppressed; after a hold the
 *   following `click` is suppressed too.
 * - The pointer is captured on press (when supported) so a mouse dragged off the
 *   element still delivers move/up; losing capture cancels the press.
 * - Events whose path (inside the element) contains an element with
 *   `data-bober-own-action` are ignored: those handle their own actions.
 * - Enter/Space on the element itself fires `tap`.
 * - A `:disabled` element (a disabled `<button>`) never fires: browsers still
 *   deliver pointer events to disabled form controls.
 */
export class PressTracker {
  private el: HTMLElement | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pressed = false;
  private held = false;
  private suppress = false;
  private startX = 0;
  private startY = 0;
  private captured: number | null = null;

  private readonly options: PressTrackerOptions;

  constructor(options: PressTrackerOptions) {
    this.options = options;
  }

  /** The element currently listened to. */
  get element(): HTMLElement | null {
    return this.el;
  }

  /**
   * Listens to `next` instead of the current element; `null` stops listening.
   * A press in progress on the old element is cancelled. Attaching the same
   * element again is a no-op.
   */
  attach(next: HTMLElement | null): void {
    if (next === this.el) return;
    this.cancel();
    const prev = this.el;
    if (prev) {
      prev.removeEventListener('pointerdown', this.onDown);
      prev.removeEventListener('pointermove', this.onMove);
      prev.removeEventListener('pointerup', this.onUp);
      prev.removeEventListener('pointercancel', this.onCancel);
      prev.removeEventListener('lostpointercapture', this.onLostCapture);
      prev.removeEventListener('click', this.onClick, true);
      prev.removeEventListener('contextmenu', this.onContextMenu, true);
      prev.removeEventListener('keydown', this.onKeyDown);
    }
    this.el = next;
    if (next) {
      next.addEventListener('pointerdown', this.onDown);
      next.addEventListener('pointermove', this.onMove);
      next.addEventListener('pointerup', this.onUp);
      next.addEventListener('pointercancel', this.onCancel);
      next.addEventListener('lostpointercapture', this.onLostCapture);
      next.addEventListener('click', this.onClick, true);
      next.addEventListener('contextmenu', this.onContextMenu, true);
      next.addEventListener('keydown', this.onKeyDown);
    }
  }

  private isOwnAction(ev: Event): boolean {
    for (const node of ev.composedPath()) {
      if (node === this.el) return false;
      if (node instanceof Element && node.hasAttribute(OWN_ACTION_ATTR)) return true;
    }
    return false;
  }

  private isDisabled(): boolean {
    return this.el?.matches(':disabled') ?? false;
  }

  /** Ends the current press (if any) without an action and releases the pointer. */
  private cancel(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.pressed = false;
    const id = this.captured;
    this.captured = null;
    if (id !== null) {
      try {
        this.el?.releasePointerCapture(id);
      } catch {
        // The pointer may already be gone; nothing to release.
      }
    }
  }

  /** Keeps move/up events on the element when a mouse is dragged off it. */
  private capture(ev: PointerEvent): void {
    try {
      this.el?.setPointerCapture(ev.pointerId);
      this.captured = ev.pointerId;
    } catch {
      // Not supported (e.g. synthetic events or test DOMs); fall back to plain listeners.
    }
  }

  private readonly onDown = (ev: PointerEvent): void => {
    if (!ev.isPrimary) return;
    this.cancel();
    this.held = false;
    this.suppress = false;
    if (ev.button > 0 || this.isOwnAction(ev) || this.isDisabled()) return;
    this.pressed = true;
    this.startX = ev.clientX;
    this.startY = ev.clientY;
    this.capture(ev);
    if (!this.options.hasHold()) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.held = true;
      this.suppress = true;
      this.options.onAction('hold');
    }, HOLD_MS);
  };

  /** Whether the pointer travelled further than {@link MOVE_TOLERANCE_PX} since the press. */
  private movedTooFar(ev: PointerEvent): boolean {
    return Math.hypot(ev.clientX - this.startX, ev.clientY - this.startY) > MOVE_TOLERANCE_PX;
  }

  private readonly onMove = (ev: PointerEvent): void => {
    if (!this.pressed || !ev.isPrimary) return;
    if (this.movedTooFar(ev)) this.cancel();
  };

  private readonly onUp = (ev: PointerEvent): void => {
    if (!this.pressed || !ev.isPrimary) return;
    const tap = !this.held && !this.movedTooFar(ev);
    this.cancel();
    if (tap) this.options.onAction('tap');
  };

  private readonly onCancel = (ev: PointerEvent): void => {
    if (!ev.isPrimary) return;
    this.cancel();
  };

  private readonly onLostCapture = (): void => {
    this.cancel();
  };

  private readonly onClick = (ev: MouseEvent): void => {
    if (!this.suppress) return;
    this.suppress = false;
    ev.preventDefault();
    ev.stopPropagation();
  };

  private readonly onContextMenu = (ev: MouseEvent): void => {
    // Touch browsers fire contextmenu (~400 ms) before the hold timer; block it during a press too.
    if (!this.held && !this.pressed) return;
    ev.preventDefault();
    ev.stopPropagation();
  };

  private readonly onKeyDown = (ev: KeyboardEvent): void => {
    if (ev.target !== this.el || ev.repeat || this.isDisabled()) return;
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    ev.preventDefault();
    this.options.onAction('tap');
  };
}

/** Options of an {@link ActionController}. */
export interface ActionControllerOptions {
  /** The element that receives the press; (re-)bound after every host update. */
  getTarget: () => HTMLElement | null;
  /** Called with `tap` or `hold`. */
  onAction: (a: ActionKind) => void;
  /** Whether the target gets `tabindex="0"` and `role="button"`. Default: always. */
  isInteractive?: () => boolean;
  /**
   * Whether a hold action exists. When false the hold timer is never armed, so a
   * press of any length is a tap. Default: always.
   */
  hasHold?: () => boolean;
}

/**
 * A card's own tap/hold: binds a {@link PressTracker} (which holds the press
 * rules) to the card's target element.
 *
 * - The target comes from `getTarget()` and is (re-)bound after every host update
 *   and on reconnect; on disconnect the press is cancelled and listeners removed.
 * - Inner clickable elements (buttons, rows, sliders) MUST carry
 *   `data-bober-own-action` (the `press` directive sets it): pointer capture
 *   retargets the mouse's `click` to the target, so an unmarked inner element
 *   would also fire the card's own tap.
 * - `isInteractive()` decides whether the target gets `tabindex="0"` and
 *   `role="button"` (default: always).
 */
export class ActionController implements ReactiveController {
  private readonly tracker: PressTracker;
  private readonly getTarget: () => HTMLElement | null;
  private readonly isInteractive: () => boolean;

  constructor(
    host: ReactiveControllerHost & HTMLElement,
    { getTarget, onAction, isInteractive, hasHold }: ActionControllerOptions,
  ) {
    this.getTarget = getTarget;
    this.isInteractive = isInteractive ?? (() => true);
    this.tracker = new PressTracker({ onAction, hasHold: hasHold ?? (() => true) });
    host.addController(this);
  }

  hostConnected(): void {
    // Re-attach after a reconnect; the rendered target survives in the shadow root.
    // Before the first render getTarget() returns null and nothing is bound.
    this.sync();
  }

  hostUpdated(): void {
    this.sync();
  }

  hostDisconnected(): void {
    this.tracker.attach(null);
  }

  private sync(): void {
    this.tracker.attach(this.getTarget());
    const target = this.tracker.element;
    if (!target) return;
    if (this.isInteractive()) {
      if (target.getAttribute('tabindex') !== '0') target.setAttribute('tabindex', '0');
      if (target.getAttribute('role') !== 'button') target.setAttribute('role', 'button');
    } else {
      target.removeAttribute('tabindex');
      target.removeAttribute('role');
    }
  }
}
