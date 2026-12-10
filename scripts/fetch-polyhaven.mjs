#!/usr/bin/env node
// Fetch a Poly Haven model (all CC0) with its .bin and textures, preserving relative paths.
// usage: node scripts/fetch-polyhaven.mjs <asset-id> [--res 1k] [--out <dir>]
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = argv.indexOf(name);
  return i > -1 ? argv[i + 1] : fallback;
};
const id = argv[0];
if (!id) {
  console.error('usage: node scripts/fetch-polyhaven.mjs <asset-id> [--res 1k] [--out <dir>]');
  process.exit(1);
}
const res = flag('--res', '1k');
const out = path.resolve(flag('--out', path.join('assets', 'raw', id)));

const files = await (await fetch(`https://api.polyhaven.com/files/${id}`)).json();
const entry = files.gltf?.[res]?.gltf;
if (!entry) {
  console.error(`no ${res} gltf for ${id}; available: ${Object.keys(files.gltf || {}).join(', ')}`);
  process.exit(1);
}

const jobs = [[path.basename(entry.url), entry.url]];
for (const [rel, inc] of Object.entries(entry.include || {})) jobs.push([rel, inc.url]);

let total = 0;
for (const [rel, url] of jobs) {
  const dest = path.join(out, rel);
  await mkdir(path.dirname(dest), { recursive: true });
  const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
  await writeFile(dest, buf);
  total += buf.length;
  console.log(`${(buf.length / 1024).toFixed(0).padStart(6)} KB  ${rel}`);
}
console.log(`done  ${(total / 1024).toFixed(0)} KB → ${out}`);
