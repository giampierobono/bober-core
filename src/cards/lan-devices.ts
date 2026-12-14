import { BoberBaseCard } from '../base-card';
import {
  computeLabel,
  entityField,
  firstEntityWithAttribute,
  type HaConfigForm,
  textField,
} from '../editor';
import { attributeOf, isItem, type Item } from '../lists';
import type { HomeAssistant } from '../types';
import { type Age, ageOf } from './wg-peers';

export interface BoberLanDevicesConfig {
  type: string;
  entity: string;
  /** The table title; a card set may show its own default when unset or empty. */
  title?: string;
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'entity',
  'title',
] as const satisfies readonly (keyof BoberLanDevicesConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberLanDevicesConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

/** A device as the scanner reports it; every field may be missing or odd. */
export type LanDevice = Item;

/** One device as shown. Texts are `null` when missing or empty. */
export interface LanDeviceModel {
  name: string | null;
  ip: string | null;
  mac: string | null;
  /** What it is, in the scanner's words: `phone`, `tv`, `iot`, ... */
  kind: string | null;
  /** The maker of its network card. */
  vendor: string | null;
  online: boolean;
  /** Age of its last answer; `null` when unknown. */
  seen: Age | null;
}

export interface LanDevicesModel {
  /** In the order of the sensor. */
  devices: LanDeviceModel[];
  /** How many devices are online. */
  online: number;
}

/** `v` when it is a non-empty string, else `null`. */
function textOf(v: unknown): string | null {
  return typeof v === 'string' && v !== '' ? v : null;
}

export function lanDeviceModel(d: LanDevice): LanDeviceModel {
  return {
    name: textOf(d.name),
    ip: textOf(d.ip),
    mac: textOf(d.mac),
    kind: textOf(d.kind),
    vendor: textOf(d.vendor),
    online: d.online === true,
    seen: ageOf(d.last_seen_age),
  };
}

/** The devices of the list. Malformed input (not a list, odd items) yields none. */
export function lanDevicesModel(list: unknown): LanDevicesModel {
  const devices = (Array.isArray(list) ? (list as unknown[]) : [])
    .filter(isItem)
    .map((d) => lanDeviceModel(d));
  return { devices, online: devices.filter((d) => d.online).length };
}

/**
 * Table of the devices on the LAN read from the `devices` attribute of `entity`: config,
 * editor and the model. A card set adds `cardType`, `styles` and `renderBody()`.
 */
export abstract class LanDevicesCardLogic extends BoberBaseCard<BoberLanDevicesConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-lan-devices`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [textField('title'), entityField('entity')],
      computeLabel,
      computeHelper: (s: { name: string }) =>
        s.name === 'entity' ? 'Sensor with a `devices` attribute: a list of devices.' : undefined,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    return {
      type: `custom:${this.cardType}`,
      entity: firstEntityWithAttribute(hass, 'sensor', 'devices') ?? 'sensor.lan_devices',
    };
  }

  protected override validateConfig(config: Partial<BoberLanDevicesConfig>): void {
    if (!config.entity) throw new Error('entity is required');
  }

  override getCardSize(): number {
    return 6;
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 12, rows: 'auto' };
  }

  /**
   * The devices of the configured sensor. `stale` while the sensor has no state: the scan
   * stopped, so who is online is not known.
   */
  protected devicesModel(): LanDevicesModel & { stale: boolean } {
    const id = this.config.entity;
    const state = this.hass?.states[id]?.state;
    return {
      ...lanDevicesModel(attributeOf(this.hass, id, 'devices')),
      stale: state === undefined || state === 'unknown' || state === 'unavailable',
    };
  }
}
