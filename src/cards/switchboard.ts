import { fireMoreInfo } from '../actions';
import { BoberBaseCard } from '../base-card';
import { computeLabel, firstEntityOf, type HaConfigForm, textField } from '../editor';
import { formatNumber, isUnavailable } from '../format';
import { callService } from '../services';
import type { HassEntity, HomeAssistant } from '../types';

export interface SwitchboardButton {
  label: string;
  entity: string;
  hold_entity?: string | null;
}

export interface SwitchboardRow {
  label: string;
  entity?: string | null;
  buttons: SwitchboardButton[];
}

export interface BoberSwitchboardConfig {
  type: string;
  title?: string;
  source?: string;
  rows: SwitchboardRow[];
  min?: string;
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'title',
  'source',
  'rows',
  'min',
] as const satisfies readonly (keyof BoberSwitchboardConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberSwitchboardConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

const TOGGLE_DOMAINS = ['switch', 'light', 'input_boolean', 'fan', 'siren'];
const READ_ONLY_DOMAINS = ['binary_sensor', 'sensor'];

const domainOf = (entityId: string): string => entityId.split('.')[0];

/** Service a tap calls: `[domain, 'toggle']`, or `null` for a read-only (sensor) entity. */
export function toggleService(entityId: string): [domain: string, service: string] | null {
  const domain = domainOf(entityId);
  if (READ_ONLY_DOMAINS.includes(domain)) return null;
  return TOGGLE_DOMAINS.includes(domain) ? [domain, 'toggle'] : ['homeassistant', 'toggle'];
}

export interface LightExtra {
  /** Brightness in percent, rounded, in the profile's digits (no `%`), or `null`. */
  brightnessText: string | null;
  /** The light's `[r, g, b]` colour, or `null`. */
  rgb: number[] | null;
}

/** Brightness and colour of a light that is on; both `null` otherwise. */
export function lightExtra(s: HassEntity | undefined, hass?: HomeAssistant): LightExtra {
  const none = { brightnessText: null, rgb: null };
  if (!s || domainOf(s.entity_id) !== 'light' || s.state !== 'on') return none;
  const bri = s.attributes.brightness;
  const rgb = s.attributes.rgb_color;
  return {
    brightnessText:
      typeof bri === 'number' && bri ? formatNumber(hass, Math.round(bri / 2.55), 0) : null,
    rgb: Array.isArray(rgb) && rgb.every((n) => typeof n === 'number') ? rgb : null,
  };
}

export interface SwitchboardButtonModel extends LightExtra {
  label: string;
  entity: string;
  /** The entity a hold (or a read-only tap) opens: `hold_entity`, else `entity`. */
  infoEntity: string;
  /** The state is `on`. */
  on: boolean;
  /** Unavailable, unknown or missing: the button is disabled. */
  dead: boolean;
  /** A sensor: a tap opens more-info instead of toggling. */
  readOnly: boolean;
}

export interface SwitchboardRowModel {
  label: string;
  /** The row entity's tag, or `null` without a row entity. */
  tag: { offline: boolean; state: string } | null;
  buttons: SwitchboardButtonModel[];
}

/** Everything a switchboard row shows, from the current states. */
export function switchboardRowModel(r: SwitchboardRow, hass?: HomeAssistant): SwitchboardRowModel {
  const rs = r.entity ? hass?.states[r.entity]?.state : undefined;
  return {
    label: r.label,
    tag: r.entity ? { offline: isUnavailable(rs), state: rs ?? 'unavailable' } : null,
    buttons: r.buttons.map((b) => {
      const s = hass?.states[b.entity];
      return {
        label: b.label,
        entity: b.entity,
        infoEntity: b.hold_entity || b.entity,
        on: s?.state === 'on',
        dead: isUnavailable(s?.state),
        readOnly: toggleService(b.entity) === null,
        ...lightExtra(s, hass),
      };
    }),
  };
}

/**
 * Rows of toggle buttons: config, editor, watched entities, and the tap (toggle, or more-info
 * on a sensor) and hold (more-info) behaviour. A card set adds `cardType`, `styles` and
 * `renderBody()`.
 */
export abstract class SwitchboardCardLogic extends BoberBaseCard<BoberSwitchboardConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-switchboard`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [textField('title'), textField('source'), textField('min')],
      computeLabel,
      computeHelper: (s: { name: string }) =>
        s.name === 'title' ? 'Rows are edited in YAML (use the code editor).' : undefined,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    const entity = firstEntityOf(hass, ['light', 'switch']) ?? 'light.example';
    return {
      type: `custom:${this.cardType}`,
      rows: [{ label: 'LIGHTS', buttons: [{ label: 'MAIN', entity }] }],
    };
  }

  protected override validateConfig(config: Partial<BoberSwitchboardConfig>): void {
    if (!Array.isArray(config.rows)) throw new Error('rows must be a list');
    // An empty YAML list item (`- `) parses as null.
    const rows: (SwitchboardRow | null)[] = config.rows;
    for (const r of rows) {
      if (!r || !Array.isArray(r.buttons)) throw new Error('each row needs a buttons list');
      if ((r.buttons as (SwitchboardButton | null)[]).some((b) => !b?.entity)) {
        throw new Error('each button needs an entity');
      }
    }
  }

  protected override watchedEntities(): string[] {
    const ids: string[] = [];
    for (const r of this.config.rows) {
      if (r.entity) ids.push(r.entity);
      for (const b of r.buttons) {
        ids.push(b.entity);
        if (b.hold_entity) ids.push(b.hold_entity);
      }
    }
    return ids;
  }

  override getCardSize(): number {
    return 1 + this.config.rows.length;
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 12, rows: 'auto' };
  }

  /** The models of the configured rows. */
  protected rowModels(): SwitchboardRowModel[] {
    return this.config.rows.map((r) => switchboardRowModel(r, this.hass));
  }

  /** A tap: toggles the entity, or opens more-info on a read-only one. */
  protected tapButton(b: SwitchboardButtonModel): void {
    const service = toggleService(b.entity);
    if (service) callService(this.hass, service[0], service[1], { entity_id: b.entity });
    else this.holdButton(b);
  }

  /** A hold: opens more-info of `hold_entity`, else the entity. */
  protected holdButton(b: SwitchboardButtonModel): void {
    fireMoreInfo(this, b.infoEntity);
  }
}
