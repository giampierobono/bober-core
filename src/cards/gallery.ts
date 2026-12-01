import { fireMoreInfo } from '../actions';
import { BoberBaseCard } from '../base-card';
import { CLOCK_MS } from '../clock';
import { computeLabel, firstEntityOf, type HaConfigForm, textField } from '../editor';
import type { HassEntity, HomeAssistant } from '../types';

export interface GalleryImage {
  entity: string;
  label?: string;
}

export interface BoberGalleryConfig {
  type: string;
  title?: string;
  images: GalleryImage[];
  /** The minimum width of a grid cell, as CSS (a card set may show its own default when unset). */
  min?: string;
}

/** Every documented top-level option; the card sets' docs tests check the card doc names each. */
export const CONFIG_KEYS = [
  'title',
  'images',
  'min',
] as const satisfies readonly (keyof BoberGalleryConfig)[];

// The default of `T` must be `true`: a key missing from CONFIG_KEYS makes this a type error.
export type ConfigKeysComplete<
  T extends true = [
    Exclude<keyof BoberGalleryConfig, 'type' | (typeof CONFIG_KEYS)[number]>,
  ] extends [never]
    ? true
    : false,
> = T;

export interface GalleryShotModel {
  /** The picture URL; `undefined` when the entity has none or it failed to load. */
  src: string | undefined;
  /** The image's `label`, else its entity id. */
  label: string;
  /** The raw state (the time of the snapshot); `undefined` when the entity is missing. */
  updated: string | undefined;
}

/** What one image shows; `failed` holds the picture URLs that failed to load. */
export function galleryShotModel(
  im: GalleryImage,
  stateObj: HassEntity | undefined,
  failed: ReadonlySet<string>,
): GalleryShotModel {
  const pic = stateObj?.attributes.entity_picture;
  const src = typeof pic === 'string' && pic && !failed.has(pic) ? pic : undefined;
  return { src, label: im.label || im.entity, updated: stateObj?.state };
}

/**
 * Grid of `image.*` snapshots: config, editor, watched entities, the clock of the ages,
 * the shot models with failed pictures, and opening an image. A card set adds
 * `cardType`, `styles` and `renderBody()`.
 */
export abstract class GalleryCardLogic extends BoberBaseCard<BoberGalleryConfig> {
  /** The element name of the card set's subclass, e.g. `<set>-gallery`. */
  static cardType = '';

  static getConfigForm(): HaConfigForm {
    return {
      schema: [textField('title'), textField('min')],
      computeLabel,
      computeHelper: (s: { name: string }) =>
        s.name === 'title' ? 'Images are edited in YAML (use the code editor).' : undefined,
    };
  }

  static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    const entity = firstEntityOf(hass, ['image']) ?? 'image.example';
    return {
      type: `custom:${this.cardType}`,
      title: 'SNAPSHOTS',
      images: [{ entity, label: 'last' }],
    };
  }

  /** Picture URLs that failed to load; their shots have no `src` until the URL changes. */
  private readonly failed = new Set<string>();

  protected override validateConfig(config: Partial<BoberGalleryConfig>): void {
    if (!Array.isArray(config.images)) throw new Error('images must be a list');
    // An empty YAML list item (`- `) parses as null.
    const images: (GalleryImage | null)[] = config.images;
    if (images.some((i) => !i?.entity)) throw new Error('each image needs an entity');
  }

  protected override watchedEntities(): string[] {
    return this.config.images.map((i) => i.entity);
  }

  /** The ages of the snapshots need a clock to stay current. */
  protected override tickMs(): number {
    return CLOCK_MS;
  }

  override getCardSize(): number {
    return 1 + Math.ceil(this.config.images.length / 3) * 2;
  }

  override getGridOptions(): { columns: number | 'full'; rows: number | 'auto' } {
    return { columns: 12, rows: 'auto' };
  }

  /** The model of image `im`. */
  protected shotModel(im: GalleryImage): GalleryShotModel {
    return galleryShotModel(im, this.hass?.states[im.entity], this.failed);
  }

  /** Marks picture URL `src` as failed and re-renders. */
  protected pictureFailed(src: string): void {
    this.failed.add(src);
    this.requestUpdate();
  }

  /** Opens the more-info dialog of image `im`. */
  protected openImage(im: GalleryImage): void {
    fireMoreInfo(this, im.entity);
  }
}
