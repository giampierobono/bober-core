# camera

Live camera stream with an overlay and an optional pan/tilt pad.

`bober-core/cards/camera` exports `CameraCardLogic`, `cameraModel()`, `cameraLive()`,
`CONFIG_KEYS` and the types `BoberCameraConfig`, `CameraPtz`, `CameraModel`, `PtzButtonModel` and
`InnerCard`.

## Options

| Option   | Type   | Default | Description                                                                                |
| -------- | ------ | ------- | ------------------------------------------------------------------------------------------ |
| `entity` | entity | —       | Required. A `camera` entity.                                                               |
| `label`  | string | set     | Text of the overlay.                                                                       |
| `aspect` | string | `16x9`  | Aspect ratio of the stream, e.g. `16x9`, `4x3` or `56%`.                                   |
| `ptz`    | map    | none    | Pan/tilt pad: `left`, `right`, `up`, `down`, each a `button.*` or `input_button.*` entity. |

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`cameraModel(stateObj, entity)` returns a `CameraModel`:

| Field   | Type    | Description                                                                                                                   |
| ------- | ------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `live`  | boolean | Whether there is a live picture: the state is not `unavailable`, `unknown` or `off`. `idle` is live. See `cameraLive(state)`. |
| `state` | string  | The raw state; `unavailable` when the entity is missing.                                                                      |
| `name`  | string  | The friendly name, else the entity id.                                                                                        |

A `PtzButtonModel` has the button's `id` and `disabled` (its entity is missing or unavailable).

## Methods

| Member           | What it does                                                                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `model()`        | The `CameraModel` now.                                                                                                                                  |
| `inner`          | The stream element (an `InnerCard`) to place in the render. Unset while the camera is offline or the element is still loading: draw a placeholder then. |
| `ptzButton(key)` | The `PtzButtonModel` of `left`, `right`, `up` or `down`; `null` when that direction is not configured.                                                  |
| `pressPtz(id)`   | Presses a pad entity (`button.press` or `input_button.press`).                                                                                          |
| `innerCardMod()` | Override it to return a card-mod style for the stream's own `ha-card`. Default `undefined`. It only works when card-mod is installed.                   |

## Behaviour

- **Stream:** it is Home Assistant's own `picture-entity` card. The core creates it when the
  camera goes live, recreates it when `entity` or `aspect` changes and drops it when the camera
  goes offline. It gets every `hass`, even when the card itself does not re-render. A tap on it
  opens more-info.
- **Entities watched:** `entity` and the `ptz` entities.
- **Clock:** every second, for an overlay clock.
- **Size:** 12 columns, automatic rows; masonry size 5, or 6 with a pad.
- **Config errors:** `entity is required (a camera entity)`; `ptz must be a map of left, right, up
and down button entities`.
- **Editor fields:** `entity`, `label`, `aspect`. `ptz` is edited in YAML.

## Example

```ts
import { CameraCardLogic } from 'bober-core/cards/camera';
import { formatTimestamp } from 'bober-core/format';
import { press } from 'bober-core/press';
import { html, nothing } from 'lit';

export class MyCameraCard extends CameraCardLogic {
  static override cardType = 'my-set-camera';

  protected override renderBody() {
    const m = this.model();
    const left = this.ptzButton('left');
    return html`${this.inner ?? html`<div class="no-signal">${m.live ? 'Loading' : 'Offline'}</div>`}
      <div class="overlay">
        ${this.config.label ?? m.name} ${formatTimestamp(this.hass, new Date(), true)}
      </div>
      ${
        left
          ? html`<button ?disabled=${left.disabled} ${press({ tap: () => this.pressPtz(left.id) })}>
              Left
            </button>`
          : nothing
      }`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-camera`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-camera.md)
- Boberopia: [`boberopia-camera`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-camera.md)
