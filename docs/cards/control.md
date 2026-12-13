# control

Compact control row with an icon, a name and the current state.

`bober-core/cards/control` exports `ControlCardLogic`, `controlModel()`, `CONFIG_KEYS` and the
types `BoberControlConfig` and `ControlModel`.

## Options

| Option        | Type   | Default                | Description                   |
| ------------- | ------ | ---------------------- | ----------------------------- |
| `entity`      | entity | —                      | Required. Its state is shown. |
| `name`        | string | friendly name, else id | Label of the row.             |
| `icon`        | string | —                      | Icon.                         |
| `tap_action`  | action | `toggle`               | Replaces the default.         |
| `hold_action` | action | `more-info`            | Replaces the default.         |

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`controlModel(config, stateObj, hass)` returns a `ControlModel`:

| Field       | Type             | Description                                                                                                  |
| ----------- | ---------------- | ------------------------------------------------------------------------------------------------------------ |
| `name`      | string           | `name`, else the friendly name, else the entity id.                                                          |
| `state`     | string           | The raw state; `unavailable` when the entity is missing.                                                     |
| `valueText` | string           | The state as the user reads it: a number in the entity's precision and the profile's format, else the state. |
| `unit`      | string or `null` | The unit of measurement.                                                                                     |

## Methods

| Member    | What it does            |
| --------- | ----------------------- |
| `model()` | The `ControlModel` now. |

## Behaviour

- **Entities watched:** `entity`.
- **Default actions:** tap toggles, hold opens more-info.
- **Size:** 6 columns, 1 row; masonry size 2.
- **Config error:** `entity is required`.
- **Editor fields:** `entity`, `name`, `icon`, `tap_action`, `hold_action`.

## Example

```ts
import { ControlCardLogic } from 'bober-core/cards/control';
import { joinValueUnit, stateClass } from 'bober-core/format';
import { renderIcon } from 'bober-core/icon';
import { html } from 'lit';

export class MyControlCard extends ControlCardLogic {
  static override cardType = 'my-set-control';

  protected override renderBody() {
    const m = this.model();
    return html`${renderIcon(this.config.icon, 20, { cls: stateClass(m.state), placeholder: true })}
      <span>${m.name}</span>
      <span>${joinValueUnit(m.valueText, m.unit ?? '')}</span>`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-control`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-control.md)
- Boberopia: [`boberopia-control`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-control.md)
