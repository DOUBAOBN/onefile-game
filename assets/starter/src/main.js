// Starter: a working pipeline (renderer, HDR post chain, environment, sky, fog, game loop,
// verification API). Replace the marked section with the actual game; keep everything else.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// ---------------------------------------------------------------- config
const params = new URLSearchParams(location.search);
const VERIFY = params.has('verify');
const SEED = Number(params.get('seed') || (VERIFY ? 1 : Date.now() % 1e6));
const ACCENT = 0x00e5ff;

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(SEED);
const hdr = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
renderer.info.autoReset = false;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0b0a1c, 0.0055);
const camera = new THREE.PerspectiveCamera(64, innerWidth / innerHeight, 0.3, 1500);

// environment from a tiny procedural scene — no HDRI file
{
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(
    new THREE.SphereGeometry(60, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying vec3 vP; void main(){ float h = normalize(vP).y; gl_FragColor = vec4(mix(vec3(0.06,0.03,0.11), vec3(0.01,0.012,0.03), smoothstep(-0.1,0.6,h)),1.0); }',
    })
  ));
  for (let i = 0; i < 12; i++) {
    const p = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 16),
      new THREE.MeshBasicMaterial({ color: hdr(i % 2 ? ACCENT : 0xff2bd6, 3.2), side: THREE.DoubleSide })
    );
    const a = (i / 12) * Math.PI * 2;
    p.position.set(Math.cos(a) * 34, 2 + (i % 3) * 7, Math.sin(a) * 34);
    p.lookAt(0, 4, 0);
    env.add(p);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(env, 0.03).texture;
  scene.environmentIntensity = 0.45;
  pmrem.dispose();
}

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(900, 32, 20),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = mix(vec3(0.045,0.02,0.085), vec3(0.004,0.006,0.018), smoothstep(-0.05,0.45,h)); c += vec3(0.30,0.05,0.26)*exp(-abs(h)*10.0); gl_FragColor = vec4(c,1.0); }',
  })
);
scene.add(sky);
scene.add(new THREE.AmbientLight(0x2a3350, 1.1));
const key = new THREE.DirectionalLight(0x6f86c8, 1.4);
key.position.set(-40, 80, 30);
scene.add(key);

// ---------------------------------------------------------------- post
const composer = new EffectComposer(renderer);
composer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
composer.setSize(innerWidth, innerHeight);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.45, 0.5, 0.9));
const finalPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVignette: { value: 0.6 }, uAberration: { value: 0.012 }, uGrain: { value: 0.022 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uVignette, uAberration, uGrain; varying vec2 vUv;
    void main(){
      vec2 c = vUv - 0.5; float d = dot(c, c); vec2 o = c * d * uAberration;
      vec3 col = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b);
      col *= 1.0 - uVignette * smoothstep(0.10, 0.50, d);
      float n = fract(sin(dot(gl_FragCoord.xy + uTime * 61.0, vec2(12.9898, 78.233))) * 43758.5453);
      col += (n - 0.5) * uGrain;
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
});
composer.addPass(finalPass);
composer.addPass(new OutputPass());

// ---------------------------------------------------------------- game (replace this section)
const TOTAL = 600;
const state = { mode: 'menu', t: 0, z: 0, v: 0, score: 0, bot: VERIFY };
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(400, TOTAL + 400),
  new THREE.MeshStandardMaterial({ color: 0x0a0c14, roughness: 0.4, metalness: 0.6 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.z = -TOTAL / 2;
scene.add(ground);
for (let i = 0; i < 60; i++) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(2 + rnd() * 4, 2 + rnd() * 14, 2 + rnd() * 4),
    new THREE.MeshStandardMaterial({ color: 0x10131c, roughness: 0.5, metalness: 0.4, emissive: ACCENT, emissiveIntensity: rnd() < 0.3 ? 1.2 : 0 })
  );
  m.position.set((rnd() < 0.5 ? -1 : 1) * (10 + rnd() * 30), m.geometry.parameters.height / 2, -rnd() * TOTAL);
  scene.add(m);
}
const player = new THREE.Mesh(new THREE.BoxGeometry(1, 0.6, 2), new THREE.MeshStandardMaterial({ color: 0x2a3346, metalness: 0.7, roughness: 0.3 }));
scene.add(player);
for (const s of [-1, 1]) {
  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.6, TOTAL + 200),
    new THREE.MeshStandardMaterial({ color: 0x141824, roughness: 0.4, metalness: 0.8 })
  );
  rail.position.set(s * 6, 0.3, -TOTAL / 2);
  scene.add(rail);
  const glow = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.08, TOTAL + 200),
    new THREE.MeshBasicMaterial({ color: hdr(ACCENT, 1.5) })
  );
  glow.position.set(s * 6, 0.64, -TOTAL / 2);
  scene.add(glow);
}
for (let z = -20; z > -TOTAL; z -= 60) {
  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(9, 0.25, 8, 32, Math.PI),
    new THREE.MeshBasicMaterial({ color: hdr(0xff2bd6, 1.4) })
  );
  arch.position.set(0, 0, z);
  scene.add(arch);
}

const $ = (id) => document.getElementById(id);
const ui = { a: $('a'), b: $('b'), start: $('start'), end: $('end'), endTitle: $('endTitle'), endInfo: $('endInfo') };

function resetRun() {
  state.mode = 'run';
  state.z = 0; state.v = 30; state.score = 0; state.t = 0;
  ui.start.classList.add('hidden');
  ui.end.classList.add('hidden');
}
function endRun(title, info) {
  state.mode = title === 'WIN' ? 'finish' : 'crash';
  ui.endTitle.textContent = title;
  ui.endInfo.textContent = info;
  ui.end.classList.remove('hidden');
}

function update(dt) {
  state.t += dt;
  if (state.mode === 'run') {
    state.v += (60 - state.v) * Math.min(1, dt * 2);
    state.z -= state.v * dt;
    if (state.z <= -TOTAL) endRun('WIN', `${state.t.toFixed(1)} S`);
  } else if (state.mode !== 'menu') {
    state.v *= Math.max(0, 1 - dt * 2);
  }
  player.position.set(0, 0.8, state.z);
  camera.position.set(0, 3, state.z + 8);
  camera.lookAt(0, 1, state.z - 10);
  sky.position.copy(camera.position);
  finalPass.uniforms.uTime.value = state.t;
  ui.a.textContent = Math.round(state.v * 2.7);
  ui.b.textContent = state.score;
}

// ---------------------------------------------------------------- input
function startOrRetry() { if (state.mode !== 'run') resetRun(); }
addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); startOrRetry(); } });
addEventListener('pointerdown', startOrRetry);
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

// ---------------------------------------------------------------- loop + verification API (keep this)
let last = performance.now();
let frames = 0;
function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  update(dt);
  renderer.info.reset();
  composer.render();
  if (++frames === 2) window.__game.ready = true;
  requestAnimationFrame(frame);
}

window.__game = {
  ready: false,
  start() { if (state.mode !== 'run') resetRun(); },
  state() {
    return {
      mode: state.mode,
      t: +state.t.toFixed(2),
      crashed: state.mode === 'crash',
      finished: state.mode === 'finish',
      calls: renderer.info.render.calls,
      tris: renderer.info.render.triangles,
      seed: SEED,
    };
  },
};

requestAnimationFrame(frame);
