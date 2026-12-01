import { BoberBaseCard } from '../base-card';
import {
  computeLabel,
  entityField,
  firstEntityOf,
  type HaConfigForm,
  numberField,
  selectField,
  textField,
} from '../editor';
import { formatNumber } from '../format';
import type { HassEntity, HomeAssistant, Level } from '../types';

export type SetpointDirection = 'below' | 'above' | 'both';

export interface BoberSetpointConfig {
  type: string;
  entity?: string;
  target_entity?: string;
  title?: string;
  source?: string;
  attribute?: string;
  target_attribute?: string;
  target?: number | null;
  min?: number | null;
  max?: number | null;
  unit?: string | null;
  tolerance?: number | null;
  decimals?: number | null;
  direction?: SetpointDirection;
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'entity',
  'target_entity',
  'title',
  'source',
  'attribute',
  'target_attribute',
  'target',
  'min',
  'max',
  'unit',
  'tolerance',
  'decimals',
  'direction',
] as const satisfies readonly (keyof BoberSetpointConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberSetpointConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

/** A finite number from a config value; `null`, blanks and junk give `fallback`. */
function num(v: unknown, fallback: number): number {
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * The tolerance band: 5 when unset or `null` (a blank YAML key); otherwise
 * the number, with junk and negatives as 0.
 */
function toleranceOf(v: unknown): number {
  return v == null ? 5 : Math.max(0, num(v, 0));
}

/** A numeric state (or attribute) of an entity, or `null`. */
function reading(e: HassEntity | undefined, attribute?: string): number | null {
  const raw = attribute ? e?.attributes[attribute] : e?.state;
  if (raw === null || raw === undefined || raw === '') return null;
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? parseFloat(raw) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** No value, no target, within the tolerance, or off it above / below the target. */
export type SetpointVerdict = 'no-data' | 'no-target' | 'on-target' | 'above' | 'below';

/**
 * Level, distance off target (beyond which direction counts) and verdict.
 * Within the tolerance is `ok`, under twice the tolerance `warn`, beyond that `bad`.
 */
export function setpointLevel(
  v: number | null,
  t: number | null,
  c: { direction?: string | null; tolerance?: number | null },
): { level: Level; off: number; verdict: SetpointVerdict } {
  const tol = toleranceOf(c.tolerance);
  if (v === null) return { level: 'off', off: 0, verdict: 'no-data' };
  if (t === null) return { level: 'ok', off: 0, verdict: 'no-target' };
  const d = v - t;
  const off =
    c.direction === 'below'
      ? Math.max(0, d)
      : c.direction === 'above'
        ? Math.max(0, -d)
        : Math.abs(d);
  const level: Level = off <= tol ? 'ok' : off < 2 * tol ? 'warn' : 'bad';
  const verdict = off <= tol ? 'on-target' : v > t ? 'above' : 'below';
  return { level, off, verdict };
}

export interface SetpointModel {
  /** The current value, or `null` when it is not a number. */
  value: number | null;
  /** `value` with `decimals` in the profile's digits, or `null`. */
  valueText: string | null;
  /** The target (the midpoint of a thermostat's low–high range), or `null`. */
  target: number | null;
  targetText: string | null;
  /** A heat_cool thermostat's low and high setpoints, as texts, or `null`. */
  range: { lowText: string; highText: string } | null;
  /** The unit: config, else the entity's, else empty. */
  unit: string;
  level: Level;
  verdict: SetpointVerdict;
  /** The scale's ends in the profile's digits. */
  minText: string;
  maxText: string;
  /** Positions on the scale, 0–100 (3 decimals); `null` without a value or target. */
  valuePos: number | null;
  targetPos: number | null;
  /** The tolerance band's left edge and width, 0–100; `null` without a target. */
  band: { left: number; width: number } | null;
}

/** Everything a setpoint card shows, from the entity and the target entity. */
export function setpointModel(
  c: Omit<BoberSetpointConfig, 'type'>,
  ent: HassEntity | undefined,
  targetEnt: HassEntity | undefined,
  hass?: HomeAssistant,
): SetpointModel {
  const v = reading(ent, c.attribute || undefined);
  const fixed = c.target === null || c.target === undefined ? null : num(c.target, NaN);
  let t =
    fixed !== null && !Number.isNaN(fixed)
      ? fixed
      : reading(targetEnt, c.target_attribute || undefined);
  // A heat_cool thermostat has a low and a high setpoint but no single `temperature`.
  let range: [number, number] | null = null;
  if (t === null && c.target_attribute === 'temperature') {
    const low = reading(targetEnt, 'target_temp_low');
    const high = reading(targetEnt, 'target_temp_high');
    if (low !== null && high !== null) {
      range = [low, high];
      t = (low + high) / 2;
    }
  }
  const lo = num(c.min, 0);
  const hi = num(c.max, 100);
  // Over a range the default tolerance is half its span, so the whole range is on target.
  const tol =
    range && c.tolerance == null ? Math.abs(range[1] - range[0]) / 2 : toleranceOf(c.tolerance);
  const dir = c.direction === 'below' || c.direction === 'above' ? c.direction : 'both';
  const unit = c.unit || ((ent?.attributes.unit_of_measurement as string | undefined) ?? '');
  const span = hi - lo;
  // A scale with max <= min has no width: every position collapses to 0%.
  const pos = (x: number): number =>
    span > 0 ? +Math.max(0, Math.min(100, ((x - lo) / span) * 100)).toFixed(3) : 0;
  const { level, verdict } = setpointLevel(v, t, { direction: dir, tolerance: tol });
  const f = (x: number): string => formatNumber(hass, x, num(c.decimals, 0));
  let band: SetpointModel['band'] = null;
  if (t !== null) {
    const b0 = pos(dir === 'below' ? lo : t - tol);
    const b1 = pos(dir === 'above' ? hi : t + tol);
    band = { left: b0, width: +(b1 - b0).toFixed(3) };
  }
  return {
    value: v,
    valueText: v === null ? null : f(v),
    target: t,
    targetText: t === null ? null : f(t),
    range: range ? { lowText: f(range[0]), highText: f(range[1]) } : null,
    unit,
    level,
    verdict,
    minText: formatNumber(hass, lo),
    maxText: formatNumber(hass, hi),
    valuePos: v === null ? null : pos(v),
    targetPos: t === null ? null : pos(t),
    band,
  };
}

/**
 * Value against a setpoint on a 0–100% scale with a tolerance band, read-only: config,
 * editor, watched entities and the model. A card set adds `cardType`, `styles` and
 * `renderBody()`.
 */
export abstract class SetpointCardLogic extends BoberBaseCard<BoberSetpointConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-setpoint`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [
        entityField(),
        entityField('target_entity'),
        textField('title'),
        textField('source'),
        textField('attribute'),
        textField('target_attribute'),
        numberField('target'),
        numberField('min'),
        numberField('max'),
        textField('unit'),
        numberField('tolerance', { min: 0 }),
        numberField('decimals', { min: 0, max: 20 }),
        selectField('direction', ['below', 'above', 'both']),
      ],
      computeLabel,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    return {
      type: `custom:${this.cardType}`,
      entity: firstEntityOf(hass, ['sensor']) ?? 'sensor.example',
      target: 50,
    };
  }

  protected override watchedEntities(): string[] {
    const c = this.config;
    return [c.entity, c.target_entity].filter((id): id is string => !!id);
  }

  override getCardSize(): number {
    return 3;
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 12, rows: 'auto' };
  }

  /** The card's model from the current states. */
  protected model(): SetpointModel {
    const c = this.config;
    return setpointModel(c, this.stateObj(), this.stateObj(c.target_entity), this.hass);
  }
}
