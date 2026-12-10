# Rendering recipe

Every number here is a value that was tuned against real screenshots, not a suggestion to start from.

## Pipeline

```
WebGLRenderer(antialias:false)
  → EffectComposer (HalfFloat targets, linear HDR)
      → RenderPass
      → UnrealBloomPass(strength 0.45, radius 0.5, threshold 0.9)
      → ShaderPass(vignette + chromatic aberration + grain)
      → OutputPass(ACES filmic, exposure 0.9)
```

- Tone mapping and sRGB conversion happen **only** in `OutputPass`. Render targets stay linear HDR, so emissive values above 1.0 survive until the end.
- `renderer.info.autoReset = false`, then `renderer.info.reset()` once per frame before `composer.render()`, so the counters include the reflection pass and post passes.

## Ambient occlusion

`n8ao` plugs into this chain as a replacement for `RenderPass`:

```js
import { N8AOPass } from 'n8ao';
const ao = new N8AOPass(scene, camera, innerWidth, innerHeight);
ao.configuration.halfRes = true;
ao.configuration.gammaCorrection = false;   // OutputPass does the conversion
composer.addPass(ao);
```

`aoRadius` is in world units when `screenSpaceRadius` is false, and the effective falloff is `aoRadius * distanceFalloff * 0.2` — for a viewmodel 40 cm from the lens, `aoRadius` around `0.12` is a sensible start.

## Emissive budget

Bloom threshold is 0.9, so anything brighter than that blooms. Keep HDR multipliers inside this range:

| Surface | Multiplier |
|---|---|
| Large areas (rails, strips, signs) | 1.0 – 1.6 |
| Small accents (thruster ring, tail light, cores) | 1.5 – 2.5 |
| Anything above ~3 | blows out to a white blob |

A single flat-coloured disc at 1.8 reads as a sticker. Give emitters a shape (a torus ring, a thin bar, a texture) so they read as objects.

## Night look

- `FogExp2(color, 0.0055)` — visibility is roughly 150–250 units. Denser than 0.008 hides the skyline.
- Fog colour must be slightly lighter than the top of the sky, otherwise distant geometry fades to a hole.
- Sky: `BackSide` sphere with a gradient shader, `fog:false`, `depthWrite:false`, radius 900, and **copy the camera position onto it every frame**.
- Environment: build a tiny scene (gradient sphere + a few HDR panels in the palette colours), run it through `PMREMGenerator.fromScene`, assign to `scene.environment`, set `scene.environmentIntensity` around 0.45. This is what gives wet surfaces and metal their coloured reflections without any HDRI file.

## Wet ground

A plain `Reflector` looks like a glass floor. The working combination is two meshes:

1. `Reflector` with a **custom shader** that (a) offsets the projective lookup by a tiling normal texture so the reflection ripples, and (b) applies exp² fog by hand — the stock reflector shader has no fog, so without this the far track glows.
2. A standard-material overlay 1.5 cm above it: dark, `roughness 0.28`, `metalness 0.65`, tiled normal map, `opacity 0.62`, `polygonOffset -2/-2`.

The `color` option of `Reflector` is an sRGB hex and gets converted to linear; for a linear tint call `reflector.material.uniforms.color.value.setRGB(...)` after construction.

## Rain

`LineSegments` with 2 vertices per drop and a vertex shader that wraps the drop into a box centred on the camera:

```glsl
vec3 p = position * uBox;
p.y -= uTime * (34.0 + aSeed * 24.0);
p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;
p += uStreak * aEnd;      // aEnd is 0 on the head, 1 on the tail
```

The streak vector is the **apparent** velocity of the drop relative to the moving camera, so it grows with player speed. Line width is always 1 px in WebGL — raise alpha instead of trying to thicken lines.

## Procedural surfaces

- **Windows**: canvas grid, `RepeatWrapping`, used as `emissiveMap`. UVs must be world-scaled: `u = coord / tileWidth`, `v = y / tileHeight`. For a 256×512 texture with 8 columns and 16 rows, a tile of 6.4 × 16 world units gives 0.8 × 1.0 windows.
- Top and bottom faces of a building get UV `(0.002, 0.002)` so they sample a dark texel.
- **Palette**: one dominant hue plus two accents. Windows are mostly warm or cool white; saturated accents stay under ~10% of the lit windows, otherwise the city looks like candy.

## Camera

FOV 62 → 86 with speed, a small random shake scaled by speed, and lateral lag (camera x = 0.6 × player x, look-at x = 0.85 × player x). That lag is what makes lane changes feel physical.

## Instancing

Anything repeated along the track becomes an `InstancedMesh` with `frustumCulled = false` (the instances span the whole track, so the bounding sphere is useless). Set `count` explicitly and guard against exceeding capacity when generating.
