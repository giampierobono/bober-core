import { BoberBaseCard } from '../base-card';
import {
  computeLabel,
  entityField,
  firstEntityWithAttribute,
  type HaConfigForm,
  textField,
} from '../editor';
import { formatNumber } from '../format';
import { attributeOf, isItem, type Item } from '../lists';
import type { HomeAssistant } from '../types';

export interface BoberWgPeersConfig {
  type: string;
  entity: string;
  /** The table title; a card set may show its own default when unset or empty. */
  title?: string;
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'entity',
  'title',
] as const satisfies readonly (keyof BoberWgPeersConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberWgPeersConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

/** A WireGuard peer as the exporter reports it; every field may be missing or odd. */
export type WgPeer = Item;

/** The peers of every interface, flattened. Malformed input (not lists, odd items) yields none. */
export function wgPeers(interfaces: unknown): WgPeer[] {
  if (!Array.isArray(interfaces)) return [];
  return (interfaces as unknown[]).flatMap((i) =>
    isItem(i) && Array.isArray(i.peers) ? (i.peers as unknown[]).filter(isItem) : [],
  );
}

/** A byte count scaled by 1024: `value` × 1024^`power`. */
export interface ByteSize {
  /** 0 for bytes, 1 for KiB, up to 4 for TiB. */
  power: 0 | 1 | 2 | 3 | 4;
  /**
   * The scaled value in the profile's number format without grouping: no decimals for
   * bytes, one above; no unit.
   */
  text: string;
}

/**
 * `b` bytes scaled by 1024 up to TiB, rolling over when the rounded value reaches 1024
 * (1023.96 KiB is 1.0 MiB). Anything non-numeric counts as 0.
 */
export function byteSize(hass: HomeAssistant | undefined, b: unknown): ByteSize {
  let n = Number(b);
  if (!Number.isFinite(n)) n = 0;
  let power = 0;
  while (Number(n.toFixed(power ? 1 : 0)) >= 1024 && power < 4) {
    n /= 1024;
    power++;
  }
  return {
    power: power as ByteSize['power'],
    text: formatNumber(hass, n, power ? 1 : 0, { grouping: false }),
  };
}

/** A rounded age in its largest fitting unit. */
export interface Age {
  value: number;
  unit: 'second' | 'minute' | 'hour' | 'day';
}

/**
 * An age in seconds as whole seconds (under a minute, never negative), minutes (under an
 * hour), hours (under a day) or days; `null` for anything that is not a finite number.
 */
export function ageOf(s: unknown): Age | null {
  if (typeof s !== 'number' || !Number.isFinite(s)) return null;
  if (s < 60) return { value: Math.round(Math.max(s, 0)), unit: 'second' };
  if (s < 3600) return { value: Math.round(s / 60), unit: 'minute' };
  if (s < 86400) return { value: Math.round(s / 3600), unit: 'hour' };
  return { value: Math.round(s / 86400), unit: 'day' };
}

/** `v` as text when it is a non-empty string or a number, else `null`. */
function textOf(v: unknown): string | null {
  return (typeof v === 'string' && v !== '') || typeof v === 'number' ? String(v) : null;
}

/** One peer as shown. */
export interface WgPeerModel {
  connected: boolean;
  /** The name without the exporter's `peer_` prefix; `null` when not a non-empty string. */
  name: string | null;
  /** The allowed IPs; `null` when missing. */
  ips: string | null;
  /** The endpoint; `null` when missing or `(none)`. */
  endpoint: string | null;
  /** Age of the last handshake; `null` when there was none. */
  handshake: Age | null;
  rx: ByteSize;
  tx: ByteSize;
}

export interface WgPeersModel {
  peers: WgPeerModel[];
  /** How many peers are connected. */
  live: number;
}

/** A peer in the profile of `hass`. */
export function wgPeerModel(hass: HomeAssistant | undefined, p: WgPeer): WgPeerModel {
  return {
    connected: !!p.connected,
    name: typeof p.name === 'string' && p.name !== '' ? p.name.replace(/^peer_/, '') : null,
    ips: textOf(p.allowed_ips),
    endpoint: p.endpoint !== '(none)' ? textOf(p.endpoint) : null,
    handshake: ageOf(p.latest_handshake_age_seconds),
    rx: byteSize(hass, p.transfer_rx),
    tx: byteSize(hass, p.transfer_tx),
  };
}

/** The peers of `interfaces` (see `wgPeers`) in the profile of `hass`. */
export function wgPeersModel(interfaces: unknown, hass?: HomeAssistant): WgPeersModel {
  const peers = wgPeers(interfaces).map((p) => wgPeerModel(hass, p));
  return { peers, live: peers.filter((p) => p.connected).length };
}

/**
 * WireGuard peer table read from the `interfaces` attribute of `entity`: config, editor
 * and the model. A card set adds `cardType`, `styles` and `renderBody()`.
 */
export abstract class WgPeersCardLogic extends BoberBaseCard<BoberWgPeersConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-wg-peers`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [textField('title'), entityField('entity')],
      computeLabel,
      computeHelper: (s: { name: string }) =>
        s.name === 'entity'
          ? 'Sensor with an `interfaces` attribute: a list of interfaces, each with `peers`.'
          : undefined,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    return {
      type: `custom:${this.cardType}`,
      entity: firstEntityWithAttribute(hass, 'sensor', 'interfaces') ?? 'sensor.wireguard_peers',
    };
  }

  protected override validateConfig(config: Partial<BoberWgPeersConfig>): void {
    if (!config.entity) throw new Error('entity is required');
  }

  override getCardSize(): number {
    return 3;
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 12, rows: 'auto' };
  }

  /** The peers of the configured sensor. */
  protected peersModel(): WgPeersModel {
    return wgPeersModel(attributeOf(this.hass, this.config.entity, 'interfaces'), this.hass);
  }
}
