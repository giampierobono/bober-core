import { BoberBaseCard } from '../base-card';
import { computeLabel, type HaConfigForm, textField } from '../editor';
import { formatNumber } from '../format';
import type { ColorClass, HomeAssistant } from '../types';

export interface MatrixRow {
  label: string;
  entities: (string | null)[];
  unit?: string | null;
  scale?: number | null;
  decimals?: number | null;
  /** A markup colour class for the row's numbers; the card set applies it. */
  cls?: ColorClass | null;
}

export interface BoberMatrixConfig {
  type: string;
  title?: string;
  source?: string;
  columns: string[];
  rows: MatrixRow[];
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'title',
  'source',
  'columns',
  'rows',
] as const satisfies readonly (keyof BoberMatrixConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberMatrixConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

/**
 * One matrix cell: the state scaled by `scale` and formatted with `decimals` in the
 * locale of `hass`; `null` when there is no id, no state or the state is not numeric.
 */
export function matrixCell(
  row: MatrixRow,
  entityId: string | null | undefined,
  hass: HomeAssistant | undefined,
): string | null {
  const state = entityId ? hass?.states[entityId]?.state : undefined;
  const v = parseFloat(state ?? '');
  if (Number.isNaN(v)) return null;
  return formatNumber(hass, v * (row.scale ?? 1), row.decimals ?? 0);
}

/**
 * Number table, one row per metric and one column per period: config, editor and the
 * watched cell entities. A card set adds `cardType`, `styles` and `renderBody()`.
 */
export abstract class MatrixCardLogic extends BoberBaseCard<BoberMatrixConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-matrix`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [textField('title'), textField('source')],
      computeLabel,
      computeHelper: (s: { name: string }) =>
        s.name === 'title'
          ? 'Columns and rows are edited in YAML (use the code editor).'
          : undefined,
    };
  }

  static getStubConfig(): Record<string, unknown> {
    return {
      type: `custom:${this.cardType}`,
      title: 'STATS',
      columns: ['TODAY', 'WEEK'],
      rows: [],
    };
  }

  protected override validateConfig(config: Partial<BoberMatrixConfig>): void {
    if (!Array.isArray(config.columns)) throw new Error('columns must be a list');
    if (!Array.isArray(config.rows)) throw new Error('rows must be a list');
    const rows: (MatrixRow | null)[] = config.rows;
    if (rows.some((r) => !r || !Array.isArray(r.entities))) {
      throw new Error('each row needs an entities list');
    }
  }

  protected override watchedEntities(): string[] {
    return this.config.rows.flatMap((r) => r.entities.filter((e): e is string => !!e));
  }

  override getCardSize(): number {
    return 1 + Math.ceil((this.config.rows.length + 1) / 2);
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 12, rows: 'auto' };
  }

  /** The cell of `row` for `entityId`, or `null` (see {@link matrixCell}). */
  protected cell(row: MatrixRow, entityId: string | null): string | null {
    return matrixCell(row, entityId, this.hass);
  }

  /** The number of columns, at least 1. */
  protected columnCount(): number {
    return Math.max(this.config.columns.length, 1);
  }
}
