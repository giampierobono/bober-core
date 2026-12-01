import { BoberBaseCard } from '../base-card';
import {
  computeLabel,
  entityField,
  firstEntityWithAttribute,
  type HaConfigForm,
  textField,
} from '../editor';
import { formatNumber } from '../format';
import { attributeOf, type Item, namedItems } from '../lists';
import type { HomeAssistant } from '../types';

export interface BoberDockerTableConfig {
  type: string;
  /** The table title; a card set may show its own default when unset or empty. */
  title?: string;
  containers_entity: string;
  stats_entity?: string;
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'title',
  'containers_entity',
  'stats_entity',
] as const satisfies readonly (keyof BoberDockerTableConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberDockerTableConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

/** One container: the exporter's state joined with its stats. */
export interface DockerRow {
  name: string;
  state: string;
  health: string;
  status: string;
  bad: boolean;
  cpu: number;
  mem: number;
}

/** Totals of the summary line. */
export interface DockerSummary {
  total: number;
  running: number;
  faults: number;
  cpuSum: number;
  memSumMiB: number;
}

/** A finite number, else 0. */
function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** `v` as text, empty for anything that is not a string or a number. */
function text(v: unknown): string {
  return typeof v === 'string' || typeof v === 'number' ? String(v) : '';
}

/**
 * The table rows: `containers` joined by `name` with `stats` (cpu and memory 0
 * when a container has no stats), faults first, then running, then by CPU.
 * Malformed input (not a list, odd items) yields no rows.
 */
export function dockerRows(containers: unknown, stats: unknown): DockerRow[] {
  const by = new Map<string, Item>();
  for (const x of namedItems(stats)) by.set(x.name as string, x);
  const rows = namedItems(containers).map((c): DockerRow => {
    const x = by.get(c.name as string);
    const state = text(c.state).toLowerCase();
    const health = text(c.health).toLowerCase();
    const status = text(c.status);
    const bad =
      state === 'restarting' ||
      health === 'unhealthy' ||
      status.toLowerCase().includes('unhealthy');
    return {
      name: c.name as string,
      state,
      health,
      status,
      bad,
      cpu: num(x?.cpu_percent),
      mem: num(x?.memory_usage_mib),
    };
  });
  return rows.sort(
    (a, b) =>
      Number(b.bad) - Number(a.bad) ||
      Number(b.state === 'running') - Number(a.state === 'running') ||
      b.cpu - a.cpu,
  );
}

/** Counts and sums of the summary line. */
export function dockerSummary(rows: DockerRow[]): DockerSummary {
  return {
    total: rows.length,
    running: rows.filter((r) => r.state === 'running').length,
    faults: rows.filter((r) => r.bad).length,
    cpuSum: rows.reduce((s, r) => s + r.cpu, 0),
    memSumMiB: rows.reduce((s, r) => s + r.mem, 0),
  };
}

/** The kind of a row: `fault` when bad, else `running`, else `other` (exited, created, ...). */
export type DockerRowKind = 'fault' | 'running' | 'other';

/** A row as shown: the joined data plus its kind and its numbers in the profile. */
export interface DockerRowModel extends DockerRow {
  kind: DockerRowKind;
  /** Whether the container is running (a faulty container may still be running). */
  running: boolean;
  /** The health, `null` when the container has none (missing or `none`). */
  healthText: string | null;
  /** CPU percent with one decimal, in the profile's number format, no unit. */
  cpuText: string;
  /** Memory in whole MiB, in the profile's number format without grouping, no unit. */
  memText: string;
}

export interface DockerTableModel {
  rows: DockerRowModel[];
  summary: DockerSummary;
  /** Total CPU percent with one decimal, in the profile's number format, no unit. */
  cpuSumText: string;
  /** Total memory in GiB with two decimals, in the profile's number format without grouping, no unit. */
  memSumGiBText: string;
}

/** The table of `containers` joined with `stats`, with its numbers in the profile of `hass`. */
export function dockerTableModel(
  containers: unknown,
  stats: unknown,
  hass?: HomeAssistant,
): DockerTableModel {
  const joined = dockerRows(containers, stats);
  const summary = dockerSummary(joined);
  return {
    rows: joined.map((r) => {
      const running = r.state === 'running';
      return {
        ...r,
        kind: r.bad ? 'fault' : running ? 'running' : 'other',
        running,
        healthText: r.health && r.health !== 'none' ? r.health : null,
        cpuText: formatNumber(hass, r.cpu, 1),
        memText: formatNumber(hass, Math.round(r.mem), 0, { grouping: false }),
      };
    }),
    summary,
    cpuSumText: formatNumber(hass, summary.cpuSum, 1),
    memSumGiBText: formatNumber(hass, summary.memSumMiB / 1024, 2, { grouping: false }),
  };
}

/**
 * Docker process table read from the `containers` attributes of two sensors: config,
 * editor and the model. A card set adds `cardType`, `styles` and `renderBody()`.
 */
export abstract class DockerTableCardLogic extends BoberBaseCard<BoberDockerTableConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-docker-table`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [textField('title'), entityField('containers_entity'), entityField('stats_entity')],
      computeLabel,
      computeHelper: (s: { name: string }) =>
        s.name === 'containers_entity'
          ? 'Sensors with a `containers` attribute list; stats join by container name.'
          : undefined,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    const first = firstEntityWithAttribute(hass, 'sensor', 'containers');
    return {
      type: `custom:${this.cardType}`,
      containers_entity: first ?? 'sensor.docker_containers',
      stats_entity: 'sensor.docker_container_stats',
    };
  }

  protected override validateConfig(config: Partial<BoberDockerTableConfig>): void {
    if (!config.containers_entity) throw new Error('containers_entity is required');
  }

  protected override watchedEntities(): string[] {
    const c = this.config;
    return [c.containers_entity, c.stats_entity].filter((id): id is string => !!id);
  }

  override getCardSize(): number {
    return 4;
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 12, rows: 'auto' };
  }

  /** The table of the configured sensors; no stats without `stats_entity`. */
  protected tableModel(): DockerTableModel {
    const c = this.config;
    return dockerTableModel(
      attributeOf(this.hass, c.containers_entity, 'containers'),
      attributeOf(this.hass, c.stats_entity, 'containers'),
      this.hass,
    );
  }
}
