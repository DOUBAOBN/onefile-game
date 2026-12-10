#!/usr/bin/env node
// Headless gate for a single-file HTML game: no network, no errors, real pixels, real frame time.
// usage: node scripts/verify.mjs <index.html> [--shots 2,5,9] [--play 40] [--expect finish] [--out <dir>]
import puppeteer from 'puppeteer-core';
import zlib from 'node:zlib';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = argv.indexOf(name);
  return i > -1 ? argv[i + 1] : fallback;
};
const htmlPath = path.resolve(argv[0] ?? 'dist/index.html');
const shotTimes = flag('--shots', '2,5,9').split(',').map(Number);
const playSeconds = Number(flag('--play', 40));
const expect = flag('--expect', 'none');
const outDir = path.resolve(flag('--out', path.join(path.dirname(htmlPath), '..', 'verify')));

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p));
}

function decodePng(buf) {
  let pos = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  if (!channels || bitDepth !== 8) throw new Error(`unsupported PNG (type ${colorType}, depth ${bitDepth})`);
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    const filter = raw[rowStart];
    const prev = y > 0 ? out.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x++) {
      const v = raw[rowStart + 1 + x];
      const a = x >= channels ? out[y * stride + x - channels] : 0;
      const b = prev ? prev[x] : 0;
      const c = prev && x >= channels ? prev[x - channels] : 0;
      let val = v;
      if (filter === 1) val += a;
      else if (filter === 2) val += b;
      else if (filter === 3) val += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        val += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[y * stride + x] = val & 255;
    }
  }
  return { width, height, channels, data: out };
}

function analyze(img) {
  const { width, height, channels, data } = img;
  const n = width * height;
  const hist = new Uint32Array(4096);
  let sum = 0, sq = 0, edges = 0, dark = 0;
  const lumAt = (i) => (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * channels;
      const l = lumAt(i);
      sum += l;
      sq += l * l;
      if (l < 0.04) dark++;
      hist[((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4)]++;
      if (x + 1 < width && y + 1 < height) {
        const j = i + channels;
        const k = i + width * channels;
        if (Math.abs(l - lumAt(j)) > 0.06 || Math.abs(l - lumAt(k)) > 0.06) edges++;
      }
    }
  }
  const mean = sum / n;
  let entropy = 0;
  for (const c of hist) if (c) entropy -= (c / n) * Math.log2(c / n);
  return {
    mean: +mean.toFixed(3),
    contrast: +Math.sqrt(Math.max(0, sq / n - mean * mean)).toFixed(3),
    entropy: +entropy.toFixed(2),
    edgeDensity: +(edges / n).toFixed(3),
    dark: +(dark / n).toFixed(3),
  };
}

const chrome = findChrome();
if (!chrome) {
  console.error('FAIL   no Chrome/Edge found; set CHROME_PATH');
  process.exit(1);
}

const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: true,
  args: [
    '--use-angle=d3d11',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--enable-unsafe-swiftshader',
    '--allow-file-access-from-files',
    '--autoplay-policy=no-user-gesture-required',
    '--mute-audio',
  ],
});

const failures = [];
const warnings = [];
const report = { file: htmlPath, shots: [], requests: [], errors: [] };
let software = false;

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  await page.setRequestInterception(true);

  page.on('request', (req) => {
    const url = req.url();
    report.requests.push(url);
    if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('file:')) req.continue();
    else req.abort();
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') report.errors.push(msg.text());
  });
  page.on('pageerror', (err) => report.errors.push(String(err)));

  const url = `${pathToFileURL(htmlPath).href}?verify=1`;
  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction('window.__game && window.__game.ready === true', { timeout: 30000 });

  const gpu = await page.evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2');
    const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
  const softwareRenderer = /swiftshader|llvmpipe|software/i.test(gpu);
  software = softwareRenderer;
  report.gpu = gpu;

  await page.evaluate(() => window.__game.start());

  const t0 = Date.now();
  await mkdir(outDir, { recursive: true });
  for (const t of shotTimes) {
    const wait = t * 1000 - (Date.now() - t0);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    const file = path.join(outDir, `shot-${String(t).padStart(2, '0')}s.png`);
    const buf = await page.screenshot({ path: file, type: 'png' });
    const metrics = analyze(decodePng(buf));
    const state = await page.evaluate(() => window.__game.state());
    report.shots.push({ t, file, metrics, state });
  }

  const frameMs = await page.evaluate(
    () => new Promise((res) => {
      let n = 0;
      const start = performance.now();
      const tick = () => {
        if (++n >= 120) res((performance.now() - start) / n);
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    })
  );
  report.frameMs = +frameMs.toFixed(2);

  const deadline = Date.now() + playSeconds * 1000;
  let final = await page.evaluate(() => window.__game.state());
  while (!final.finished && !final.crashed && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 500));
    final = await page.evaluate(() => window.__game.state());
  }
  report.final = final;
  await writeFile(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}

const subRequests = report.requests.filter((u) => !u.startsWith('data:') && !u.startsWith('blob:'));
if (subRequests.length > 1) failures.push(`network: ${subRequests.length} file/http requests (expected only the document)`);
if (report.errors.length) failures.push(`runtime errors: ${report.errors.slice(0, 3).join(' | ')}`);
for (const s of report.shots) {
  const m = s.metrics;
  const tag = `shot@${s.t}s`;
  if (m.entropy < 3.0) failures.push(`${tag} entropy ${m.entropy} < 3.0 (flat or blank frame)`);
  if (m.edgeDensity < 0.02) failures.push(`${tag} edge density ${m.edgeDensity} < 0.02 (nothing on screen)`);
  if (m.mean < 0.02) failures.push(`${tag} mean luminance ${m.mean} (black frame)`);
  if (m.mean > 0.75) failures.push(`${tag} mean luminance ${m.mean} (washed out)`);
  if (m.dark > 0.9) failures.push(`${tag} ${m.dark} of pixels are black`);
}
if (expect === 'finish' && !(report.final && report.final.finished)) {
  failures.push(`expected the run to finish, got ${JSON.stringify(report.final)}`);
}
if (report.frameMs && !software && report.frameMs > 22) {
  warnings.push(`frame time ${report.frameMs} ms on ${report.gpu}`);
}

console.log(`gpu      ${report.gpu}`);
console.log(`frame    ${report.frameMs} ms/frame${software ? '  (software renderer, not gated)' : ''}`);
console.log(`requests ${subRequests.length} (document only expected)`);
console.log(`errors   ${report.errors.length}`);
for (const s of report.shots) {
  const m = s.metrics;
  console.log(
    `shot@${String(s.t).padStart(2)}s  mean ${m.mean}  contrast ${m.contrast}  entropy ${m.entropy}  edges ${m.edgeDensity}  dark ${m.dark}`
  );
}
if (report.final) console.log(`final    ${JSON.stringify(report.final)}`);
for (const w of warnings) console.log(`WARN   ${w}`);
if (failures.length) {
  for (const f of failures) console.log(`FAIL   ${f}`);
  process.exit(1);
}
console.log(`PASS   ${path.relative(process.cwd(), path.join(outDir, 'report.json'))}`);
