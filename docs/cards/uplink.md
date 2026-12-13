# uplink

Network routes between two nodes, each up or down.

`bober-core/cards/uplink` exports `UplinkCardLogic`, `uplinkModel()`, `nodeValue()`,
`nodeSubParts()`, `CONFIG_KEYS` and the types `BoberUplinkConfig`, `UplinkRoute`, `UplinkNode`,
`UplinkModel`, `UplinkRouteModel` and `UplinkNodeModel`.

## Options

| Option   | Type   | Default | Description                |
| -------- | ------ | ------- | -------------------------- |
| `title`  | string | set     | Title line.                |
| `note`   | string | none    | Text under the routes.     |
| `routes` | list   | none    | List of routes; see below. |

Each item of `routes`:

| Option      | Type         | Default | Description                                                            |
| ----------- | ------------ | ------- | ---------------------------------------------------------------------- |
| `ok_entity` | entity       | —       | The route is up while its state is `on`. Without it the route is down. |
| `label`     | string       | none    | Text on the wire.                                                      |
| `color`     | string       | set     | Wire colour, any CSS colour.                                           |
| `cls`       | colour class | set     | One of `g` `c` `a` `r` `d` `w`.                                        |
| `from`      | node         | —       | First node; see below.                                                 |
| `to`        | node         | —       | Second node; see below.                                                |

Each node (`from`, `to`):

| Option           | Type            | Default | Description                                         |
| ---------------- | --------------- | ------- | --------------------------------------------------- |
| `title`          | string          | —       | Small heading.                                      |
| `text`           | string          | —       | Main text; wins over the entity.                    |
| `entity`         | entity          | —       | Source of the main text and of `sub_attributes`.    |
| `attribute`      | string          | state   | Attribute of `entity` shown as the main text.       |
| `sub`            | string          | —       | Secondary text.                                     |
| `sub_entity`     | entity          | —       | Its state is added to the secondary text.           |
| `sub_attributes` | list of strings | —       | Attributes of `entity` added to the secondary text. |

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`uplinkModel(config, hass)` returns an `UplinkModel`: `routes` and `down`, the number of routes that
are down. Each route is an `UplinkRouteModel`:

| Field       | Type              | Description                                              |
| ----------- | ----------------- | -------------------------------------------------------- |
| `route`     | `UplinkRoute`     | The route as configured, for `label`, `color` and `cls`. |
| `up`        | boolean           | Whether `ok_entity` is `on`.                             |
| `from` `to` | `UplinkNodeModel` | `title` (or empty), `value` and `subParts`.              |

A node's `value` comes from `nodeValue()`: `text`, else the attribute or the state, else `null`. Its
`subParts` come from `nodeSubParts()`, which skips empty ones. An attribute that is `0`, `false` or
empty counts as empty.

## Methods

| Member        | What it does           |
| ------------- | ---------------------- |
| `linkModel()` | The `UplinkModel` now. |

## Behaviour

- **Entities watched:** every `ok_entity`, `entity` and `sub_entity`.
- **Size:** 12 columns, automatic rows; masonry size 3.
- **Config error:** `routes must be a list`.
- **Editor fields:** `title`, `note`. `routes` is edited in YAML.

## Example

```ts
import { UplinkCardLogic, type UplinkNodeModel } from 'bober-core/cards/uplink';
import { html } from 'lit';

const node = (n: UplinkNodeModel) =>
  html`<div>${n.title} <b>${n.value ?? '--'}</b> ${n.subParts.join(' · ')}</div>`;

export class MyUplinkCard extends UplinkCardLogic {
  static override cardType = 'my-set-uplink';

  protected override renderBody() {
    const { routes, down } = this.linkModel();
    return html`<p>${down ? `${down} down` : 'All up'}</p>
      ${routes.map(
        (r) =>
          html`${node(r.from)}
            <span class=${r.up ? 'up' : 'down'}>${r.route.label ?? ''}</span>
            ${node(r.to)}`,
      )}`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-uplink`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-uplink.md)
- Boberopia: [`boberopia-uplink`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-uplink.md)
