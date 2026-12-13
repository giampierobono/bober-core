# clock

Wall clock with the date, a templated body and a full-screen night overlay.

`bober-core/cards/clock` exports `ClockCardLogic`, `formatClockTokens()`, `BoberClockConfig`,
`CONFIG_KEYS`, `DEFAULT_TIME_FORMAT`, `DEFAULT_DATE_FORMAT` and `NIGHT_HIDE_MS`. It is not the
shared timer, which is the [`clock` module](../modules.md#clock).

## Options

| Option         | Type             | Default      | Description                                                                      |
| -------------- | ---------------- | ------------ | -------------------------------------------------------------------------------- |
| `entity`       | entity           | —            | Optional. Re-renders the card on its changes; the target of the actions.         |
| `body`         | string, template | —            | Text under the date. Render it through [`renderMarkup()`](../modules.md#markup). |
| `night_entity` | entity           | —            | `input_boolean` or `binary_sensor`. The night overlay shows while it is `on`.    |
| `time_format`  | string           | `HH:mm`      | Tokens; see below.                                                               |
| `date_format`  | string           | `ddd D MMMM` | Tokens; see below.                                                               |
| `tap_action`   | action           | none         | Action on a tap.                                                                 |
| `hold_action`  | action           | none         | Action on a press held for 500 ms.                                               |

`formatClockTokens(date, format)` knows these tokens, in local time and with English names.
Text in `[...]` is literal and any other character is kept.

| Tokens                | Meaning                                            |
| --------------------- | -------------------------------------------------- |
| `HH` `H`              | Hour, 24-hour clock, padded or not.                |
| `hh` `h`              | Hour, 12-hour clock, padded or not.                |
| `mm` `A`              | Minutes; `AM` or `PM`.                             |
| `dddd` `ddd`          | Weekday: `Tuesday`, `Tue`.                         |
| `DD` `D`              | Day of the month, padded or not.                   |
| `MMMM` `MMM` `MM` `M` | Month: `December`, `Dec`, `12`; `M` is not padded. |
| `YYYY`                | Year.                                              |

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

None: the methods below return the texts. They do not follow the profile's date and time format,
because the card has its own.

## Methods

| Member         | What it does                                                                        |
| -------------- | ----------------------------------------------------------------------------------- |
| `timeText()`   | The time now, in `time_format`.                                                     |
| `dateText()`   | The date now, in `date_format`.                                                     |
| `hasBody()`    | Whether `body` is set.                                                              |
| `bodyText()`   | The latest text of `body`; `''` until a template has its first result.              |
| `showNight()`  | Whether to draw the night overlay: `night_entity` is `on` and no tap has hidden it. |
| `onNightClick` | Click handler of the overlay: hides it for `NIGHT_HIDE_MS` (one minute).            |
| `onNightKey`   | Keydown handler of the overlay: the same on Enter or Space.                         |

The overlay is part of the set's markup. Put `data-bober-own-action` on it, or a tap on it also
fires the card's action.

## Behaviour

- **Entities watched:** `entity` and `night_entity`. The template of `body` needs none.
- **Clock:** every 10 seconds.
- **Night overlay:** when `night_entity` turns off a pending hide is dropped, so the next `on`
  shows the overlay at once.
- **Size:** 6 columns, automatic rows; masonry size 5.
- **Config error:** `<type>: time_format must be text`, and the same for `date_format`.
- **Editor fields:** `body`, `night_entity`, `time_format`, `date_format`.

## Example

```ts
import { ClockCardLogic } from 'bober-core/cards/clock';
import { renderMarkup } from 'bober-core/markup';
import { html, nothing } from 'lit';

export class MyClockCard extends ClockCardLogic {
  static override cardType = 'my-set-clock';

  protected override renderBody() {
    return html`<div class="time">${this.timeText()}</div>
      <div class="date">${this.dateText()}</div>
      ${this.hasBody() ? html`<div>${renderMarkup(this.bodyText())}</div>` : nothing}
      ${
        this.showNight()
          ? html`<div
              class="night"
              role="button"
              tabindex="0"
              data-bober-own-action
              @click=${this.onNightClick}
              @keydown=${this.onNightKey}
            >
              ${this.timeText()}
            </div>`
          : nothing
      }`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-clock`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-clock.md)
- Boberopia: [`boberopia-clock`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-clock.md)
