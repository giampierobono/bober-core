# fan

Fan panel with power, speed steps and presets.

`bober-core/cards/fan` exports `FanCardLogic`, `fanModel()`, `speedPercent()`, `CONFIG_KEYS` and
the types `BoberFanConfig`, `FanModel`, `FanStatus` and `FanMode`.

## Options

| Option    | Type            | Default                  | Description                                                                   |
| --------- | --------------- | ------------------------ | ----------------------------------------------------------------------------- |
| `entity`  | entity          | —                        | The `fan` entity. Without it, or when it does not exist, the model is `null`. |
| `title`   | string          | set                      | Title line.                                                                   |
| `source`  | string          | set                      | Secondary text of the title line.                                             |
| `presets` | list of strings | the fan's `preset_modes` | Presets to offer.                                                             |
| `speeds`  | boolean         | `true`                   | `false` hides the speed buttons. They need a `percentage_step` below 100.     |

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`fanModel(config, stateObj, hass)` returns a `FanModel`, or `null` without an entity or its state:

| Field           | Type            | Description                                                                   |
| --------------- | --------------- | ----------------------------------------------------------------------------- |
| `entityId`      | string          | The fan.                                                                      |
| `on` `dead`     | boolean         | The state is `on`; the state is unavailable or unknown.                       |
| `status`        | `FanStatus`     | `offline`, `on` or `standby`.                                                 |
| `mode`          | `FanMode`       | What it runs on: `off`, `preset`, `manual` (a percentage) or `on` (neither).  |
| `pct` `pctText` | number, string  | The percentage, 0 when missing; rounded in the profile's digits, without `%`. |
| `step`          | number          | The usable `percentage_step`, or 0.                                           |
| `n` `lvl`       | number          | Number of speed steps (0 without any) and the current one, 0 to `n`.          |
| `preset`        | string          | The active preset, or empty.                                                  |
| `presets`       | list of strings | The presets to offer.                                                         |
| `speeds`        | boolean         | Whether to show the speed buttons.                                            |

`speedPercent(i, step)` is the percentage of step `i`, counted from 1. It truncates as Home
Assistant does: step 2 of 3 is 66.

## Methods

| Member                 | What it does                                                                |
| ---------------------- | --------------------------------------------------------------------------- |
| `model()`              | The `FanModel` now, or `null`.                                              |
| `togglePower(m)`       | Calls `fan.turn_off` when on, `fan.turn_on` when off.                       |
| `setSpeed(m, i)`       | Calls `fan.set_percentage` with the percentage of step `i`, counted from 1. |
| `setPreset(m, preset)` | Calls `fan.set_preset_mode`.                                                |

The three commands do nothing while the fan is offline.

## Behaviour

- **Entities watched:** `entity`.
- **Size:** 12 columns, automatic rows; masonry size 3.
- **Config error:** `presets must be a list`.
- **Editor fields:** `entity`, `title`, `source`, `speeds`. `presets` is edited in YAML.

## Example

```ts
import { FanCardLogic } from 'bober-core/cards/fan';
import { press } from 'bober-core/press';
import { html, nothing } from 'lit';

export class MyFanCard extends FanCardLogic {
  static override cardType = 'my-set-fan';

  protected override renderBody() {
    const m = this.model();
    if (!m) return html`<p>No fan</p>`;
    const steps = Array.from({ length: m.n }, (_, k) => k + 1);
    return html`<button ?disabled=${m.dead} ${press({ tap: () => this.togglePower(m) })}>
        ${m.on ? `${m.pctText}%` : 'Off'}
      </button>
      ${
        m.speeds
          ? steps.map(
              (i) =>
                html`<button
                  class=${i <= m.lvl ? 'on' : ''}
                  ?disabled=${m.dead}
                  ${press({ tap: () => this.setSpeed(m, i) })}
                >
                  ${i}
                </button>`,
            )
          : nothing
      }`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-fan`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-fan.md)
- Boberopia: [`boberopia-fan`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-fan.md)
