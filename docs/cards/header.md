# header

Banner with a global verdict, the issues behind it and the time.

`bober-core/cards/header` exports `HeaderCardLogic`, `headerModel()`, `headerIssues()`,
`headerHealthy()`, `CONFIG_KEYS` and the types `BoberHeaderConfig`, `HeaderCheck`, `HeaderLimit`,
`HeaderIssue` and `HeaderModel`.

## Options

| Option            | Type             | Default | Description                                                                                                                    |
| ----------------- | ---------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `entity`          | entity           | —       | Optional. Re-renders the card on its changes.                                                                                  |
| `prompt`          | string           | set     | Prompt text.                                                                                                                   |
| `command`         | string           | set     | Command text.                                                                                                                  |
| `tagline`         | string           | set     | Tagline text.                                                                                                                  |
| `meta`            | string, template | —       | Free text.                                                                                                                     |
| `health_entity`   | entity           | none    | Healthy while `on`. Any other state, or a missing entity, makes the verdict not ok.                                            |
| `checks`          | list             | none    | Entity checks; see below.                                                                                                      |
| `limits`          | list             | none    | Numeric bounds; see below.                                                                                                     |
| `problems_entity` | entity           | none    | Its state is a fault unless it is `none`, `unknown`, `unavailable` or empty.                                                   |
| `uptime_entity`   | entity           | none    | Its state is the uptime text.                                                                                                  |
| `sweep`           | boolean          | `true`  | Whether this header asks for the set's view-wide effect. The set reads it from the config and draws the effect, if it has one. |

Each item of `checks`:

| Option    | Type            | Default       | Description                                         |
| --------- | --------------- | ------------- | --------------------------------------------------- |
| `entity`  | entity          | —             | Items without one are skipped.                      |
| `message` | string          | the entity id | Text of the issue.                                  |
| `ok`      | string          | `on`          | The state that passes; any other fails.             |
| `bad`     | list of strings | none          | If set, only these states fail and `ok` is ignored. |

Each item of `limits`:

| Option       | Type   | Default       | Description                                                      |
| ------------ | ------ | ------------- | ---------------------------------------------------------------- |
| `entity`     | entity | —             | Read as a number. Items without one are skipped.                 |
| `min`        | number | none          | Fails at or below this value.                                    |
| `max`        | number | none          | Fails at or above this value.                                    |
| `min_entity` | entity | none          | Takes the lower bound from this entity's state instead of `min`. |
| `max_entity` | entity | none          | Takes the upper bound from this entity's state instead of `max`. |
| `offset`     | number | `0`           | Added to a bound that comes from an entity.                      |
| `message`    | string | the entity id | Text of the issue.                                               |

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`headerModel(hass, config, now)` returns a `HeaderModel`:

| Field      | Type                  | Description                                                                            |
| ---------- | --------------------- | -------------------------------------------------------------------------------------- |
| `ok`       | boolean               | Healthy (`headerHealthy()`) and without issues.                                        |
| `issues`   | list of `HeaderIssue` | Failed checks, crossed limits, then the problems entity's fault. See `headerIssues()`. |
| `uptime`   | string or `null`      | The state of `uptime_entity` (`unknown` when missing); `null` when it is unset.        |
| `timeText` | string                | `now` with seconds, in the profile's date and time format.                             |

A `HeaderIssue` is `{ kind: 'check' | 'limit', text }` or `{ kind: 'fault', state }`.

## Methods

| Member         | What it does                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------- |
| `model()`      | The `HeaderModel` now.                                                                            |
| `metaText()`   | The latest text of `meta`; `''` until a template has its first result.                            |
| `healthDown()` | Whether `health_entity` exists and is not `on`. Unlike the verdict, a missing entity is not down. |

## Behaviour

- **Entities watched:** every entity of the config, checks and limits included.
- **Clock:** every second.
- **Size:** full width, automatic rows; masonry size 3.
- **Config errors:** `checks must be a list`; `limits must be a list`.
- **Editor fields:** `prompt`, `command`, `tagline`, `meta`, `health_entity`, `problems_entity`,
  `uptime_entity`, `sweep`. `checks` and `limits` are edited in YAML.

## Example

```ts
import { HeaderCardLogic } from 'bober-core/cards/header';
import { html } from 'lit';

export class MyHeaderCard extends HeaderCardLogic {
  static override cardType = 'my-set-header';

  protected override renderBody() {
    const m = this.model();
    return html`<h2>${this.config.prompt ?? 'Home'} ${this.config.command ?? ''}</h2>
      <p>${m.ok ? 'All good' : 'Something needs you'} · ${m.timeText} · ${this.metaText()}</p>
      ${m.issues.map((i) => html`<p>${i.kind === 'fault' ? i.state : i.text}</p>`)}`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-header`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-header.md)
- Boberopia: [`boberopia-header`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-header.md)
