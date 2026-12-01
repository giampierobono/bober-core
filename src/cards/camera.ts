import type { PropertyValues } from 'lit';

import { BoberBaseCard } from '../base-card';
import { computeLabel, entityField, firstEntityOf, type HaConfigForm, textField } from '../editor';
import { callService } from '../services';
import type { HassEntity, HomeAssistant } from '../types';

export interface CameraPtz {
  left?: string;
  right?: string;
  up?: string;
  down?: string;
}

export interface BoberCameraConfig {
  type: string;
  entity: string;
  /** The HUD label; a card set may show its own default when unset. */
  label?: string;
  /** `aspect_ratio` of the stream, e.g. `16x9` (default), `4x3` or `56%`. */
  aspect?: string;
  /** `button.*` or `input_button.*` entities pressed by the pan/tilt pad. */
  ptz?: CameraPtz | null;
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'entity',
  'label',
  'aspect',
  'ptz',
] as const satisfies readonly (keyof BoberCameraConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberCameraConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

/** The slice of a Lovelace card element that the camera card drives. */
export interface InnerCard extends HTMLElement {
  hass?: HomeAssistant;
}

interface CardHelpers {
  createCardElement(config: Record<string, unknown>): InnerCard;
}

declare global {
  interface Window {
    /** Home Assistant's card helpers loader; absent outside Home Assistant. */
    loadCardHelpers?: () => Promise<CardHelpers>;
  }
}

const DEAD_STATES = ['unavailable', 'unknown', 'off'];

/** Whether a camera state means a live picture (anything but a dead state; `idle` is a working camera that is not streaming). */
export function cameraLive(state: string | undefined): boolean {
  return state !== undefined && !DEAD_STATES.includes(state);
}

export interface CameraModel {
  /** Whether the camera gives a live picture (see `cameraLive`). */
  live: boolean;
  /** The raw camera state; `unavailable` when the entity is missing. */
  state: string;
  /** The friendly name, else the entity id. */
  name: string;
}

/** What the camera's overlay shows for `stateObj` (configured as `entity`). */
export function cameraModel(stateObj: HassEntity | undefined, entity: string): CameraModel {
  const state = stateObj ? stateObj.state : 'unavailable';
  const fn = stateObj?.attributes.friendly_name;
  return {
    live: cameraLive(state),
    state,
    name: typeof fn === 'string' && fn ? fn : entity,
  };
}

/** One pan/tilt button: its entity and whether it is missing or unavailable. */
export interface PtzButtonModel {
  id: string;
  disabled: boolean;
}

/**
 * Live camera stream with an overlay and an optional pan/tilt pad: config, editor,
 * watched entities, the 1 s tick, the stream card and the pad's presses. The stream is
 * Home Assistant's own `picture-entity` card, created once and only fed `hass`
 * afterwards, and never while the camera is offline. A card set adds `cardType`,
 * `styles` and `renderBody()`, which places `inner` (or a placeholder while it is unset).
 */
export abstract class CameraCardLogic extends BoberBaseCard<BoberCameraConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-camera`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [entityField(), textField('label'), textField('aspect')],
      computeLabel,
      computeHelper: (s: { name: string }) =>
        s.name === 'entity'
          ? 'The PTZ buttons are edited in YAML (use the code editor).'
          : undefined,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    const entity = firstEntityOf(hass, ['camera']);
    return {
      type: `custom:${this.cardType}`,
      entity: entity ?? 'camera.example',
      label: 'CAM',
    };
  }

  /** The picture-entity card, once created; unset while the camera is offline. */
  protected inner?: InnerCard;
  /** `entity|aspect` of the inner card that exists or is being created. */
  private innerKey?: string;
  /** Key whose loader rejected; not retried (nor warned again) until the key changes. */
  private failedKey?: string;

  protected override validateConfig(config: Partial<BoberCameraConfig>): void {
    if (!config.entity || typeof config.entity !== 'string') {
      throw new Error('entity is required (a camera entity)');
    }
    const ptz = config.ptz as unknown;
    if (ptz != null && (typeof ptz !== 'object' || Array.isArray(ptz))) {
      throw new Error('ptz must be a map of left, right, up and down button entities');
    }
  }

  private ptz(): CameraPtz {
    return this.config.ptz ?? {};
  }

  protected override watchedEntities(): string[] {
    const z = this.ptz();
    return [this.config.entity, z.left, z.right, z.up, z.down].filter(
      (id): id is string => typeof id === 'string' && id !== '',
    );
  }

  /** The overlay clock shows seconds. */
  protected override tickMs(): number | null {
    return 1000;
  }

  override getCardSize(): number {
    return this.config.ptz ? 6 : 5;
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 12, rows: 'auto' };
  }

  /** What the overlay shows. */
  protected model(): CameraModel {
    return cameraModel(this.stateObj(), this.config.entity);
  }

  /** The button of pad direction `key`; `null` when that direction is not configured. */
  protected ptzButton(key: keyof CameraPtz): PtzButtonModel | null {
    const id = this.ptz()[key];
    if (!id) return null;
    const s = this.hass?.states[id];
    return { id, disabled: !s || s.state === 'unavailable' };
  }

  /** Presses a pad entity (`input_button.*` or `button.*`). */
  protected pressPtz(id: string): void {
    const domain = id.startsWith('input_button.') ? 'input_button' : 'button';
    callService(this.hass, domain, 'press', { entity_id: id });
  }

  /**
   * A card-mod style for the inner card's `ha-card`, sent as its `card_mod` option
   * (read only when card-mod is installed); none by default.
   */
  protected innerCardMod(): string | undefined {
    return undefined;
  }

  /**
   * The stream needs every `hass`, also those that skip the render (no watched entity
   * changed), so it is forwarded before the base class decides.
   */
  protected override shouldUpdate(changed: PropertyValues<this>): boolean {
    if (changed.has('hass') && this.inner) this.inner.hass = this.hass;
    return super.shouldUpdate(changed);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    this.ensureInner();
  }

  private aspect(): string {
    return this.config.aspect || '16x9';
  }

  /** Creates the picture-entity card when the camera is live and there is none yet or its entity or aspect changed. */
  private ensureInner(): void {
    // An offline camera has no stream: opening one makes Home Assistant's stream element
    // reject `camera/capabilities` ("Camera not found"). Drop an existing card so its
    // stream stops; a later render with a live camera creates it again.
    if (!cameraLive(this.stateObj()?.state)) {
      this.inner = undefined;
      this.innerKey = undefined;
      this.failedKey = undefined;
      return;
    }
    const key = `${this.config.entity}|${this.aspect()}`;
    if (key === this.innerKey || key === this.failedKey) return;
    // Outside Home Assistant (tests, very old frontends) there is no stream card;
    // the key is left unset so a later render retries.
    const load = window.loadCardHelpers;
    if (typeof load !== 'function') return;
    this.innerKey = key;
    this.failedKey = undefined;
    const mod = this.innerCardMod();
    const config = {
      type: 'picture-entity',
      entity: this.config.entity,
      camera_view: 'live',
      show_name: false,
      show_state: false,
      aspect_ratio: this.aspect(),
      tap_action: { action: 'more-info' },
      ...(mod === undefined ? {} : { card_mod: { style: mod } }),
    };
    load()
      .then((helpers) => {
        if (this.innerKey !== key) return; // superseded by a newer config
        const el = helpers.createCardElement(config);
        el.hass = this.hass;
        this.inner = el;
        this.requestUpdate();
      })
      .catch((err: unknown) => {
        if (this.innerKey === key) {
          this.innerKey = undefined;
          this.failedKey = key;
        }
        // eslint-disable-next-line no-console -- the stream has no UI for a failure other than staying black.
        console.warn('bober: camera stream card could not be created', err);
      });
  }
}
