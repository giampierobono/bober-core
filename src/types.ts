export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
  last_changed: string;
  last_updated: string;
}

/** Slice of an entity registry display entry (`hass.entities[id]`). */
export interface HassEntityRegistryDisplay {
  entity_id: string;
  display_precision?: number;
  device_id?: string;
  area_id?: string;
  hidden?: boolean;
  entity_category?: string;
  [key: string]: unknown;
}

/** Slice of an area registry entry (`hass.areas[id]`). */
export interface HassArea {
  area_id: string;
  name: string;
  icon?: string;
  floor_id?: string;
}

/** Slice of a device registry entry (`hass.devices[id]`). */
export interface HassDevice {
  id: string;
  area_id?: string;
  name?: string;
  name_by_user?: string;
}

/** Slice of a floor registry entry (`hass.floors[id]`). */
export interface HassFloor {
  floor_id: string;
  name: string;
  level?: number;
}

/** Unsubscribes a websocket subscription; Home Assistant returns a promise. */
export type HassUnsubscribe = () => Promise<void> | void;

/** Minimal slice of `hass.connection` (home-assistant-js-websocket's `Connection`). */
export interface HassConnection {
  /**
   * Sends `message` and calls `callback` with every event of the subscription.
   * Resolves with the unsubscribe function once Home Assistant accepts it, and
   * rejects when Home Assistant refuses it (e.g. a template syntax error).
   */
  subscribeMessage(
    callback: (message: unknown) => void,
    message: Record<string, unknown>,
  ): Promise<HassUnsubscribe>;
}

/** Minimal slice of the Home Assistant frontend object that the cards use. */
export interface HomeAssistant {
  states: Record<string, HassEntity>;
  /** The websocket connection; always set in Home Assistant, often absent in tests. */
  connection?: HassConnection;
  callService(domain: string, service: string, data?: Record<string, unknown>): Promise<unknown>;
  /**
   * The user's locale settings. `number_format` is `language` (default), `system`,
   * `none`, `comma_decimal`, `decimal_comma`, `space_comma` or `quote_decimal`;
   * `date_format` is `language`, `system`, `DMY`, `MDY` or `YMD`; `time_format` is
   * `language`, `system`, `12` or `24`.
   */
  locale?: {
    language: string;
    number_format?: string;
    date_format?: string;
    time_format?: string;
    [key: string]: unknown;
  };
  /** Entity registry display entries (`display_precision` set in the entity settings). */
  entities?: Record<string, HassEntityRegistryDisplay>;
  /** Area, device and floor registries; any of them may be missing or empty. */
  areas?: Record<string, HassArea>;
  devices?: Record<string, HassDevice>;
  floors?: Record<string, HassFloor>;
  /** Instance settings; only the temperature unit is read. */
  config?: {
    unit_system?: { temperature?: unknown; [key: string]: unknown };
    [key: string]: unknown;
  };
  themes?: Record<string, unknown>;
  user?: { id: string; name: string; is_admin: boolean; [key: string]: unknown };
}

/** Standard Home Assistant action configuration. */
export interface ActionConfig {
  action: 'more-info' | 'toggle' | 'perform-action' | 'navigate' | 'url' | 'none' | 'assist';
  entity?: string;
  perform_action?: string;
  service?: string;
  data?: Record<string, unknown>;
  target?: Record<string, unknown>;
  navigation_path?: string;
  url_path?: string;
  confirmation?: boolean | { text?: string; exemptions?: { user: string }[] };
  [key: string]: unknown;
}

export type Level = 'ok' | 'warn' | 'bad' | 'off';

/** Colour class: green, cyan, amber, red, dim, white. */
export type ColorClass = 'g' | 'c' | 'a' | 'r' | 'd' | 'w';
