import type { HomeAssistant } from './types';

/**
 * Calls a Home Assistant service, e.g.
 * `callService(this.hass, 'fan', 'turn_on', { entity_id: 'fan.x' })`.
 *
 * Fire and forget, as every inner button of the cards needs it: without `hass`
 * (before the card has received it) nothing happens, and a rejected call is
 * logged with `console.warn` (as is a synchronous throw) instead of surfacing
 * as an unhandled rejection or an exception in the event handler.
 * The card re-renders from the next state update, so it never waits for the result.
 */
export function callService(
  hass: HomeAssistant | undefined,
  domain: string,
  service: string,
  data: Record<string, unknown>,
): void {
  if (!hass) return;
  const warn = (err: unknown): void => {
    // eslint-disable-next-line no-console -- a failed service call has no UI of its own; the console is where Home Assistant users look for it.
    console.warn(`bober: ${domain}.${service} failed`, err);
  };
  try {
    // Promise.resolve: a stub or wrapper may return a non-promise.
    Promise.resolve(hass.callService(domain, service, data)).catch(warn);
  } catch (err) {
    warn(err);
  }
}
