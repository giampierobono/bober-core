# The dashboard strategy

Let a card set build a whole dashboard from the user's areas and devices. The core picks the entities
and the cards; the set brings the name and every word.

```ts
import { defineDashboardStrategy } from 'bober-core/strategy/dashboard';
import type { StrategyCopy } from 'bober-core/strategy/view';

const MY_COPY: StrategyCopy = {
  prompt: 'Home',
  homeTitle: 'Home',
  otherName: 'Other',
  homeCommand: 'Overview',
  groupCommand: (id) => `Area ${id}`,
  sections: {
    controls: 'Switches and lights',
    climate: 'Climate',
    fansVacuums: 'Fans and vacuums',
    covers: 'Covers',
    sensors: 'Sensors',
    cameras: 'Cameras',
  },
  climateTitle: (name) => name,
  entityCount: (n) => `${n} ${n === 1 ? 'entity' : 'entities'}`,
  areaSummary: (active, count) => `${active} on · ${count}`,
  noDevices: { title: 'Nothing here yet', body: 'Add devices or areas, then reload.' },
};

defineDashboardStrategy({
  type: 'my-set',
  cardPrefix: 'my-set',
  docsUrl: 'https://example.invalid/my-set',
  name: 'My Set',
  description: 'A dashboard generated from areas and devices',
  copy: MY_COPY,
});
```

The user then picks **My Set** when adding a dashboard, or writes `type: custom:my-set` under
`strategy:`.

## Options

| Option         | Type           | Default | Description                                                                                                        |
| -------------- | -------------- | ------- | ------------------------------------------------------------------------------------------------------------------ |
| `type`         | string         | —       | Required. The strategy is `custom:<type>`.                                                                         |
| `cardPrefix`   | string         | —       | Required. Cards are emitted as `custom:<cardPrefix>-<card>`, so it must match the prefix of the set's `cardType`s. |
| `docsUrl`      | string         | —       | Required. The picker links to `<docsUrl>#strategy`.                                                                |
| `name`         | string         | —       | Required. Name in the picker and title of the dashboard.                                                           |
| `description`  | string         | —       | Required. Description in the picker.                                                                               |
| `copy`         | `StrategyCopy` | —       | Required. Every word of the generated views.                                                                       |
| `headerExtras` | map            | none    | Extra options of every header card, e.g. `{ sweep: true }`. They never replace `type`, `prompt` and `command`.     |

The dashboard itself takes one option, `prompt`, which replaces `copy.prompt`.

## The words

| Field of `StrategyCopy`      | Where it shows                                                                                                           |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `prompt`                     | Prompt of every header card.                                                                                             |
| `homeTitle` `homeCommand`    | Title and header command of the landing view.                                                                            |
| `otherName`                  | Name of the view for entities without an area.                                                                           |
| `groupCommand(id)`           | Header command of an area view; `id` is the area id, or `other`.                                                         |
| `sections`                   | Headings: `controls`, `climate`, `fansVacuums`, `covers`, `sensors`, `cameras`.                                          |
| `climateTitle(name)`         | Title of a climate card.                                                                                                 |
| `entityCount(n)`             | Entity count of an area panel.                                                                                           |
| `areaSummary(active, count)` | Body of an area panel. `active` is a template that renders how many lights, switches and fans are on; place it as it is. |
| `noDevices`                  | `title` and `body` of the panel shown when there is nothing to list.                                                     |

## What it builds

- A **home** view with one panel per area, plus one for the entities without an area.
- One view per area, with a header card and a section per kind of entity.
- An **other** view, only when some entities have no area.

| Entity                                | Card                                                            |
| ------------------------------------- | --------------------------------------------------------------- |
| `light`, `switch`, `input_boolean`    | [`control`](cards/control.md)                                   |
| `select`, `input_select`              | [`select`](cards/select.md)                                     |
| `number`, `input_number`              | [`number`](cards/number.md)                                     |
| `climate`                             | [`setpoint`](cards/setpoint.md), current and target temperature |
| `fan`                                 | [`fan`](cards/fan.md)                                           |
| `vacuum`                              | [`vacuum`](cards/vacuum.md)                                     |
| `cover`                               | one [`covers`](cards/covers.md) with a row per cover            |
| `sensor` with a unit or a state class | [`tile`](cards/tile.md)                                         |
| `binary_sensor`                       | [`tile`](cards/tile.md)                                         |
| other `sensor`                        | rows of one [`kv`](cards/kv.md)                                 |
| `camera`                              | [`camera`](cards/camera.md)                                     |
| `image`                               | one [`gallery`](cards/gallery.md)                               |

A set that defines the strategy must register all of these, plus [`header`](cards/header.md) and
[`panel`](cards/panel.md).

- Entities of any other domain are skipped. So are hidden ones and those of the category `config` or
  `diagnostic`.
- An entity without an area takes the area of its device.
- Sensors are classified by their attributes, not by their state, so an unavailable one still gets
  the right card.
- A binary sensor of a problem class (`battery`, `carbon_monoxide`, `gas`, `moisture`, `problem`,
  `safety`, `smoke`, `tamper`) is `bad` while `on`.
- Names that contain template markup are escaped, so Home Assistant shows them as they are.

`bober-core/strategy/collect` and `bober-core/strategy/view` hold the two halves of the work, grouping
the entities and building the views. Except for the `StrategyCopy` type, a set does not need them.
