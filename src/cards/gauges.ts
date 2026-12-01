import { BoberBaseCard } from '../base-card';
import { computeLabel, firstEntityOf, type HaConfigForm, textField } from '../editor';
import { formatNumber, formatRate, localizeState } from '../format';
import type { ColorClass, HomeAssistant, Level } from '../types';

export interface GaugeItem {
  entity: string;
  label?: string;
  max?: number;
  unit?: string;
  warn?: number | null;
  bad?: number | null;
  invert?: boolean;
}

export interface GaugeFooter {
  label?: string;
  entity?: string;
  entities?: string[];
  unit?: string;
  format?: 'text' | 'rate';
  /** A markup colour class for the values; the card set applies it. */
  cls?: ColorClass;
  decimals?: number;
}

export interface BoberGaugesConfig {
  type: string;
  title?: string;
  source?: string;
  items: GaugeItem[];
  footer?: GaugeFooter[];
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'title',
  'source',
  'items',
  'footer',
] as const satisfies readonly (keyof BoberGaugesConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberGaugesConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

/** Level of a gauge value: `off` without a value, else `bad`/`warn` at or past the thresholds. */
export function gaugeLevel(val: number | null, it: GaugeItem): Level {
  if (val === null) return 'off';
  // A blank YAML value (`warn:`) is null: no threshold.
  const hit = (t: number | null | undefined): boolean =>
    t != null && (it.invert ? val <= t : val >= t);
  if (hit(it.bad)) return 'bad';
  if (hit(it.warn)) return 'warn';
  return 'ok';
}

/** Filled fraction of the ring, 0..1; `null` is empty. */
export function gaugePct(val: number | null, max = 100): number {
  if (val === null) return 0;
  return Math.max(0, Math.min(1, val / (max || 100)));
}

/** A number from the state of `id`, or `null`. */
function reading(hass: HomeAssistant | undefined, id: string): number | null {
  const v = parseFloat(hass?.states[id]?.state ?? '');
  return Number.isNaN(v) ? null : v;
}

export interface GaugeModel {
  level: Level;
  /** Filled fraction of the ring, 0..1. */
  pct: number;
  /** The value rounded, in the profile's number format; `null` without a numeric state. */
  valueText: string | null;
  /** The configured `unit`, or `null` when unset (the card set picks its default). */
  unit: string | null;
  /** `label`, or empty. */
  label: string;
}

/** What one ring shows, from its item and the entity state. */
export function gaugeModel(it: GaugeItem, hass: HomeAssistant | undefined): GaugeModel {
  const val = reading(hass, it.entity);
  return {
    level: gaugeLevel(val, it),
    pct: gaugePct(val, it.max),
    valueText: val === null ? null : formatNumber(hass, Math.round(val), 0),
    unit: it.unit ?? null,
    label: it.label ?? '',
  };
}

export interface GaugeFooterModel {
  /** `label`, or empty. */
  label: string;
  /**
   * One text per entity (`entities`, else `entity`): a byte rate for `format: rate`, the
   * number with `decimals`, else the localized state. `null` when there is nothing to show
   * (a missing entity, or a rate that is not a number).
   */
  values: (string | null)[];
  /** `unit`, or empty. */
  unit: string;
  /** The configured colour class, or `null` when unset (the card set picks its default). */
  cls: ColorClass | null;
}

/** What one footer entry shows, from its config and the entity states. */
export function gaugeFooterModel(
  f: GaugeFooter,
  hass: HomeAssistant | undefined,
): GaugeFooterModel {
  const value = (id: string): string | null => {
    const n = reading(hass, id);
    if (f.format === 'rate') {
      return n === null || !Number.isFinite(n) ? null : formatRate(hass, n);
    }
    if (f.decimals !== undefined && n !== null) return formatNumber(hass, n, f.decimals);
    const s = hass?.states[id];
    return s ? localizeState(hass, s) : null;
  };
  const ids = f.entities ?? (f.entity ? [f.entity] : []);
  return { label: f.label ?? '', values: ids.map(value), unit: f.unit ?? '', cls: f.cls ?? null };
}

/** An empty YAML list item (`- `) parses as null. */
const list = <T>(l: T[] | undefined): (T | null)[] => l ?? [];

/**
 * Row of ring gauges with an optional footer of values: config, editor, watched
 * entities and the models. A card set adds `cardType`, `styles` and `renderBody()`.
 */
export abstract class GaugesCardLogic extends BoberBaseCard<BoberGaugesConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-gauges`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [textField('title'), textField('source')],
      computeLabel,
      computeHelper: (s: { name: string }) =>
        s.name === 'title'
          ? 'Items and footer are edited in YAML (use the code editor).'
          : undefined,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    const entity = firstEntityOf(hass, ['sensor']);
    return {
      type: `custom:${this.cardType}`,
      title: 'GAUGES',
      items: [{ entity: entity ?? 'sensor.example', label: 'VALUE', warn: 70, bad: 90 }],
    };
  }

  protected validateConfig(config: Partial<BoberGaugesConfig>): void {
    if (!Array.isArray(config.items)) throw new Error('items must be a list');
    const items: (GaugeItem | null)[] = config.items;
    if (items.some((i) => !i?.entity)) throw new Error('each item needs an entity');
    if (config.footer !== undefined && !Array.isArray(config.footer)) {
      throw new Error('footer must be a list');
    }
  }

  protected watchedEntities(): string[] {
    const ids = this.config.items.map((i) => i.entity);
    for (const f of list(this.config.footer)) {
      if (!f) continue;
      if (f.entity) ids.push(f.entity);
      ids.push(...(f.entities ?? []));
    }
    return ids;
  }

  getCardSize(): number {
    return 3;
  }

  getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 12, rows: 'auto' };
  }

  /** One model per item, in order. */
  protected gauges(): GaugeModel[] {
    return this.config.items.map((it) => gaugeModel(it, this.hass));
  }

  /** One model per footer entry, empty entries skipped. */
  protected footer(): GaugeFooterModel[] {
    return list(this.config.footer)
      .filter((f) => f !== null)
      .map((f) => gaugeFooterModel(f, this.hass));
  }
}
