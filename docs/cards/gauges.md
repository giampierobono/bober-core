# gauges

Row of gauges with thresholds and an optional footer of values.

`bober-core/cards/gauges` exports `GaugesCardLogic`, `gaugeModel()`, `gaugeFooterModel()`,
`gaugeLevel()`, `gaugePct()`, `CONFIG_KEYS` and the types `BoberGaugesConfig`, `GaugeItem`,
`GaugeFooter`, `GaugeModel` and `GaugeFooterModel`.

## Options

| Option   | Type   | Default | Description                         |
| -------- | ------ | ------- | ----------------------------------- |
| `title`  | string | set     | Title line.                         |
| `source` | string | —       | Secondary text of the title line.   |
| `items`  | list   | —       | Required list of gauges; see below. |
| `footer` | list   | none    | Values under the gauges; see below. |

Each item of `items`:

| Option   | Type    | Default | Description                                                                   |
| -------- | ------- | ------- | ----------------------------------------------------------------------------- |
| `entity` | entity  | —       | Required. Its state is read as a number.                                      |
| `label`  | string  | —       | Text of the gauge.                                                            |
| `max`    | number  | `100`   | Value at which the gauge is full.                                             |
| `unit`   | string  | set     | Text after the value.                                                         |
| `warn`   | number  | none    | Threshold of the `warn` level.                                                |
| `bad`    | number  | none    | Threshold of the `bad` level.                                                 |
| `invert` | boolean | `false` | `true` turns the thresholds into lower bounds: the level applies at or below. |

Each item of `footer`:

| Option     | Type             | Default | Description                                              |
| ---------- | ---------------- | ------- | -------------------------------------------------------- |
| `label`    | string           | —       | Text before the value.                                   |
| `entity`   | entity           | —       | Entity whose state is shown.                             |
| `entities` | list of entities | —       | Several entities; takes precedence over `entity`.        |
| `unit`     | string           | —       | Text after the value.                                    |
| `format`   | `text` or `rate` | `text`  | `rate` reads the state as bytes per second (`1.5 KB/s`). |
| `cls`      | colour class     | set     | One of `g` `c` `a` `r` `d` `w`.                          |
| `decimals` | number           | —       | Decimals of a numeric value, for `text`.                 |

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`gaugeModel(item, hass)` returns a `GaugeModel`:

| Field       | Type             | Description                                                                                                      |
| ----------- | ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| `level`     | `Level`          | `off` without a number, else `bad` or `warn` at or past the threshold, else `ok`. See `gaugeLevel(value, item)`. |
| `pct`       | number           | Filled fraction, 0 to 1. See `gaugePct(value, max)`.                                                             |
| `valueText` | string or `null` | The value rounded, in the profile's format.                                                                      |
| `unit`      | string or `null` | `unit`; `null` when unset, so the set picks its default.                                                         |
| `label`     | string           | `label`, or empty.                                                                                               |

`gaugeFooterModel(entry, hass)` returns a `GaugeFooterModel`: `label` and `unit` (or empty),
`values` with one text per entity (`null` where there is nothing to show) and `cls` (`null` when
unset).

## Methods

| Member     | What it does                                                        |
| ---------- | ------------------------------------------------------------------- |
| `gauges()` | One `GaugeModel` per item, in order.                                |
| `footer()` | One `GaugeFooterModel` per footer entry; empty entries are skipped. |

## Behaviour

- **Entities watched:** every item and footer entity.
- **Size:** 12 columns, automatic rows; masonry size 3.
- **Config errors:** `items must be a list`; `each item needs an entity`; `footer must be a list`.
- **Editor fields:** `title`, `source`. `items` and `footer` are edited in YAML.

## Example

```ts
import { GaugesCardLogic } from 'bober-core/cards/gauges';
import { html } from 'lit';

export class MyGaugesCard extends GaugesCardLogic {
  static override cardType = 'my-set-gauges';

  protected override renderBody() {
    return html`${this.gauges().map(
      (g) =>
        html`<div class=${g.level}>
          <progress max="1" .value=${g.pct}></progress>
          ${g.valueText ?? '--'}${g.unit ?? '%'} ${g.label}
        </div>`,
    )}
    ${this.footer().map((f) => html`<span>${f.label} ${f.values.map((v) => v ?? '--')}</span>`)}`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-gauges`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-gauges.md)
- Boberopia: [`boberopia-gauges`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-gauges.md)
