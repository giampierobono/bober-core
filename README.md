# bober-core

The shared logic of the Bober card sets for Home Assistant Lovelace: configuration types, semantic
card models, abstract card logic classes and registration helpers. It ships TypeScript source with
no build step. A card set consumes it as a git dependency (`github:giampierobono/bober-core#<tag>`)
and compiles it with its own toolchain, adding the look: colours, words, CSS and markup.

It is not a card set and it is not published to npm.
