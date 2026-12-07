import { BoberBaseCard } from '../base-card';
import {
  actionField,
  computeLabel,
  entityField,
  type HaConfigForm,
  iconField,
  selectField,
  textField,
} from '../editor';
import { MARKUP_HELP } from '../markup';
import { TemplateController } from '../template';
import type { ActionConfig } from '../types';

/** The icon animations. */
export type PanelIconAnim = 'spin' | 'float' | 'pulse';

/** Base font scale of the panel; a card set maps each to its sizes. */
export type PanelSize = 's' | 'm' | 'l';

/**
 * A free-form panel. `title`, `source` and `body` each accept plain text or a
 * Home Assistant template (`{{ ... }}` / `{% ... %}`), rendered live. A card set
 * shows `title` as text and `source` and `body` through `renderMarkup`, so a
 * result like `<span class="a">DRYING 12 MIN</span>` keeps its whitelisted tags
 * and classes and anything else shows as text. `icon`, `icon_color` and `icon_anim`
 * work like the tile's: plain text or a template, rendered live.
 */
export interface BoberPanelConfig {
  type: string;
  title?: string;
  source?: string;
  body?: string;
  icon?: string;
  icon_color?: string;
  icon_anim?: PanelIconAnim;
  entity?: string;
  size?: PanelSize | null;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'title',
  'source',
  'body',
  'icon',
  'icon_color',
  'icon_anim',
  'entity',
  'size',
  'tap_action',
  'hold_action',
] as const satisfies readonly (keyof BoberPanelConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberPanelConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

const SIZES: readonly PanelSize[] = ['s', 'm', 'l'];

const ANIMS: readonly PanelIconAnim[] = ['spin', 'float', 'pulse'];

const FIELDS = ['title', 'source', 'body', 'icon', 'icon_color', 'icon_anim'] as const;
/** The options that make up the panel's content; at least one of the first three is required. */
const CONTENT = ['title', 'source', 'body'] as const;
type Field = (typeof FIELDS)[number];

/** An option as text: YAML may give a number; null and unset are empty. */
const text = (value: unknown): string => {
  if (typeof value === 'string') return value;
  return typeof value === 'number' || typeof value === 'boolean' ? String(value) : '';
};

/**
 * Free-form panel: config, editor, size and the live templates of `title`, `source`
 * and `body`. A card set adds `cardType`, `styles` and `renderBody()`.
 */
export abstract class PanelCardLogic extends BoberBaseCard<BoberPanelConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-panel`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [
        textField('title'),
        textField('source', { multiline: true }),
        textField('body', { multiline: true }),
        iconField(),
        textField('icon_color'),
        selectField('icon_anim', [...ANIMS]),
        entityField(),
        selectField('size', [...SIZES]),
        actionField('tap_action'),
        actionField('hold_action'),
      ],
      computeLabel,
      computeHelper: (s: { name: string }) =>
        s.name === 'source' || s.name === 'body' ? MARKUP_HELP : undefined,
    };
  }

  static getStubConfig(): Record<string, unknown> {
    return { type: `custom:${this.cardType}`, title: 'PANEL', body: 'hello' };
  }

  /** One controller per field; idle unless that field is a template. */
  private readonly templates = Object.fromEntries(
    FIELDS.map((key) => [
      key,
      new TemplateController(this, () => ({
        hass: this.hass,
        template: text(this.maybeConfig?.[key]),
      })),
    ]),
  ) as Record<Field, TemplateController>;

  protected override validateConfig(config: Partial<BoberPanelConfig>): void {
    const name = (this.constructor as typeof PanelCardLogic).cardType;
    if (CONTENT.every((key) => text(config[key]) === '')) {
      throw new Error(`${name}: set at least one of title, source, body`);
    }
    const size: unknown = config.size;
    if (size != null && !SIZES.includes(size as PanelSize)) {
      throw new Error(
        `${name}: size must be one of ${SIZES.join(', ')} (got ${JSON.stringify(size)})`,
      );
    }
  }

  /** The configured size, `m` when unset. */
  protected size(): PanelSize {
    return this.config.size ?? 'm';
  }

  /** Whether the panel has a title row: a `title` or a `source` is set. */
  protected hasHead(): boolean {
    return text(this.config.title) !== '' || text(this.config.source) !== '';
  }

  /** Whether the panel has a body: `body` is set. */
  protected hasBody(): boolean {
    return text(this.config.body) !== '';
  }

  /** The latest text of `field`: plain text as is, a template's latest result (`''` before it). */
  protected fieldText(field: Field): string {
    return this.templates[field].value;
  }

  /**
   * The title-row icon with live templates resolved, or `null` when `icon` is empty or
   * its template has not produced a result yet. An `icon_anim` other than spin, float
   * or pulse is `''`.
   */
  iconModel(): { icon: string; color: string; anim: '' | PanelIconAnim } | null {
    const icon = this.fieldText('icon').trim();
    if (icon === '') return null;
    const anim = this.fieldText('icon_anim').trim() as PanelIconAnim;
    return {
      icon,
      color: this.fieldText('icon_color').trim(),
      anim: ANIMS.includes(anim) ? anim : '',
    };
  }

  override getCardSize(): number {
    return this.hasBody() ? 3 : 1;
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 12, rows: 'auto' };
  }
}
