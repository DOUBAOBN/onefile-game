#!/usr/bin/env node
// Bundle a game project into ONE self-contained HTML file.
// usage: node scripts/build.mjs <project-dir> [--out <file>] [--budget <bytes>]
// reads  <project-dir>/src/index.html  (must contain the marker <!--BUNDLE-->)
//        <project-dir>/src/main.js     (entry, may import three and its addons)
// writes <project-dir>/dist/index.html
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = argv.indexOf(name);
  return i > -1 ? argv[i + 1] : fallback;
};
const projectDir = path.resolve(argv[0] && !argv[0].startsWith('--') ? argv[0] : '.');
const outFile = path.resolve(flag('--out', path.join(projectDir, 'dist', 'index.html')));
const budgetArg = flag('--budget', null);
const budget = budgetArg === null ? null : Number(budgetArg);

const entry = path.join(projectDir, 'src', 'main.js');
const shell = path.join(projectDir, 'src', 'index.html');

const result = await build({
  entryPoints: [entry],
  bundle: true,
  format: 'iife',
  minify: true,
  target: 'es2020',
  charset: 'utf8',
  legalComments: 'inline',
  write: false,
  logLevel: 'warning',
  loader: { '.glb': 'binary' },
});

const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const template = await readFile(shell, 'utf8');
if (!template.includes('<!--BUNDLE-->')) {
  console.error(`FAIL  ${shell} has no <!--BUNDLE--> marker`);
  process.exit(1);
}
// function replacement: the bundle contains "$&"-style sequences that String.replace would expand
const html = template.replace('<!--BUNDLE-->', () => `<script>\n${js}\n</script>`);

const problems = [];
const external = [
  [/\b(?:src|href)\s*=\s*["']\s*(?:https?:)?\/\//i, 'remote src/href attribute'],
  [/url\(\s*["']?\s*(?:https?:)?\/\//i, 'remote url() in CSS'],
  [/@import\s+["']?(?:https?:)?\/\//i, 'remote @import'],
  [/\bimport\s*\(\s*["']https?:/i, 'remote dynamic import'],
  [/\bfetch\s*\(\s*["']https?:/i, 'remote fetch at load'],
];
for (const [re, label] of external) {
  const m = html.match(re);
  if (m) problems.push(`${label}: ${m[0].slice(0, 60)}`);
}

const bytes = Buffer.byteLength(html, 'utf8');
if (budget !== null && bytes > budget) {
  problems.push(`size ${(bytes / 1024).toFixed(0)} KB exceeds budget ${(budget / 1024).toFixed(0)} KB`);
}

await mkdir(path.dirname(outFile), { recursive: true });
await writeFile(outFile, html);

console.log(`built  ${outFile}`);
console.log(`size   ${(bytes / 1024).toFixed(0)} KB${budget === null ? '' : `  (budget ${(budget / 1024).toFixed(0)} KB)`}`);
if (bytes > 1_500_000) console.log('WARN   over 1.5 MB — check for embedded data that could be generated in code');
if (problems.length) {
  for (const p of problems) console.log(`FAIL   ${p}`);
  process.exit(1);
}
console.log('PASS   single file, no remote references');
