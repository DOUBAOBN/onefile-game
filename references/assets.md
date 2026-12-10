# Asset intake

Downloaded models are allowed, but only under a licence that permits redistribution inside a single file, and only after they have been optimised. The file must still make zero requests at runtime.

## Licence

- **CC0** — preferred, no attribution required (record it anyway).
- **CC-BY** — acceptable; record the author, the source URL and the licence in `CREDITS.md` and in a comment at the top of the HTML.
- **Never** NC, ND, AGPL, "free for personal use", or an unknown licence.

## Sources

[Poly Haven](https://polyhaven.com) is CC0 and has a public API:

```bash
curl -s "https://api.polyhaven.com/assets?t=models"          # list
curl -s "https://api.polyhaven.com/info/<asset>"              # polys, dimensions, tags
curl -s "https://api.polyhaven.com/files/<asset>"             # per-resolution download URLs
```

A `.gltf` download comes with a `.bin` and its textures listed under `include`; fetch every one of them into the same relative paths. Reachability changes, so check the host before planning around an asset.

## Pipeline

1. Download the smallest resolution that still looks right (1k is usually enough for a viewmodel).
2. Optimise with `@gltf-transform/cli`:
   ```bash
   npx @gltf-transform/cli optimize in.gltf out.glb --texture-size 512 --compress meshopt
   ```
   A 1k Poly Haven model is ~6 MB raw (most of it textures). After resizing and meshopt it is usually 1–2 MB.
3. Base64 the GLB into a JS string and inline it, then decode at load:
   ```js
   import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
   import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
   const loader = new GLTFLoader();
   loader.setMeshoptDecoder(MeshoptDecoder);
   loader.parse(base64ToArrayBuffer(EMBEDDED_GLB), '', (gltf) => scene.add(gltf.scene));
   ```
   The meshopt decoder carries its WASM inline, so nothing is fetched.
4. Report the file size after the build.

## What a downloaded model does not give you

- **Separate parts.** Most CC0 models are a few merged meshes. A merged mesh cannot have its magazine or bolt animated; check the node list before planning a reload around it.
- **Animations.** CC0 sources rarely ship authored clips. Reload and inspect stay hand-keyed unless the model already contains clips.
- **Hands, weapons, or anything else that does not exist in the source.** Plan the fallback before assuming an asset exists.

## Attribution

`CREDITS.md` at the repository root lists every asset: name, author, source URL, licence. The HTML carries the same list in a comment, so a file that travels alone still names its sources.
