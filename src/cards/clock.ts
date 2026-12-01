import type { PropertyDeclarations, PropertyValues } from 'lit';

import { BoberBaseCard } from '../base-card';
import { computeLabel, type HaConfigForm, textField } from '../editor';
import { MARKUP_HELP } from '../markup';
import { TemplateController } from '../template';
import type { ActionConfig } from '../types';

/**
 * Wall-tablet clock: the time, the date and a free-form `body` (weather and
 * indoor lines), plus a full-screen night overlay while `night_entity` is `on`.
 */
export interface BoberClockConfig {
  type: string;
  entity?: string;
  /** Plain text or a Home Assistant template; a card set renders it through `renderMarkup`. */
  body?: string;
  /** `input_boolean` / `binary_sensor`: the night overlay shows while it is `on`. */
  night_entity?: string;
  /** Tokens of {@link formatClockTokens}; default `HH:mm`. */
  time_format?: string | null;
  /** Tokens of {@link formatClockTokens}; default `ddd D MMMM`. */
  date_format?: string | null;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'entity',
  'body',
  'night_entity',
  'time_format',
  'date_format',
  'tap_action',
  'hold_action',
] as const satisfies readonly (keyof BoberClockConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberClockConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

export const DEFAULT_TIME_FORMAT = 'HH:mm';
export const DEFAULT_DATE_FORMAT = 'ddd D MMMM';

/** How long a tap hides the night overlay. */
export const NIGHT_HIDE_MS = 60_000;

/** English names (`en-GB`). */
const names = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('en-GB', options);
  return (d: Date) => f.format(d);
};
const WEEKDAY_SHORT = names({ weekday: 'short' });
const WEEKDAY_LONG = names({ weekday: 'long' });
const MONTH_SHORT = names({ month: 'short' });
const MONTH_LONG = names({ month: 'long' });

const pad = (n: number) => String(n).padStart(2, '0');
const hour12 = (d: Date) => d.getHours() % 12 || 12;

const TOKENS: Record<string, (d: Date) => string> = {
  YYYY: (d) => String(d.getFullYear()),
  MMMM: MONTH_LONG,
  MMM: MONTH_SHORT,
  MM: (d) => pad(d.getMonth() + 1),
  M: (d) => String(d.getMonth() + 1),
  dddd: WEEKDAY_LONG,
  ddd: WEEKDAY_SHORT,
  DD: (d) => pad(d.getDate()),
  D: (d) => String(d.getDate()),
  HH: (d) => pad(d.getHours()),
  H: (d) => String(d.getHours()),
  hh: (d) => pad(hour12(d)),
  h: (d) => String(hour12(d)),
  mm: (d) => pad(d.getMinutes()),
  A: (d) => (d.getHours() < 12 ? 'AM' : 'PM'),
};

/** `[literal]` or a token, longest first. */
const TOKEN_RE = /\[([^\]]*)\]|YYYY|MMMM|MMM|MM|M|dddd|ddd|DD|D|HH|H|hh|h|mm|A/g;

/**
 * Formats `d` with a small token set (local time, English names): `YYYY`;
 * `MMMM` (December), `MMM` (Dec), `MM` (12), `M`; `dddd` (Tuesday), `ddd`
 * (Tue); `DD` (01), `D`; `HH` (00-23), `H`; `hh` (01-12), `h`; `mm`; `A`
 * (AM/PM). Text in `[...]` is literal; any other character is kept as is.
 */
export function formatClockTokens(d: Date, format: string): string {
  return format.replace(
    TOKEN_RE,
    (token, literal: string | undefined) =>
      // TOKEN_RE matches a literal or a key of TOKENS, nothing else.
      literal ?? TOKENS[token](d),
  );
}

const TIME_HELP = `Tokens: HH H (24 h), hh h (12 h), mm, A (AM/PM), [text] literal. Default ${DEFAULT_TIME_FORMAT}.`;
const DATE_HELP = `Tokens: dddd ddd (weekday), D DD (day), MMMM MMM MM M (month), YYYY, [text] literal. Default ${DEFAULT_DATE_FORMAT}.`;

/** An option as text: YAML may give a number; null and unset are empty. */
const text = (value: unknown): string => {
  if (typeof value === 'string') return value;
  return typeof value === 'number' || typeof value === 'boolean' ? String(value) : '';
};

/**
 * Wall clock: config, editor, the 10 s tick, the time and date texts, the live `body`
 * template and the night overlay's show/hide behaviour. A card set adds `cardType`,
 * `styles`, `renderBody()` and the overlay markup (bound to `onNightClick` and
 * `onNightKey`, shown while `showNight()`).
 */
export abstract class ClockCardLogic extends BoberBaseCard<BoberClockConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-clock`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [
        textField('body', { multiline: true }),
        {
          name: 'night_entity',
          selector: { entity: { domain: ['input_boolean', 'binary_sensor'] } },
        },
        textField('time_format'),
        textField('date_format'),
      ],
      computeLabel,
      computeHelper: (s: { name: string }) =>
        ({ body: MARKUP_HELP, time_format: TIME_HELP, date_format: DATE_HELP })[s.name],
    };
  }

  static getStubConfig(): Record<string, unknown> {
    return { type: `custom:${this.cardType}` };
  }

  /** Renders `body` when it is a template. */
  private readonly body = new TemplateController(this, () => ({
    hass: this.hass,
    template: text(this.maybeConfig?.body),
  }));

  /** Merged by Lit with the base card's reactive properties. */
  static override properties: PropertyDeclarations = { nightHidden: { state: true } };

  /** True for {@link NIGHT_HIDE_MS} after a tap on the night overlay. */
  declare private nightHidden: boolean;

  constructor() {
    super();
    // Set here, not as a field initialiser: a field would shadow Lit's accessor.
    this.nightHidden = false;
  }

  private hideTimer?: ReturnType<typeof setTimeout>;

  protected override validateConfig(config: Partial<BoberClockConfig>): void {
    const name = (this.constructor as typeof ClockCardLogic).cardType;
    for (const key of ['time_format', 'date_format'] as const) {
      const v: unknown = config[key];
      if (v != null && typeof v !== 'string') throw new Error(`${name}: ${key} must be text`);
    }
  }

  protected override watchedEntities(): string[] {
    const c = this.config;
    return [c.entity, c.night_entity].filter((id): id is string => !!id);
  }

  /** The time shows minutes, so a 10 s tick is enough. */
  protected override tickMs(): number {
    return 10_000;
  }

  override getCardSize(): number {
    return 5;
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 6, rows: 'auto' };
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.resetNight();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    // The entity turned off (or went away): drop a pending hide, so the next
    // `on` shows the overlay at once.
    if (!this.isNight()) this.resetNight();
  }

  private isNight(): boolean {
    const id = this.config.night_entity;
    return !!id && this.hass?.states[id]?.state === 'on';
  }

  /** Whether the night overlay shows: `night_entity` is `on` and no tap hid it. */
  protected showNight(): boolean {
    return this.isNight() && !this.nightHidden;
  }

  /** Clears the hide timeout and shows the overlay again (while night). */
  private resetNight(): void {
    if (this.hideTimer !== undefined) clearTimeout(this.hideTimer);
    this.hideTimer = undefined;
    this.nightHidden = false;
  }

  private hideNight(): void {
    this.resetNight();
    this.nightHidden = true;
    this.hideTimer = setTimeout(() => {
      this.hideTimer = undefined;
      this.nightHidden = false;
    }, NIGHT_HIDE_MS);
  }

  /** Hides on `click` (after the whole press), so no ghost click reaches what is below. */
  protected readonly onNightClick = (ev: MouseEvent): void => {
    ev.stopPropagation();
    this.hideNight();
  };

  /** Hides on Enter or Space, like a button. */
  protected readonly onNightKey = (ev: KeyboardEvent): void => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    ev.preventDefault();
    ev.stopPropagation();
    this.hideNight();
  };

  /** The time now, in `time_format` (default {@link DEFAULT_TIME_FORMAT}). */
  protected timeText(): string {
    return formatClockTokens(new Date(), this.config.time_format || DEFAULT_TIME_FORMAT);
  }

  /** The date now, in `date_format` (default {@link DEFAULT_DATE_FORMAT}). */
  protected dateText(): string {
    return formatClockTokens(new Date(), this.config.date_format || DEFAULT_DATE_FORMAT);
  }

  /** Whether `body` is set. */
  protected hasBody(): boolean {
    return text(this.config.body) !== '';
  }

  /** The latest text of `body`: plain text as is, a template's latest result. */
  protected bodyText(): string {
    return this.body.value;
  }
}
