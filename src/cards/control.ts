import { BoberBaseCard } from '../base-card';
import {
  actionField,
  computeLabel,
  entityField,
  firstEntityOf,
  type HaConfigForm,
  iconField,
  textField,
} from '../editor';
import { formatEntityNumber } from '../format';
import type { ActionConfig, HassEntity, HomeAssistant } from '../types';

export interface BoberControlConfig {
  type: string;
  entity: string;
  name?: string;
  icon?: string;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'entity',
  'name',
  'icon',
  'tap_action',
  'hold_action',
] as const satisfies readonly (keyof BoberControlConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberControlConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

export interface ControlModel {
  /** The configured name, else the friendly name, else the entity id. */
  name: string;
  /** The raw Home Assistant state (`unavailable` when the entity is missing). */
  state: string;
  /** The state as the user reads it: a number in the entity's precision and locale, else the state. */
  valueText: string;
  /** The unit of measurement, or `null` when there is none. */
  unit: string | null;
}

/** Everything a control row shows, from its entity (`undefined` when missing). */
export function controlModel(
  config: Pick<BoberControlConfig, 'entity' | 'name'>,
  stateObj: HassEntity | undefined,
  hass?: HomeAssistant,
): ControlModel {
  const friendly = stateObj?.attributes.friendly_name as string | undefined;
  const unit = stateObj?.attributes.unit_of_measurement as string | undefined;
  return {
    name: config.name ?? friendly ?? config.entity,
    state: stateObj?.state ?? 'unavailable',
    valueText: stateObj ? formatEntityNumber(hass, stateObj) : 'unavailable',
    unit: unit || null,
  };
}

/**
 * Compact control row with icon, name and current state: config, editor, default
 * toggle / more-info and grid size. A card set adds `cardType`, `styles` and `renderBody()`.
 */
export abstract class ControlCardLogic extends BoberBaseCard<BoberControlConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-control`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [
        entityField(),
        textField('name'),
        iconField(),
        actionField('tap_action'),
        actionField('hold_action'),
      ],
      computeLabel,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    const entity = firstEntityOf(hass, ['light', 'switch', 'input_boolean', 'fan']);
    return { type: `custom:${this.cardType}`, entity: entity ?? 'light.example' };
  }

  protected override validateConfig(config: Partial<BoberControlConfig>): void {
    if (!config.entity) throw new Error('entity is required');
  }

  protected override defaultActions(): { tap_action: ActionConfig; hold_action: ActionConfig } {
    return { tap_action: { action: 'toggle' }, hold_action: { action: 'more-info' } };
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 6, rows: 1 };
  }

  /** The row's model for the current entity. */
  protected model(): ControlModel {
    return controlModel(this.config, this.stateObj(), this.hass);
  }
}
