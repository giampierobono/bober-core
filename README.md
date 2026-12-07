# bober-core

The shared logic of the Bober card sets for Home Assistant Lovelace: configuration types, semantic
card models, abstract card logic classes and registration helpers. It ships TypeScript source with
no build step. A card set consumes it as a git dependency and compiles it with its own toolchain,
adding the look: colours, words, CSS and markup.

It is not a card set and it is not published to npm.

## Using it in a card set

### Install

```json
"dependencies": {
  "bober-core": "git+https://github.com/giampierobono/bober-core.git#v1.2.0",
  "lit": "^3.3.3"
}
```

- Pin an exact tag (`#vX.Y.Z`). See [CHANGELOG.md](CHANGELOG.md).
- **Never use `v1.0.0`.** Its reactive properties use Lit decorators, which break when the core is
  compiled by a consumer's toolchain after a git install. `v1.0.1` and later have no decorators.
- A git install runs the core's `prepare` script. npm fetches the commit into a temporary
  directory, installs the core's dev dependencies there (the lint and test toolchain), runs
  `prepare` and packs the published files into `node_modules`. This makes the first install slower.
  Nothing from the dev toolchain ends up in your `node_modules/bober-core`.

### Lit is a peer

`lit` is a peer dependency: the set provides it. The set's bundle must contain one copy of Lit,
so tell Vite to dedupe it:

```ts
// vite.config.ts
export default defineConfig({
  resolve: { dedupe: ['lit', 'lit-html', 'lit-element', '@lit/reactive-element'] },
});
```

### Vitest

The core is TypeScript source inside `node_modules`, so Vitest must transform it:

```ts
// vitest.config.ts
export default defineConfig({
  test: { server: { deps: { inline: [/bober-core/] } } },
});
```

### Subpath API

There is no root entry. Import each module by path:

- `bober-core/<module>`: shared modules: `base-card`, `actions`, `press`, `format`, `icon`,
  `markup`, `register`, `services`, `template`, `editor`, `types`, `clock`, `lists`, `globals`.
- `bober-core/cards/<name>`: one module per card, e.g. `bober-core/cards/covers`. Each exports
  the card's config type, `CONFIG_KEYS`, its model function(s) and an abstract
  `<Name>CardLogic` class.
- `bober-core/strategy/dashboard`: `defineDashboardStrategy()`, the generated dashboard.

### The subclass contract

A set's card subclasses `<Name>CardLogic`:

```ts
import { CoversCardLogic } from 'bober-core/cards/covers';
import { registerCard } from 'bober-core/register';
import { css, html } from 'lit';

export class MyCoversCard extends CoversCardLogic {
  static override cardType = 'my-set-covers';
  static override styles = css`
    /* the set's look */
  `;

  protected override renderBody() {
    return html`...`;
  }
}

registerCard(
  { type: MyCoversCard.cardType, name: 'My Covers', description: '...' },
  MyCoversCard,
  'https://example.invalid/my-set',
);
```

- **`static cardType`** is the element name. The stub config (`custom:<cardType>`) is built from
  it. Pass `MyCard.cardType` to `registerCard`: it throws when the type is empty, when the class's
  `cardType` is empty, or when the two differ.
- **`renderBody()`** draws the inside of the card. The base wraps it in `ha-card`.
- **`static styles`** is empty in the base: the core ships no CSS. The set supplies it all.
- **`data-bober-own-action`**: every inner clickable element (button, row, slider) must carry it,
  or a tap on it also fires the card's own tap action. The `press` directive from
  `bober-core/press` sets it.
- **`data-bober-fill`**: the base sets this host attribute when the card should stretch to its
  grid cell (`fillsCell()`, or the per-card `fill` option). The set's CSS styles it.
- **`--bober-icon-size`**: `renderIcon()` from `bober-core/icon` sizes its icon through this custom
  property. It is the only `--bober-*` property the core uses.
- **`innerCardMod()`** (camera card): return a card-mod style for the inner card, or `undefined`.
- The logic class owns config validation, the editor schema, the stub config, watched entities,
  sizes, service calls and controllers. Use the protected model accessors and command methods
  (for example `rowModel(r)` and `coverCommand(entity, 'open')` on covers) rather than
  re-deriving state or calling services in the render.

### The panel's icon

`PanelCardLogic` takes `icon`, `icon_color` and `icon_anim` (`spin`, `float`, `pulse`) like the
tile does: plain text or a Home Assistant template, rendered live. Its public `iconModel()`
returns `{ icon, color, anim }` with the templates resolved, or `null` while `icon` is empty or
still loading; an unknown animation resolves to `''`. The set decides where the icon goes and
how it looks (`renderIcon()` from `bober-core/icon` draws it).

### The dashboard strategy

```ts
import { defineDashboardStrategy } from 'bober-core/strategy/dashboard';

defineDashboardStrategy({
  type: 'my-set', // custom:my-set in a dashboard config
  cardPrefix: 'my-set', // cards are emitted as custom:my-set-<card>
  docsUrl: 'https://example.invalid/my-set',
  name: 'My Set',
  description: 'A dashboard generated from areas and devices',
  copy: MY_COPY, // a StrategyCopy: every word of the generated views
  headerExtras: { sweep: true }, // optional: extra options of every header card
});
```

- `StrategyCopy` holds every word the dashboard shows: the default prompt, view titles, header
  commands, section headings and panel texts. The core only places them.
- `cardPrefix` must match the prefix of the set's `cardType`s.
- `headerExtras` are added to every header card after `type`, `prompt` and `command`, and never
  replace them. Without it the header cards carry only those three keys.

## Conventions

### Model accessors

- A module-level model function is named after what it models: `coverModel()`, `fanModel()`,
  `kvRowModel()`, `wgPeersModel()`. It is pure and is exported for the set's tests.
- The logic class exposes it through a protected accessor that reads config and `hass`:
  `model()` for a single-entity card, `rowModel(r)` / `rowModels()` for rows, and a named
  accessor where the model is not the card's whole state (`tableModel()`, `logModel(now)`,
  `peersModel()`, `linkModel()`, `shotModel(im)`).
- `model()` returns `null` where the card has nothing to show (no entity or no state).
- Display text is a localized `*Text` field next to its raw value (`pos` and `posText`).

### Status unions

Each card types its status as a union. The set maps it to colours and words with an exhaustive
`Record<Status, string>`.

- `offline`: the entity is missing, `unavailable` or `unknown`, so the card cannot act on it
  (covers, fan, vacuum, countdown).
- `dead`: a displayed value is missing or unavailable, while the card itself keeps working (a kv
  row).
- `other`: a known state that no specific member covers (vacuum, docker rows, containers,
  events).
- `normal`: a value that is neither good nor bad (kv rows).
- `standby`: available but not running (fan).

### Missing values

`null` means a value is missing. The core never invents a placeholder such as `--` or `N/A`: the
set chooses what to show. (A kv row matches a missing attribute as `--` against its `good` and
`bad` lists, for config compatibility, but its `text` is still `null`.)

## Compiler flags

The core is checked with `strict`, `noImplicitOverride` and `erasableSyntaxOnly`. Its test suite
runs twice: with `useDefineForClassFields: false` and with `target: ES2022`,
`useDefineForClassFields: true`. It uses no decorators, so `experimentalDecorators` does not
matter.

These flags are **not** supported, and a set that enables them for its own code must not
type-check the core with them: `noPropertyAccessFromIndexSignature`, `exactOptionalPropertyTypes`
and `noUncheckedIndexedAccess`.
