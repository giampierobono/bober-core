import type { ReactiveController, ReactiveControllerHost } from 'lit';

/** Default clock period: relative times (see `ago` in `format.ts`) refresh every 30 s. */
export const CLOCK_MS = 30_000;

type Listener = () => void;

interface Group {
  timer: ReturnType<typeof setInterval>;
  listeners: Set<Listener>;
}

/** One interval per period, shared by every subscriber of that period. */
const groups = new Map<number, Group>();

/**
 * Calls `fn` every `periodMs` (default {@link CLOCK_MS}) and returns the unsubscribe
 * function. All subscribers of the same period share a single module-level
 * `setInterval`, which is cleared when the last one unsubscribes.
 */
export function subscribeClock(fn: Listener, periodMs = CLOCK_MS): () => void {
  let group = groups.get(periodMs);
  if (!group) {
    const listeners = new Set<Listener>();
    const timer = setInterval(() => {
      for (const l of [...listeners]) l();
    }, periodMs);
    group = { timer, listeners };
    groups.set(periodMs, group);
  }
  const g = group;
  g.listeners.add(fn);
  return () => {
    g.listeners.delete(fn);
    if (g.listeners.size === 0 && groups.get(periodMs) === g) {
      clearInterval(g.timer);
      groups.delete(periodMs);
    }
  };
}

/**
 * Re-renders its host on a shared clock while the host is connected.
 *
 * `getPeriod()` returns the period in ms, or `null` for no clock; it is
 * re-read after every host update, so a config change can switch the clock on
 * or off. Each tick calls `host.requestUpdate()` with no changed properties.
 */
export class ClockController implements ReactiveController {
  private connected = false;
  private period: number | null = null;
  private unsubscribe: (() => void) | null = null;

  private readonly host: ReactiveControllerHost;
  private readonly getPeriod: () => number | null;

  constructor(host: ReactiveControllerHost, getPeriod: () => number | null) {
    this.host = host;
    this.getPeriod = getPeriod;
    host.addController(this);
  }

  hostConnected(): void {
    this.connected = true;
    this.sync();
  }

  hostUpdated(): void {
    this.sync();
  }

  hostDisconnected(): void {
    this.connected = false;
    this.sync();
  }

  private sync(): void {
    const raw = this.connected ? this.getPeriod() : null;
    const next = raw !== null && Number.isFinite(raw) && raw > 0 ? raw : null;
    if (next === this.period) return;
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.period = next;
    if (next !== null) this.unsubscribe = subscribeClock(() => this.host.requestUpdate(), next);
  }
}
