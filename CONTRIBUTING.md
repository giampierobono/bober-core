# Contributing

## Setup

```sh
npm install
npm run check   # lint, typecheck, tests twice
```

`npm run check` must be green before every commit. There is no build: the package ships the
TypeScript in `src/`.

## What belongs here

Logic that every set needs and that has no look: config types and validation, models, service calls,
the editor, timers, formatting. Colours, words, casing, placeholders, CSS and markup belong to the
sets. A quick test: if Bober Terminal and Boberopia would want it different, it is not core.

## Code style and lint

`npm run lint` runs ESLint with zero warnings allowed, then `prettier --check`. `npm run lint:fix`
applies every automatic fix and formats.

- TypeScript uses typescript-eslint's `strictTypeChecked` and `stylisticTypeChecked`.
- `src/` also gets the Lit and accessibility rules, and `no-console`.
- Turning strings into DOM is an error everywhere; markup goes through `renderMarkup()`.
  `test/unsafe-sinks.test.ts` backs the rule up.
- Fix a finding rather than silencing it. When a disable is the honest answer, use
  `// eslint-disable-next-line <rule> -- <reason>`; an unused disable is itself an error.

`npm install` installs a pre-commit hook that lints and formats the staged files. Never skip it with
`--no-verify`.

## Class fields

A set compiles the core with its own settings, so the code must work under both class-field
semantics. `npm test` runs the suite with one and `npm run test:define-fields` with the other.

- No decorators: declare reactive properties in `static override properties`.
- `declare` the field of a reactive property and set its initial value in the constructor.
- No parameter properties and no enums (`erasableSyntaxOnly`), and an explicit `override` on every
  overridden member.

## Adding a card

1. Write `src/cards/<name>.ts` with the config interface, `CONFIG_KEYS` and its `ConfigKeysComplete`
   check, the model types, a pure model function and the abstract `<Name>CardLogic`. Copy the shape
   of an existing card, such as `src/cards/select.ts`.
2. Follow the [conventions](README.md#conventions) for models, statuses and missing values.
3. Test the model function and the logic class in `test/<name>.test.ts`.
4. Write `docs/cards/<name>.md` and add the card to the catalogue in the README.

## Documentation

Every card page has the same sections: Options, Model, Methods, Behaviour, Example and Used by.
`test/docs.test.ts` fails when:

- a card has no page, or a page has no card;
- an option of `CONFIG_KEYS` has no row in an options table;
- an export or a member that the logic class adds is not named in the page;
- an export of a shared module is not named in [docs/modules.md](docs/modules.md);
- a relative link is broken.

It does not read the prose, so update descriptions and defaults by hand with the code. Where the set
picks the default of an option, the table says `set`.

## Releasing

1. Add the version to [CHANGELOG.md](CHANGELOG.md), and bump it in `package.json` and
   `package-lock.json` (`npm version <x.y.z> --no-git-tag-version`).
2. Update the tag in the install snippet of the [README](README.md#installation).
3. Commit as `chore: release bober-core <x.y.z>`, tag it `v<x.y.z>` and push both.
4. Bump the pinned tag in each card set.

To try an unreleased change in a set, pin the commit (`#<sha>`) on a branch, and move to the tag
before you release the set.
