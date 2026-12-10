# Single-file rules

The deliverable is **one `.html` file** that a person can double-click and play with the network off.

## What qualifies

- Exactly one file, no sibling assets.
- Zero requests at runtime. No CDN, no webfonts, no remote images, no analytics.
- As small as possible. There is no hard cap, but every byte of embedded data is a smell — generate it in code unless an asset is genuinely better than what you can build.
- Downloaded assets are allowed under a redistributable licence, optimised and embedded as base64 — see `references/assets.md`. Audio stays synthesised with WebAudio.
- No API keys, and no service needed at runtime. If the file needs a service to produce or fetch its art, it is not self-contained.

## How the build works

`scripts/build.mjs <project-dir>` reads `src/index.html` and `src/main.js`, bundles the entry with esbuild (IIFE, minified, `legalComments: 'inline'`), and replaces the `<!--BUNDLE-->` marker in the shell with an inline `<script>`.

Two things the script does that are easy to get wrong by hand:

- the replacement is a **function**, because a bundle contains `$&`-style sequences that `String.replace` would expand;
- `</script` inside the bundle is escaped to `<\/script`.

It then fails the build if the output contains a remote `src`/`href`, a remote `url()`, a remote `@import`, a remote dynamic `import`, or a `fetch` of an http(s) URL, and if the file exceeds the budget.

## Why bundling is required

three.js r150+ ships its addons as ES modules only. An `importmap` pointing at a CDN makes the file depend on the network, which disqualifies it. Bundling is a build-time step; the output has no dependencies.

## Licensing

- three.js is MIT — keep `legalComments: 'inline'` so the notice survives minification.
- Do not bundle AGPL code into a permissively licensed repository.
- Anything copied from another skill needs its licence checked and its source credited.

## Fonts and audio

- No webfonts. Use a system stack: `"Segoe UI", system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif`.
- Audio contexts start suspended until a user gesture; create the context inside the click/keydown handler that starts the game.
