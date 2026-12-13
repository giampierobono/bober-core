# docker-table

Docker process table: faults first, then running containers by CPU.

`bober-core/cards/docker-table` exports `DockerTableCardLogic`, `dockerTableModel()`,
`dockerRows()`, `dockerSummary()`, `CONFIG_KEYS` and the types `BoberDockerTableConfig`,
`DockerTableModel`, `DockerRowModel`, `DockerRowKind`, `DockerRow` and `DockerSummary`.

## Options

| Option              | Type   | Default | Description                                                                                                |
| ------------------- | ------ | ------- | ---------------------------------------------------------------------------------------------------------- |
| `title`             | string | set     | Title line.                                                                                                |
| `containers_entity` | entity | —       | Required. Sensor with a `containers` attribute: a list of `{name, state, health, status}`.                 |
| `stats_entity`      | entity | none    | Sensor with a `containers` attribute: a list of `{name, cpu_percent, memory_usage_mib}`, joined by `name`. |

Items without a `name` are dropped, and anything malformed gives an empty table. CPU and memory are 0
for a container without stats.

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`dockerTableModel(containers, stats, hass)` returns a `DockerTableModel`:

| Field           | Type                     | Description                                             |
| --------------- | ------------------------ | ------------------------------------------------------- |
| `rows`          | list of `DockerRowModel` | Faults first, then running, then by CPU.                |
| `summary`       | `DockerSummary`          | `total`, `running`, `faults`, `cpuSum` and `memSumMiB`. |
| `cpuSumText`    | string                   | Total CPU percent, one decimal, no unit.                |
| `memSumGiBText` | string                   | Total memory in GiB, two decimals, no unit.             |

A `DockerRowModel` is the joined `DockerRow` (`name`, `state`, `health`, `status`, `bad`, `cpu`,
`mem`) plus:

| Field        | Type             | Description                                                                 |
| ------------ | ---------------- | --------------------------------------------------------------------------- |
| `kind`       | `DockerRowKind`  | `fault` when bad, else `running`, else `other` (exited, created and so on). |
| `running`    | boolean          | Whether the container runs; a faulty one may.                               |
| `healthText` | string or `null` | The health; `null` when missing or `none`.                                  |
| `cpuText`    | string           | CPU percent, one decimal, no unit.                                          |
| `memText`    | string           | Memory in whole MiB, no unit.                                               |

A container is bad when it is `restarting`, when its health is `unhealthy` or when its status text
contains `unhealthy`. `dockerRows()` joins and sorts the two lists and `dockerSummary()` counts
them; `dockerTableModel()` calls both.

## Methods

| Member         | What it does                                      |
| -------------- | ------------------------------------------------- |
| `tableModel()` | The `DockerTableModel` of the configured sensors. |

## Behaviour

- **Entities watched:** `containers_entity` and `stats_entity`.
- **Size:** 12 columns, automatic rows; masonry size 4.
- **Config error:** `containers_entity is required`.
- **Editor fields:** `title`, `containers_entity`, `stats_entity`.

## Example

```ts
import { DockerTableCardLogic } from 'bober-core/cards/docker-table';
import { html } from 'lit';

export class MyDockerTableCard extends DockerTableCardLogic {
  static override cardType = 'my-set-docker-table';

  protected override renderBody() {
    const { rows, summary, cpuSumText } = this.tableModel();
    if (!rows.length) return html`<p>No container data</p>`;
    return html`<p>${summary.running}/${summary.total} up, cpu ${cpuSumText}%</p>
      ${rows.map(
        (r) => html`<div class=${r.kind}>${r.name} ${r.cpuText}% ${r.memText} MiB</div>`,
      )}`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-docker-table`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-docker-table.md)
- Boberopia: [`boberopia-docker-table`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-docker-table.md)
