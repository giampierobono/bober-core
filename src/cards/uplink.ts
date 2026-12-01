import { BoberBaseCard } from '../base-card';
import { computeLabel, firstEntityOf, type HaConfigForm, textField } from '../editor';
import { formatNumber, localizeState } from '../format';
import type { ColorClass, HomeAssistant } from '../types';

export interface UplinkNode {
  title?: string;
  /** Static text; wins over `attribute` and the entity state. */
  text?: string;
  entity?: string;
  attribute?: string;
  sub?: string;
  sub_entity?: string;
  sub_attributes?: string[];
}

export interface UplinkRoute {
  ok_entity: string;
  label?: string;
  /** Wire colour (any CSS colour); a card set chooses the default. */
  color?: string;
  /** Colour class of the nodes: `g`, `c`, `a`, `r`, ...; a card set chooses the default. */
  cls?: ColorClass;
  from?: UplinkNode;
  to?: UplinkNode;
}

export interface BoberUplinkConfig {
  type: string;
  /** The card title; a card set may show its own default when unset. */
  title?: string;
  note?: string;
  routes?: UplinkRoute[];
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'title',
  'note',
  'routes',
] as const satisfies readonly (keyof BoberUplinkConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberUplinkConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

/** An empty YAML list item (`- `) parses as null. */
const list = <T>(l: T[] | undefined | null): (T | null)[] => l ?? [];

const stateOf = (hass: HomeAssistant | undefined, id: string | undefined): string | undefined =>
  id ? localizeState(hass, hass?.states[id]) || undefined : undefined;

const attrOf = (
  hass: HomeAssistant | undefined,
  id: string | undefined,
  key: string,
): string | undefined => {
  const v = id ? hass?.states[id]?.attributes[key] : undefined;
  // Falsy values (0, false, '') count as empty.
  if (typeof v === 'number') return v ? formatNumber(hass, v) : undefined;
  return v && typeof v === 'string' ? v : undefined;
};

/**
 * Main value of a node: `text`, else the attribute (numbers in the profile) or the
 * localized state of `entity`; `null` when all of them are empty.
 */
export function nodeValue(hass: HomeAssistant | undefined, nd: UplinkNode | null): string | null {
  const n = nd ?? {};
  return (
    n.text || (n.attribute ? attrOf(hass, n.entity, n.attribute) : stateOf(hass, n.entity)) || null
  );
}

/** Sub values of a node, empty ones skipped: `sub`, the state of `sub_entity`, the `sub_attributes`. */
export function nodeSubParts(hass: HomeAssistant | undefined, nd: UplinkNode | null): string[] {
  const n = nd ?? {};
  return [
    n.sub,
    stateOf(hass, n.sub_entity),
    ...list(n.sub_attributes).map((k) => (k ? attrOf(hass, n.entity, k) : undefined)),
  ].filter((v): v is string => !!v);
}

export interface UplinkNodeModel {
  /** The node's `title`, empty when unset. */
  title: string;
  /** See `nodeValue`. */
  value: string | null;
  /** See `nodeSubParts`. */
  subParts: string[];
}

export interface UplinkRouteModel {
  /** The route as configured (a card set reads its `label`, `color` and `cls`). */
  route: UplinkRoute;
  /** Whether `ok_entity` is `on`. */
  up: boolean;
  from: UplinkNodeModel;
  to: UplinkNodeModel;
}

export interface UplinkModel {
  /** The routes, empty list items skipped. */
  routes: UplinkRouteModel[];
  /** How many routes are down. */
  down: number;
}

function nodeModel(hass: HomeAssistant | undefined, nd: UplinkNode | null | undefined) {
  const n = nd ?? null;
  return { title: n?.title ?? '', value: nodeValue(hass, n), subParts: nodeSubParts(hass, n) };
}

/** The routes of `config` in the state of `hass`. */
export function uplinkModel(
  config: Pick<BoberUplinkConfig, 'routes'>,
  hass: HomeAssistant | undefined,
): UplinkModel {
  const routes = list(config.routes)
    .filter((r) => r !== null)
    .map((r): UplinkRouteModel => ({
      route: r,
      up: stateOf(hass, r.ok_entity) === 'on',
      from: nodeModel(hass, r.from),
      to: nodeModel(hass, r.to),
    }));
  return { routes, down: routes.filter((r) => !r.up).length };
}

/**
 * Network route(s) between two nodes, each up or down: config, editor and the model.
 * A card set adds `cardType`, `styles` and `renderBody()`.
 */
export abstract class UplinkCardLogic extends BoberBaseCard<BoberUplinkConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-uplink`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [textField('title'), textField('note')],
      computeLabel,
      computeHelper: (s: { name: string }) =>
        s.name === 'title' ? 'Routes are edited in YAML (use the code editor).' : undefined,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    const ok = firstEntityOf(hass, ['binary_sensor']);
    return {
      type: `custom:${this.cardType}`,
      title: 'UPLINK.TRACE',
      routes: [
        {
          ok_entity: ok ?? 'binary_sensor.internet_ok',
          label: 'CLEARNET',
          from: { title: 'NODE', text: 'home' },
          to: { title: 'WAN', text: 'internet' },
        },
      ],
    };
  }

  protected override validateConfig(config: Partial<BoberUplinkConfig>): void {
    if (config.routes != null && !Array.isArray(config.routes)) {
      throw new Error('routes must be a list');
    }
  }

  protected override watchedEntities(): string[] {
    const ids: (string | undefined)[] = [];
    for (const r of list(this.config.routes)) {
      if (!r) continue;
      ids.push(r.ok_entity);
      for (const nd of [r.from, r.to]) {
        ids.push(nd?.entity, nd?.sub_entity);
      }
    }
    return ids.filter((id): id is string => !!id);
  }

  override getCardSize(): number {
    return 3;
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 12, rows: 'auto' };
  }

  /** The configured routes in the current state. */
  protected linkModel(): UplinkModel {
    return uplinkModel(this.config, this.hass);
  }
}
