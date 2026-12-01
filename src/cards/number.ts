import { BoberBaseCard } from '../base-card';
import {
  computeLabel,
  entityField,
  firstEntityOf,
  type HaConfigForm,
  numberField,
  textField,
} from '../editor';
import { formatNumber } from '../format';
import { callService } from '../services';
import type { HassEntity, HomeAssistant } from '../types';

export interface BoberNumberConfig {
  type: string;
  entity?: string;
  name?: string;
  step?: number | null;
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'entity',
  'name',
  'step',
] as const satisfies readonly (keyof BoberNumberConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberNumberConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

/** `v + delta` clamped to `[lo, hi]` and rounded to `dec` decimals (no float drift). */
export function nextValue(v: number, delta: number, lo: number, hi: number, dec: number): number {
  return Math.min(hi, Math.max(lo, +(v + delta).toFixed(dec)));
}

/** A finite number from an attribute; anything else (null, text, missing) is unbounded. */
function bound(v: unknown, fallback: number): number {
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/** Positive finite step, or undefined. */
function stepOf(v: unknown): number | undefined {
  const n = v === null || v === undefined || v === '' ? NaN : Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

export interface NumberModel {
  entityId: string;
  name: string;
  /** The value, or `null` when the state is not a number. */
  value: number | null;
  /** `value` in the digits of the profile with the step's decimals, or `null` without a value. */
  valueText: string | null;
  /** The unit of measurement, or `null` when there is none. */
  unit: string | null;
  /** The step: config, else the entity's attribute, else 1. */
  step: number;
  /** The lowest and highest value, or `null` when both are not finite (unbounded). */
  range: { min: number; max: number } | null;
  /** Whether stepping down / up is possible. */
  canDecrease: boolean;
  canIncrease: boolean;
  /** The value after stepping by `delta` (`step` or `-step`), or `null` without a value. */
  next(delta: number): number | null;
}

/** Everything a number card shows, or `null` without an entity or its state. */
export function numberModel(
  config: Pick<BoberNumberConfig, 'entity' | 'name' | 'step'>,
  stateObj: HassEntity | undefined,
  hass?: HomeAssistant,
): NumberModel | null {
  if (!config.entity || !stateObj) return null;
  const a = stateObj.attributes;
  const v = parseFloat(stateObj.state);
  const dead = Number.isNaN(v);
  const step = stepOf(config.step) ?? stepOf(a.step) ?? 1;
  const lo = bound(a.min, -Infinity);
  const hi = bound(a.max, Infinity);
  const dec = (String(step).split('.')[1] ?? '').length;
  return {
    entityId: config.entity,
    name: config.name || (a.friendly_name as string | undefined) || config.entity,
    value: dead ? null : v,
    valueText: dead ? null : formatNumber(hass, v, dec),
    unit:
      typeof a.unit_of_measurement === 'string' && a.unit_of_measurement !== ''
        ? a.unit_of_measurement
        : null,
    step,
    range: Number.isFinite(lo) && Number.isFinite(hi) ? { min: lo, max: hi } : null,
    canDecrease: !dead && !(v <= lo),
    canIncrease: !dead && !(v >= hi),
    next: (delta) => (dead ? null : nextValue(v, delta, lo, hi, dec)),
  };
}

/**
 * Stepper for `number` / `input_number`: config, editor, entities and the `set_value`
 * service. A card set adds `cardType`, `styles` and `renderBody()`.
 */
export abstract class NumberCardLogic extends BoberBaseCard<BoberNumberConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-number`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [entityField(), textField('name'), numberField('step')],
      computeLabel,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    const entity = firstEntityOf(hass, ['number', 'input_number']);
    return { type: `custom:${this.cardType}`, entity: entity ?? 'number.example' };
  }

  override getCardSize(): number {
    return 2;
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 12, rows: 'auto' };
  }

  /** The card's model, or `null` without an entity or its state. */
  protected model(): NumberModel | null {
    return numberModel(this.config, this.stateObj(), this.hass);
  }

  /** Steps the value by `delta` (`step` or `-step`), clamped; does nothing without a number. */
  protected stepBy(m: NumberModel, delta: number): void {
    const value = m.next(delta);
    if (value === null) return;
    callService(this.hass, m.entityId.split('.')[0], 'set_value', {
      entity_id: m.entityId,
      value,
    });
  }
}
