# setpoint

A value against its target on a scale with a tolerance band, read-only.

`bober-core/cards/setpoint` exports `SetpointCardLogic`, `setpointModel()`, `setpointLevel()`,
`CONFIG_KEYS` and the types `BoberSetpointConfig`, `SetpointModel`, `SetpointVerdict` and
`SetpointDirection`.

## Options

| Option             | Type                       | Default     | Description                                                                                             |
| ------------------ | -------------------------- | ----------- | ------------------------------------------------------------------------------------------------------- |
| `entity`           | entity                     | —           | The current value.                                                                                      |
| `target_entity`    | entity                     | none        | Entity that gives the target. Ignored when `target` is set.                                             |
| `title`            | string                     | set         | Title line.                                                                                             |
| `source`           | string                     | —           | Secondary text of the title line.                                                                       |
| `attribute`        | string                     | state       | Read this attribute of `entity` instead of its state.                                                   |
| `target_attribute` | string                     | state       | Read this attribute of `target_entity` instead of its state.                                            |
| `target`           | number                     | none        | Fixed target.                                                                                           |
| `min`              | number                     | `0`         | Start of the scale.                                                                                     |
| `max`              | number                     | `100`       | End of the scale.                                                                                       |
| `unit`             | string                     | entity unit | Text after the numbers.                                                                                 |
| `tolerance`        | number                     | `5`         | Distance from the target that still counts as on target.                                                |
| `decimals`         | number                     | `0`         | Decimals of the numbers.                                                                                |
| `direction`        | `below`, `above` or `both` | `both`      | Which readings count as off target. `below`: only those above the target; `above`: only those below it. |

A thermostat in `heat_cool` mode has no single `temperature`. When `target_attribute` is
`temperature`, that attribute is missing and `target_temp_low` and `target_temp_high` are numbers,
the target is their midpoint and the default tolerance is half their span, so the whole range is on
target.

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`setpointModel(config, stateObj, targetObj, hass)` returns a `SetpointModel`:

| Field                  | Type                              | Description                                                                                                              |
| ---------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `value` `valueText`    | number, string or `null`          | The current value; `null` when it is not a number.                                                                       |
| `target` `targetText`  | number, string or `null`          | The target; `null` without one.                                                                                          |
| `range`                | `{ lowText, highText }` or `null` | The two setpoints of a `heat_cool` thermostat.                                                                           |
| `unit`                 | string                            | The unit, or empty.                                                                                                      |
| `level`                | `Level`                           | `ok` within the tolerance, `warn` under twice the tolerance, `bad` beyond; `off` without a value, `ok` without a target. |
| `verdict`              | `SetpointVerdict`                 | `no-data`, `no-target`, `on-target`, `above` or `below`.                                                                 |
| `minText` `maxText`    | string                            | The ends of the scale.                                                                                                   |
| `valuePos` `targetPos` | number or `null`                  | Positions on the scale, 0 to 100.                                                                                        |
| `band`                 | `{ left, width }` or `null`       | The tolerance band, 0 to 100; `null` without a target.                                                                   |

`setpointLevel(value, target, { direction, tolerance })` returns only `level`, `verdict` and `off`,
the distance off target.

## Methods

| Member    | What it does             |
| --------- | ------------------------ |
| `model()` | The `SetpointModel` now. |

## Behaviour

- **Entities watched:** `entity` and `target_entity`.
- **Size:** 12 columns, automatic rows; masonry size 3.
- **Editor fields:** every option.

## Example

```ts
import { SetpointCardLogic, type SetpointVerdict } from 'bober-core/cards/setpoint';
import { html, nothing } from 'lit';

const WORDS: Record<SetpointVerdict, string> = {
  'no-data': 'No data',
  'no-target': 'No target',
  'on-target': 'On target',
  above: 'Too high',
  below: 'Too low',
};

export class MySetpointCard extends SetpointCardLogic {
  static override cardType = 'my-set-setpoint';

  protected override renderBody() {
    const m = this.model();
    return html`<b class=${m.level}>${m.valueText ?? '--'}${m.unit}</b> ${WORDS[m.verdict]}
      <div class="scale">
        ${
          m.band
            ? html`<i class="band" style="left: ${m.band.left}%; width: ${m.band.width}%"></i>`
            : nothing
        }
        ${m.valuePos === null ? nothing : html`<i class="dot" style="left: ${m.valuePos}%"></i>`}
      </div>`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-setpoint`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-setpoint.md)
- Boberopia: [`boberopia-setpoint`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-setpoint.md)
