import { BoberBaseCard } from '../base-card';
import {
  actionField,
  computeLabel,
  entityField,
  firstEntityOf,
  type HaConfigForm,
  iconField,
  selectField,
  textField,
} from '../editor';
import type { ActionConfig, HomeAssistant } from '../types';

export interface BoberButtonConfig {
  type: string;
  name: string;
  icon?: string;
  icon_color?: string;
  entity?: string;
  size?: 'large' | 'small';
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'name',
  'icon',
  'icon_color',
  'entity',
  'size',
  'tap_action',
  'hold_action',
] as const satisfies readonly (keyof BoberButtonConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberButtonConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

/**
 * Big touch button that is lit while its entity is on: config, editor, default
 * toggle and grid size. A card set adds `cardType`, `styles` and `renderBody()`.
 */
export abstract class ButtonCardLogic extends BoberBaseCard<BoberButtonConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-button`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [
        textField('name'),
        iconField(),
        textField('icon_color'),
        entityField(),
        selectField('size', ['large', 'small']),
        actionField('tap_action'),
      ],
      computeLabel,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    const entity = firstEntityOf(hass, ['light', 'switch', 'input_boolean']);
    return { type: `custom:${this.cardType}`, name: 'Button', ...(entity ? { entity } : {}) };
  }

  /** The compact stacked layout (`size: small`). */
  protected get small(): boolean {
    return this.config.size === 'small';
  }

  /** Whether the entity is on. */
  protected get lit(): boolean {
    return this.stateObj()?.state === 'on';
  }

  protected override defaultActions(): { tap_action?: ActionConfig } {
    return this.config.entity ? { tap_action: { action: 'toggle' } } : {};
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return this.small ? { columns: 3, rows: 2 } : { columns: 6, rows: 1 };
  }
}
