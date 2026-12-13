# countdown

Countdown ring with the device status and detail rows.

`bober-core/cards/countdown` exports `CountdownCardLogic`, `countdownModel()`,
`countdownRowModel()`, `CONFIG_KEYS`, `DEFAULT_IDLE` and the types `BoberCountdownConfig`,
`CountdownRow`, `CountdownModel`, `CountdownStatus` and `CountdownRowModel`.

## Options

| Option             | Type            | Default                  | Description                                                                      |
| ------------------ | --------------- | ------------------------ | -------------------------------------------------------------------------------- |
| `title`            | string          | set                      | Title line.                                                                      |
| `source`           | string          | —                        | Secondary text of the title line.                                                |
| `remaining_entity` | entity          | —                        | Minutes left, read from its state.                                               |
| `total_entity`     | entity          | —                        | Total minutes; the ring is remaining over total.                                 |
| `status_entity`    | entity          | —                        | Device status. Without it the status is `unknown`, so the card reads as offline. |
| `idle`             | list of strings | `off`, `idle`, `standby` | Statuses that mean idle, in any case.                                            |
| `rows`             | list            | none                     | Detail rows; see below.                                                          |

Each item of `rows`:

| Option   | Type   | Default     | Description                   |
| -------- | ------ | ----------- | ----------------------------- |
| `entity` | entity | —           | Required. Its state is shown. |
| `label`  | string | —           | Text of the row.              |
| `unit`   | string | entity unit | Text after the value.         |

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`countdownModel(status, remaining, total, idle)` returns a `CountdownModel`:

| Field           | Type              | Description                                                                                                            |
| --------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `status`        | `CountdownStatus` | `offline` while the status is unavailable or unknown; `running` with time left; `idle` in an idle status; else `done`. |
| `pct`           | number            | Remaining over total, 0 to 1. 0 unless running with a total.                                                           |
| `remainingText` | string or `null`  | While running, the minutes left: `42` below an hour, `H:MM` from an hour up.                                           |
| `hours`         | boolean           | Whether `remainingText` is in `H:MM`.                                                                                  |
| `state`         | string            | The device status as given, trimmed.                                                                                   |

`countdownRowModel(row, stateObj, hass)` returns a `CountdownRowModel`: `entity`, `label` (or
empty), `value` (the localized state, `null` when missing, unavailable or unknown) and `unit` (or
empty).

## Methods

| Member            | What it does                                  |
| ----------------- | --------------------------------------------- |
| `model()`         | The `CountdownModel` now.                     |
| `rows()`          | One `CountdownRowModel` per detail row.       |
| `openRow(entity)` | Opens the more-info dialog of a row's entity. |

## Behaviour

- **Entities watched:** the three entities and those of `rows`.
- **Size:** 12 columns, automatic rows; masonry size 3.
- **Config errors:** `rows must be a list`; `idle must be a list`; `each row needs an entity`.
- **Editor fields:** `title`, `source`, `remaining_entity`, `total_entity`, `status_entity`. `idle`
  and `rows` are edited in YAML.

## Example

```ts
import { CountdownCardLogic, type CountdownStatus } from 'bober-core/cards/countdown';
import { press } from 'bober-core/press';
import { html } from 'lit';

const WORDS: Record<CountdownStatus, string> = {
  offline: 'Offline',
  running: 'Running',
  idle: 'Idle',
  done: 'Done',
};

export class MyCountdownCard extends CountdownCardLogic {
  static override cardType = 'my-set-countdown';

  protected override renderBody() {
    const m = this.model();
    return html`<progress max="1" .value=${m.pct}></progress>
      <b>${m.remainingText ?? WORDS[m.status]}</b>
      ${this.rows().map(
        (r) =>
          html`<div ${press({ tap: () => this.openRow(r.entity) })}>
            ${r.label} ${r.value ?? '--'} ${r.unit}
          </div>`,
      )}`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-countdown`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-countdown.md)
- Boberopia: [`boberopia-countdown`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-countdown.md)
