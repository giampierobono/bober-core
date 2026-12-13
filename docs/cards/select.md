# select

Segmented selector for `select` and `input_select` entities.

`bober-core/cards/select` exports `SelectCardLogic`, `selectModel()`, `CONFIG_KEYS` and the types
`BoberSelectConfig`, `SelectModel` and `SelectOption`.

## Options

| Option    | Type   | Default                | Description                                                                                      |
| --------- | ------ | ---------------------- | ------------------------------------------------------------------------------------------------ |
| `entity`  | entity | —                      | A `select` or `input_select` entity. Without it, or when it does not exist, the model is `null`. |
| `name`    | string | friendly name, else id | Heading.                                                                                         |
| `options` | list   | the entity's `options` | Options to show, in order.                                                                       |
| `min`     | string | set                    | Minimum width of an option button, any CSS length.                                               |

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`selectModel(config, stateObj)` returns a `SelectModel`, or `null` without an entity or its state:

| Field               | Type                   | Description                                                                                  |
| ------------------- | ---------------------- | -------------------------------------------------------------------------------------------- |
| `entityId` `name`   | string                 | The entity and the heading.                                                                  |
| `state` `stateText` | string                 | The raw state, and the state with underscores as spaces.                                     |
| `dead`              | boolean                | Unavailable or unknown: no option can be chosen.                                             |
| `options`           | list of `SelectOption` | Each has `value` (as Home Assistant knows it), `text` (underscores as spaces) and `current`. |

## Methods

| Member                     | What it does                                                      |
| -------------------------- | ----------------------------------------------------------------- |
| `model()`                  | The `SelectModel` now, or `null`.                                 |
| `choose(entityId, option)` | Calls `select_option`. Pass the option's `value`, not its `text`. |

## Behaviour

- **Entities watched:** `entity`.
- **Size:** 12 columns, automatic rows; masonry size 2.
- **Config error:** `options must be a list`.
- **Editor fields:** `entity`, `name`, `min`. `options` is edited in YAML.

## Example

```ts
import { SelectCardLogic } from 'bober-core/cards/select';
import { press } from 'bober-core/press';
import { html } from 'lit';

export class MySelectCard extends SelectCardLogic {
  static override cardType = 'my-set-select';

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
```

## Used by

- Bober Terminal: [`bober-terminal-select`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-select.md)
- Boberopia: [`boberopia-select`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-select.md)
