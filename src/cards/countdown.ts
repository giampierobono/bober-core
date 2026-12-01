import { fireMoreInfo } from '../actions';
import { BoberBaseCard } from '../base-card';
import { computeLabel, entityField, firstEntityOf, type HaConfigForm, textField } from '../editor';
import { localizeState } from '../format';
import type { HassEntity, HomeAssistant } from '../types';

export interface CountdownRow {
  label?: string;
  entity: string;
  unit?: string;
}

export interface BoberCountdownConfig {
  type: string;
  title?: string;
  source?: string;
  remaining_entity?: string;
  total_entity?: string;
  status_entity?: string;
  idle?: string[] | null;
  rows?: CountdownRow[] | null;
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'title',
  'source',
  'remaining_entity',
  'total_entity',
  'status_entity',
  'idle',
  'rows',
] as const satisfies readonly (keyof BoberCountdownConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberCountdownConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

/**
 * The device's phase: `offline` while the status is unavailable or unknown, `running`
 * with time left, `idle` in an idle state, `done` otherwise.
 */
export type CountdownStatus = 'offline' | 'running' | 'idle' | 'done';

export interface CountdownModel {
  status: CountdownStatus;
  /** Remaining over total, 0..1; 0 unless running with a total. */
  pct: number;
  /** While running, the minutes left: `42` below an hour, `H:MM` from an hour up; else `null`. */
  remainingText: string | null;
  /** Whether `remainingText` is in `H:MM` (an hour or more left). */
  hours: boolean;
  /** The device status as given, trimmed. */
  state: string;
}

/** The default `idle` states. */
export const DEFAULT_IDLE = ['off', 'idle', 'standby'];

/** Minutes as `42` below an hour and `H:MM` from an hour up. */
function hm(minutes: number): string {
  const m = Math.round(minutes);
  return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` : String(m);
}

/** What the ring shows for a device status and its remaining and total minutes. */
export function countdownModel(
  status: string,
  rem: number | null,
  tot: number | null,
  idle: string[],
): CountdownModel {
  const dead = status === 'unavailable' || status === 'unknown';
  const key = status.trim().toLowerCase();
  const idleNow = (idle as unknown[]).map((x) => String(x).toLowerCase()).includes(key);
  const running = !dead && !idleNow && rem !== null && rem > 0;
  return {
    status: dead ? 'offline' : running ? 'running' : idleNow ? 'idle' : 'done',
    pct: running && tot ? Math.max(0, Math.min(1, rem / tot)) : 0,
    remainingText: running ? hm(rem) : null,
    // The same rounding as hm(), so 59.5 reads 1:00 in H:MM.
    hours: running && Math.round(rem) >= 60,
    state: status.trim(),
  };
}

export interface CountdownRowModel {
  entity: string;
  /** `label`, or empty. */
  label: string;
  /** The localized state, trimmed; `null` when the entity is missing, unavailable or unknown. */
  value: string | null;
  /** `unit`, else the entity's unit, else empty. */
  unit: string;
}

/** What a detail row shows, from its config and the entity state. */
export function countdownRowModel(
  r: CountdownRow,
  e: HassEntity | undefined,
  hass: HomeAssistant | undefined,
): CountdownRowModel {
  const raw = e?.state ?? 'unavailable';
  const bad = raw === 'unavailable' || raw === 'unknown';
  return {
    entity: r.entity,
    label: r.label ?? '',
    value: bad || !e ? null : localizeState(hass, e).trim(),
    unit: r.unit ?? (e?.attributes.unit_of_measurement as string | undefined) ?? '',
  };
}

/** A number from an entity's state, or `null`. */
function reading(e: HassEntity | undefined): number | null {
  const n = parseFloat(e?.state ?? '');
  return Number.isNaN(n) ? null : n;
}

/**
 * Countdown ring: config, editor, watched entities, the ring and row models and the
 * row's more-info. A card set adds `cardType`, `styles` and `renderBody()`.
 */
export abstract class CountdownCardLogic extends BoberBaseCard<BoberCountdownConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-countdown`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [
        textField('title'),
        textField('source'),
        entityField('remaining_entity'),
        entityField('total_entity'),
        entityField('status_entity'),
      ],
      computeLabel,
      computeHelper: (s: { name: string }) =>
        s.name === 'title'
          ? 'Idle states and rows are edited in YAML (use the code editor).'
          : undefined,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    const entity = firstEntityOf(hass, ['sensor']);
    return {
      type: `custom:${this.cardType}`,
      remaining_entity: entity ?? 'sensor.example',
      status_entity: entity ?? 'sensor.example',
    };
  }

  protected override validateConfig(config: Partial<BoberCountdownConfig>): void {
    if (config.rows != null && !Array.isArray(config.rows)) throw new Error('rows must be a list');
    if (config.idle != null && !Array.isArray(config.idle)) throw new Error('idle must be a list');
    // An empty YAML list item (`- `) parses as null.
    const rows: (CountdownRow | null)[] = config.rows ?? [];
    if (rows.some((r) => !r?.entity)) throw new Error('each row needs an entity');
  }

  protected override watchedEntities(): string[] {
    const c = this.config;
    return [
      c.remaining_entity,
      c.total_entity,
      c.status_entity,
      ...(c.rows ?? []).map((r) => r.entity),
    ].filter((id): id is string => !!id);
  }

  override getCardSize(): number {
    return 3;
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 12, rows: 'auto' };
  }

  /** The ring model; a missing status entity reads `unknown`. */
  protected model(): CountdownModel {
    const c = this.config;
    return countdownModel(
      this.stateObj(c.status_entity)?.state ?? 'unknown',
      reading(this.stateObj(c.remaining_entity)),
      reading(this.stateObj(c.total_entity)),
      c.idle ?? DEFAULT_IDLE,
    );
  }

  /** One model per detail row. */
  protected rows(): CountdownRowModel[] {
    return (this.config.rows ?? []).map((r) =>
      countdownRowModel(r, this.stateObj(r.entity), this.hass),
    );
  }

  /** Opens the more-info dialog of a row's entity. */
  protected openRow(entity: string): void {
    fireMoreInfo(this, entity);
  }
}
