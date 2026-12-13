# action

Small command button with a required tap action.

`bober-core/cards/action` exports `ActionCardLogic`, `BoberActionConfig` and `CONFIG_KEYS`.

## Options

| Option        | Type   | Default | Description                                               |
| ------------- | ------ | ------- | --------------------------------------------------------- |
| `name`        | string | —       | Required. Text of the button. The core does not check it. |
| `icon`        | string | —       | Icon, e.g. `mdi:console`.                                 |
| `icon_color`  | string | set     | Icon colour, any CSS colour.                              |
| `entity`      | entity | —       | Optional; the default target of the actions.              |
| `tap_action`  | action | —       | Required.                                                 |
| `hold_action` | action | none    | Action on a press held for 500 ms.                        |

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

None: the button shows its config, so the render reads `this.config` directly.

## Methods

None beyond the [base card](../modules.md#base-card). The base fires the tap and hold actions.

## Behaviour

- **Entities watched:** `entity`.
- **Size:** 6 columns, 1 row; masonry size 2.
- **Config error:** `tap_action is required`.
- **Editor fields:** `name`, `icon`, `icon_color`, `entity`, `tap_action`, `hold_action`.

## Example

```ts
import { ActionCardLogic } from 'bober-core/cards/action';
import { renderIcon } from 'bober-core/icon';
import { html } from 'lit';

export class MyActionCard extends ActionCardLogic {
  static override cardType = 'my-set-action';

  protected override renderBody() {
    const { name, icon, icon_color } = this.config;
    return html`${renderIcon(icon, 20, { style: { color: icon_color ?? 'red' } })}
      <span>${name}</span>`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-action`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-action.md)
- Boberopia: [`boberopia-action`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-action.md)
