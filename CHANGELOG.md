# Changelog

## Unreleased

- New card logic `lan-devices`: the devices on the local network, from a sensor with a `devices` attribute.

## 1.2.0

- Panel: `icon`, `icon_color` and `icon_anim` (`spin`, `float`, `pulse`), plain text or templates like the tile's. `PanelCardLogic.iconModel()` returns the resolved icon, or `null` when `icon` is empty or still loading; an unknown animation resolves to `''`.

## 1.1.1

- Fan speed buttons send the percentage Home Assistant assigns to each discrete speed.

## 1.1.0

- Covers: `CoversCardLogic` gains `rowModel(r)` (the cover model plus `locked` and `autoOn`) and
  `coverCommand(entity, 'open' | 'stop' | 'close')`.
- Strategy: header cards no longer carry `sweep: true`. A set passes `headerExtras` to
  `defineDashboardStrategy()`.
- `registerCard()` throws on an empty card type, or a class `cardType` that is empty or differs.
- The source uses explicit `override` and no parameter properties. The core is checked with
  `noImplicitOverride` and `erasableSyntaxOnly`.
- Package: `tsconfig.json` and the empty `src/index.ts` are no longer published.
- README: how to use the core in a card set, and its conventions.

## 1.0.1

- Reactive properties use `static properties` instead of Lit decorators, so the core compiles
  under any consumer tsconfig.

## 1.0.0

- First release. Do not use it: its decorators break when the core is installed from git.
