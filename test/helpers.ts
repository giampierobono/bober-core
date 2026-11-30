import type { HassActionDetail } from '../src/actions';
import type { HassEntity, HomeAssistant } from '../src/types';

/** A state object; the id defaults to `sensor.x`. */
export const ent = (
  state: string,
  attributes: Record<string, unknown> = {},
  id = 'sensor.x',
): HassEntity => ({ entity_id: id, state, attributes, last_changed: '', last_updated: '' });

/** A minimal `hass` object; `extra` adds e.g. `locale` or `entities`. */
export const hass = (
  states: Record<string, HassEntity>,
  extra: Partial<HomeAssistant> = {},
): HomeAssistant => ({
  states,
  callService: () => Promise.resolve(undefined),
  ...extra,
});

interface TestCard extends HTMLElement {
  setConfig(config: unknown): void;
  hass?: HomeAssistant;
  updateComplete: Promise<boolean>;
}

/**
 * Creates `<tag>`, applies config (with `type: tag` unless the config sets one) and the
 * optional hass, attaches it and waits for the first render.
 */
export async function mountCard<T extends TestCard>(
  tag: string,
  config: Record<string, unknown>,
  h?: HomeAssistant,
): Promise<T> {
  const card = document.createElement(tag) as T;
  card.setConfig({ type: tag, ...config });
  if (h) card.hass = h;
  document.body.appendChild(card);
  await card.updateComplete;
  return card;
}

/** The card's `ha-card` element. */
export function haCard(card: HTMLElement): HTMLElement {
  return card.shadowRoot!.querySelector('ha-card')!;
}

/** Collects `hass-action` events dispatched on the card. */
export function collectActions(card: HTMLElement): CustomEvent<HassActionDetail>[] {
  const events: CustomEvent<HassActionDetail>[] = [];
  card.addEventListener('hass-action', (e) => events.push(e as CustomEvent<HassActionDetail>));
  return events;
}

/**
 * Dispatches a bubbling, composed pointer event of the primary pointer (id 1) at (x, y).
 * `init` overrides any field, e.g. `{ isPrimary: false }` or `{ pointerId: 7 }`.
 */
export function pointer(
  el: Element,
  type: string,
  x = 0,
  y = 0,
  init: PointerEventInit = {},
): void {
  el.dispatchEvent(
    new PointerEvent(type, {
      clientX: x,
      clientY: y,
      pointerId: 1,
      isPrimary: true,
      bubbles: true,
      composed: true,
      ...init,
    }),
  );
}

/** The card's shadow root. */
export const root = (card: HTMLElement): ShadowRoot => card.shadowRoot!;

/**
 * A primary-pointer tap on `el`: down then up. `dx` moves the pointer that far
 * before the release (past 10 px it is a scroll, which presses nothing).
 */
export function tap(el: Element, dx = 0): void {
  pointer(el, 'pointerdown', 0, 0);
  if (dx) pointer(el, 'pointermove', 0, dx);
  pointer(el, 'pointerup', 0, dx);
}

/** Lets pending promise callbacks and zero-delay timers run. */
export const flush = (): Promise<unknown> => new Promise((r) => setTimeout(r, 0));
