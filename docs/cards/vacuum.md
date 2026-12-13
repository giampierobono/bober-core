# vacuum

Robot vacuum panel with its state, battery and commands.

`bober-core/cards/vacuum` exports `VacuumCardLogic`, `vacuumModel()`, `vacuumFlags()`,
`CONFIG_KEYS` and the types `BoberVacuumConfig`, `VacuumModel`, `VacuumFlags`, `VacuumStatus` and
`VacuumCommand`.

## Options

| Option            | Type    | Default                   | Description                                                                    |
| ----------------- | ------- | ------------------------- | ------------------------------------------------------------------------------ |
| `entity`          | entity  | —                         | A `vacuum` entity. Without it, or when it does not exist, the model is `null`. |
| `title`           | string  | set                       | Title line.                                                                    |
| `source`          | string  | set                       | Secondary text of the title line.                                              |
| `battery_entity`  | entity  | `battery_level` attribute | Sensor with the battery percentage.                                            |
| `charging_entity` | entity  | none                      | Entity whose state tells how it charges.                                       |
| `locate`          | boolean | `false`                   | `true` offers the locate command.                                              |

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`vacuumModel(config, stateObj, battery, charging, hass)` returns a `VacuumModel`, or `null` without an
entity or its state:

| Field                                        | Type                     | Description                                                                                     |
| -------------------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------- |
| `entityId` `state`                           | string                   | The vacuum and its raw state.                                                                   |
| `status`                                     | `VacuumStatus`           | `offline`, `error`, `cleaning` (or mopping), `returning`, `docked` (or charging), else `other`. |
| `cleaning` `returning` `docked` `err` `dead` | boolean                  | The same, as flags.                                                                             |
| `battery` `batteryText`                      | number, string or `null` | The battery percent; the text is rounded, without `%`.                                          |
| `batteryLevel`                               | `Level`                  | `bad` up to 15, `warn` up to 35, `ok` above, `off` when unknown.                                |
| `charging`                                   | string or `null`         | The state of `charging_entity`.                                                                 |
| `locate`                                     | boolean                  | Whether to offer the locate command.                                                            |
| `disabled`                                   | record                   | Whether each `VacuumCommand` is disabled.                                                       |

`vacuumFlags(state, battery)` returns the part that needs only the state and the battery, a
`VacuumFlags`.

## Methods

| Member                | What it does                                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `model()`             | The `VacuumModel` now, or `null`.                                                                                         |
| `command(m, command)` | Runs `'start'`, `'pause'`, `'dock'`, `'stop'` or `'locate'`, unless it is disabled. `dock` calls `vacuum.return_to_base`. |

## Behaviour

- **Entities watched:** `entity`, `battery_entity` and `charging_entity`.
- **Size:** 12 columns, automatic rows; masonry size 4.
- **Editor fields:** every option.

## Example

```ts
import { VacuumCardLogic, type VacuumCommand } from 'bober-core/cards/vacuum';
import { press } from 'bober-core/press';
import { html } from 'lit';

export class MyVacuumCard extends VacuumCardLogic {
  static override cardType = 'my-set-vacuum';

  protected override renderBody() {
    const m = this.model();
    if (!m) return html`<p>No vacuum</p>`;
    const commands: VacuumCommand[] = ['start', 'pause', 'dock', 'stop'];
    if (m.locate) commands.push('locate');
    return html`<b class=${m.status}>${m.state}</b>
      <span class=${m.batteryLevel}>${m.batteryText ?? '--'}%</span>
      ${commands.map(
        (c) =>
          html`<button ?disabled=${m.disabled[c]} ${press({ tap: () => this.command(m, c) })}>
            ${c}
          </button>`,
      )}`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-vacuum`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-vacuum.md)
- Boberopia: [`boberopia-vacuum`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-vacuum.md)
