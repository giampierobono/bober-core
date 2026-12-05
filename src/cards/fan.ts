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
import type { HassEntity, HomeAssistant } from '../types';

export interface BoberFanConfig {
  type: string;
  entity?: string;
  title?: string;
  source?: string;
  presets?: string[] | null;
  speeds?: boolean | null;
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'entity',
  'title',
  'source',
  'presets',
  'speeds',
] as const satisfies readonly (keyof BoberFanConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [Exclude<keyof BoberFanConfig, 'type' | (typeof CONFIG_KEYS)[number]>] extends [
    never,
  ]
    ? true
    : false,
> = T;

/** `offline` when unavailable or unknown, `on`, else `standby`. */
export type FanStatus = 'offline' | 'on' | 'standby';

/** What the fan runs on: off, a preset, a manual percentage, or on without a percentage. */
export type FanMode = 'off' | 'preset' | 'manual' | 'on';

export interface FanModel {
  entityId: string;
  on: boolean;
  dead: boolean;
  status: FanStatus;
  mode: FanMode;
  /** The percentage, 0 when missing. */
  pct: number;
  /** `pct` rounded, in the profile's digits (no `%`). */
  pctText: string;
  /** The usable `percentage_step`, or 0. */
  step: number;
  /** Number of speed steps; 0 when the fan has no usable `percentage_step`. */
  n: number;
  /** Current speed step, 0..n. */
  lvl: number;
  /** The active preset, raw; empty when none. */
  preset: string;
  /** The presets to offer: config, else the entity's `preset_modes`, as text. */
  presets: string[];
  /** Whether the speed buttons are shown: steps exist and `speeds` is not `false`. */
  speeds: boolean;
}

/** Everything a fan card shows, or `null` without an entity or its state. */
export function fanModel(
  config: Pick<BoberFanConfig, 'entity' | 'presets' | 'speeds'>,
  s: HassEntity | undefined,
  hass?: HomeAssistant,
): FanModel | null {
  if (!config.entity || !s) return null;
  const a = s.attributes;
  const on = s.state === 'on';
  const dead = s.state === 'unavailable' || s.state === 'unknown';
  const pct = Number(a.percentage) || 0;
  const step = Number(a.percentage_step) || 0;
  const n = step > 0 && step < 100 ? Math.round(100 / step) : 0;
  const lvl = n && pct ? Math.round(pct / step) : 0;
  const preset = typeof a.preset_mode === 'string' ? a.preset_mode : '';
  const attr: unknown = a.preset_modes;
  return {
    entityId: config.entity,
    on,
    dead,
    status: dead ? 'offline' : on ? 'on' : 'standby',
    mode: !on ? 'off' : preset ? 'preset' : pct ? 'manual' : 'on',
    pct,
    pctText: formatNumber(hass, pct, 0),
    step,
    n,
    lvl,
    preset,
    // YAML may give numbers (`presets: [1, 2]`); Home Assistant wants text.
    presets: (config.presets ?? (Array.isArray(attr) ? attr : [])).map(String),
    speeds: config.speeds !== false && n > 0,
  };
}

/** The percentage the speed button of step `i` (1-based) asks for. */
export function speedPercent(i: number, step: number): number {
  // HA truncates the upper boundary of each discrete speed (e.g. 2 of 3 is 66%).
  // Recover the count first because integrations can report a rounded percentage_step.
  const speedCount = Math.round(100 / step);
  return Math.min(100, Math.floor((100 * i) / speedCount));
}

/**
 * Fan panel: config, editor, and the power, speed and preset services (none while the fan
 * is offline). A card set adds `cardType`, `styles` and `renderBody()`.
 */
export abstract class FanCardLogic extends BoberBaseCard<BoberFanConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-fan`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [entityField(), textField('title'), textField('source'), boolField('speeds')],
      computeLabel,
      computeHelper: (s: { name: string }) =>
        s.name === 'entity' ? 'Presets are edited in YAML (use the code editor).' : undefined,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    const entity = firstEntityOf(hass, ['fan']);
    return { type: `custom:${this.cardType}`, entity: entity ?? 'fan.example' };
  }

  protected override validateConfig(config: Partial<BoberFanConfig>): void {
    if (config.presets != null && !Array.isArray(config.presets)) {
      throw new Error('presets must be a list');
    }
  }

  override getCardSize(): number {
    return 3;
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 12, rows: 'auto' };
  }

  /** The card's model, or `null` without an entity or its state. */
  protected model(): FanModel | null {
    return fanModel(this.config, this.stateObj(), this.hass);
  }

  private call(m: FanModel, service: string, extra: Record<string, unknown> = {}): void {
    if (m.dead) return;
    callService(this.hass, 'fan', service, { entity_id: m.entityId, ...extra });
  }

  /** Turns the fan off when on, on when off. */
  protected togglePower(m: FanModel): void {
    this.call(m, m.on ? 'turn_off' : 'turn_on');
  }

  /** Sets the speed of step `i` (1-based). */
  protected setSpeed(m: FanModel, i: number): void {
    this.call(m, 'set_percentage', { percentage: speedPercent(i, m.step) });
  }

  /** Sets the preset `p`. */
  protected setPreset(m: FanModel, p: string): void {
    this.call(m, 'set_preset_mode', { preset_mode: p });
  }
}
