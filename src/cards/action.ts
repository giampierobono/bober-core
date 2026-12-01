import { BoberBaseCard } from '../base-card';
import {
  actionField,
  computeLabel,
  entityField,
  firstEntity,
  type HaConfigForm,
  iconField,
  textField,
} from '../editor';
import type { ActionConfig, HomeAssistant } from '../types';

export interface BoberActionConfig {
  type: string;
  name: string;
  icon?: string;
  /** Icon colour (any CSS colour); the card set picks the default. */
  icon_color?: string;
  entity?: string;
  tap_action: ActionConfig;
  hold_action?: ActionConfig;
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'name',
  'icon',
  'icon_color',
  'entity',
  'tap_action',
  'hold_action',
] as const satisfies readonly (keyof BoberActionConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberActionConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

/**
 * Small command button with a required tap action: config, editor and grid size.
 * A card set adds `cardType`, `styles` and `renderBody()`.
 */
export abstract class ActionCardLogic extends BoberBaseCard<BoberActionConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-action`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [
        textField('name'),
        iconField(),
        textField('icon_color'),
        entityField(),
        actionField('tap_action'),
        actionField('hold_action'),
      ],
      computeLabel,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    const entity = firstEntity(hass);
    const base = { type: `custom:${this.cardType}`, name: 'Action', icon: 'mdi:console' };
    return entity
      ? { ...base, tap_action: { action: 'more-info' }, entity }
      : { ...base, tap_action: { action: 'none' } };
  }

  protected override validateConfig(config: Partial<BoberActionConfig>): void {
    if (!config.tap_action) throw new Error('tap_action is required');
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 6, rows: 1 };
  }
}
