# tile

Status tile with a level, a value and an optional icon.

`bober-core/cards/tile` exports `TileCardLogic`, `tileModel()`, `resolveLevel()`, `CONFIG_KEYS` and
the types `BoberTileConfig` and `TileModel`.

## Options

| Option        | Type                                 | Default                | Description                                                                     |
| ------------- | ------------------------------------ | ---------------------- | ------------------------------------------------------------------------------- |
| `entity`      | entity                               | —                      | Optional. Gives the value and the level.                                        |
| `label`       | string, template                     | friendly name, else id | Heading.                                                                        |
| `value`       | string, template                     | entity state           | Replaces the value text.                                                        |
| `sub`         | string, template                     | none                   | Secondary line.                                                                 |
| `unit`        | string                               | entity unit            | Text after the value.                                                           |
| `decimals`    | number                               | entity precision       | Decimals of a numeric state.                                                    |
| `level`       | `ok`, `warn`, `bad`, `off`, template | from the entity        | Forces the level.                                                               |
| `warn`        | number                               | none                   | Numeric state at which the level becomes `warn`.                                |
| `bad`         | number                               | none                   | Numeric state at which the level becomes `bad`.                                 |
| `invert`      | boolean                              | `false`                | `true` makes `warn` and `bad` lower bounds: the level applies at or below them. |
| `good_states` | list of strings                      | none                   | States that are `ok`.                                                           |
| `bad_states`  | list of strings                      | none                   | States that are `bad`.                                                          |
| `icon`        | string, template                     | none                   | Icon, e.g. `mdi:server`.                                                        |
| `icon_color`  | string, template                     | set                    | Icon colour, any CSS colour.                                                    |
| `icon_anim`   | `spin`, `float`, `pulse`, template   | none                   | Icon animation.                                                                 |
| `tap_action`  | action                               | `more-info`            | Action on a tap.                                                                |
| `hold_action` | action                               | none                   | Action on a press held for 500 ms.                                              |

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`tileModel(config, stateObj, hass)` returns a `TileModel`:

| Field   | Type             | Description                                                                                                                              |
| ------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `level` | `Level`          | See below.                                                                                                                               |
| `label` | string           | `label`, else the friendly name, else the entity id, else empty.                                                                         |
| `value` | string or `null` | `value`, else the state in the profile's format with its unit; `null` when there is no `value` and the entity is missing or unavailable. |
| `sub`   | string           | `sub`, or empty.                                                                                                                         |

`resolveLevel(config, stateObj)` picks the first that applies: the configured `level`; `ok` without
an `entity`; `off` when the entity is missing or unavailable; `bad_states`; `good_states`; the `bad`
and `warn` thresholds; `ok`.

## Methods

| Member           | What it does                                                                                                                 |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `resolved()`     | The config with every templated option replaced by its latest result. A `level` template with an invalid result gives `off`. |
| `model(config?)` | The `TileModel` now. Pass the result of `resolved()` when the render needs it too.                                           |

Read `icon`, `icon_color` and `icon_anim` from `resolved()`: in `this.config` they may still be
templates.

## Behaviour

- **Entities watched:** `entity`. Templates need none.
- **Default actions:** tap opens more-info.
- **Size:** 6 columns, 2 rows; masonry size 2.
- **Config error:** `level must be one of ok, warn, bad, off`.
- **Editor fields:** `entity`, `label`, `sub`, `unit`, `decimals`, `warn`, `bad`, `invert`, `icon`,
  `icon_color`, `icon_anim`, `tap_action`.

## Example

```ts
import { TileCardLogic } from 'bober-core/cards/tile';
import { renderIcon } from 'bober-core/icon';
import { html } from 'lit';

export class MyTileCard extends TileCardLogic {
  static override cardType = 'my-set-tile';

  protected override renderBody() {
    const c = this.resolved();
    const m = this.model(c);
    return html`${renderIcon(c.icon, 24, {
        cls: c.icon_anim,
        style: c.icon_color ? { color: c.icon_color } : {},
      })}
      <span>${m.label}</span>
      <b class=${m.level}>${m.value ?? 'N/A'}</b>
      <small>${m.sub}</small>`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-tile`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-tile.md)
- Boberopia: [`boberopia-tile`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-tile.md)
