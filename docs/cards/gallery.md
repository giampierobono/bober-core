# gallery

Grid of `image` snapshots with their age.

`bober-core/cards/gallery` exports `GalleryCardLogic`, `galleryShotModel()`, `CONFIG_KEYS` and the
types `BoberGalleryConfig`, `GalleryImage` and `GalleryShotModel`.

## Options

| Option   | Type   | Default | Description                                   |
| -------- | ------ | ------- | --------------------------------------------- |
| `title`  | string | set     | Title line.                                   |
| `images` | list   | —       | Required list of images; see below.           |
| `min`    | string | set     | Minimum width of a grid cell, any CSS length. |

Each item of `images`:

| Option   | Type   | Default   | Description                                                 |
| -------- | ------ | --------- | ----------------------------------------------------------- |
| `entity` | entity | —         | Required. An `image` entity; its `entity_picture` is shown. |
| `label`  | string | entity id | Caption.                                                    |

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`galleryShotModel(image, stateObj, failed)` returns a `GalleryShotModel`:

| Field     | Type                  | Description                                                                                   |
| --------- | --------------------- | --------------------------------------------------------------------------------------------- |
| `src`     | string or `undefined` | The picture URL; unset when the entity has none or it failed to load.                         |
| `label`   | string                | `label`, else the entity id.                                                                  |
| `updated` | string or `undefined` | The raw state, which is the time of the snapshot. Pass it to [`ago()`](../modules.md#format). |

## Methods

| Member               | What it does                                                                |
| -------------------- | --------------------------------------------------------------------------- |
| `shotModel(image)`   | The `GalleryShotModel` of a config image.                                   |
| `pictureFailed(src)` | Call it from the image's `error` event: that URL has no `src` from then on. |
| `openImage(image)`   | Opens the more-info dialog of the image.                                    |

## Behaviour

- **Entities watched:** every image.
- **Clock:** every 30 seconds, for the ages.
- **Size:** 12 columns, automatic rows; masonry size 1 plus 2 per three images.
- **Config errors:** `images must be a list`; `each image needs an entity`.
- **Editor fields:** `title`, `min`. `images` is edited in YAML.

## Example

```ts
import { GalleryCardLogic } from 'bober-core/cards/gallery';
import { ago } from 'bober-core/format';
import { press } from 'bober-core/press';
import { html } from 'lit';

export class MyGalleryCard extends GalleryCardLogic {
  static override cardType = 'my-set-gallery';

  protected override renderBody() {
    return html`${this.config.images.map((im) => {
      const { src, label, updated } = this.shotModel(im);
      const age = ago(updated, Date.now());
      return html`<figure ${press({ tap: () => this.openImage(im) })}>
        ${
          src
            ? html`<img src=${src} alt=${label} @error=${() => this.pictureFailed(src)} />`
            : 'No picture'
        }
        <figcaption>${label} ${age ? `${age.value}${age.unit}` : ''}</figcaption>
      </figure>`;
    })}`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-gallery`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-gallery.md)
- Boberopia: [`boberopia-gallery`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-gallery.md)
