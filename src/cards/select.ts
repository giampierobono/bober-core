import { BoberBaseCard } from '../base-card';
import { computeLabel, entityField, firstEntityOf, type HaConfigForm, textField } from '../editor';
import { isUnavailable } from '../format';
import { callService } from '../services';
import type { HassEntity, HomeAssistant } from '../types';

export interface BoberSelectConfig {
  type: string;
  entity?: string;
  name?: string;
  options?: unknown[] | null;
  /** Minimum width of an option button (any CSS length); the card set picks the default. */
  min?: string | null;
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'entity',
  'name',
  'options',
  'min',
] as const satisfies readonly (keyof BoberSelectConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberSelectConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

export interface SelectOption {
  /** The option as Home Assistant knows it; what `select_option` is called with. */
  value: string;
  /** The option as the user reads it (underscores shown as spaces). */
  text: string;
  /** Whether it is the entity's current state. */
  current: boolean;
}

export interface SelectModel {
  entityId: string;
  name: string;
  /** The raw Home Assistant state. */
  state: string;
  /** The state as the user reads it (underscores shown as spaces). */
  stateText: string;
  /** Unavailable or unknown: no option can be chosen. */
  dead: boolean;
  options: SelectOption[];
}

/** Everything a select card shows, or `null` without an entity or its state. */
export function selectModel(
  config: Pick<BoberSelectConfig, 'entity' | 'name' | 'options'>,
  stateObj: HassEntity | undefined,
): SelectModel | null {
  if (!config.entity || !stateObj) return null;
  const attrOptions = stateObj.attributes.options;
  const raw: unknown[] =
    config.options ?? (Array.isArray(attrOptions) ? (attrOptions as unknown[]) : []);
  return {
    entityId: config.entity,
    name: config.name || (stateObj.attributes.friendly_name as string | undefined) || config.entity,
    state: stateObj.state,
    stateText: stateObj.state.replace(/_/g, ' '),
    dead: isUnavailable(stateObj.state),
    options: raw.map((o) => {
      const value = String(o);
      return { value, text: value.replace(/_/g, ' '), current: value === stateObj.state };
    }),
  };
}

/**
 * Segmented selector for `select` / `input_select`: config, editor, entities and the
 * `select_option` service. A card set adds `cardType`, `styles` and `renderBody()`.
 */
export abstract class SelectCardLogic extends BoberBaseCard<BoberSelectConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-select`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [entityField(), textField('name'), textField('min')],
      computeLabel,
      computeHelper: (s: { name: string }) =>
        s.name === 'entity' ? 'Options are edited in YAML (use the code editor).' : undefined,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    const entity = firstEntityOf(hass, ['select', 'input_select']);
    return { type: `custom:${this.cardType}`, entity: entity ?? 'select.example' };
  }

  protected override validateConfig(config: Partial<BoberSelectConfig>): void {
    if (config.options != null && !Array.isArray(config.options)) {
      throw new Error('options must be a list');
    }
  }

  override getCardSize(): number {
    return 2;
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 12, rows: 'auto' };
  }

  /** The card's model, or `null` without an entity or its state. */
  protected model(): SelectModel | null {
    return selectModel(this.config, this.stateObj());
  }

  /** Selects `option` on the entity. */
  protected choose(entityId: string, option: string): void {
    callService(this.hass, entityId.split('.')[0], 'select_option', {
      entity_id: entityId,
      option,
    });
  }
}
