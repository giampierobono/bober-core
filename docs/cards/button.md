# button

Big touch button that is lit while its entity is on.

`bober-core/cards/button` exports `ButtonCardLogic`, `BoberButtonConfig` and `CONFIG_KEYS`.

## Options

| Option        | Type               | Default  | Description                                                                |
| ------------- | ------------------ | -------- | -------------------------------------------------------------------------- |
| `name`        | string             | —        | Required. Text of the button. The core does not check it.                  |
| `icon`        | string             | —        | Icon, e.g. `mdi:lightbulb`.                                                |
| `icon_color`  | string             | —        | Icon colour, any CSS colour.                                               |
| `entity`      | entity             | —        | Optional. The button is lit while its state is `on`.                       |
| `size`        | `large` or `small` | `large`  | `large` is a wide single-row button, `small` a compact stacked one.        |
| `tap_action`  | action             | `toggle` | The default applies only with an `entity`; without one there is no action. |
| `hold_action` | action             | none     | Action on a press held for 500 ms.                                         |

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

None: two accessors say everything the render needs beyond the config.

## Methods

| Member  | What it gives                                          |
| ------- | ------------------------------------------------------ |
| `small` | Getter. `true` for the compact layout (`size: small`). |
| `lit`   | Getter. `true` while the entity's state is `on`.       |

## Behaviour

- **Entities watched:** `entity`.
- **Default actions:** tap toggles, with an `entity`.
- **Size:** 6 columns and 1 row, or 3 columns and 2 rows when small; masonry size 2.
- **Editor fields:** `name`, `icon`, `icon_color`, `entity`, `size`, `tap_action`.

## Example

```ts
import { ButtonCardLogic } from 'bober-core/cards/button';
import { renderIcon } from 'bober-core/icon';
import { html } from 'lit';

export class MyButtonCard extends ButtonCardLogic {
  static override cardType = 'my-set-button';

  protected override cardClass() {
    return `${this.lit ? 'lit' : ''} ${this.small ? 'small' : ''}`;
  }

  protected override renderBody() {
    return html`${renderIcon(this.config.icon, this.small ? 20 : 28)}
      <span>${this.config.name}</span>`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-button`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-button.md)
- Boberopia: [`boberopia-button`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-button.md)
