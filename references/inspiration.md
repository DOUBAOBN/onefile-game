# Inspiration and licences

Study these. Never copy them. Star counts were read on 2026-12-10 and go stale.

## The benchmark for single-file games

**Saltline** — Felix Rieseberg (Anthropic), 2026-11-09. A first-person shooter in a rainy container port, generated in one pass from a three-sentence prompt: one `index.html`, 1,425,707 bytes, three.js r180 packed inside, no image, model or audio files anywhere. Movement, shooting, aim-down-sights, recoil, reload, shell ejection, muzzle flash, soft shadows, wet-ground reflections, rust, patrol drones, ground hounds, a three-relay mission with an extraction and a results screen, quality tiers, keyboard/mouse and touch.

Its only external dependency is Google Fonts — so it is not strictly zero-network. A file built with this skill is.

**Licence: none declared.** The Chinese-language "几猫国产3A" that circulated is a re-skin of this file with the author's credit removed. Do not copy Saltline, its mirrors, or that re-skin. The techniques it uses are ordinary three.js practice and are fair to reimplement from scratch.

## Skills worth reading

| Repo | Licence | What to take |
|---|---|---|
| [img2threejs/img2threejs](https://github.com/img2threejs/img2threejs) | Apache-2.0 | **Usable directly.** Rebuilds a reference image as a code-only procedural Three.js model through a staged pipeline with a visual gate. Use it for hard-surface models such as weapons, then merge its factory output into the single file. |
| [majidmanzarpour/threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) | MIT | A visual scorecard and render budget for browser games. Credit it if you borrow the rubric. |
| [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) | MIT | The shape of a skill that ships quality: rules plus a real-browser check plus a gate that blocks delivery. |
| [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills) | MIT | API currency. Useful when the model reaches for a three.js pattern that changed. |
| [op7418/guizang-game-skill](https://github.com/op7418/guizang-game-skill) | **AGPL-3.0** | A single-file 3D action game skill. Read the ideas; never copy the code into a permissive project. |

## What none of them covers

A hard constraint that the output is one HTML file with zero requests, all art and audio generated in code, and a gate that blocks delivery until a headless browser confirms it. Everything above ships a project, a studio, or a paid asset pipeline.
