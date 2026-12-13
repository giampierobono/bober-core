# number

Stepper for `number` and `input_number` entities.

`bober-core/cards/number` exports `NumberCardLogic`, `numberModel()`, `nextValue()`, `CONFIG_KEYS`
and the types `BoberNumberConfig` and `NumberModel`.

## Options

| Option   | Type   | Default                 | Description                                                                                      |
| -------- | ------ | ----------------------- | ------------------------------------------------------------------------------------------------ |
| `entity` | entity | —                       | A `number` or `input_number` entity. Without it, or when it does not exist, the model is `null`. |
| `name`   | string | friendly name, else id  | Heading.                                                                                         |
| `step`   | number | entity `step`, else `1` | Amount added or removed by one press.                                                            |

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`numberModel(config, stateObj, hass)` returns a `NumberModel`, or `null` without an entity or its
state:

| Field                       | Type                     | Description                                                     |
| --------------------------- | ------------------------ | --------------------------------------------------------------- |
| `entityId` `name`           | string                   | The entity and the heading.                                     |
| `value`                     | number or `null`         | The value; `null` when the state is not a number.               |
| `valueText`                 | string or `null`         | `value` in the profile's format, with the decimals of the step. |
| `unit`                      | string or `null`         | The unit of measurement.                                        |
| `step`                      | number                   | The step in use.                                                |
| `range`                     | `{ min, max }` or `null` | The entity's range; `null` unless both ends are finite.         |
| `canDecrease` `canIncrease` | boolean                  | Whether stepping down or up is possible.                        |
| `next(delta)`               | number or `null`         | The value after a step of `delta`, clamped to the range.        |

`next()` uses `nextValue(value, delta, min, max, decimals)`, which rounds to the decimals of the step
so that floats do not drift.

## Methods

| Member             | What it does                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------- |
| `model()`          | The `NumberModel` now, or `null`.                                                                 |
| `stepBy(m, delta)` | Calls `set_value` with the next value; pass `m.step` or `-m.step`. Does nothing without a number. |

## Behaviour

- **Entities watched:** `entity`.
- **Size:** 12 columns, automatic rows; masonry size 2.
- **Editor fields:** `entity`, `name`, `step`.

## Example

```ts
import { NumberCardLogic } from 'bober-core/cards/number';
import { press } from 'bober-core/press';
import { html } from 'lit';

export class MyNumberCard extends NumberCardLogic {
  static override cardType = 'my-set-number';

  protected override renderBody() {
    const m = this.model();
    if (!m) return html`<p>No entity</p>`;
    return html`<span>${m.name}</span>
      <button ?disabled=${!m.canDecrease} ${press({ tap: () => this.stepBy(m, -m.step) })}>
        -
      </button>
      <b>${m.valueText ?? '--'} ${m.unit ?? ''}</b>
      <button ?disabled=${!m.canIncrease} ${press({ tap: () => this.stepBy(m, m.step) })}>
        +
      </button>`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-number`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-number.md)
- Boberopia: [`boberopia-number`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-number.md)
