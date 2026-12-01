import { BoberBaseCard } from '../base-card';
import {
  boolField,
  computeLabel,
  entityField,
  firstEntityOf,
  type HaConfigForm,
  textField,
} from '../editor';
import { formatNumber } from '../format';
import { callService } from '../services';
import type { HassEntity, HomeAssistant, Level } from '../types';

export interface BoberVacuumConfig {
  type: string;
  entity?: string;
  title?: string;
  source?: string;
  battery_entity?: string | null;
  charging_entity?: string | null;
  locate?: boolean | null;
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'entity',
  'title',
  'source',
  'battery_entity',
  'charging_entity',
  'locate',
] as const satisfies readonly (keyof BoberVacuumConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberVacuumConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

export type VacuumCommand = 'start' | 'pause' | 'dock' | 'stop' | 'locate';

/** The service each command calls. */
const SERVICE: Record<VacuumCommand, string> = {
  start: 'start',
  pause: 'pause',
  dock: 'return_to_base',
  stop: 'stop',
  locate: 'locate',
};

/**
 * `offline` (unavailable or unknown) and `error` (error or problem) first, then `cleaning`
 * (or mopping), `returning`, `docked` (or charging), else `other`.
 */
export type VacuumStatus = 'offline' | 'error' | 'cleaning' | 'returning' | 'docked' | 'other';

export interface VacuumFlags {
  cleaning: boolean;
  returning: boolean;
  docked: boolean;
  err: boolean;
  dead: boolean;
  status: VacuumStatus;
  /** Battery level: `bad` up to 15, `warn` up to 35, `ok` above, `off` when unknown. */
  batteryLevel: Level;
  disabled: Record<VacuumCommand, boolean>;
}

/** Everything the card derives from the vacuum state and the battery level. */
export function vacuumFlags(state: string, battery: number | null): VacuumFlags {
  const dead = state === 'unavailable' || state === 'unknown';
  const cleaning = state === 'cleaning' || state === 'mopping';
  const returning = state.includes('return');
  const docked = state === 'docked' || state === 'charging';
  const err = state === 'error' || state === 'problem';
  const status: VacuumStatus = dead
    ? 'offline'
    : err
      ? 'error'
      : cleaning
        ? 'cleaning'
        : returning
          ? 'returning'
          : docked
            ? 'docked'
            : 'other';
  const batteryLevel: Level =
    battery === null || Number.isNaN(battery)
      ? 'off'
      : battery <= 15
        ? 'bad'
        : battery <= 35
          ? 'warn'
          : 'ok';
  return {
    cleaning,
    returning,
    docked,
    err,
    dead,
    status,
    batteryLevel,
    disabled: {
      start: dead || cleaning,
      pause: dead || (!cleaning && !returning),
      dock: dead || docked,
      stop: dead || docked,
      locate: dead,
    },
  };
}

export interface VacuumModel extends VacuumFlags {
  entityId: string;
  /** The raw vacuum state. */
  state: string;
  /** The battery percent, or `null` when unknown. */
  battery: number | null;
  /** `battery` rounded, in the profile's digits (no `%`), or `null`. */
  batteryText: string | null;
  /** The charging entity's state, or `null` when unset or empty. */
  charging: string | null;
  /** Whether the locate command is offered. */
  locate: boolean;
}

/**
 * Everything a vacuum card shows, or `null` without an entity or its state. The battery
 * comes from `battery` (the `battery_entity` state) when that entity is configured, else
 * from the vacuum's `battery_level` attribute.
 */
export function vacuumModel(
  config: Pick<BoberVacuumConfig, 'entity' | 'battery_entity' | 'locate'>,
  s: HassEntity | undefined,
  battery: HassEntity | undefined,
  charging: HassEntity | undefined,
  hass?: HomeAssistant,
): VacuumModel | null {
  if (!config.entity || !s) return null;
  const raw = config.battery_entity ? battery?.state : s.attributes.battery_level;
  const parsed = typeof raw === 'string' || typeof raw === 'number' ? parseFloat(String(raw)) : NaN;
  const bat = Number.isNaN(parsed) ? null : parsed;
  return {
    ...vacuumFlags(s.state, bat),
    entityId: config.entity,
    state: s.state,
    battery: bat,
    batteryText: bat === null ? null : formatNumber(hass, Math.round(bat), 0),
    charging: charging?.state || null,
    locate: !!config.locate,
  };
}

/**
 * Robot vacuum panel: config, editor, watched entities and the start / pause / dock / stop /
 * locate services (none while that command is disabled). A card set adds `cardType`,
 * `styles` and `renderBody()`.
 */
export abstract class VacuumCardLogic extends BoberBaseCard<BoberVacuumConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-vacuum`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [
        { name: 'entity', selector: { entity: { domain: 'vacuum' } } },
        textField('title'),
        textField('source'),
        entityField('battery_entity'),
        entityField('charging_entity'),
        boolField('locate'),
      ],
      computeLabel,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    const entity = firstEntityOf(hass, ['vacuum']);
    return { type: `custom:${this.cardType}`, entity: entity ?? 'vacuum.example' };
  }

  override getCardSize(): number {
    return 4;
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 12, rows: 'auto' };
  }

  protected override watchedEntities(): string[] {
    const c = this.config;
    return [c.entity, c.battery_entity, c.charging_entity].filter((id): id is string => !!id);
  }

  /** The card's model, or `null` without an entity or its state. */
  protected model(): VacuumModel | null {
    const c = this.config;
    return vacuumModel(
      c,
      this.stateObj(),
      this.stateObj(c.battery_entity),
      this.stateObj(c.charging_entity),
      this.hass,
    );
  }

  /** Runs `cmd` on the vacuum, unless it is disabled. */
  protected command(m: VacuumModel, cmd: VacuumCommand): void {
    if (m.disabled[cmd]) return;
    callService(this.hass, 'vacuum', SERVICE[cmd], { entity_id: m.entityId });
  }
}
