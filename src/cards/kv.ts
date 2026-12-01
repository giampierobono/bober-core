import { fireAction } from '../actions';
import { BoberBaseCard } from '../base-card';
import { CLOCK_MS } from '../clock';
import { computeLabel, firstEntity, type HaConfigForm, textField } from '../editor';
import {
  formatAgo,
  formatDateTime,
  formatNumber,
  isNumericEntity,
  localizeNumeric,
  toStateList,
  valueText,
} from '../format';
import type { HassEntity, HomeAssistant } from '../types';

export interface KvRow {
  entity: string;
  label: string;
  attribute?: string;
  format?: 'ago' | 'date' | 'raw';
  scale?: number;
  decimals?: number;
  unit?: string;
  good?: string[];
  bad?: string[];
}

export interface BoberKvConfig {
  type: string;
  title?: string;
  source?: string;
  rows: KvRow[];
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'title',
  'source',
  'rows',
] as const satisfies readonly (keyof BoberKvConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [Exclude<keyof BoberKvConfig, 'type' | (typeof CONFIG_KEYS)[number]>] extends [
    never,
  ]
    ? true
    : false,
> = T;

/**
 * `good` / `bad` when the raw value is in the row's `good` / `bad` list (in that order),
 * `dead` when it is unavailable, unknown or missing, else `normal`.
 */
export type KvStatus = 'good' | 'bad' | 'dead' | 'normal';

export interface KvRowModel {
  /** The value to show; `null` when the row's attribute is missing or empty. */
  text: string | null;
  /**
   * Whether `text` is a plain state or number a set may humanize (underscores, casing);
   * `false` for `ago`, `date`, `raw` and `scale`/`decimals` rows.
   */
  humanize: boolean;
  /** The row's `unit`, else the entity's unit on plain state rows; empty when `text` is null. */
  unit: string;
  status: KvStatus;
}

/**
 * The model of one key/value row. Numbers on the scale/decimals path and plain numeric
 * states use the locale of `hass` (see `formatNumber`), and `date` rows its date and time
 * format (see `formatDateTime`).
 */
export function kvRowModel(
  row: KvRow,
  s: HassEntity | undefined,
  now: number,
  hass?: HomeAssistant,
): KvRowModel {
  const v = row.attribute ? s?.attributes[row.attribute] : s?.state;
  const missing = !!row.attribute && (v === undefined || v === null || v === '');
  const value = valueText(v);
  // A missing value is matched as `--` against the good/bad lists, as it always has been.
  const raw = missing ? '--' : (value ?? 'unavailable');
  let text: string | null;
  let humanize = false;
  if (missing) text = null;
  else if (row.format === 'ago') text = formatAgo(value, now);
  else if (row.format === 'date') text = formatDateTime(hass, raw);
  else if (row.scale !== undefined || row.decimals !== undefined) {
    const n = parseFloat(raw);
    text = Number.isNaN(n) ? raw : formatNumber(hass, n * (row.scale ?? 1), row.decimals ?? 0);
  } else if (row.format !== 'raw') {
    // Only real numbers are localized: a numeric entity's raw state, or a number-typed
    // attribute. Text that merely looks numeric (a year, a port, a version) is left alone,
    // and the value is HA's raw one, so it is never formatted twice.
    const numeric = row.attribute
      ? typeof v === 'number' && Number.isFinite(v)
      : s !== undefined && isNumericEntity(s);
    text = !numeric
      ? raw
      : typeof v === 'number'
        ? formatNumber(hass, v)
        : localizeNumeric(hass, raw);
    humanize = true;
  } else text = raw;
  const status: KvStatus = toStateList(row.good).includes(raw)
    ? 'good'
    : toStateList(row.bad).includes(raw)
      ? 'bad'
      : ['unavailable', 'unknown', '--'].includes(raw)
        ? 'dead'
        : 'normal';
  const unit = missing
    ? ''
    : (row.unit ??
      (row.attribute || row.format === 'ago' || row.format === 'date'
        ? ''
        : ((s?.attributes.unit_of_measurement as string | undefined) ?? '')));
  return { text, humanize, unit, status };
}

/**
 * Key/value list: config, editor, watched entities, the clock of `ago` rows and the
 * row models. A card set adds `cardType`, `styles` and `renderBody()`.
 */
export abstract class KvCardLogic extends BoberBaseCard<BoberKvConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-kv`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [textField('title'), textField('source')],
      computeLabel,
      computeHelper: (s: { name: string }) =>
        s.name === 'title' ? 'Rows are edited in YAML (use the code editor).' : undefined,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    const entity = firstEntity(hass, ['sensor']);
    return {
      type: `custom:${this.cardType}`,
      title: 'STATUS',
      rows: entity ? [{ entity, label: 'Value' }] : [],
    };
  }

  protected validateConfig(config: Partial<BoberKvConfig>): void {
    if (!Array.isArray(config.rows)) throw new Error('rows must be a list');
    // An empty YAML list item (`- `) parses as null.
    const rows: (KvRow | null)[] = config.rows;
    if (rows.some((r) => !r?.entity || !r.label)) {
      throw new Error('each row needs entity and label');
    }
  }

  protected watchedEntities(): string[] {
    return this.config.rows.map((r) => r.entity);
  }

  /** Relative times (`format: ago`) need a clock to stay current. */
  protected tickMs(): number | null {
    return this.config.rows.some((r) => r.format === 'ago') ? CLOCK_MS : null;
  }

  getCardSize(): number {
    return 1 + Math.ceil(this.config.rows.length / 2);
  }

  getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 12, rows: 'auto' };
  }

  /** The model of `row` at `now`. */
  protected rowModel(row: KvRow, now: number): KvRowModel {
    return kvRowModel(row, this.hass?.states[row.entity], now, this.hass);
  }

  /** Opens the more-info dialog of `row`'s entity, from the row element `e` came from. */
  protected openRow(e: Event, row: KvRow): void {
    fireAction(
      e.currentTarget as HTMLElement,
      { entity: row.entity, tap_action: { action: 'more-info' } },
      'tap',
    );
  }

  /** Enter or Space on a row opens it, like a button. */
  protected onRowKey(e: KeyboardEvent, row: KvRow): void {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    this.openRow(e, row);
  }
}
