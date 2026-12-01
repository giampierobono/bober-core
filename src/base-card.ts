import {
  type CSSResultGroup,
  html,
  LitElement,
  type PropertyDeclarations,
  type PropertyValues,
  type TemplateResult,
} from 'lit';
import { styleMap } from 'lit/directives/style-map.js';

import { ActionController, type ActionKind, type ActionsConfig, fireAction } from './actions';
import { ClockController } from './clock';
import type { ActionConfig, HassEntity, HomeAssistant } from './types';

interface CardActions {
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
}

/**
 * Base class for every Bober card: config handling, hass diffing, the ha-card
 * shell, tap/hold actions and an optional clock.
 *
 * A card subclass implements `renderBody()` and may override:
 * - `validateConfig()` — throw a readable `Error` for invalid configs;
 * - `watchedEntities()` — entities whose changes re-render (default: `entity`);
 * - `defaultActions()` — tap/hold used when the config has none;
 * - `cardClass()` / `cardStyle()` — extra classes / inline style on `ha-card`;
 * - `tickMs()` — period of the shared clock (default: none);
 * - `fillsCell()` — stretch to the grid cell's height (default: yes);
 * - `getCardSize()` / `getGridOptions()` — masonry and sections sizes.
 *
 * Styles: the core has none (`styles` is empty); a card set overrides `styles`
 * with its own CSS. `renderIcon()` from `./icon` renders an icon sized through
 * `--bober-icon-size`.
 *
 * Inner clickable elements (buttons, rows, sliders) MUST carry the
 * `data-bober-own-action` attribute. The card's ActionController captures the
 * pointer on `ha-card`, which retargets a mouse's `click` to `ha-card`; an
 * unmarked inner element would therefore also fire the card's own tap action.
 */
export abstract class BoberBaseCard<
  C extends { type: string; entity?: string; fill?: boolean },
> extends LitElement {
  /** The core ships no CSS: a card set provides its own styles. */
  static override styles: CSSResultGroup = [];

  /**
   * Reactive properties, declared without decorators so that the TS source works
   * under any consumer tsconfig (`experimentalDecorators` or not,
   * `useDefineForClassFields` true or false). Lit merges a subclass's own
   * `static properties` with these.
   *
   * The fields below are `declare`d: a class field would shadow Lit's accessor
   * under define semantics. They start `undefined`; a subclass sets the initial
   * value of its own reactive properties in its constructor.
   */
  static override properties: PropertyDeclarations = {
    hass: { attribute: false },
    cardConfig: { state: true },
  };

  declare hass?: HomeAssistant;

  /** Unset until `setConfig()`; read it through `config`. */
  declare private cardConfig?: C;

  /**
   * The config given to `setConfig()`. Lit renders nothing before it is set,
   * so the card hooks (`renderBody()`, `tickMs()`, ...) can always read it.
   */
  protected get config(): C {
    if (!this.cardConfig) throw new Error('setConfig() has not been called yet');
    return this.cardConfig;
  }

  /**
   * The config, or `undefined` before `setConfig()`. For code that may run
   * before it, e.g. a `TemplateController` source read when the card connects.
   */
  protected get maybeConfig(): C | undefined {
    return this.cardConfig;
  }

  private readonly actionController = new ActionController(this, {
    getTarget: () => this.shadowRoot?.querySelector<HTMLElement>('ha-card') ?? null,
    onAction: (a) => this.handleAction(a),
    isInteractive: () => this.hasActions(),
    hasHold: () => this.hasHold(),
  });

  private readonly clock = new ClockController(this, () =>
    this.cardConfig ? this.tickMs() : null,
  );

  setConfig(config: C): void {
    // Common options are checked here so that every card accepts them.
    if (config.fill !== undefined && typeof config.fill !== 'boolean') {
      throw new Error('fill must be true or false');
    }
    this.validateConfig(config);
    this.cardConfig = { ...config };
  }

  /**
   * Throws an `Error` for invalid configs. The config comes straight from the
   * dashboard YAML, so any field may be missing. Default: accepts everything.
   */
  protected validateConfig(_config: Partial<C>): void {
    // Nothing to check by default.
  }

  /** Entity ids whose state changes trigger a re-render. */
  protected watchedEntities(): string[] {
    return this.config.entity ? [this.config.entity] : [];
  }

  /**
   * Period in ms of the shared clock that re-renders the card (e.g. for relative
   * times), or `null` for no clock (the default). Use `CLOCK_MS` from `./clock`.
   * Re-read after every update, so it may depend on the config.
   */
  protected tickMs(): number | null {
    return null;
  }

  /**
   * Set by a plain `requestUpdate()` (no property name), e.g. a clock tick or a
   * template result. Only `declare`d, never a class field: Lit calls
   * `requestUpdate()` from its constructor, and a field (even one without an
   * initialiser, under define semantics) would reset it afterwards.
   *
   * `shouldUpdate()` clears it. A plain `requestUpdate()` from a hook that runs
   * after `shouldUpdate()` in the same update (`willUpdate()`, a controller's
   * `hostUpdate()`) schedules nothing, since that update is still pending, but
   * leaves the flag set: the next update then renders even when only an
   * unwatched `hass` changed. One extra render, then the flag is clear.
   */
  declare private forcedUpdate?: boolean;

  /** A call without a property name forces the next update past `shouldUpdate()`. */
  override requestUpdate(...args: Parameters<LitElement['requestUpdate']>): void {
    if (args[0] === undefined) this.forcedUpdate = true;
    super.requestUpdate(...args);
  }

  /**
   * Skips renders when only `hass` changed and no watched entity did. A plain
   * `requestUpdate()` (a clock tick, a template result, ...) always renders,
   * even when it is batched with an unrelated `hass` update.
   */
  protected override shouldUpdate(changed: PropertyValues<this>): boolean {
    const forced = this.forcedUpdate === true;
    this.forcedUpdate = false;
    if (!this.cardConfig) return false;
    if (forced || changed.size === 0) return true;
    for (const key of changed.keys()) {
      if (key !== 'hass') return true;
    }
    if (!changed.has('hass')) return true;
    const prev = changed.get('hass');
    const next = this.hass;
    if (!prev || !next) return true;
    return this.watchedEntities().some((id) => prev.states[id] !== next.states[id]);
  }

  /**
   * Whether the card stretches to the height of its grid cell (sections row
   * span, layout-card area, horizontal-stack row). It sets the host attribute
   * `data-bober-fill`, styled by the card set; where the cell has no definite
   * height the card keeps its content height. Card CSS should centre its
   * content vertically where that makes sense. Default: true. The common
   * config option `fill` overrides it per card instance.
   */
  protected fillsCell(): boolean {
    return true;
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    const fill = this.cardConfig?.fill;
    this.toggleAttribute('data-bober-fill', fill ?? this.fillsCell());
  }

  /**
   * The state of `id`, or of the card's `entity` when called with no argument.
   * An explicit argument never falls back to `entity`: `stateObj(undefined)`,
   * `stateObj(null)` and `stateObj('')` are `undefined`, so an unset optional
   * id (a row's `lock_entity`, ...) reads as missing.
   */
  protected stateObj(...args: [] | [string | null | undefined]): HassEntity | undefined {
    const id = args.length === 0 ? this.config.entity : args[0];
    return id ? this.hass?.states[id] : undefined;
  }

  protected abstract renderBody(): TemplateResult;

  protected cardClass(): string {
    return '';
  }

  /** Inline style properties of `ha-card` (applied with `styleMap`), e.g. a border colour. */
  protected cardStyle(): Readonly<Record<string, string>> {
    return {};
  }

  protected override render(): TemplateResult {
    const hold = this.hasActions() ? 'hold' : '';
    const cls = `bober-card ${hold} ${this.cardClass()}`;
    const style = this.cardStyle();
    // No `style` attribute at all unless a card sets some.
    return Object.keys(style).length
      ? html`<ha-card class=${cls} style=${styleMap(style)}>${this.renderBody()}</ha-card>`
      : html`<ha-card class=${cls}>${this.renderBody()}</ha-card>`;
  }

  /** Card-specific default actions; the config's own tap/hold actions override them. */
  protected defaultActions(): CardActions {
    return {};
  }

  getCardSize(): number {
    return 2;
  }

  getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 6, rows: 'auto' };
  }

  private mergedActions(): ActionsConfig {
    const own = this.config as CardActions;
    const merged: ActionsConfig = { entity: this.config.entity, ...this.defaultActions() };
    if (own.tap_action) merged.tap_action = own.tap_action;
    if (own.hold_action) merged.hold_action = own.hold_action;
    return merged;
  }

  private hasActions(): boolean {
    if (!this.cardConfig) return false;
    const { tap_action, hold_action } = this.mergedActions();
    return [tap_action, hold_action].some((a) => !!a && a.action !== 'none');
  }

  private hasHold(): boolean {
    if (!this.cardConfig) return false;
    const { hold_action } = this.mergedActions();
    return !!hold_action && hold_action.action !== 'none';
  }

  private handleAction(action: ActionKind): void {
    if (!this.cardConfig) return;
    fireAction(this, this.mergedActions(), action);
  }
}
