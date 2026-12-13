# wg-peers

WireGuard peer table, read from a sensor attribute.

`bober-core/cards/wg-peers` exports `WgPeersCardLogic`, `wgPeersModel()`, `wgPeerModel()`,
`wgPeers()`, `byteSize()`, `ageOf()`, `CONFIG_KEYS` and the types `BoberWgPeersConfig`,
`WgPeersModel`, `WgPeerModel`, `WgPeer`, `ByteSize` and `Age`.

## Options

| Option   | Type   | Default | Description                                                                                      |
| -------- | ------ | ------- | ------------------------------------------------------------------------------------------------ |
| `entity` | entity | —       | Required. Sensor with an `interfaces` attribute: a list of interfaces, each with a `peers` list. |
| `title`  | string | set     | Title line.                                                                                      |

The fields read from a peer are `name`, `connected`, `allowed_ips`, `endpoint`,
`latest_handshake_age_seconds`, `transfer_rx` and `transfer_tx`. Any of them may be missing.

The common option `fill` (true or false) is also accepted; see
[Common options](../../README.md#common-options).

## Model

`wgPeersModel(interfaces, hass)` returns a `WgPeersModel`: `peers` and `live`, the number of connected
peers. Each peer is a `WgPeerModel`, from `wgPeerModel(hass, peer)`:

| Field       | Type             | Description                                                                                 |
| ----------- | ---------------- | ------------------------------------------------------------------------------------------- |
| `connected` | boolean          | Whether the peer is connected.                                                              |
| `name`      | string or `null` | The name without its `peer_` prefix.                                                        |
| `ips`       | string or `null` | The allowed IPs.                                                                            |
| `endpoint`  | string or `null` | The endpoint; `null` when missing or `(none)`.                                              |
| `handshake` | `Age` or `null`  | Age of the last handshake: `value` and `unit` (`second`, `minute`, `hour` or `day`).        |
| `rx` `tx`   | `ByteSize`       | Received and sent bytes: `text` scaled by 1024 to the `power`, 0 for bytes up to 4 for TiB. |

The set writes the units, so `power` and `unit` are semantic. The helpers are exported too:
`wgPeers(interfaces)` flattens the peers (each a `WgPeer`), `byteSize(hass, bytes)` and
`ageOf(seconds)` build the two values.

## Methods

| Member         | What it does                                 |
| -------------- | -------------------------------------------- |
| `peersModel()` | The `WgPeersModel` of the configured sensor. |

## Behaviour

- **Entities watched:** `entity`.
- **Size:** 12 columns, automatic rows; masonry size 3.
- **Config error:** `entity is required`.
- **Editor fields:** `title`, `entity`.

## Example

```ts
import { type ByteSize, WgPeersCardLogic } from 'bober-core/cards/wg-peers';
import { html } from 'lit';

const bytes = (b: ByteSize) => `${b.text} ${['B', 'KiB', 'MiB', 'GiB', 'TiB'][b.power]}`;

export class MyWgPeersCard extends WgPeersCardLogic {
  static override cardType = 'my-set-wg-peers';

  protected override renderBody() {
    const { peers, live } = this.peersModel();
    return html`<p>${live}/${peers.length} connected</p>
      ${peers.map(
        (p) =>
          html`<div class=${p.connected ? 'up' : 'down'}>
            ${p.name ?? '?'} ${p.ips ?? '--'} in ${bytes(p.rx)}, out ${bytes(p.tx)}
          </div>`,
      )}`;
  }
}
```

## Used by

- Bober Terminal: [`bober-terminal-wg-peers`](https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-terminal-wg-peers.md)
- Boberopia: [`boberopia-wg-peers`](https://github.com/giampierobono/boberopia-cards/blob/main/docs/cards/boberopia-wg-peers.md)
