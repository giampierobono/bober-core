# kv

Key/value list; a row opens its entity.

`bober-core/cards/kv` exports `KvCardLogic`, `kvRowModel()`, `CONFIG_KEYS` and the types
`BoberKvConfig`, `KvRow`, `KvRowModel`, `KvStatus` and `KvKind`.

## Options

| Option   | Type   | Default | Description                                     |
| -------- | ------ | ------- | ----------------------------------------------- |
| `title`  | string | set     | Title line.                                     |
| `source` | string | —       | Secondary text of the title line.               |
| `rows`   | list   | —       | Required list of rows; see below. May be empty. |

Each item of `rows`:

| Option      | Type                   | Default     | Description                                                                                            |
| ----------- | ---------------------- | ----------- | ------------------------------------------------------------------------------------------------------ |
| `entity`    | entity                 | —           | Required. The entity to show.                                                                          |
| `label`     | string                 | —           | Required. Text of the row.                                                                             |
| `attribute` | string                 | none        | Show this attribute instead of the state.                                                              |
| `format`    | `ago`, `date` or `raw` | none        | `ago` gives the time elapsed, `date` a date and time in the profile's format, `raw` the text as it is. |
| `scale`     | number                 | `1`         | Multiplies a numeric value.                                                                            |
| `decimals`  | number                 | `0`         | Decimals of a numeric value. Setting `scale` or `decimals` turns on number formatting.                 |
| `unit`      | string                 | entity unit | Text after the value. The default is empty for attributes, `ago` and `date`.                           |
| `good`      | list of strings        | none        | Raw values with the status `good`.                                                                     |
| `bad`       | list of strings        | none        | Raw values with the status `bad`.                                                                      |

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`kvRowModel(row, stateObj, now, hass)` returns a `KvRowModel`:

| Field    | Type                                    | Description                                                                                                    |
| -------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `text`   | string or `null`                        | The value to show; `null` when it is missing. On an `ago` row it is the raw value, for when it does not parse. |
| `kind`   | `KvKind`                                | What `text` is: `state` (a set may humanize it), `value` (show it as it is), `ago` or `date`.                  |
| `ago`    | [`Ago`](../modules.md#format) or `null` | On an `ago` row whose value parses, how long ago it was.                                                       |
| `unit`   | string                                  | The unit, or empty.                                                                                            |
| `status` | `KvStatus`                              | `good` or `bad` from the lists, in that order; `dead` when unavailable, unknown or missing; else `normal`.     |

Only real numbers are localized: the state of a numeric entity, a number attribute, or a
`scale`/`decimals` value. Text that merely looks numeric (a year, a port, a version) is left alone.
A missing attribute is matched as `--` against `good` and `bad`.

## Methods

| Member                 | What it does                                                                  |
| ---------------------- | ----------------------------------------------------------------------------- |
| `rowModel(row, now)`   | The `KvRowModel` of a config row at `now` (epoch milliseconds).               |
| `openRow(event, row)`  | Opens the row's more-info dialog. Call it from a listener on the row element. |
| `onRowKey(event, row)` | Keydown handler: opens the row on Enter or Space.                             |

## Behaviour

- **Entities watched:** the entity of every row.
- **Clock:** every 30 seconds when a row has `format: ago`, else none.
- **Size:** 12 columns, automatic rows; masonry size 1 plus 1 per two rows.
- **Config errors:** `rows must be a list`; `each row needs entity and label`.
- **Editor fields:** `title`, `source`. `rows` is edited in YAML.

## Example

```ts
import { KvCardLogic, type KvStatus } from 'bober-core/cards/kv';
import { html } from 'lit';

const COLOR: Record<KvStatus, string> = {
  good: 'green',
  bad: 'red',
  dead: 'gray',
  normal: 'inherit',
};

export class MyKvCard extends KvCardLogic {
  static override cardType = 'my-set-kv';

  protected override renderBody() {
    const now = Date.now();
    return html`${this.config.rows.map((r) => {
      const m = this.rowModel(r, now);
      const text = m.ago ? `${m.ago.value}${m.ago.unit} ago` : (m.text ?? '--');
      return html`<div
        role="button"
        tabindex="0"
        data-bober-own-action
        @click=${(e: Event) => this.openRow(e, r)}
        @keydown=${(e: KeyboardEvent) => this.onRowKey(e, r)}
      >
        ${r.label} <b style="color: ${COLOR[m.status]}">${text} ${m.unit}</b>
      </div>`;
    })}`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-kv`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-kv.md)
- Boberopia: [`boberopia-kv`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-kv.md)
