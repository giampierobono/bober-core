import { BoberBaseCard } from '../base-card';
import { computeLabel, firstEntityOf, type HaConfigForm, textField } from '../editor';
import { formatNumber } from '../format';
import { callService } from '../services';
import { TemplateController } from '../template';
import type { HassEntity, HomeAssistant } from '../types';

export interface CoverRow {
  label?: string | null;
  entity: string;
  auto_entity?: string | null;
  lock_entity?: string | null;
}

export interface BoberCoversConfig {
  type: string;
  title?: string;
  /** Plain text or a Home Assistant template (`{{ ... }}`). */
  source?: string;
  rows: CoverRow[];
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'title',
  'source',
  'rows',
] as const satisfies readonly (keyof BoberCoversConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberCoversConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

export interface CoverModel {
  /** Position 0–100, or `null` when the cover reports none. */
  pos: number | null;
  /** `pos` rounded, in the digits of the profile (no `%`), or `null` with no position. */
  posText: string | null;
  /** The raw Home Assistant state (`unavailable` when the entity is missing). */
  state: string;
  /** `offline` when unavailable or unknown, `moving` while opening or closing, else by position. */
  status: 'offline' | 'moving' | 'open' | 'closed';
  disabled: Record<'open' | 'stop' | 'close', boolean>;
}

/** A cover command: `open` calls `cover.open_cover`, and so on. */
export type CoverCommand = 'open' | 'stop' | 'close';

/** A row's cover model with the state of its optional toggles. */
export interface CoverRowModel extends CoverModel {
  /** The lock entity is `on` (false without one). The cover buttons are then disabled. */
  locked: boolean;
  /** The auto entity is `on` (false without one). */
  autoOn: boolean;
}

/** Everything a cover row shows, from the cover entity and whether its lock is on. */
export function coverModel(
  stateObj: HassEntity | undefined,
  locked: boolean,
  hass?: HomeAssistant,
): CoverModel {
  const state = stateObj?.state ?? 'unavailable';
  const dead = state === 'unavailable' || state === 'unknown';
  const raw = stateObj?.attributes.current_position;
  let pos: number | null = null;
  if (raw != null && raw !== '' && !Number.isNaN(Number(raw))) pos = Number(raw);
  else if (state === 'open') pos = 100;
  else if (state === 'closed') pos = 0;
  const moving = state === 'opening' || state === 'closing';
  const status = dead ? 'offline' : moving ? 'moving' : pos !== null && pos > 0 ? 'open' : 'closed';
  const off = dead || locked;
  return {
    pos,
    posText: pos === null ? null : formatNumber(hass, Math.round(pos), 0),
    state,
    status,
    disabled: {
      open: off || (pos !== null && pos >= 100),
      stop: off,
      close: off || (pos !== null && pos <= 0),
    },
  };
}

/**
 * Rows with a position bar, open / stop / close buttons and optional auto and lock
 * toggles: config, editor, entities and services. A card set adds `cardType`,
 * `styles` and `renderBody()`.
 */
export abstract class CoversCardLogic extends BoberBaseCard<BoberCoversConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-covers`. */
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
    const entity = firstEntityOf(hass, ['cover']) ?? 'cover.example';
    return { type: `custom:${this.cardType}`, rows: [{ label: 'COVER', entity }] };
  }

  protected override validateConfig(config: Partial<BoberCoversConfig>): void {
    if (!Array.isArray(config.rows)) throw new Error('rows must be a list');
    const rows: (CoverRow | null)[] = config.rows;
    if (rows.some((r) => !r?.entity)) throw new Error('each row needs an entity');
  }

  protected override watchedEntities(): string[] {
    const ids: string[] = [];
    for (const r of this.config.rows) {
      ids.push(r.entity);
      if (r.auto_entity) ids.push(r.auto_entity);
      if (r.lock_entity) ids.push(r.lock_entity);
    }
    return ids;
  }

  override getCardSize(): number {
    return 1 + this.config.rows.length * 2;
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 12, rows: 'auto' };
  }

  /** Toggles an auto or lock entity: `switch.toggle` for switches, else `homeassistant.toggle`. */
  protected toggle(id: string): void {
    callService(this.hass, id.split('.')[0] === 'switch' ? 'switch' : 'homeassistant', 'toggle', {
      entity_id: id,
    });
  }

  /** The row's model: the cover, whether its lock is on and whether its auto toggle is on. */
  protected rowModel(r: CoverRow): CoverRowModel {
    const on = (id?: string | null): boolean => this.stateObj(id)?.state === 'on';
    const locked = on(r.lock_entity);
    return {
      ...coverModel(this.stateObj(r.entity), locked, this.hass),
      locked,
      autoOn: on(r.auto_entity),
    };
  }

  /** Calls `cover.open_cover`, `cover.stop_cover` or `cover.close_cover` on `entity`. */
  protected coverCommand(entity: string, cmd: CoverCommand): void {
    callService(this.hass, 'cover', `${cmd}_cover`, { entity_id: entity });
  }

  /** The row's label, else the cover's friendly name, else its entity id. */
  protected rowName(r: CoverRow): string {
    if (r.label) return r.label;
    const friendly = this.stateObj(r.entity)?.attributes.friendly_name;
    return typeof friendly === 'string' && friendly !== '' ? friendly : r.entity;
  }

  /** `source` as plain text or a Home Assistant template. */
  protected readonly source = new TemplateController(this, () => ({
    hass: this.hass,
    template: this.maybeConfig?.source,
  }));
}
