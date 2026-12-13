# matrix

Number table: one row per metric, one column per period.

`bober-core/cards/matrix` exports `MatrixCardLogic`, `matrixCell()`, `CONFIG_KEYS` and the types
`BoberMatrixConfig` and `MatrixRow`.

## Options

| Option    | Type            | Default | Description                                     |
| --------- | --------------- | ------- | ----------------------------------------------- |
| `title`   | string          | set     | Title line.                                     |
| `source`  | string          | —       | Secondary text of the title line.               |
| `columns` | list of strings | —       | Required column headings.                       |
| `rows`    | list            | —       | Required list of rows; see below. May be empty. |

Each item of `rows`:

| Option     | Type             | Default | Description                                                     |
| ---------- | ---------------- | ------- | --------------------------------------------------------------- |
| `label`    | string           | —       | Text of the row.                                                |
| `entities` | list of entities | —       | Required. One per column, in order; `null` leaves a cell empty. |
| `unit`     | string           | none    | Text after each number.                                         |
| `scale`    | number           | `1`     | Multiplies each value.                                          |
| `decimals` | number           | `0`     | Decimals of each value.                                         |
| `cls`      | colour class     | set     | One of `g` `c` `a` `r` `d` `w`.                                 |

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

There is no model object, only cells: `matrixCell(row, entityId, hass)` returns the scaled number in
the profile's format, or `null` without an id, without a state or when the state is not a number.

## Methods

| Member                | What it does                              |
| --------------------- | ----------------------------------------- |
| `cell(row, entityId)` | The `matrixCell()` of the current states. |
| `columnCount()`       | The number of columns, at least 1.        |

## Behaviour

- **Entities watched:** the entity of every cell.
- **Size:** 12 columns, automatic rows; masonry size 1 plus 1 per two lines, headings included.
- **Config errors:** `columns must be a list`; `rows must be a list`; `each row needs an entities
list`.
- **Editor fields:** `title`, `source`. `columns` and `rows` are edited in YAML.

## Example

```ts
import { MatrixCardLogic } from 'bober-core/cards/matrix';
import { html } from 'lit';

export class MyMatrixCard extends MatrixCardLogic {
  static override cardType = 'my-set-matrix';

  protected override renderBody() {
    const { columns, rows } = this.config;
    return html`<table>
      <tr>
        <th></th>
        ${columns.map((c) => html`<th>${c}</th>`)}
      </tr>
      ${rows.map(
        (r) =>
          html`<tr>
            <th>${r.label}</th>
            ${r.entities.map((id) => html`<td>${this.cell(r, id) ?? '--'} ${r.unit ?? ''}</td>`)}
          </tr>`,
      )}
    </table>`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-matrix`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-matrix.md)
- Boberopia: [`boberopia-matrix`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-matrix.md)
