# event-log

Log of state changes, read from a sensor attribute.

`bober-core/cards/event-log` exports `EventLogCardLogic`, `eventLineModels()`,
`lastEventMinutes()`, `CONFIG_KEYS` and the types `BoberEventLogConfig`, `EventLogModel`,
`EventLineModel` and `EventStatus`.

## Options

| Option   | Type            | Default | Description                                                                                     |
| -------- | --------------- | ------- | ----------------------------------------------------------------------------------------------- |
| `entity` | entity          | —       | Required. Sensor with an `events` attribute: a list of `{t, id, name, from, to}`, newest first. |
| `title`  | string          | set     | Title line.                                                                                     |
| `rows`   | number          | `25`    | How many events to show.                                                                        |
| `quiet`  | list of strings | none    | Entity id prefixes whose `off` is normal.                                                       |

`t` is an ISO date-time. Events without a valid one are dropped, after the cut to `rows`.

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`logModel(now)` returns an `EventLogModel`: `lines` and `lastMinutes`, the whole minutes since the
newest event with a valid time (`null` when there is none). They come from
`eventLineModels(events, quiet, rows, hass)` and `lastEventMinutes(events, now)`.

Each line is an `EventLineModel`:

| Field       | Type             | Description                                                                                                              |
| ----------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `at`        | `Date`           | When it happened.                                                                                                        |
| `newDay`    | boolean          | Whether it is the first line of a local day, for a day separator.                                                        |
| `label`     | string or `null` | The event's `name`, else its `id`.                                                                                       |
| `from` `to` | string or `null` | The old and new state. Numbers are in the profile's format, strings as they are.                                         |
| `status`    | `EventStatus`    | `good` for `on`, `none`, `home`, `running` and `ok`; `bad` for `off`; `quiet` for `off` of a quiet entity; else `other`. |

## Methods

| Member          | What it does                                       |
| --------------- | -------------------------------------------------- |
| `logModel(now)` | The `EventLogModel` at `now` (epoch milliseconds). |

## Behaviour

- **Entities watched:** `entity`.
- **Clock:** every minute, for the age of the newest event.
- **Size:** 12 columns, automatic rows; masonry size 4.
- **Config errors:** `entity is required`; `quiet must be a list of entity id prefixes (strings)`.
- **Editor fields:** `title`, `entity`, `rows`. `quiet` is edited in YAML.

## Example

```ts
import { EventLogCardLogic } from 'bober-core/cards/event-log';
import { formatClock, formatDayMonth } from 'bober-core/format';
import { html, nothing } from 'lit';

export class MyEventLogCard extends EventLogCardLogic {
  static override cardType = 'my-set-event-log';

  protected override renderBody() {
    const { lines, lastMinutes } = this.logModel(Date.now());
    return html`<p>${lastMinutes === null ? 'No events' : `${lastMinutes} min ago`}</p>
      ${lines.map(
        (l) =>
          html`${l.newDay ? html`<h4>${formatDayMonth(this.hass, l.at)}</h4>` : nothing}
            <div class=${l.status}>
              ${formatClock(this.hass, l.at)} ${l.label ?? '?'}: ${l.from ?? '--'} to
              ${l.to ?? '--'}
            </div>`,
      )}`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-event-log`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-event-log.md)
- Boberopia: [`boberopia-event-log`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-event-log.md)
