# Pitfalls

Each entry is a bug that was actually hit while building the reference example, with the symptom that gives it away.

## Post-processing

- **Chromatic aberration shreds the image.** The offset is `c * d * k` where `c = uv - 0.5` and `d = dot(c,c)`. `k = 0.22` moves the red and blue channels by ~110 px at 1280 wide and turns every bright edge into red/green/blue blocks. Use `k ≈ 0.012`.
- **Grain is added in linear HDR**, before tone mapping, so it is loud in the shadows. `0.02` is enough.
- `renderer.toneMapping` is ignored while rendering into a render target. Set it anyway — `OutputPass` reads it.

## Emissive and bloom

- Emissive above ~3 with bloom strength above ~0.6 produces a white blob that hides the object.
- A large flat emissive disc reads as a sticker even when it is not blown out. Use a ring, a bar, or a texture.

## Geometry and UVs

- **Window UVs are world-scaled, not 0–1.** `u = coord / tileWidth`. With 8 columns per tile and a tile of 16 units, windows come out 2 units wide and the city looks like a toy block wall.
- `DataTexture` defaults to `NearestFilter` with no mipmaps — normal maps look blocky until you set `LinearFilter`, `LinearMipmapLinearFilter`, `generateMipmaps = true`.
- `texture.repeat` only applies to materials that use the texture's matrix. A raw `ShaderMaterial` uniform ignores it, so scale UVs in the shader.

## Long tracks

- **Stacked planes z-fight.** With `near = 0.1` and a 4 km track, planes 1.5 cm apart flicker in the distance. Use `near = 0.3` and `polygonOffset` on the upper plane.
- The stock `Reflector` shader has no fog, so the far end of a long reflective track stays bright. Supply a custom shader that applies exp² fog from the view-space distance.
- `Reflector`'s `color` option is an sRGB hex converted to linear, which makes it much darker than it looks. Set the uniform with `setRGB` for a linear value.

## Motion

- **Do not derive roll from lateral velocity.** With an exponential approach, `vx` reaches ~50 units/s during a lane change and `rotation.z = -vx * 0.035` rolls the vehicle past 90°. Derive the lean from the remaining offset and clamp it: `lean = clamp((targetX - x) * 0.1, -0.32, 0.32)`.
- A chase camera that tracks player x exactly kills the sense of motion. Lag it (0.6× position, 0.85× look-at).

## Instancing

- Set `mesh.count` explicitly; an `InstancedMesh` created with capacity N still renders N instances until you do.
- Guard generation against capacity overflow, otherwise `setMatrixAt` silently writes out of range.

## Build and verification

- three.js r150+ ships no UMD build of its addons, so an `importmap` pointing at a CDN breaks the "no network" rule. Bundle with esbuild and inline the result.
- `String.replace` with a bundle as the replacement string expands `$&`, `$1`, `$$`. Always pass a function: `template.replace(marker, () => bundle)`.
- A bundle containing `</script` ends the inline script early. Escape it as `<\/script`.
- Headless Chrome falls back to SwiftShader (software) unless launched with `--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist`. On a software renderer, frame time says nothing about the real game.
