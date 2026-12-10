# Budget and quality tiers

The gate is not "it runs" — it is "it runs at 60 fps on a mid laptop and still looks right".

## Budget

| Resource | Desktop | Notes |
|---|---|---|
| Draw calls | ≤ 300 | count the reflection pass — it renders the scene twice |
| Triangles | ≤ 750k | |
| Shadow-casting lights | 0–2 | prefer blob/contact shadows over shadow maps |
| Shadow map size | ≤ 2048 | |
| Device pixel ratio | ≤ 2 | fill rate is the usual bottleneck |
| Post passes | ≤ 4 | bloom + one final pass + output |
| File size | as small as possible | three.js + addons minified is ~550 KB; report the size on every build |

Draw calls and triangles are counted across the whole frame, including the reflection pass and post passes.

## Tiers

Define tiers once and select with a URL parameter (`?q=high|med|low`). The reference example uses:

| Tier | DPR cap | Rain drops | Reflection resolution |
|---|---|---|---|
| high | 2 | 7000 | 0.75 × viewport |
| med | 1.25 | 4500 | 0.5 × viewport |
| low | 1 | 2500 | off (overlay only) |

Changing rain count or toggling the reflector means rebuilding those objects, so decide them at startup. Device pixel ratio is the one lever that is cheap to change at runtime: if the average frame time over ~90 frames exceeds 24 ms, step the DPR cap down (2 → 1.5 → 1.25 → 1) and resize the composer.

## Measuring

```js
renderer.info.autoReset = false;
// once per frame, before rendering
renderer.info.reset();
composer.render();
const { calls, triangles } = renderer.info.render;
```

Expose the numbers through the verification API so the gate can read them. Frame time must be measured in the page with `requestAnimationFrame` over at least 120 frames; a single `performance.now()` delta is noise.

## What the gate enforces

`scripts/verify.mjs` fails the build on any of:

- more than one request (the document itself) — no CDN, no fonts, no images
- any console error or uncaught exception
- a frame that is blank, black, washed out, or has no structure (entropy < 3.0, edge density < 0.02, mean luminance outside 0.02–0.75, more than 90% black pixels)
- `--expect finish` and the run does not reach the finish

Frame time is reported but only gated on a hardware renderer.
