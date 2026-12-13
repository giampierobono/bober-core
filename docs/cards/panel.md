# panel

Free-form panel: a title row, a templated body and an icon.

`bober-core/cards/panel` exports `PanelCardLogic`, `CONFIG_KEYS` and the types `BoberPanelConfig`,
`PanelSize` and `PanelIconAnim`.

## Options

| Option        | Type                               | Default | Description                                                                                   |
| ------------- | ---------------------------------- | ------- | --------------------------------------------------------------------------------------------- |
| `title`       | string, template                   | —       | Title line, shown as text.                                                                    |
| `source`      | string, template                   | —       | Secondary text of the title line. Render it through [`renderMarkup()`](../modules.md#markup). |
| `body`        | string, template                   | —       | Body. Render it through `renderMarkup()`.                                                     |
| `icon`        | string, template                   | —       | Icon, e.g. `mdi:washing-machine`.                                                             |
| `icon_color`  | string, template                   | set     | Icon colour, any CSS colour.                                                                  |
| `icon_anim`   | `spin`, `float`, `pulse`, template | none    | Icon animation.                                                                               |
| `entity`      | entity                             | —       | Optional; the default target of the actions.                                                  |
| `size`        | `s`, `m` or `l`                    | `m`     | Base size of the text.                                                                        |
| `tap_action`  | action                             | none    | Action on a tap.                                                                              |
| `hold_action` | action                             | none    | Action on a press held for 500 ms.                                                            |

At least one of `title`, `source` and `body` is required.

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`iconModel()` returns `{ icon, color, anim }` with the templates resolved, or `null` while `icon` is
empty or still loading. An unknown animation is `''`. The set decides where the icon goes. The other
fields are plain text, from `fieldText()`.

## Methods

| Member             | What it does                                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `fieldText(field)` | The latest text of `title`, `source`, `body`, `icon`, `icon_color` or `icon_anim`; `''` until a template has its first result. |
| `iconModel()`      | The resolved icon, or `null`. Public, so a set's helpers can call it.                                                          |
| `size()`           | The `PanelSize`; `m` when unset.                                                                                               |
| `hasHead()`        | Whether `title` or `source` is set.                                                                                            |
| `hasBody()`        | Whether `body` is set.                                                                                                         |

`hasHead()` and `hasBody()` look at the config, not at the template results, so the layout does not
jump while a template loads.

## Behaviour

- **Entities watched:** `entity`. Templates need none.
- **Size:** 12 columns, automatic rows; masonry size 3 with a body, else 1.
- **Config errors:** `<type>: set at least one of title, source, body`; `<type>: size must be one of
s, m, l`.
- **Editor fields:** every option.

## Example

```ts
import { PanelCardLogic } from 'bober-core/cards/panel';
import { renderIcon } from 'bober-core/icon';
import { renderMarkup } from 'bober-core/markup';
import { html, nothing } from 'lit';

export class MyPanelCard extends PanelCardLogic {
  static override cardType = 'my-set-panel';

  protected override cardClass() {
    return `size-${this.size()}`;
  }

  protected override renderBody() {
    const icon = this.iconModel();
    return html`${
      this.hasHead()
        ? html`<header>
            ${
              icon
                ? renderIcon(icon.icon, 20, {
                    cls: icon.anim,
                    style: icon.color ? { color: icon.color } : {},
                  })
                : nothing
            }
            <h3>${this.fieldText('title')}</h3>
            ${renderMarkup(this.fieldText('source'))}
          </header>`
        : nothing
    }
    ${this.hasBody() ? html`<div>${renderMarkup(this.fieldText('body'))}</div>` : nothing}`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-panel`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-panel.md)
- Boberopia: [`boberopia-panel`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-panel.md)
