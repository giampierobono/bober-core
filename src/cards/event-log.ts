import { BoberBaseCard } from '../base-card';
import {
  computeLabel,
  entityField,
  firstEntityWithAttribute,
  type HaConfigForm,
  numberField,
  textField,
} from '../editor';
import { formatNumber } from '../format';
import { attributeOf, isItem } from '../lists';
import type { HomeAssistant } from '../types';

export interface BoberEventLogConfig {
  type: string;
  entity: string;
  /** The log title; a card set may show its own default when unset or empty. */
  title?: string;
  rows?: number | null;
  quiet?: string[];
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'entity',
  'title',
  'rows',
  'quiet',
] as const satisfies readonly (keyof BoberEventLogConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberEventLogConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

/**
 * The new state of an event: `good` for `on`, `none`, `home`, `running` and `ok` (any
 * case), `bad` for `off`, `quiet` for `off` of an entity whose id starts with a `quiet`
 * prefix, else `other`.
 */
export type EventStatus = 'good' | 'bad' | 'quiet' | 'other';

/** One event of the log. */
export interface EventLineModel {
  /** When it happened. */
  at: Date;
  /** Whether it is the first line of a new local day. */
  newDay: boolean;
  /** The event's `name`, else its `id`; `null` when it has neither. */
  label: string | null;
  /**
   * The old and new state: a JS number in the profile's number format, a string as it is
   * (the log holds Home Assistant's raw states, so each value is formatted once); `null`
   * when missing (e.g. the first state of a new entity).
   */
  from: string | null;
  to: string | null;
  status: EventStatus;
}

const GOOD = ['on', 'none', 'home', 'running', 'ok'];
const DEFAULT_ROWS = 25;

/** Text of a string or number; `null` for anything else (missing, empty, an object). */
function textOf(v: unknown): string | null {
  if (typeof v === 'number') return String(v);
  return typeof v === 'string' && v !== '' ? v : null;
}

function valueOf(hass: HomeAssistant | undefined, v: unknown): string | null {
  return typeof v === 'number' && Number.isFinite(v) ? formatNumber(hass, v) : textOf(v);
}

function statusOf(id: unknown, value: unknown, quiet: string[]): EventStatus {
  const v = (textOf(value) ?? '').toLowerCase();
  if (GOOD.includes(v)) return 'good';
  if (v === 'off') {
    const eid = textOf(id) ?? '';
    return quiet.some((q) => eid.startsWith(q)) ? 'quiet' : 'bad';
  }
  return 'other';
}

/** The date of an event's `t`, or undefined when it is not a parseable string. */
function eventDate(e: unknown): Date | undefined {
  if (!isItem(e) || typeof e.t !== 'string') return undefined;
  const d = new Date(e.t);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

/**
 * The first `rows` events (newest first) as log lines, with numbers in the profile of
 * `hass`. Items that are not objects or have no valid ISO `t` are dropped (after the
 * `rows` cut); anything that is not a list gives no lines.
 */
export function eventLineModels(
  events: unknown,
  quiet: string[],
  rows: number,
  hass?: HomeAssistant,
): EventLineModel[] {
  if (!Array.isArray(events)) return [];
  let day = '';
  const lines: EventLineModel[] = [];
  for (const e of (events as unknown[]).slice(0, rows)) {
    const at = eventDate(e);
    if (!at || !isItem(e)) continue;
    const k = at.toDateString();
    lines.push({
      at,
      newDay: k !== day,
      label: textOf(e.name || e.id),
      from: valueOf(hass, e.from),
      to: valueOf(hass, e.to),
      status: statusOf(e.id, e.to, quiet),
    });
    day = k;
  }
  return lines;
}

/**
 * Whole minutes from the newest event with a valid time to `now` (never negative);
 * `null` when there is none.
 */
export function lastEventMinutes(events: unknown, now: number): number | null {
  const first = Array.isArray(events)
    ? (events as unknown[]).map(eventDate).find((d) => d !== undefined)
    : undefined;
  return first ? Math.max(0, Math.round((now - first.getTime()) / 60000)) : null;
}

export interface EventLogModel {
  lines: EventLineModel[];
  /** See `lastEventMinutes`. */
  lastMinutes: number | null;
}

/**
 * Log of state changes read from the `events` attribute of `entity`: config, editor,
 * the 1 min tick and the model. A card set adds `cardType`, `styles` and `renderBody()`.
 */
export abstract class EventLogCardLogic extends BoberBaseCard<BoberEventLogConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-event-log`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [
        textField('title'),
        entityField('entity'),
        numberField('rows', { min: 1, max: 200 }),
      ],
      computeLabel,
      computeHelper: (s: { name: string }) =>
        s.name === 'entity'
          ? 'Sensor with an `events` attribute: [{t, id, name, from, to}], newest first. ' +
            '`quiet` (entity id prefixes whose "off" is normal) is YAML-only.'
          : undefined,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    return {
      type: `custom:${this.cardType}`,
      entity: firstEntityWithAttribute(hass, 'sensor', 'events') ?? 'sensor.event_log',
    };
  }

  protected override validateConfig(config: Partial<BoberEventLogConfig>): void {
    if (!config.entity) throw new Error('entity is required');
    if (
      config.quiet != null &&
      !(Array.isArray(config.quiet) && config.quiet.every((q) => typeof q === 'string'))
    ) {
      throw new Error('quiet must be a list of entity id prefixes (strings)');
    }
  }

  /** The age of the newest event needs a clock to stay current. */
  protected override tickMs(): number | null {
    return 60_000;
  }

  override getCardSize(): number {
    return 4;
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 12, rows: 'auto' };
  }

  /** The log at `now`: up to `rows` (default 25) lines and the age of the newest event. */
  protected logModel(now: number): EventLogModel {
    const c = this.config;
    const events = attributeOf(this.hass, c.entity, 'events');
    const rows = typeof c.rows === 'number' && c.rows > 0 ? c.rows : DEFAULT_ROWS;
    return {
      lines: eventLineModels(events, c.quiet ?? [], rows, this.hass),
      lastMinutes: lastEventMinutes(events, now),
    };
  }
}
