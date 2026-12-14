# bober-core

The shared logic of the Bober card sets for Home Assistant: 25 cards without a look. The core brings
the config, the models, the actions and the editor; a card set brings the colours, the words, the CSS
and the markup.

[![Version](https://img.shields.io/github/v/tag/giampierobono/bober-core?label=version&color=7FC77F)](https://github.com/giampierobono/bober-core/tags)
[![CI](https://github.com/giampierobono/bober-core/actions/workflows/ci.yml/badge.svg)](https://github.com/giampierobono/bober-core/actions/workflows/ci.yml)
[![Lit 3](https://img.shields.io/badge/Lit-3-324FFF)](https://lit.dev/)
[![License: MIT](https://img.shields.io/badge/license-MIT-7FC77F)](LICENSE)

This is a library for people who write a card set. To use the cards on a dashboard, install one of the
sets built on it:

- [Bober Terminal](https://github.com/giampierobono/bober-terminal-cards): green on black, shell prompts.
- [Boberopia](https://github.com/giampierobono/boberopia-cards): cozy pastel bricks and little creatures.

## Features

- 25 card logic classes: config validation, visual editor, stub config, sizes, watched entities and
  service calls. You write the render and the CSS.
- Semantic models: a card says `offline` or `on-target`, never "red" or "N/A".
- Numbers, dates and times in the user's Home Assistant profile.
- Live Home Assistant templates, and safe markup from their results.
- Tap and hold with the same rules on cards and inner buttons, keyboard included.
- A [dashboard strategy](docs/strategy.md) that builds a whole dashboard with your cards.
- Plain TypeScript source, without a build step and without decorators.

## Installation

The core is a git dependency. It is not published to npm.

```json
"dependencies": {
  "bober-core": "git+https://github.com/giampierobono/bober-core.git#v1.2.0",
  "lit": "^3.3.3"
}
```

- Pin an exact tag (`#vX.Y.Z`); the versions are in the [changelog](CHANGELOG.md).
- **Never use `v1.0.0`:** its decorators break when the core is installed from git.
- The first install is slow: npm fetches the core's dev dependencies into a temporary folder to
  prepare the package. None of them ends up in your `node_modules/bober-core`.

### Vite

`lit` is a peer dependency, and the bundle must contain one copy of it:

```ts
// vite.config.ts
export default defineConfig({
  resolve: { dedupe: ['lit', 'lit-html', 'lit-element', '@lit/reactive-element'] },
});
```

### Vitest

The core is TypeScript inside `node_modules`, so Vitest must transform it:

```ts
// vitest.config.ts
export default defineConfig({
  test: { server: { deps: { inline: [/bober-core/] } } },
});
```

## Quick start

Extend a logic class, draw the inside of the card and register it:

```ts
import { SelectCardLogic } from 'bober-core/cards/select';
import { press } from 'bober-core/press';
import { registerCard } from 'bober-core/register';
import { css, html } from 'lit';

export class MySelectCard extends SelectCardLogic {
  static override cardType = 'my-set-select';

  static override styles = css`
    .on {
      font-weight: bold;
    }
  `;

  protected override renderBody() {
    const m = this.model();
    if (!m) return html`<p>No entity</p>`;
    return html`<span>${m.name}</span> ${m.options.map(
        (o) =>
          html`<button
            class=${o.current ? 'on' : ''}
            ?disabled=${m.dead}
            ${press({ tap: () => this.choose(m.entityId, o.value) })}
          >
            ${o.text}
          </button>`,
      )}`;
  }
}

registerCard(
  { type: MySelectCard.cardType, name: 'My Select', description: 'Pick an option' },
  MySelectCard,
  'https://example.invalid/my-set',
);
```

That is a complete card: it validates its config, has a visual editor, follows its entity and calls
`select_option`. On a dashboard it is:

```yaml
type: custom:my-set-select
entity: select.example_mode
```

## Card catalogue

Every card has its own page with its options, model, methods and an example. The module is
`bober-core/cards/<card>`. In the options tables, a default of `set` means that the card set picks it.

| Card                                             | What it does                                                 | What the render reads             |
| ------------------------------------------------ | ------------------------------------------------------------ | --------------------------------- |
| [`action`](docs/cards/action.md)                 | Small command button with a required tap action.             | —                                 |
| [`button`](docs/cards/button.md)                 | Big touch button, lit while its entity is on.                | `lit`, `small`                    |
| [`camera`](docs/cards/camera.md)                 | Live camera with an overlay and an optional pan/tilt pad.    | `model()`                         |
| [`clock`](docs/cards/clock.md)                   | Wall clock with a templated body and a night overlay.        | `timeText()`, `dateText()`        |
| [`control`](docs/cards/control.md)               | Compact control row with the name and the state.             | `model()`                         |
| [`countdown`](docs/cards/countdown.md)           | Countdown ring with the device status and detail rows.       | `model()`, `rows()`               |
| [`covers`](docs/cards/covers.md)                 | Covers with position, open / stop / close, auto and lock.    | `rowModel(row)`                   |
| [`docker-table`](docs/cards/docker-table.md)     | Docker process table: faults first, then by CPU.             | `tableModel()`                    |
| [`event-log`](docs/cards/event-log.md)           | Log of state changes with day breaks and quiet entities.     | `logModel(now)`                   |
| [`fan`](docs/cards/fan.md)                       | Fan panel with power, speed steps and presets.               | `model()`                         |
| [`gallery`](docs/cards/gallery.md)               | Grid of snapshot images with their age.                      | `shotModel(image)`                |
| [`gauges`](docs/cards/gauges.md)                 | Gauges with thresholds and a footer of values.               | `gauges()`, `footer()`            |
| [`header`](docs/cards/header.md)                 | Banner with a global verdict, its issues and the time.       | `model()`                         |
| [`kv`](docs/cards/kv.md)                         | Key/value list; a row opens its entity.                      | `rowModel(row, now)`              |
| [`lan-devices`](docs/cards/lan-devices.md)       | Table of the devices on the local network.                   | `devicesModel()`                  |
| [`matrix`](docs/cards/matrix.md)                 | Number table: one row per metric, one column per period.     | `cell(row, id)`                   |
| [`number`](docs/cards/number.md)                 | Stepper for `number` and `input_number` entities.            | `model()`                         |
| [`panel`](docs/cards/panel.md)                   | Free-form panel with templated text and an icon.             | `fieldText(field)`, `iconModel()` |
| [`restart-button`](docs/cards/restart-button.md) | Container restart button with live state and usage.          | `model()`                         |
| [`select`](docs/cards/select.md)                 | Segmented selector for `select` and `input_select` entities. | `model()`                         |
| [`setpoint`](docs/cards/setpoint.md)             | A value against its target, with a tolerance band.           | `model()`                         |
| [`switchboard`](docs/cards/switchboard.md)       | Rows of toggle buttons; a hold opens the entity.             | `rowModels()`                     |
| [`tile`](docs/cards/tile.md)                     | Status tile with a level, a value and an icon.               | `model()`                         |
| [`uplink`](docs/cards/uplink.md)                 | Network routes between two nodes, each up or down.           | `linkModel()`                     |
| [`vacuum`](docs/cards/vacuum.md)                 | Robot vacuum with its state, battery and commands.           | `model()`                         |
| [`wg-peers`](docs/cards/wg-peers.md)             | WireGuard peer table.                                        | `peersModel()`                    |

## Common options

Every card accepts these; the base class handles them.

- `tap_action` and `hold_action`: the standard Home Assistant
  [actions](https://www.home-assistant.io/dashboards/actions/). A hold is a press of 500 ms or more.
  The base runs them on every card that gets them, also where the card page does not list them.
- `fill`: `true` or `false`, whether the card stretches to the height of its grid cell. Default `true`.

## What a set provides

| Piece                   | What it is                                                                                                                                                  |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `static cardType`       | The element name. The stub config (`custom:<cardType>`) is built from it, and `registerCard()` throws when it is empty or differs from the registered type. |
| `renderBody()`          | The inside of the card. The base wraps it in `ha-card`.                                                                                                     |
| `static styles`         | All the CSS. The core ships none.                                                                                                                           |
| `data-bober-own-action` | Attribute of every inner clickable element, or a tap on it also fires the card's action. The [`press`](docs/modules.md#press) directive sets it.            |
| `data-bober-fill`       | Attribute the base sets on the card when it should fill its cell. Style it.                                                                                 |
| `--bober-icon-size`     | Size that [`renderIcon()`](docs/modules.md#icon) asks for. Apply it in your CSS. It is the only `--bober-*` property of the core.                           |

Read the state through the model accessors and act through the command methods, rather than deriving
state again or calling services in the render.

## Shared modules

`bober-core/<module>` holds what the cards are built on: `base-card`, `register`, `press`, `actions`,
`services`, `template`, `markup`, `format`, `icon`, `clock`, `editor`, `lists`, `types` and `globals`.
There is no root entry. The reference is in [docs/modules.md](docs/modules.md).

## Conventions

### Model accessors

- A module-level model function is named after what it models: `coverModel()`, `fanModel()`,
  `kvRowModel()`, `wgPeersModel()`. It is pure and is exported for the set's tests.
- The logic class exposes it through a protected accessor that reads config and `hass`:
  `model()` for a single-entity card, `rowModel(r)` / `rowModels()` for rows, and a named
  accessor where the model is not the card's whole state (`tableModel()`, `logModel(now)`,
  `peersModel()`, `linkModel()`, `shotModel(im)`).
- `model()` returns `null` where the card has nothing to show (no entity or no state).
- Display text is a localized `*Text` field next to its raw value (`pos` and `posText`).

### Status unions

Each card types its status as a union. The set maps it to colours and words with an exhaustive
`Record<Status, string>`.

- `offline`: the entity is missing, `unavailable` or `unknown`, so the card cannot act on it
  (covers, fan, vacuum, countdown).
- `dead`: a displayed value is missing or unavailable, while the card itself keeps working (a kv
  row).
- `other`: a known state that no specific member covers (vacuum, docker rows, containers,
  events).
- `normal`: a value that is neither good nor bad (kv rows).
- `standby`: available but not running (fan).

### Missing values

`null` means a value is missing. The core never invents a placeholder such as `--` or `N/A`: the
set chooses what to show. (A kv row matches a missing attribute as `--` against its `good` and
`bad` lists, for config compatibility, but its `text` is still `null`.)

## Compiler flags

The core is checked with `strict`, `noImplicitOverride` and `erasableSyntaxOnly`. Its test suite
runs twice: with `useDefineForClassFields: false` and with `target: ES2022`,
`useDefineForClassFields: true`. It uses no decorators, so `experimentalDecorators` does not
matter.

These flags are **not** supported, and a set that enables them for its own code must not
type-check the core with them: `noPropertyAccessFromIndexSignature`, `exactOptionalPropertyTypes`
and `noUncheckedIndexedAccess`.

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, code style, tests, adding a card and releases. The
short version:

```sh
npm install
npm run check   # lint, typecheck, tests twice
```

## License

[MIT](LICENSE)
