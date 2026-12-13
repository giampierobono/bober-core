# Shared modules

What every card is built on. Import each module by path, `bober-core/<module>`; there is no root
entry. The card modules are in the [card catalogue](../README.md#card-catalogue).

| Module                    | What it is for                                           |
| ------------------------- | -------------------------------------------------------- |
| [`base-card`](#base-card) | The class behind every card: config, rendering, actions. |
| [`register`](#register)   | Defines a card and lists it in the card picker.          |
| [`press`](#press)         | Tap and hold on an inner button or row.                  |
| [`actions`](#actions)     | Home Assistant actions and the press rules.              |
| [`services`](#services)   | Service calls.                                           |
| [`template`](#template)   | Live Home Assistant templates in an option.              |
| [`markup`](#markup)       | Safe markup from a template result.                      |
| [`format`](#format)       | Numbers, dates, times and states in the user's profile.  |
| [`icon`](#icon)           | Icons.                                                   |
| [`clock`](#clock)         | A shared timer.                                          |
| [`editor`](#editor)       | Fields of the visual editor and stub entities.           |
| [`lists`](#lists)         | Safe reads of entity attributes that hold lists.         |
| [`types`](#types)         | The slices of Home Assistant the core uses.              |
| [`globals`](#globals)     | `window.customCards` and `window.customStrategies`.      |

## `base-card`

`BoberBaseCard<Config>` is the Lit element that every `<Name>CardLogic` extends. Extend it directly
only for a card the core does not have.

Hooks a card may override. The logic class of a core card already sets those its logic needs, so
call `super` when you extend one of them.

| Hook                     | Default                   | What it does                                                                 |
| ------------------------ | ------------------------- | ---------------------------------------------------------------------------- |
| `renderBody()`           | required                  | The inside of the card. The base wraps it in `ha-card`.                      |
| `validateConfig(config)` | accepts all               | Throws a readable `Error` for an invalid config.                             |
| `watchedEntities()`      | `entity`                  | Entity ids whose changes re-render the card.                                 |
| `defaultActions()`       | none                      | `tap_action` and `hold_action` when the config has none.                     |
| `cardClass()`            | empty                     | Extra classes of `ha-card`.                                                  |
| `cardStyle()`            | empty                     | Inline style properties of `ha-card`.                                        |
| `tickMs()`               | `null`                    | Period of the shared clock, or `null` for none.                              |
| `fillsCell()`            | `true`                    | Whether the card stretches to its grid cell. The `fill` option overrides it. |
| `getCardSize()`          | `2`                       | Size in a masonry view.                                                      |
| `getGridOptions()`       | 6 columns, automatic rows | Size in a sections view.                                                     |

Members a card may read:

| Member         | What it gives                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------ |
| `hass`         | The Home Assistant object, once it is set.                                                       |
| `config`       | The config. Throws before `setConfig()`; every hook runs after it.                               |
| `maybeConfig`  | The config or `undefined`, for code that can run earlier, such as a `TemplateController` source. |
| `stateObj()`   | The state of the card's `entity`.                                                                |
| `stateObj(id)` | The state of `id`. It never falls back to `entity`, even for an unset `id`.                      |

**When it renders.** A new `hass` renders the card only if a watched entity changed. A plain
`requestUpdate()`, from a clock tick or a template result, always renders.

**Reactive properties.** Declare your own with `static override properties` and a `declare`d field,
and set the initial value in the constructor. A class field would shadow Lit's accessor under some
compiler settings. Lit merges them with those of the base.

## `register`

`registerCard(info, constructor, docsUrl)` defines the element and adds it to the card picker.
`info` is a `CardInfo`: `type`, `name` and `description`. The picker's help link points to
`<docsUrl>/blob/main/docs/cards/<type>.md`.

It throws when `info.type` is empty, or when the class's `cardType` is empty or differs from it. A
second call for the same type changes nothing.

## `press`

`press({ tap, hold })` is a directive for an inner clickable element:

```ts
html`<button ?disabled=${atMax} ${press({ tap: () => this.step(1) })}>+</button>`;
```

- It sets `data-bober-own-action`, so the card's own action does not fire as well.
- It follows the [press rules](#actions). Without `hold`, a press of any length is a tap.
- It gives a plain element (a row, a thumbnail) `tabindex="0"` and `role="button"`.
- It adds the class `hold` when there is a `hold` handler. With a dynamic `class` binding, put
  `press` after it.

The handlers are a `PressHandlers`.

## `actions`

The base card already handles `tap_action` and `hold_action`. Use these for anything else.

| Export                             | What it does                                                                                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fireMoreInfo(node, entityId)`     | Opens the more-info dialog of an entity.                                                                                                          |
| `fireAction(node, config, action)` | Runs the `tap` or `hold` action of an `ActionsConfig` through Home Assistant's `hass-action` event (`HassActionDetail`). Does nothing for `none`. |
| `ActionController`                 | Binds the press rules to a host's element. Options: `ActionControllerOptions`.                                                                    |
| `PressTracker`                     | The press rules on one element, without Lit. Options: `PressTrackerOptions`.                                                                      |
| `ActionKind`                       | `'tap'` or `'hold'`.                                                                                                                              |
| `HOLD_MS` `MOVE_TOLERANCE_PX`      | 500 and 10.                                                                                                                                       |
| `OWN_ACTION_ATTR`                  | `'data-bober-own-action'`.                                                                                                                        |

The press rules:

- A press held for 500 ms is a hold and fires at once; a shorter one is a tap.
- Moving more than 10 px cancels the press, and so does a scroll.
- Only the primary pointer counts.
- The context menu is suppressed during a press, and so is the click after a hold.
- Enter and Space are a tap.
- A disabled element never fires.

## `services`

`callService(hass, domain, service, data)` calls a service and does not wait for it. Without `hass`
nothing happens, and a failed call is logged with `console.warn`. The card re-renders from the next
state update.

## `template`

`TemplateController` renders a Home Assistant template live, over the websocket:

```ts
private readonly note = new TemplateController(this, () => ({
  hass: this.hass,
  template: this.maybeConfig?.note,
}));

// in renderBody()
html`<p>${this.note.value}</p>`;
```

- The function returns a `TemplateSource`. Use `maybeConfig` in it, since it runs before
  `setConfig()` as well.
- `value` is the latest result. Plain text is returned as is.
- `value` is `''` until the first result and after an error. A warning keeps the last value.
- Each distinct error is logged once.
- It subscribes while the card is connected and subscribes again only when the template or the
  connection changes.
- Templated entities need no `watchedEntities()` entry.
- Home Assistant returns typed results, so `{{ 21.0 }}` can give `21`. Keep text around a number
  when the exact digits matter.

`isTemplate(value)` is `true` for a string with `{{` or `{%`.

## `markup`

`renderMarkup(source)` turns a string into a Lit template through a whitelist. It is the only way
text from an option may become elements: never use `unsafeHTML` or `innerHTML`.

- **Tags:** `span`, `b`, `i`, `div`, `br`, `small`.
- **Attribute:** `class`, limited to `MARKUP_CLASSES`.
- **Dropped with their text:** `script`, `style`, `template` and `noscript` (see `isDropped()`).
- **Everything else** keeps only its text, as does nesting deeper than `MARKUP_MAX_DEPTH` (32).

The set styles the classes:

| Classes                            | Meaning                                       |
| ---------------------------------- | --------------------------------------------- |
| `g` `c` `a` `r` `d` `w`            | Colours: green, cyan, amber, red, dim, white. |
| `alarm` `blink`                    | Effects.                                      |
| `ell`                              | Ellipsis.                                     |
| `t-xs` `t-s` `t-m` `t-l` `t-xl`    | Sizes.                                        |
| `t-row` `t-line` `t-gap` `t-track` | Layout and spacing.                           |

`MARKUP_HELP` is the editor's help text for a markup option.

## `format`

Values in the user's Home Assistant profile. The helpers return plain text without casing, and `null`
where a value is missing or cannot be parsed. Words such as "ago" and placeholders such as `--` are
the set's.

**Numbers**

| Export                                               | What it does                                                                                                                                |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `formatNumber(hass, value, decimals?, { grouping })` | A number in the profile's format. Without `decimals` it keeps its own digits.                                                               |
| `formatEntityNumber(hass, stateObj, decimals?)`      | A numeric state with `decimals`, else with the entity's precision. Other states are unchanged.                                              |
| `localizeState(hass, stateObj, force?)`              | The state, localized when the entity is numeric or `force` is set.                                                                          |
| `localizeNumeric(hass, text, { grouping })`          | A plain decimal number in text, localized. Any other text is unchanged.                                                                     |
| `formatRate(hass, bytesPerSecond)`                   | `1.5 KB/s`, scaled by 1024 up to GB/s.                                                                                                      |
| `joinValueUnit(value, unit)`                         | `42%`, `72°C`, `3.2 kW`: no space before `%` and `°`.                                                                                       |
| `isNumericEntity(stateObj)`                          | Whether Home Assistant treats the state as a number: a `sensor` with a unit or a state class, a `number`, an `input_number` or a `counter`. |
| `isNumericState(state)`                              | Whether a state string is a finite number.                                                                                                  |
| `entityPrecision(hass, stateObj)`                    | The entity's display precision, or `undefined`.                                                                                             |
| `numberLocale(hass)`                                 | The locale and grouping behind `formatNumber()`.                                                                                            |
| `clampDecimals(decimals)` `toFixedSafe(n, decimals)` | Decimals from YAML clamped to 0 to 20, and a `toFixed()` that never throws.                                                                 |

**Dates and times**

| Export                                  | What it does                                                             |
| --------------------------------------- | ------------------------------------------------------------------------ |
| `formatTimestamp(hass, date, seconds?)` | Date and time.                                                           |
| `formatClock(hass, date, seconds?)`     | Time of day.                                                             |
| `formatDayMonth(hass, date)`            | `30 nov`, in the profile's language.                                     |
| `formatDateTime(hass, raw)`             | Date and time from an ISO string, a `YYYY-MM-DD` or epoch digits.        |
| `formatMinutes(minutes)`                | `45` below an hour, `2:05` from an hour up.                              |
| `ago(timestamp, now)`                   | An `Ago`: `value`, `unit` (an `AgoUnit`: `m`, `h` or `d`) and `justNow`. |

**States**

| Export                 | What it does                                                                       |
| ---------------------- | ---------------------------------------------------------------------------------- |
| `isUnavailable(state)` | Missing, `unavailable` or `unknown`.                                               |
| `stateClass(state)`    | A colour class: `r` when unavailable, `g` for `on`, `d` for `off`, else `c`.       |
| `levelClass(level)`    | The colour class of a `Level`: `g`, `a`, `r` or `d`.                               |
| `toStateList(list)`    | A list of states from YAML, with the booleans of unquoted `on` and `off` put back. |
| `valueText(value)`     | Any attribute value as text, or `undefined` when missing.                          |

## `icon`

`renderIcon(icon, sizePx, options)` renders an `ha-icon`. The `IconOptions` are `cls` (classes),
`style` (inline properties) and `placeholder` (an empty `span` when there is no icon, to keep a grid
column). Without an icon it renders nothing.

The size goes into `--bober-icon-size`, which the set's CSS applies:

```css
ha-icon {
  --mdc-icon-size: var(--bober-icon-size, 24px);
}
```

## `clock`

A card normally returns a period from `tickMs()` and needs nothing else. All the cards with the same
period share one timer.

| Export                          | What it does                                                                   |
| ------------------------------- | ------------------------------------------------------------------------------ |
| `CLOCK_MS`                      | 30 seconds, the period for relative times.                                     |
| `ClockController`               | Re-renders its host every period while it is connected. The base card has one. |
| `subscribeClock(fn, periodMs?)` | Calls `fn` every period and returns the unsubscribe function.                  |

## `editor`

Building blocks of `getConfigForm()`, for a card that adds options or is not in the core.

| Export                                  | What it gives                          |
| --------------------------------------- | -------------------------------------- |
| `entityField(name?)`                    | An entity picker; `entity` by default. |
| `textField(name, { multiline })`        | A text field or a text area.           |
| `iconField(name?)`                      | An icon picker; `icon` by default.     |
| `numberField(name, { min, max, step })` | A number box.                          |
| `boolField(name)`                       | A switch.                              |
| `selectField(name, options)`            | A dropdown.                            |
| `actionField(name)`                     | An action editor.                      |
| `computeLabel(field)`                   | The English label of a field.          |
| `HaConfigForm` `HaFormSchema`           | The types of the form and of a field.  |

A stub config picks a real entity when it can:

| Export                                              | What it finds                                                          |
| --------------------------------------------------- | ---------------------------------------------------------------------- |
| `firstEntityOf(hass, domains)`                      | The first entity of those domains, or `undefined`.                     |
| `firstEntity(hass, domains?)`                       | The same, else any entity.                                             |
| `firstEntityWithAttribute(hass, domain, attribute)` | The first entity of the domain that has the attribute, or `undefined`. |

## `lists`

Sensors that carry a list in an attribute may hold anything. These never throw.

| Export                             | What it does                                        |
| ---------------------------------- | --------------------------------------------------- |
| `attributeOf(hass, id, attribute)` | The attribute's value, or `undefined`.              |
| `namedItems(list)`                 | The items that are objects with a non-empty `name`. |
| `isItem(value)`                    | Whether a value is a plain object, an `Item`.       |

## `types`

- `HomeAssistant` is the slice of the `hass` object the core reads, with `HassEntity`,
  `HassEntityRegistryDisplay`, `HassArea`, `HassDevice`, `HassFloor`, `HassConnection` and
  `HassUnsubscribe`.
- `ActionConfig` is a standard Home Assistant action.
- `Level` is `ok`, `warn`, `bad` or `off`.
- `ColorClass` is a colour of the [markup vocabulary](#markup): `g`, `c`, `a`, `r`, `d` or `w`.

## `globals`

Types `window.customCards` and `window.customStrategies`, with their entries `CustomCardEntry` and
`CustomStrategyEntry`. `register` imports it, so a set rarely needs to.
