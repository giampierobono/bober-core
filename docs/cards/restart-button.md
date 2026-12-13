# restart-button

Container restart button with the live state, CPU, memory and uptime.

`bober-core/cards/restart-button` exports `RestartButtonCardLogic`, `containerModel()`,
`CONFIG_KEYS` and the types `BoberRestartButtonConfig`, `ContainerModel` and `ContainerStatus`.

## Options

| Option              | Type   | Default                          | Description                                                                                        |
| ------------------- | ------ | -------------------------------- | -------------------------------------------------------------------------------------------------- |
| `name`              | string | set                              | Text of the button.                                                                                |
| `icon`              | string | set                              | Icon.                                                                                              |
| `container_name`    | string | `tap_action.data.name`           | Container to show.                                                                                 |
| `containers_entity` | entity | —                                | Required. Sensor with a `containers` attribute: a list of `{name, state, health, status}`.         |
| `stats_entity`      | entity | —                                | Required. Sensor with a `containers` attribute: a list of `{name, cpu_percent, memory_usage_mib}`. |
| `icon_color`        | string | set                              | Icon colour, any CSS colour.                                                                       |
| `border_color`      | string | set                              | Border colour, any CSS colour. Apply it in `cardStyle()`.                                          |
| `tap_action`        | action | none                             | The restart action; see below.                                                                     |
| `hold_action`       | action | more-info of `containers_entity` | Action on a press held for 500 ms.                                                                 |

The card never calls a service itself. A restart is the user's `tap_action`, with its own
confirmation:

```yaml
tap_action:
  action: perform-action
  perform_action: rest_command.docker_restart
  data:
    name: web
  confirmation:
    text: Restart web?
```

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`containerModel(name, containers, stats, hass)` returns a `ContainerModel`. It never throws:
malformed lists give the state `unknown` and no numbers.

| Field     | Type              | Description                                                                |
| --------- | ----------------- | -------------------------------------------------------------------------- |
| `state`   | string            | The container state in lower case; `unknown` when neither sensor lists it. |
| `health`  | string or `null`  | The health in lower case; `null` when missing or `none`.                   |
| `status`  | `ContainerStatus` | `alarm` while restarting or unhealthy, `running`, else `other`.            |
| `cpuText` | string or `null`  | CPU percent, one decimal, without `%`.                                     |
| `memText` | string or `null`  | Memory in whole MiB, without a unit.                                       |
| `uptime`  | string or `null`  | The status text without its `Up ` prefix.                                  |

## Methods

| Member            | What it does                                                            |
| ----------------- | ----------------------------------------------------------------------- |
| `model()`         | The `ContainerModel` of the shown container.                            |
| `containerName()` | `container_name`, else the `name` in the tap action's data, else empty. |

## Behaviour

- **Entities watched:** `containers_entity` and `stats_entity`.
- **Default actions:** hold opens more-info of `containers_entity`.
- **Size:** 6 columns, 1 row; masonry size 1.
- **Config errors:** `containers_entity is required`; `stats_entity is required`.
- **Editor fields:** every option.

## Example

```ts
import { RestartButtonCardLogic } from 'bober-core/cards/restart-button';
import { html } from 'lit';

export class MyRestartButtonCard extends RestartButtonCardLogic {
  static override cardType = 'my-set-restart-button';

  protected override cardStyle(): Record<string, string> {
    const color = this.config.border_color;
    return color ? { 'border-color': color } : {};
  }

  protected override renderBody() {
    const m = this.model();
    return html`<b>${this.config.name ?? this.containerName()}</b>
      <span class=${m.status}>${m.state}</span>
      <span>${m.cpuText ?? '--'}% ${m.memText ?? '--'} MiB ${m.uptime ?? ''}</span>`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-restart-button`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-restart-button.md)
- Boberopia: [`boberopia-restart-button`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-restart-button.md)
