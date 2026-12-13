# switchboard

Rows of toggle buttons: a tap toggles, a hold opens the entity.

`bober-core/cards/switchboard` exports `SwitchboardCardLogic`, `switchboardRowModel()`,
`toggleService()`, `lightExtra()`, `CONFIG_KEYS` and the types `BoberSwitchboardConfig`,
`SwitchboardRow`, `SwitchboardButton`, `SwitchboardRowModel`, `SwitchboardButtonModel` and
`LightExtra`.

## Options

| Option   | Type   | Default | Description                                |
| -------- | ------ | ------- | ------------------------------------------ |
| `title`  | string | set     | Title line.                                |
| `source` | string | —       | Secondary text of the title line.          |
| `rows`   | list   | —       | Required list of rows; see below.          |
| `min`    | string | set     | Minimum width of a button, any CSS length. |

Each item of `rows`:

| Option    | Type   | Default | Description                           |
| --------- | ------ | ------- | ------------------------------------- |
| `label`   | string | —       | Row heading.                          |
| `entity`  | entity | none    | Optional. Its state is the row's tag. |
| `buttons` | list   | —       | Required list of buttons; see below.  |

Each item of `buttons`:

| Option        | Type   | Default  | Description                                 |
| ------------- | ------ | -------- | ------------------------------------------- |
| `label`       | string | —        | Text of the button.                         |
| `entity`      | entity | —        | Required. The entity to toggle.             |
| `hold_entity` | entity | `entity` | Entity whose more-info dialog a hold opens. |

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`switchboardRowModel(row, hass)` returns a `SwitchboardRowModel`: `label`, `tag` (`{ offline, state }`,
or `null` without a row entity) and `buttons`, each a `SwitchboardButtonModel`:

| Field            | Type                  | Description                                                   |
| ---------------- | --------------------- | ------------------------------------------------------------- |
| `label` `entity` | string                | As configured.                                                |
| `infoEntity`     | string                | The entity a hold opens.                                      |
| `on`             | boolean               | The state is `on`.                                            |
| `dead`           | boolean               | Unavailable, unknown or missing: disable the button.          |
| `readOnly`       | boolean               | A `sensor` or `binary_sensor`: a tap opens more-info instead. |
| `brightnessText` | string or `null`      | Brightness percent of a light that is on, without `%`.        |
| `rgb`            | `[r, g, b]` or `null` | Colour of a light that is on.                                 |

The last two are a `LightExtra`, from `lightExtra(stateObj, hass)`. `toggleService(entityId)` returns
the `[domain, service]` a tap calls, or `null` for a read-only entity.

## Methods

| Member          | What it does                                                        |
| --------------- | ------------------------------------------------------------------- |
| `rowModels()`   | One `SwitchboardRowModel` per row.                                  |
| `tapButton(b)`  | Toggles the button's entity, or opens more-info on a read-only one. |
| `holdButton(b)` | Opens more-info of `infoEntity`.                                    |

## Behaviour

- **Entities watched:** every row, button and hold entity.
- **Size:** 12 columns, automatic rows; masonry size 1 plus 1 per row.
- **Config errors:** `rows must be a list`; `each row needs a buttons list`; `each button needs an
entity`.
- **Editor fields:** `title`, `source`, `min`. `rows` is edited in YAML.

## Example

```ts
import { SwitchboardCardLogic } from 'bober-core/cards/switchboard';
import { press } from 'bober-core/press';
import { html } from 'lit';

export class MySwitchboardCard extends SwitchboardCardLogic {
  static override cardType = 'my-set-switchboard';

  protected override renderBody() {
    return html`${this.rowModels().map(
      (r) =>
        html`<h4>${r.label} ${r.tag ? r.tag.state : ''}</h4>
          ${r.buttons.map(
            (b) =>
              html`<button
                class=${b.on ? 'on' : ''}
                ?disabled=${b.dead}
                ${press({ tap: () => this.tapButton(b), hold: () => this.holdButton(b) })}
              >
                ${b.label} ${b.brightnessText ? `${b.brightnessText}%` : ''}
              </button>`,
          )}`,
    )}`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-switchboard`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-switchboard.md)
- Boberopia: [`boberopia-switchboard`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-switchboard.md)
