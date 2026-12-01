import { BoberBaseCard } from '../base-card';
import {
  actionField,
  computeLabel,
  entityField,
  firstEntityWithAttribute,
  type HaConfigForm,
  iconField,
  textField,
} from '../editor';
import { formatNumber } from '../format';
import { attributeOf, isItem, namedItems } from '../lists';
import type { ActionConfig, HomeAssistant } from '../types';

export interface BoberRestartButtonConfig {
  type: string;
  name?: string;
  icon?: string;
  container_name?: string;
  containers_entity: string;
  stats_entity: string;
  icon_color?: string;
  border_color?: string;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'name',
  'icon',
  'container_name',
  'containers_entity',
  'stats_entity',
  'icon_color',
  'border_color',
  'tap_action',
  'hold_action',
] as const satisfies readonly (keyof BoberRestartButtonConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberRestartButtonConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

/** `alarm` while restarting or unhealthy, `running` when running, `other` otherwise. */
export type ContainerStatus = 'alarm' | 'running' | 'other';

export interface ContainerModel {
  /** The container state, lower-cased; `unknown` when neither sensor lists it. */
  state: string;
  /** The health, lower-cased, or `null` when it is missing or `none`. */
  health: string | null;
  status: ContainerStatus;
  /** CPU percent with one decimal in the profile's digits (no `%`), or `null` when not numeric. */
  cpuText: string | null;
  /** Memory in MiB, rounded, in the profile's digits without grouping (no unit), or `null`. */
  memText: string | null;
  /** The uptime from the status without its `Up ` prefix, or `null` when empty. */
  uptime: string | null;
}

/** Non-empty string, else undefined. */
const str = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined);

/** `fmt(n)` of a numeric value (a number or numeric string), `null` for anything else. */
function numeric(v: unknown, fmt: (n: number) => string): string | null {
  if (v == null || v === '' || typeof v === 'object' || typeof v === 'boolean') return null;
  const n = Number(v);
  return Number.isFinite(n) ? fmt(n) : null;
}

/**
 * The state, health, cpu, memory and uptime of the container `name`, from the `containers`
 * lists of the two sensors. Malformed lists give state `unknown` and no numbers; never throws.
 */
export function containerModel(
  name: string,
  containers: unknown,
  stats: unknown,
  hass?: HomeAssistant,
): ContainerModel {
  const stat = namedItems(stats).find((c) => c.name === name) ?? {};
  const info = namedItems(containers).find((c) => c.name === name) ?? {};
  const state = (str(info.state) ?? str(stat.state) ?? 'unknown').toLowerCase();
  const health = (str(info.health) ?? '').toLowerCase();
  const bad = state === 'restarting' || health === 'unhealthy';
  const up = (str(info.status) ?? '').replace(/^Up /, '');
  return {
    state,
    health: health && health !== 'none' ? health : null,
    status: bad ? 'alarm' : state === 'running' ? 'running' : 'other',
    cpuText: numeric(stat.cpu_percent, (n) => formatNumber(hass, n, 1)),
    memText: numeric(stat.memory_usage_mib, (n) =>
      formatNumber(hass, Math.round(n), 0, { grouping: false }),
    ),
    uptime: up || null,
  };
}

const TAP_HELP =
  'No default: the card never calls a service itself. Choose "Perform action" and add a ' +
  'confirmation in YAML, e.g. `tap_action: {action: perform-action, perform_action: ' +
  'rest_command.docker_restart, data: {name: web}, confirmation: {text: "Restart web?"}}`. ' +
  'Home Assistant asks first and runs it.';

/**
 * Container restart button: config, editor, the two watched sensors, the default hold
 * (more-info of the containers sensor) and the container's model. The card never calls a
 * service itself; a restart is the user's `tap_action` with its confirmation. A card set adds
 * `cardType`, `styles` and `renderBody()`.
 */
export abstract class RestartButtonCardLogic extends BoberBaseCard<BoberRestartButtonConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-restart-button`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [
        textField('name'),
        iconField(),
        textField('container_name'),
        entityField('containers_entity'),
        entityField('stats_entity'),
        textField('icon_color'),
        textField('border_color'),
        actionField('tap_action'),
        actionField('hold_action'),
      ],
      computeLabel,
      computeHelper: (s: { name: string }) => {
        switch (s.name) {
          case 'container_name':
            return 'Container to show; defaults to `tap_action.data.name`.';
          case 'containers_entity':
            return 'Sensor with a `containers` attribute: [{name, state, health, status}].';
          case 'stats_entity':
            return 'Sensor with a `containers` attribute: [{name, cpu_percent, memory_usage_mib}].';
          case 'tap_action':
            return TAP_HELP;
          case 'hold_action':
            return 'Default: more-info of the containers sensor.';
          default:
            return undefined;
        }
      },
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    return {
      type: `custom:${this.cardType}`,
      name: 'Restart',
      container_name: 'my-container',
      containers_entity:
        firstEntityWithAttribute(hass, 'sensor', 'containers') ?? 'sensor.docker_containers',
      stats_entity: 'sensor.docker_container_stats',
    };
  }

  protected override validateConfig(config: Partial<BoberRestartButtonConfig>): void {
    if (!config.containers_entity) throw new Error('containers_entity is required');
    if (!config.stats_entity) throw new Error('stats_entity is required');
  }

  protected override watchedEntities(): string[] {
    return [this.config.containers_entity, this.config.stats_entity];
  }

  protected override defaultActions(): { hold_action: ActionConfig } {
    return { hold_action: { action: 'more-info', entity: this.config.containers_entity } };
  }

  override getCardSize(): number {
    return 1;
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 6, rows: 1 };
  }

  /** `container_name`, else the `name` in the tap action's data. */
  protected containerName(): string {
    const c = this.config;
    const data: unknown = c.tap_action?.data;
    return c.container_name || (isItem(data) ? (str(data.name) ?? '') : '');
  }

  /** The model of the shown container, from the two sensors. */
  protected model(): ContainerModel {
    const c = this.config;
    return containerModel(
      this.containerName(),
      attributeOf(this.hass, c.containers_entity, 'containers'),
      attributeOf(this.hass, c.stats_entity, 'containers'),
      this.hass,
    );
  }
}
