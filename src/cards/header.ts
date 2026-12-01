import { BoberBaseCard } from '../base-card';
import {
  boolField,
  computeLabel,
  entityField,
  firstEntityOf,
  type HaConfigForm,
  textField,
} from '../editor';
import { formatTimestamp, toStateList } from '../format';
import { TemplateController } from '../template';
import type { HomeAssistant } from '../types';

/** An entity that must be in state `ok` (default `on`), or must not be in a `bad` state. */
export interface HeaderCheck {
  entity: string;
  message?: string;
  ok?: string;
  bad?: string[];
}

/**
 * A numeric bound: the message shows at or below `min` / at or above `max`.
 * `min_entity` / `max_entity` (+ `offset`) take the bound from another entity.
 */
export interface HeaderLimit {
  entity: string;
  min?: number;
  max?: number;
  min_entity?: string;
  max_entity?: string;
  offset?: number;
  message?: string;
}

export interface BoberHeaderConfig {
  type: string;
  entity?: string;
  /** The prompt text; a card set may show its own default when unset. */
  prompt?: string;
  /** The command text; a card set may show its own default when unset. */
  command?: string;
  tagline?: string;
  /** Plain text or a Home Assistant template (`{{ ... }}` / `{% ... %}`). */
  meta?: string;
  health_entity?: string;
  checks?: HeaderCheck[];
  limits?: HeaderLimit[];
  problems_entity?: string;
  uptime_entity?: string;
  /** Whether this header asks for the card set's view-wide effect (default true). */
  sweep?: boolean;
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'entity',
  'prompt',
  'command',
  'tagline',
  'meta',
  'health_entity',
  'checks',
  'limits',
  'problems_entity',
  'uptime_entity',
  'sweep',
] as const satisfies readonly (keyof BoberHeaderConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberHeaderConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

/** State of `id`, or `unknown` when the id is empty or the entity is missing. */
function stateOf(hass: HomeAssistant | undefined, id: string | undefined): string {
  const s = id ? hass?.states[id] : undefined;
  return s ? s.state : 'unknown';
}

/** An empty YAML list item (`- `) parses as null. */
const items = <T>(list: T[] | undefined): (T | null)[] => list ?? [];

/** A configured number, or `NaN` when unset. */
function bound(value: unknown): number {
  return value === undefined || value === null || value === '' ? NaN : Number(value);
}

/** Problem states of `problems_entity` that mean "no fault". */
const NO_PROBLEM = ['none', 'unknown', 'unavailable', ''];

/**
 * One issue of the header: a failed check or a crossed limit (`text` is its `message`,
 * else its entity id), or the problems entity's fault (`state` is its raw state).
 */
export type HeaderIssue =
  { kind: 'check' | 'limit'; text: string } | { kind: 'fault'; state: string };

/**
 * The issues the header lists: failed checks, crossed limits and the problems
 * entity's fault, in that order.
 */
export function headerIssues(hass: HomeAssistant | undefined, c: BoberHeaderConfig): HeaderIssue[] {
  const issues: HeaderIssue[] = [];
  for (const check of items(c.checks)) {
    if (!check?.entity) continue;
    const s = stateOf(hass, check.entity);
    const failed = check.bad
      ? toStateList(check.bad).includes(s)
      : s !== (toStateList(check.ok)[0] ?? 'on');
    if (failed) issues.push({ kind: 'check', text: check.message || check.entity });
  }
  for (const l of items(c.limits)) {
    if (!l?.entity) continue;
    const v = parseFloat(stateOf(hass, l.entity));
    const limit = (fixed: unknown, ent: string | undefined): number =>
      ent ? parseFloat(stateOf(hass, ent)) + (bound(l.offset) || 0) : bound(fixed);
    const lo = limit(l.min, l.min_entity);
    const hi = limit(l.max, l.max_entity);
    const below = !Number.isNaN(lo) && v <= lo;
    const above = !Number.isNaN(hi) && v >= hi;
    if (!Number.isNaN(v) && (below || above)) {
      issues.push({ kind: 'limit', text: l.message || l.entity });
    }
  }
  if (c.problems_entity) {
    const fault = stateOf(hass, c.problems_entity);
    if (!NO_PROBLEM.includes(fault)) issues.push({ kind: 'fault', state: fault });
  }
  return issues;
}

/** True without a `health_entity`, or while it is `on`. */
export function headerHealthy(hass: HomeAssistant | undefined, c: BoberHeaderConfig): boolean {
  return !c.health_entity || stateOf(hass, c.health_entity) === 'on';
}

export interface HeaderModel {
  /** Healthy and without issues. */
  ok: boolean;
  issues: HeaderIssue[];
  /** The state of `uptime_entity` (`unknown` when missing); `null` when it is unset. */
  uptime: string | null;
  /** `now` with seconds, in the profile's date and time format. */
  timeText: string;
}

/** What the header shows at `now`, from its config and the entity states. */
export function headerModel(
  hass: HomeAssistant | undefined,
  c: BoberHeaderConfig,
  now: Date,
): HeaderModel {
  const issues = headerIssues(hass, c);
  return {
    ok: headerHealthy(hass, c) && issues.length === 0,
    issues,
    uptime: c.uptime_entity ? stateOf(hass, c.uptime_entity) : null,
    timeText: formatTimestamp(hass, now, true),
  };
}

/**
 * Banner with a global verdict: config, editor, watched entities, the 1 s tick, the
 * live `meta` template and the model. A card set adds `cardType`, `styles`,
 * `renderBody()` and any view-wide effect it draws for `sweep`.
 */
export abstract class HeaderCardLogic extends BoberBaseCard<BoberHeaderConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-header`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [
        textField('prompt'),
        textField('command'),
        textField('tagline'),
        textField('meta'),
        entityField('health_entity'),
        entityField('problems_entity'),
        entityField('uptime_entity'),
        boolField('sweep'),
      ],
      computeLabel,
      computeHelper: (s: { name: string }) =>
        s.name === 'prompt'
          ? 'Checks and limits are edited in YAML (use the code editor).'
          : undefined,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    const health = firstEntityOf(hass, ['binary_sensor']);
    return {
      type: `custom:${this.cardType}`,
      health_entity: health ?? 'binary_sensor.healthy',
    };
  }

  /** Renders `meta` when it is a template. */
  private readonly meta = new TemplateController(this, () => ({
    hass: this.hass,
    template: this.maybeConfig?.meta,
  }));

  protected override validateConfig(config: Partial<BoberHeaderConfig>): void {
    if (config.checks !== undefined && !Array.isArray(config.checks)) {
      throw new Error('checks must be a list');
    }
    if (config.limits !== undefined && !Array.isArray(config.limits)) {
      throw new Error('limits must be a list');
    }
  }

  protected override watchedEntities(): string[] {
    const c = this.config;
    const ids = [c.entity, c.health_entity, c.problems_entity, c.uptime_entity];
    for (const check of items(c.checks)) ids.push(check?.entity);
    for (const l of items(c.limits)) ids.push(l?.entity, l?.min_entity, l?.max_entity);
    return ids.filter((id): id is string => !!id);
  }

  /** The timestamp shows seconds. */
  protected override tickMs(): number {
    return 1000;
  }

  override getCardSize(): number {
    return 3;
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 'full', rows: 'auto' };
  }

  /**
   * Whether `health_entity` exists and is not `on`. Unlike {@link headerHealthy}, a
   * missing health entity is not down.
   */
  protected healthDown(): boolean {
    const id = this.config.health_entity;
    const h = id ? this.hass?.states[id] : undefined;
    return !!h && h.state !== 'on';
  }

  /** The latest text of `meta`: plain text as is, a template's latest result. */
  protected metaText(): string {
    return this.meta.value;
  }

  /** The model now. */
  protected model(): HeaderModel {
    return headerModel(this.hass, this.config, new Date());
  }
}
