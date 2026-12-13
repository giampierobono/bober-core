# covers

Rows of covers with a position, open / stop / close commands and optional auto and lock toggles.

`bober-core/cards/covers` exports `CoversCardLogic`, `coverModel()`, `CONFIG_KEYS` and the types
`BoberCoversConfig`, `CoverRow`, `CoverModel`, `CoverRowModel` and `CoverCommand`.

## Options

| Option   | Type             | Default | Description                             |
| -------- | ---------------- | ------- | --------------------------------------- |
| `title`  | string           | set     | Title line.                             |
| `source` | string, template | —       | Secondary text of the title line.       |
| `rows`   | list             | —       | Required list of cover rows; see below. |

Each item of `rows`:

| Option        | Type   | Default     | Description                                                                   |
| ------------- | ------ | ----------- | ----------------------------------------------------------------------------- |
| `entity`      | entity | —           | Required. A `cover` entity.                                                   |
| `label`       | string | entity name | Row name. Without it, the friendly name, else the entity id.                  |
| `auto_entity` | entity | none        | Entity of the auto toggle.                                                    |
| `lock_entity` | entity | none        | Entity of the lock toggle. While it is `on`, the cover commands are disabled. |

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`coverModel(stateObj, locked, hass)` returns a `CoverModel`:

| Field      | Type             | Description                                                                                                     |
| ---------- | ---------------- | --------------------------------------------------------------------------------------------------------------- |
| `pos`      | number or `null` | Position, 0 to 100: `current_position`, else 100 for `open` and 0 for `closed`.                                 |
| `posText`  | string or `null` | `pos` rounded, in the profile's digits, without `%`.                                                            |
| `state`    | string           | The raw state; `unavailable` when the entity is missing.                                                        |
| `status`   | union            | `offline` when unavailable or unknown, `moving` while opening or closing, else `open` or `closed` by position.  |
| `disabled` | record           | Whether `open`, `stop` and `close` are disabled: all three when offline or locked, `open` at 100, `close` at 0. |

A `CoverRowModel` adds `locked` and `autoOn`: whether the row's lock and auto entities are `on`
(`false` without one).

## Methods

| Member                          | What it does                                                                                 |
| ------------------------------- | -------------------------------------------------------------------------------------------- |
| `rowModel(row)`                 | The `CoverRowModel` of a config row.                                                         |
| `rowName(row)`                  | The row's `label`, else the friendly name, else the entity id.                               |
| `coverCommand(entity, command)` | Runs a `CoverCommand`: `'open'`, `'stop'` or `'close'` calls `cover.open_cover`, and so on.  |
| `toggle(id)`                    | Toggles an auto or lock entity: `switch.toggle` for a `switch`, else `homeassistant.toggle`. |
| `source`                        | The [`TemplateController`](../modules.md#template) of `source`; read `this.source.value`.    |

`coverCommand()` does not check `disabled`: bind it to the button.

## Behaviour

- **Entities watched:** every cover, auto and lock entity.
- **Size:** 12 columns, automatic rows; masonry size 1 plus 2 per row.
- **Config errors:** `rows must be a list`; `each row needs an entity`.
- **Editor fields:** `title`, `source`. `rows` is edited in YAML.

## Example

```ts
import { type CoverCommand, CoversCardLogic } from 'bober-core/cards/covers';
import { press } from 'bober-core/press';
import { html } from 'lit';

const COMMANDS: CoverCommand[] = ['open', 'stop', 'close'];

export class MyCoversCard extends CoversCardLogic {
  static override cardType = 'my-set-covers';

  protected override renderBody() {
    return html`<h3>${this.config.title ?? 'Covers'} ${this.source.value}</h3>
      ${this.config.rows.map((r) => {
        const m = this.rowModel(r);
        return html`<div class=${m.status}>
          ${this.rowName(r)} ${m.posText === null ? m.state : `${m.posText}%`}
          ${COMMANDS.map(
            (c) =>
              html`<button
                ?disabled=${m.disabled[c]}
                ${press({ tap: () => this.coverCommand(r.entity, c) })}
              >
                ${c}
              </button>`,
          )}
        </div>`;
      })}`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-covers`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-covers.md)
- Boberopia: [`boberopia-covers`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-covers.md)
