import { BoberBaseCard } from '../base-card';
import {
  actionField,
  boolField,
  computeLabel,
  entityField,
  firstEntity,
  type HaConfigForm,
  iconField,
  numberField,
  selectField,
  textField,
} from '../editor';
import { formatEntityNumber, isUnavailable, joinValueUnit, toStateList } from '../format';
import { isTemplate, TemplateController } from '../template';
import type { ActionConfig, HassEntity, HomeAssistant, Level } from '../types';

/**
 * `label`, `value`, `sub`, `level`, `icon`, `icon_color` and `icon_anim` also
 * accept a Home Assistant template (`{{ ... }}`), rendered live.
 */
export interface BoberTileConfig {
  type: string;
  entity?: string;
  label?: string;
  value?: string;
  sub?: string;
  unit?: string;
  decimals?: number;
  level?: Level;
  warn?: number | null;
  bad?: number | null;
  invert?: boolean;
  good_states?: string[];
  bad_states?: string[];
  icon?: string;
  icon_color?: string;
  icon_anim?: 'spin' | 'float' | 'pulse';
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'entity',
  'label',
  'value',
  'sub',
  'unit',
  'decimals',
  'level',
  'warn',
  'bad',
  'invert',
  'good_states',
  'bad_states',
  'icon',
  'icon_color',
  'icon_anim',
  'tap_action',
  'hold_action',
] as const satisfies readonly (keyof BoberTileConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [Exclude<keyof BoberTileConfig, 'type' | (typeof CONFIG_KEYS)[number]>] extends [
    never,
  ]
    ? true
    : false,
> = T;

const LEVELS: readonly Level[] = ['ok', 'warn', 'bad', 'off'];

/** Options that may be a Home Assistant template. */
const TEMPLATED = ['label', 'value', 'sub', 'level', 'icon', 'icon_color', 'icon_anim'] as const;
type Templated = (typeof TEMPLATED)[number];

/** Resolves the status level of a tile from its config and entity state. */
export function resolveLevel(cfg: BoberTileConfig, s?: HassEntity): Level {
  if (cfg.level) return cfg.level;
  if (!cfg.entity) return 'ok';
  if (!s || isUnavailable(s.state)) return 'off';
  if (toStateList(cfg.bad_states).includes(s.state)) return 'bad';
  if (toStateList(cfg.good_states).includes(s.state)) return 'ok';
  const v = parseFloat(s.state);
  if (!Number.isNaN(v)) {
    if (cfg.invert) {
      if (cfg.bad != null && v <= cfg.bad) return 'bad';
      if (cfg.warn != null && v <= cfg.warn) return 'warn';
    } else {
      if (cfg.bad != null && v >= cfg.bad) return 'bad';
      if (cfg.warn != null && v >= cfg.warn) return 'warn';
    }
  }
  return 'ok';
}

export interface TileModel {
  level: Level;
  /** `label`, else the entity's friendly name, else the entity id, else empty. */
  label: string;
  /**
   * `value` when set, else the entity's number in the profile's format joined with
   * `unit` (or the entity's unit); `null` when there is no `value` and the entity is
   * missing or unavailable.
   */
  value: string | null;
  /** `sub`, or empty. */
  sub: string;
}

/** What a tile shows, from its (template-resolved) config and entity state. */
export function tileModel(
  c: BoberTileConfig,
  s: HassEntity | undefined,
  hass?: HomeAssistant,
): TileModel {
  let value: string | null;
  if (c.value !== undefined) value = c.value;
  else if (!s || isUnavailable(s.state)) value = null;
  else {
    const unit = c.unit ?? (s.attributes.unit_of_measurement as string | undefined) ?? '';
    value = joinValueUnit(formatEntityNumber(hass, s, c.decimals), unit);
  }
  return {
    level: resolveLevel(c, s),
    label: c.label ?? (s?.attributes.friendly_name as string | undefined) ?? c.entity ?? '',
    value,
    sub: c.sub ?? '',
  };
}

/**
 * Status tile: config, editor, level rules and the live templates of its options.
 * A card set adds `cardType`, `styles` and `renderBody()`.
 */
export abstract class TileCardLogic extends BoberBaseCard<BoberTileConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-tile`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [
        entityField(),
        textField('label'),
        textField('sub'),
        textField('unit'),
        numberField('decimals', { min: 0, max: 6, step: 1 }),
        numberField('warn'),
        numberField('bad'),
        boolField('invert'),
        iconField(),
        textField('icon_color'),
        selectField('icon_anim', ['spin', 'float', 'pulse']),
        actionField('tap_action'),
      ],
      computeLabel,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    const entity = firstEntity(hass, ['sensor']);
    return { type: `custom:${this.cardType}`, ...(entity ? { entity } : {}), label: 'Tile' };
  }

  /** One controller per templatable option; idle unless that option is a template. */
  private readonly templates = Object.fromEntries(
    TEMPLATED.map((key) => [
      key,
      new TemplateController(this, () => ({ hass: this.hass, template: this.templateOf(key) })),
    ]),
  ) as Record<Templated, TemplateController>;

  private templateOf(key: Templated): string | undefined {
    const value = this.maybeConfig?.[key];
    return isTemplate(value) ? value : undefined;
  }

  /** The config with each templated option replaced by its latest result. */
  protected resolved(): BoberTileConfig {
    const c: BoberTileConfig = { ...this.config };
    const out = c as unknown as Record<Templated, string | undefined>;
    for (const key of TEMPLATED) {
      if (this.templateOf(key) !== undefined) out[key] = this.templates[key].value.trim();
    }
    if (this.templateOf('level') !== undefined && !LEVELS.includes(c.level ?? 'off')) {
      c.level = 'off';
    }
    return c;
  }

  protected override validateConfig(config: Partial<BoberTileConfig>): void {
    const level: unknown = config.level;
    if (level !== undefined && !isTemplate(level) && !LEVELS.includes(level as Level)) {
      throw new Error(`level must be one of ${LEVELS.join(', ')} (got ${JSON.stringify(level)})`);
    }
  }

  protected override defaultActions(): { tap_action: ActionConfig } {
    return { tap_action: { action: 'more-info' } };
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 6, rows: 2 };
  }

  /** The tile's model, from the resolved config. */
  protected model(c: BoberTileConfig = this.resolved()): TileModel {
    return tileModel(c, this.stateObj(), this.hass);
  }
}
