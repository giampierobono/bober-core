import { fireAction } from '../actions';
import { BoberBaseCard } from '../base-card';
import { CLOCK_MS } from '../clock';
import { computeLabel, firstEntity, type HaConfigForm, textField } from '../editor';
import {
  type Ago,
  ago,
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

/**
 * What a row's text is, from its config:
 * - `state`: a plain state or number (localized when numeric) a set may humanize
 *   (underscores, casing);
 * - `value`: a `raw` or `scale`/`decimals` row, to show as it is;
 * - `ago`: a relative time, in `ago` (see below);
 * - `date`: a date and time in the user's profile (see `formatDateTime`).
 */
export type KvKind = 'state' | 'value' | 'ago' | 'date';

export interface KvRowModel {
  /**
   * The value to show, or `null` when it is missing: the row's attribute is missing or
   * empty, or an `ago` row has no value at all. On an `ago` row it is the raw value, shown
   * when it does not parse (`ago` is then `null`); on a `date` row the localized date, or
   * the raw value when it does not parse.
   */
  text: string | null;
  kind: KvKind;
  /** On an `ago` row whose value parses, how long ago it was; else `null`. */
  ago: Ago | null;
  /**
   * The row's `unit`, else the entity's unit on plain state rows; empty when the row's
   * attribute is missing.
   */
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
  const kind: KvKind =
    row.format === 'ago'
      ? 'ago'
      : row.format === 'date'
        ? 'date'
        : row.scale !== undefined || row.decimals !== undefined || row.format === 'raw'
          ? 'value'
          : 'state';
  let text: string | null;
  let when: Ago | null = null;
  if (missing) text = null;
  else if (kind === 'ago') {
    text = value ?? null;
    when = ago(value, now);
  } else if (kind === 'date') text = formatDateTime(hass, raw) ?? raw;
  else if (row.scale !== undefined || row.decimals !== undefined) {
    const n = parseFloat(raw);
    text = Number.isNaN(n) ? raw : formatNumber(hass, n * (row.scale ?? 1), row.decimals ?? 0);
  } else if (kind === 'state') {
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
  return { text, kind, ago: when, unit, status };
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

  protected override validateConfig(config: Partial<BoberKvConfig>): void {
    if (!Array.isArray(config.rows)) throw new Error('rows must be a list');
    // An empty YAML list item (`- `) parses as null.
    const rows: (KvRow | null)[] = config.rows;
    if (rows.some((r) => !r?.entity || !r.label)) {
      throw new Error('each row needs entity and label');
    }
  }

  protected override watchedEntities(): string[] {
    return this.config.rows.map((r) => r.entity);
  }

  /** Relative times (`format: ago`) need a clock to stay current. */
  protected override tickMs(): number | null {
    return this.config.rows.some((r) => r.format === 'ago') ? CLOCK_MS : null;
  }

  override getCardSize(): number {
    return 1 + Math.ceil(this.config.rows.length / 2);
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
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
