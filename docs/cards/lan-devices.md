# lan-devices

Table of the devices on the local network, read from a sensor attribute.

`bober-core/cards/lan-devices` exports `LanDevicesCardLogic`, `lanDevicesModel()`,
`lanDeviceModel()`, `CONFIG_KEYS` and the types `BoberLanDevicesConfig`, `LanDevicesModel`,
`LanDeviceModel` and `LanDevice`.

## Options

| Option   | Type   | Default | Description                                                     |
| -------- | ------ | ------- | --------------------------------------------------------------- |
| `entity` | entity | —       | Required. Sensor with a `devices` attribute: a list of devices. |
| `title`  | string | set     | Title line.                                                     |

The fields read from a device are `name`, `ip`, `mac`, `kind`, `vendor`, `online` and
`last_seen_age` (seconds). Any of them may be missing.

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`lanDevicesModel(list)` returns a `LanDevicesModel`: `devices`, in the order of the sensor, and
`online`, the number of online devices. Each device is a `LanDeviceModel`, from `lanDeviceModel(device)`:

| Field    | Type             | Description                                                                              |
| -------- | ---------------- | ---------------------------------------------------------------------------------------- |
| `name`   | string or `null` | The name.                                                                                |
| `ip`     | string or `null` | The last known address.                                                                  |
| `mac`    | string or `null` | The MAC address.                                                                         |
| `kind`   | string or `null` | What it is, in the sensor's words: `phone`, `tv`, `iot`.                                 |
| `vendor` | string or `null` | The maker of its network card.                                                           |
| `online` | boolean          | Whether it is online.                                                                    |
| `seen`   | `Age` or `null`  | Age of its last answer, from `ageOf()` of [`wg-peers`](wg-peers.md): `value` and `unit`. |

## Methods

| Member           | What it does                                                                                                               |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `devicesModel()` | The `LanDevicesModel` of the configured sensor plus `stale`, true while the sensor is missing, `unknown` or `unavailable`. |

## Behaviour

- **Entities watched:** `entity`.
- **Size:** 12 columns, automatic rows; masonry size 6.
- **Config error:** `entity is required`.
- **Editor fields:** `title`, `entity`.

## Example

```ts
import { LanDevicesCardLogic } from 'bober-core/cards/lan-devices';
import { html } from 'lit';

export class MyLanDevicesCard extends LanDevicesCardLogic {
  static override cardType = 'my-set-lan-devices';

  protected override renderBody() {
    const { devices, online } = this.devicesModel();
    return html`<p>${online}/${devices.length} online</p>
      ${devices.map(
        (d) =>
          html`<div class=${d.online ? 'up' : 'down'}>
            ${d.ip ?? '--'} ${d.name ?? d.vendor ?? '?'}
          </div>`,
      )}`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-lan-devices`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-lan-devices.md)
- Boberopia: [`boberopia-lan-devices`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-lan-devices.md)
