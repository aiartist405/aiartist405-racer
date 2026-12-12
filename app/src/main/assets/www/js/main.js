import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildCar, CAR_STYLES, setCarColor, preloadModels } from './car.js';
preloadModels();
import { makeSky, buildWorld, SUN_DIR, blobShadow } from './world.js';
import { tex, hdr, ready } from './assets.js';

const Q = new URLSearchParams(location.search);
const SHOT = Q.get('shot');
const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LAPS = 2;
const COLORS = ['#c8102e', '#f2b705', '#0f62fe', '#f4f4f4', '#151515', '#2e8b57', '#ff6a13', '#7a2cc8'];
const STYLES = Object.keys(CAR_STYLES);
const AI_STYLES = STYLES.filter((k) => !CAR_STYLES[k].model); // rivals stay on the built-in cars
const CAR_STATS = { vortex: [0.78, 0.8, 0.75, 0.7], striker: [0.7, 0.92, 0.9, 0.65], monarch: [0.95, 0.68, 0.62, 0.8], viper3d: [0.85, 0.82, 0.8, 0.75] };
const CAR_TUNING = { vortex: { vmax: 74, acc: 19, grip: 1 }, striker: { vmax: 71, acc: 22, grip: 1.12 }, monarch: { vmax: 78, acc: 17, grip: 0.92 }, viper3d: { vmax: 76, acc: 19, grip: 1.02 } };

const store = {
  get() { try { return Object.assign({ quality: 'medium', steer: 'tilt', sens: 1, car: 'vortex', color: 0, best: null }, JSON.parse(localStorage.getItem('apex') || '{}')); } catch (e) { return { quality: 'medium', steer: 'tilt', sens: 1, car: 'vortex', color: 0 }; } },
  set(p) { const s = Object.assign(store.get(), p); localStorage.setItem('apex', JSON.stringify(s)); return s; },
};
let cfg = store.get();
if (Q.get('q')) cfg.quality = Q.get('q');

// ---------------------------------------------------------------- renderer
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: cfg.quality !== 'low', powerPreference: 'high-performance' });
const PR = { low: 0.75, medium: 1, high: Math.min(window.devicePixelRatio || 1, 1.5) };
renderer.setPixelRatio(PR[cfg.quality] || 1);
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const pmrem = new THREE.PMREMGenerator(renderer);

const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 6000);

// ---------------------------------------------------------------- race scene
const scene = new THREE.Scene();
// Real sunset sky (Poly Haven "Kloppenheim 06 Pure Sky", CC0) for the background and the reflections.
// The drawn sky stays as a fallback until the photo loads.
const sky = makeSky(); scene.add(sky);
const envScene = new THREE.Scene(); envScene.add(makeSky());
const skyEnv = pmrem.fromScene(envScene, 0.02, 0.1, 5000).texture;
scene.environment = skyEnv;
scene.fog = new THREE.Fog(0xa59c9c, 260, 1900);
scene.add(new THREE.HemisphereLight(0xb4c4e6, 0x6b5e50, 0.9));
const sun = new THREE.DirectionalLight(0xffd2a6, 2.7); sun.position.copy(SUN_DIR).multiplyScalar(100); scene.add(sun);
const world = buildWorld(scene, skyEnv, cfg.quality);
const { track } = world;
{
  const bg = tex('sky.jpg', { aniso: 1 });
  bg.mapping = THREE.EquirectangularReflectionMapping; bg.wrapS = bg.wrapT = THREE.ClampToEdgeWrapping;
  bg.generateMipmaps = false; bg.minFilter = THREE.LinearFilter;
  ready().then(() => { if (bg.image && bg.image.width) { scene.background = bg; scene.remove(sky); } });
  const swapEnv = (oldT, newT) => scene.traverse((o) => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; ms.forEach((m) => { if (m.envMap === oldT) { m.envMap = newT; m.needsUpdate = true; } }); });
  hdr('sky.hdr').then((h) => {
    if (!h) return;
    try { const env = pmrem.fromEquirectangular(h).texture; swapEnv(skyEnv, env); scene.environment = env; h.dispose(); } catch (e) {}
  });
}

// ---------------------------------------------------------------- garage scene
const garage = new THREE.Scene();
garage.background = new THREE.Color(0x07080b);
garage.fog = new THREE.Fog(0x07080b, 12, 34);
const roomEnv = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
garage.environment = roomEnv;
garage.environmentIntensity = 0.55;
// photo studio lighting (Poly Haven "Studio Small 09", CC0) for showroom reflections on the paint
hdr('studio.hdr').then((h) => { if (!h) return; try { garage.environment = pmrem.fromEquirectangular(h).texture; garage.environmentIntensity = 0.75; h.dispose(); } catch (e) {} });
{
  const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.MeshStandardMaterial({ color: 0x0d0e12, roughness: 0.22, metalness: 0.7, envMap: roomEnv, envMapIntensity: 0.55 }));
  floor.rotation.x = -Math.PI / 2; garage.add(floor);
  const table = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.7, 0.12, 64), new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.3, metalness: 0.8, envMap: roomEnv, envMapIntensity: 0.55 }));
  table.position.y = 0.06; garage.add(table);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.65, 0.035, 8, 96), new THREE.MeshStandardMaterial({ color: 0xffd21f, emissive: 0xffb800, emissiveIntensity: 1.2 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.12; garage.add(ring);
  const barM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.4 });
  for (const z of [-3, 0, 3]) { const b = new THREE.Mesh(new THREE.BoxGeometry(9, 0.08, 0.25), barM); b.position.set(0, 6.5, z); garage.add(b); }
  garage.add(new THREE.HemisphereLight(0xffffff, 0x111111, 0.5));
  const key = new THREE.SpotLight(0xffffff, 120, 30, 0.6, 0.6); key.position.set(4, 8, 6); garage.add(key);
  const rim = new THREE.SpotLight(0x88aaff, 80, 30, 0.7, 0.7); rim.position.set(-6, 5, -6); garage.add(rim);
}
let garageCar = null, garageAngle = 0.6;
function showGarageCar() {
  if (garageCar) garage.remove(garageCar);
  garageCar = buildCar(cfg.car, COLORS[cfg.color], null);
  garageCar.position.y = 0.12;
  garage.add(garageCar);
}

// ---------------------------------------------------------------- post-processing
let composer = null, renderPass = null;
if (cfg.quality === 'high') {
  composer = new EffectComposer(renderer);
  renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.32, 0.4, 0.92));
  composer.addPass(new OutputPass());
}
function draw(sc) {
  if (composer) { renderPass.scene = sc; composer.render(); } else renderer.render(sc, camera);
}
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight, false);
  if (composer) composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

// ---------------------------------------------------------------- cars
const shadowMat = blobShadow();
const cars = [];
const AI_NAMES = ['Kai', 'Rhea', 'Marco', 'Suki', 'Dex'];
function makeEntity(style, color, isPlayer, i) {
  const obj = buildCar(style, color, null, { darkRims: !isPlayer && i % 2 === 0 });
  scene.add(obj);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 5.4), shadowMat); sh.rotation.x = -Math.PI / 2; scene.add(sh);
  return { obj, sh, style, isPlayer, name: isPlayer ? 'You' : AI_NAMES[i - 1], prog: 0, x: 0, v: 0, yaw: 0, head: 0, slip: 0, steer: 0, y: 0, vy: 0, air: false, airT: 0, pitch: 0, lastGround: 0, lastSlope: 0, crashT: 0, spin: 0, boostT: 0, ghostT: 0, done: false, time: 0,
    ai: { tx: 0, t: 0, vmax: 0, skill: 0 }, tune: CAR_TUNING[style] };
}
function setupRace() {
  cars.forEach((c) => { scene.remove(c.obj); scene.remove(c.sh); });
  cars.length = 0;
  const me = makeEntity(cfg.car, COLORS[cfg.color], true, 0);
  cars.push(me);
  const pal = COLORS.filter((_, i) => i !== cfg.color);
  for (let i = 1; i < 6; i++) {
    const e = makeEntity(AI_STYLES[i % AI_STYLES.length], pal[i % pal.length], false, i);
    e.ai.skill = 0.9 + i * 0.022; e.ai.vmax = (CAR_TUNING[e.style].vmax - 2) * e.ai.skill;
    cars.push(e);
  }
  // grid: player starts 4th-ish so there's someone to chase
  const slots = [3, 0, 1, 2, 4, 5];
  cars.forEach((c, i) => {
    const slot = slots[i];
    c.prog = -10 - Math.floor(slot / 2) * 11;
    c.x = slot % 2 ? 3.6 : -3.6; c.ai.tx = c.x; c.v = 0; c.done = false; c.time = 0; c.yaw = 0; c.head = 0; c.y = 0; c.air = false; c.crashT = 0; c.spin = 0;
  });
  race.time = 0; race.nitro = 0.35; race.drift = 0; race.driftTotal = 0; race.msgT = 0; race.finished = false;
}

// ---------------------------------------------------------------- input
const inp = { steer: 0, brake: false, nitro: false, keys: {}, tilt: null, tiltZero: 0, pad: null, padT: 0, native: { x: 0, nitro: false, brake: false } };
addEventListener('keydown', (e) => { inp.keys[e.key] = true; if (e.key === 'Escape' || e.key === 'p') togglePause(); });
addEventListener('keyup', (e) => { inp.keys[e.key] = false; });
addEventListener('devicemotion', (e) => {
  const g = e.accelerationIncludingGravity; if (!g || g.x == null) return;
  const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
  const raw = ang === 90 ? g.y : ang === 270 || ang === -90 ? -g.y : g.x;
  inp.tilt = Math.asin(clamp(raw / 9.81, -1, 1)) * 57.3;
});
// native controller bridge from the Android app
window.__pad = (x, nitro, brake) => { inp.native.x = x; inp.native.nitro = !!nitro; inp.native.brake = !!brake; inp.padT = performance.now(); };
window.__padBtn = (name, down) => {
  inp.padT = performance.now();
  if (name === 'a') inp.native.nitroBtn = down;
  if (name === 'b') inp.native.brakeBtn = down;
  if (name === 'left' || name === 'right') inp.native.hat = down ? (name === 'left' ? -1 : 1) : 0;
  if (!down) return;
  if (state === 'garage') { if (name === 'left') act.prevCar(); else if (name === 'right') act.nextCar(); else if (name === 'a' || name === 'start') act.play(); }
  else if (name === 'start') togglePause();
  else if (state === 'paused' && name === 'a') togglePause();
};
document.querySelectorAll('[data-hold]').forEach((b) => {
  const k = b.dataset.hold;
  const on = (e) => { e.preventDefault(); inp[k] = true; b.classList.add('held'); };
  const off = (e) => { e.preventDefault(); inp[k] = false; b.classList.remove('held'); };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
});
let padPrev = {};
function readInput() {
  let steer = 0, nitro = inp.nitro, brake = inp.brake;
  const k = inp.keys;
  if (k.ArrowLeft || k.a) steer -= 1;
  if (k.ArrowRight || k.d) steer += 1;
  if (k[' '] || k.ArrowDown || k.s) brake = true;
  if (k.Shift || k.ArrowUp || k.w) nitro = true;
  // Gamepad API (works in most browsers and recent Android WebViews)
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let gp = null; for (const p of pads) if (p && p.connected) { gp = p; break; }
  let usingPad = false;
  if (gp) {
    const ax = gp.axes[0] || 0, dl = gp.buttons[14] && gp.buttons[14].pressed, dr = gp.buttons[15] && gp.buttons[15].pressed;
    const any = Math.abs(ax) > 0.12 || gp.buttons.some((b) => b.pressed);
    if (any) inp.padT = performance.now();
    if (performance.now() - inp.padT < 4000) {
      usingPad = true;
      steer = Math.abs(ax) > 0.08 ? Math.sign(ax) * Math.pow(Math.abs(ax), 1.4) : 0;
      if (dl) steer = -1; if (dr) steer = 1;
      nitro = nitro || gp.buttons[0]?.pressed || (gp.buttons[7]?.value || 0) > 0.3;
      brake = brake || gp.buttons[1]?.pressed || (gp.buttons[6]?.value || 0) > 0.3;
      const start = gp.buttons[9]?.pressed;
      if (start && !padPrev.start) togglePause();
      if (state === 'garage') {
        if (dl && !padPrev.dl) act.prevCar(); if (dr && !padPrev.dr) act.nextCar();
        if (gp.buttons[0]?.pressed && !padPrev.a) act.play();
      }
      padPrev = { start, dl, dr, a: gp.buttons[0]?.pressed };
    }
  }
  if (!usingPad && performance.now() - inp.padT < 4000) {
    usingPad = true; steer = inp.native.hat || inp.native.x; nitro = nitro || inp.native.nitro || !!inp.native.nitroBtn; brake = brake || inp.native.brake || !!inp.native.brakeBtn;
  }
  if (!usingPad && cfg.steer === 'tilt' && inp.tilt != null && steer === 0) {
    const d = inp.tilt - inp.tiltZero;
    const dead = 2.5, full = 24 / cfg.sens;
    steer = Math.abs(d) < dead ? 0 : clamp((d - Math.sign(d) * dead) / (full - dead), -1, 1);
  }
  inp.usingPad = usingPad;
  return { steer, nitro, brake };
}

// ---------------------------------------------------------------- audio (synth engine)
let audio = null;
function initAudio() {
  if (audio || SHOT) return;
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const master = ac.createGain(); master.gain.value = 0.18; master.connect(ac.destination);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.connect(master);
    const o1 = ac.createOscillator(); o1.type = 'sawtooth'; const o2 = ac.createOscillator(); o2.type = 'square';
    const g1 = ac.createGain(); g1.gain.value = 0.5; const g2 = ac.createGain(); g2.gain.value = 0.25;
    o1.connect(g1).connect(lp); o2.connect(g2).connect(lp); o1.start(); o2.start();
    const nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const ns = ac.createBufferSource(); ns.buffer = nb; ns.loop = true;
    const nf = ac.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1800; nf.Q.value = 0.7;
    const ng = ac.createGain(); ng.gain.value = 0; ns.connect(nf).connect(ng).connect(master); ns.start();
    audio = { ac, o1, o2, lp, ng, master };
  } catch (e) { audio = null; }
}
addEventListener('pointerdown', initAudio, { once: false });
function updateAudio(c, nitroOn, drifting) {
  if (!audio) return;
  const gears = [0, 16, 28, 40, 52, 64, 99];
  let g = 1; while (g < gears.length - 1 && c.v > gears[g]) g++;
  const lo = gears[g - 1], hi = gears[g];
  const rpm = clamp((c.v - lo) / (hi - lo), 0, 1);
  const f = 55 + rpm * 95 + g * 6 + (state === 'countdown' ? 40 + Math.sin(performance.now() / 120) * 25 : 0);
  const t = audio.ac.currentTime;
  audio.o1.frequency.setTargetAtTime(f, t, 0.05); audio.o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
  audio.lp.frequency.setTargetAtTime(600 + rpm * 1400 + (nitroOn ? 900 : 0), t, 0.08);
  audio.ng.gain.setTargetAtTime((drifting ? 0.35 : 0) + (nitroOn ? 0.18 : 0), t, 0.1);
  audio.master.gain.setTargetAtTime(state === 'race' || state === 'countdown' ? 0.18 : 0, t, 0.2);
}

// ---------------------------------------------------------------- simulation
const race = { time: 0, nitro: 0.35, drift: 0, driftTotal: 0, msgT: 0, finished: false, count: 0, shake: 0 };
let state = 'garage';
const tmp = { a: {}, b: {} };
const V3 = () => new THREE.Vector3();
const fwd = V3(), rgt = V3(), upv = new THREE.Vector3(0, 1, 0), pos = V3(), m4 = new THREE.Matrix4(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();

function maxCurve(s, from, to) { let m = 0; for (let d = from; d <= to; d += 8) m = Math.max(m, Math.abs(track.sample(s + d, tmp.b).k)); return m; }

function groundAt(c) {
  // height of any ramp under the car (0 on normal road)
  const L = track.length, s = ((c.prog % L) + L) % L;
  for (const r of track.ramps) {
    const d = s - r.s;
    if (d >= 0 && d <= r.len && Math.abs(c.x) <= r.half + 0.6) return { h: r.h * d / r.len, slope: r.h / r.len, ramp: r, end: d > r.len - 1.2 };
  }
  return { h: 0, slope: 0 };
}
function onBoost(c) {
  const L = track.length, s = ((c.prog % L) + L) % L;
  return track.boosts.some((b) => s - b.s >= 0 && s - b.s <= b.len && Math.abs(c.x) <= b.half + 0.5);
}
// vertical movement shared by every car: ramps, jumps and landings
function stepHeight(c, dt) {
  const g = groundAt(c);
  if (c.air) {
    c.vy -= 24 * dt; c.y += c.vy * dt; c.airT += dt;
    c.pitch += (-Math.atan2(c.vy, Math.max(c.v, 1)) * 0.7 - c.pitch) * Math.min(1, dt * 4);
    if (c.y <= g.h) {
      c.y = g.h; c.air = false; c.pitch = 0;
      if (c.isPlayer) {
        race.shake = 0.5;
        if (c.airT > 0.5) { message('AIR TIME', c.airT.toFixed(2) + ' s', 1.2); race.nitro = Math.min(1, race.nitro + c.airT * 0.25); }
      }
    }
    return;
  }
  if (c.lastGround > 0.6 && g.h === 0 && c.v > 18) {
    // ran off the end of a ramp: launch
    c.air = true; c.airT = 0; c.vy = c.v * c.lastSlope * 0.95; c.y = c.lastGround;
  } else {
    c.y = g.h; c.pitch = g.h > 0 ? -Math.atan(g.slope) : c.pitch * 0.8;
  }
  c.lastGround = g.h; c.lastSlope = g.slope;
}

function stepPlayer(c, dt, input) {
  const t = c.tune;
  const smp = track.sample(c.prog, tmp.a);
  if (c.crashT > 0) { // wrecked: spin out, then reset on the track
    c.crashT -= dt; c.v *= 1 - 2.2 * dt; c.spin += dt * 9 * Math.max(0.2, c.crashT / 2);
    c.prog += c.v * dt; c.yaw = c.head + c.spin;
    if (c.crashT <= 0) {
      c.spin = 0; c.head = 0; c.yaw = 0; c.x = clamp(c.x * 0.3, -3, 3); c.v = 26; c.ghostT = 1.5;
      message('BACK ON TRACK', '', 1.2);
    }
    c.nitroOn = false; c.drifting = false;
    return;
  }
  c.steer += (input.steer - c.steer) * Math.min(1, dt * 10);
  const drifting = input.brake && Math.abs(c.steer) > 0.25 && c.v > 25 && !c.air;
  if (onBoost(c)) { if (c.boostT <= 0) message('SPEED BOOST', '', 1); c.boostT = 1.6; }
  c.boostT = Math.max(0, (c.boostT || 0) - dt);
  const nitroOn = input.nitro && race.nitro > 0.02 && state === 'race';
  const boosting = nitroOn || c.boostT > 0;
  const vmax = t.vmax + (nitroOn ? 20 : 0) + (c.boostT > 0 ? 16 : 0);
  let acc = t.acc * (1 - c.v / vmax) + (nitroOn ? 16 : 0) + (c.boostT > 0 ? 24 : 0);
  if (input.brake && !drifting) acc = -26;
  if (drifting) acc = Math.min(acc, -3.5);
  if (c.v > vmax) acc = -8;
  if (c.air) acc = Math.min(acc, 0) * 0.2;
  c.v = Math.max(0, c.v + acc * dt);
  if (nitroOn) race.nitro = Math.max(0, race.nitro - 0.26 * dt);

  // Real heading physics: the car keeps going straight unless you steer.
  // head = angle between the car and the road; the road bending away changes it.
  const turnMax = Math.min(1.75, 0.5 + c.v * 0.022) * t.grip * (drifting ? 1.3 : 1) * (c.air ? 0.6 : 1);
  c.head += (c.steer * turnMax - smp.kr * c.v) * dt;
  c.head = clamp(c.head, -1.1, 1.1);
  c.x += c.v * Math.sin(c.head) * dt;
  c.prog += c.v * Math.cos(c.head) * dt;

  const lim = track.RW + 1.1;
  if (Math.abs(c.x) > lim) {
    const into = Math.sign(c.x) === Math.sign(Math.sin(c.head));
    const impact = into ? c.v * Math.abs(Math.sin(c.head)) : 0;
    c.x = Math.sign(c.x) * lim;
    if (impact > 13 && !(c.ghostT > 0)) {
      c.crashT = 2.0; c.spin = 0; race.shake = 1.2; c.v *= 0.55;
      banner('WRECKED!', 1.6); message('', '', 0.01);
    } else {
      if (into) c.head *= -0.25;
      c.v *= 1 - (0.08 + impact * 0.012); race.shake = Math.max(race.shake, 0.5);
      if (impact > 4) message('WALL HIT', '', 0.6);
    }
  }
  c.ghostT = Math.max(0, (c.ghostT || 0) - dt);
  const slip = drifting ? c.steer * 0.38 : c.steer * 0.05;
  c.slip = (c.slip || 0) + (slip - (c.slip || 0)) * Math.min(1, dt * (drifting ? 5 : 8));
  c.yaw = c.head + c.slip;
  if (drifting) { race.drift += c.v * dt; race.driftTotal += c.v * dt; race.nitro = Math.min(1, race.nitro + 0.3 * dt); message('METERS DRIFTED', race.drift.toFixed(2) + ' m', 0.5); }
  else if (race.drift > 0) { race.drift = 0; }
  race.nitro = Math.min(1, race.nitro + 0.012 * dt);
  c.nitroOn = boosting; c.drifting = drifting;
}

function stepAI(c, dt, me) {
  const smp = track.sample(c.prog, tmp.a);
  const kk = maxCurve(c.prog, 20, 70);
  let vt = Math.min(c.ai.vmax, Math.sqrt(30 / Math.max(kk, 1e-4)));
  const gap = c.prog - me.prog;
  vt *= gap > 60 ? 0.94 : gap < -80 ? 1.08 : 1; // light rubber-banding
  if (onBoost(c)) c.boostT = 1.4;
  c.boostT = Math.max(0, (c.boostT || 0) - dt);
  if (c.boostT > 0) vt += 14;
  c.v += clamp(vt - c.v, -20 * dt, (c.boostT > 0 ? 24 : 14) * dt);
  c.nitroOn = c.boostT > 0;
  c.ai.t -= dt;
  if (c.ai.t <= 0) { c.ai.t = 2.5 + Math.random() * 4; c.ai.tx = (Math.random() * 2 - 1) * 6; }
  for (const o of cars) {
    if (o === c) continue;
    const ds = o.prog - c.prog;
    if (ds > 0 && ds < 14 && Math.abs(o.x - c.x) < 2.6) { c.ai.tx = o.x > c.x ? Math.max(-7, o.x - 3.4) : Math.min(7, o.x + 3.4); }
  }
  // racing line: drift to the inside of corners
  const inside = clamp(-smp.k * 260, -4, 4);
  const tx = clamp(c.ai.tx * 0.6 + inside, -7, 7);
  const dx = tx - c.x;
  c.steer += (clamp(dx * 0.4, -1, 1) - c.steer) * Math.min(1, dt * 6);
  c.x += clamp(dx, -5 * dt, 5 * dt);
  c.yaw += (c.steer * 0.1 - c.yaw) * Math.min(1, dt * 6);
  c.prog += c.v * dt;
}

function collide() {
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j];
    const ds = b.prog - a.prog, dx = b.x - a.x;
    if (a.air || b.air || a.crashT > 0 || b.crashT > 0 || a.ghostT > 0 || b.ghostT > 0) continue;
    if (Math.abs(ds) < 4.5 && Math.abs(dx) < 2.05) {
      const push = (2.05 - Math.abs(dx)) * 0.5 * (dx >= 0 ? 1 : -1);
      a.x -= push; b.x += push;
      const back = ds > 0 ? a : b, front = ds > 0 ? b : a;
      if (Math.abs(ds) < 4.4) { back.v *= 0.985; front.v = Math.max(front.v, back.v * 0.99); }
      if (a.isPlayer || b.isPlayer) { race.shake = Math.max(race.shake, 0.35); }
    }
  }
}

function place(c) {
  const smp = track.sample(c.prog, tmp.a);
  fwd.copy(smp.t).multiplyScalar(Math.cos(c.yaw)).addScaledVector(smp.r, Math.sin(c.yaw)).normalize();
  pos.copy(smp.p).addScaledVector(smp.r, c.x); pos.y += 0.02;
  const xAxis = rgt.crossVectors(upv, fwd).normalize();
  const yAxis = V3().crossVectors(fwd, xAxis).normalize();
  m4.makeBasis(xAxis, yAxis, fwd);
  c.obj.quaternion.setFromRotationMatrix(m4);
  qb.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -c.steer * 0.035 * Math.min(1, c.v / 40) + (c.crashT > 0 ? Math.sin(c.spin * 0.7) * 0.25 : 0));
  c.obj.quaternion.multiply(qb);
  if (c.pitch) { qb.setFromAxisAngle(new THREE.Vector3(1, 0, 0), c.pitch); c.obj.quaternion.multiply(qb); }
  c.obj.position.copy(pos); c.obj.position.y += c.y;
  c.obj.visible = !(c.ghostT > 0) || (Math.floor(performance.now() / 90) % 2 === 0);
  c.sh.position.set(pos.x, pos.y + 0.03, pos.z);
  c.sh.rotation.z = -Math.atan2(fwd.x, fwd.z) + Math.PI;
  const ud = c.obj.userData;
  for (const w of ud.wheels) {
    w.wheel.rotation.x += (c.v / 0.375) * (1 / 60);
    if (w.front) w.pivot.rotation.y = -c.steer * 0.42;
  }
  for (const f of ud.flames) { f.material.opacity = c.nitroOn ? 0.75 + Math.random() * 0.25 : 0; f.scale.y = c.nitroOn ? 0.8 + Math.random() * 0.6 : 1; }
}

// camera: rebuilt from the car's position every frame; only direction, distance and height are smoothed
const camDir = new THREE.Vector3(0, 0, 1); let camDist = 6.5, camLook = V3();
function updateCamera(c, dt, snap) {
  const smp = track.sample(c.prog, tmp.a);
  const carDir = V3().copy(smp.t).multiplyScalar(Math.cos(c.yaw)).addScaledVector(smp.r, Math.sin(c.yaw));
  const want = V3().copy(smp.t).multiplyScalar(0.72).addScaledVector(carDir, 0.28).normalize();
  if (snap) camDir.copy(want); else camDir.lerp(want, 1 - Math.exp(-dt * 6)).normalize();
  const wd = 6.2 + c.v * 0.014 + (c.nitroOn ? 1.1 : 0);
  camDist += (wd - camDist) * (snap ? 1 : 1 - Math.exp(-dt * 3));
  const carP = V3().copy(smp.p).addScaledVector(smp.r, c.x);
  camera.position.copy(carP).addScaledVector(camDir, -camDist); camera.position.y += 2.1 + c.y * 0.7;
  camLook.copy(carP).addScaledVector(camDir, 7); camLook.y += 1.0 + c.y * 0.8;
  if (race.shake > 0) { camera.position.x += (Math.random() - 0.5) * race.shake * 0.25; camera.position.y += (Math.random() - 0.5) * race.shake * 0.2; race.shake = Math.max(0, race.shake - dt * 2); }
  camera.lookAt(camLook);
  camera.rotateZ(-c.steer * 0.025);
  const fov = 60 + Math.min(1, c.v / 80) * 10 + (c.nitroOn ? 9 : 0);
  camera.fov += (fov - camera.fov) * (snap ? 1 : Math.min(1, dt * 4));
  camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- HUD
const hud = { pos: $('#hPos'), speed: $('#hSpeed'), lap: $('#hLap'), time: $('#hTime'), nitro: $('#hNitro'), msg: $('#hMsg'), banner: $('#hBanner'), count: $('#hCount') };
const fmt = (t) => { const m = Math.floor(t / 60), s = t % 60; return String(m).padStart(2, '0') + ':' + s.toFixed(3).padStart(6, '0'); };
function message(a, b, t) { hud.msg.innerHTML = `${a}${b ? `<small>${b}</small>` : ''}`; hud.msg.style.opacity = 1; race.msgT = t; }
let bannerT = 0;
function banner(txt, t = 1.6) { hud.banner.textContent = txt; bannerT = t; }
const mini = $('#mini').getContext('2d');
let miniBounds = null;
function drawMini() {
  if (!miniBounds) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    track.pts.forEach((p) => { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); });
    const s = 190 / Math.max(x1 - x0, z1 - z0);
    miniBounds = { x0, z0, s, ox: (220 - (x1 - x0) * s) / 2, oz: (220 - (z1 - z0) * s) / 2 };
  }
  const B = miniBounds, X = (p) => B.ox + (p.x - B.x0) * B.s, Z = (p) => 220 - (B.oz + (p.z - B.z0) * B.s);
  mini.clearRect(0, 0, 220, 220);
  mini.lineJoin = 'round';
  mini.beginPath(); track.pts.forEach((p, i) => (i ? mini.lineTo(X(p), Z(p)) : mini.moveTo(X(p), Z(p)))); mini.closePath();
  mini.strokeStyle = 'rgba(0,0,0,.55)'; mini.lineWidth = 11; mini.stroke();
  mini.strokeStyle = 'rgba(110,200,255,.95)'; mini.lineWidth = 5; mini.stroke();
  cars.forEach((c) => {
    const p = track.sample(c.prog, tmp.b).p;
    mini.beginPath(); mini.arc(X(p), Z(p), c.isPlayer ? 7 : 5, 0, 7);
    mini.fillStyle = c.isPlayer ? '#ffffff' : '#ffd21f'; mini.fill();
    if (c.isPlayer) { mini.lineWidth = 3; mini.strokeStyle = '#1b8cff'; mini.stroke(); }
  });
}
function updateHUD(dt) {
  const me = cars[0];
  const order = [...cars].sort((a, b) => (b.done ? 1e9 - b.time : b.prog) - (a.done ? 1e9 - a.time : a.prog));
  hud.pos.textContent = order.indexOf(me) + 1;
  hud.speed.textContent = Math.round(me.v * 3.6);
  hud.lap.textContent = clamp(Math.floor(me.prog / track.length) + 1, 1, LAPS);
  hud.time.textContent = fmt(race.time);
  hud.nitro.style.width = (race.nitro * 100).toFixed(1) + '%';
  if (race.msgT > 0) { race.msgT -= dt; if (race.msgT <= 0) hud.msg.style.opacity = 0; }
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) hud.banner.textContent = ''; }
  if ((frame & 1) === 0) drawMini();
}

// ---------------------------------------------------------------- flow
const ui = { garage: $('#garage'), hud: $('#hud'), overlay: $('#overlay') };
function show(which) { ui.garage.classList.toggle('hidden', which !== 'garage'); ui.hud.classList.toggle('hidden', which !== 'hud'); }
function refreshGarageUI() {
  const st = CAR_STYLES[cfg.car];
  $('#carName').textContent = st.name.toUpperCase();
  $('#carDesc').textContent = st.desc;
  const labels = ['Top speed', 'Handling', 'Acceleration', 'Nitro'];
  $('#carStats').innerHTML = CAR_STATS[cfg.car].map((v, i) => `<div class="stat"><span>${labels[i]}</span><i><b style="width:${v * 100}%"></b></i></div>`).join('');
  $('#swatches').innerHTML = COLORS.map((c, i) => `<button class="sw ${i === cfg.color ? 'on' : ''}" style="background:${c}" data-act="color" data-i="${i}" aria-label="Colour ${i + 1}"></button>`).join('');
  const steerTxt = inp.usingPad ? 'Steer: controller connected' : cfg.steer === 'tilt' ? 'Steer: tilt the tablet like a wheel' : 'Steer: arrow keys';
  $('#ctrlInfo').textContent = steerTxt + ' · DRIFT left · NITRO right';
}
function toGarage() {
  state = 'garage'; show('garage'); ui.overlay.classList.add('hidden');
  showGarageCar(); refreshGarageUI();
}
function startRace() {
  setupRace();
  state = 'countdown'; race.count = 3.2; show('hud'); ui.overlay.classList.add('hidden');
  inp.tiltZero = inp.tilt != null ? inp.tilt : 0;
  cars.forEach(place); updateCamera(cars[0], 0.016, true);
}
function togglePause() {
  if (state === 'race' || state === 'countdown') {
    race.prevState = state; state = 'paused';
    ui.overlay.innerHTML = `<div class="panel"><h2>PAUSED</h2>
      <button class="btn y" data-act="resume">RESUME</button>
      <button class="btn" data-act="recalibrate">CENTRE STEERING</button>
      <button class="btn" data-act="restart">RESTART</button>
      <button class="btn" data-act="garage">GARAGE</button></div>`;
    ui.overlay.classList.remove('hidden');
  } else if (state === 'paused') { state = race.prevState; ui.overlay.classList.add('hidden'); }
}
function finishRace() {
  state = 'finished';
  const me = cars[0];
  const order = [...cars].sort((a, b) => {
    const ta = a.done ? a.time : race.time + (LAPS * track.length - a.prog) / Math.max(a.v, 30);
    const tb = b.done ? b.time : race.time + (LAPS * track.length - b.prog) / Math.max(b.v, 30);
    return ta - tb;
  });
  const place = order.indexOf(me) + 1;
  if (!cfg.best || me.time < cfg.best) cfg = store.set({ best: me.time });
  ui.overlay.innerHTML = `<div class="panel"><h2>${place === 1 ? 'YOU WIN!' : `FINISHED ${place}${['ST', 'ND', 'RD'][place - 1] || 'TH'}`}</h2>
    <div class="res">${order.map((c, i) => `<span class="${c.isPlayer ? 'me' : ''}">${i + 1}</span><span class="${c.isPlayer ? 'me' : ''}">${c.name}</span><span class="${c.isPlayer ? 'me' : ''}">${c.done ? fmt(c.time) : '+' + fmt(Math.max(0, (LAPS * track.length - c.prog) / Math.max(c.v, 30)))}</span>`).join('')}</div>
    <div style="font-size:18px;opacity:.8">Drifted ${race.driftTotal.toFixed(0)} m · Best time ${fmt(cfg.best)}</div>
    <div class="row"><button class="btn y" data-act="restart">RACE AGAIN</button><button class="btn" data-act="garage">GARAGE</button></div></div>`;
  ui.overlay.classList.remove('hidden');
}
function settingsPanel() {
  const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${String(cfg[key]) === String(v) ? 'on' : ''}" data-act="set" data-k="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
  ui.overlay.innerHTML = `<div class="panel"><h2>SETTINGS</h2>
    <div class="opt"><span>Graphics</span>${seg('quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}</div>
    <div class="opt"><span>Steering</span>${seg('steer', [['tilt', 'Tilt'], ['keys', 'Buttons/keys']])}</div>
    <div class="opt"><span>Tilt sensitivity</span>${seg('sens', [[0.75, 'Low'], [1, 'Normal'], [1.35, 'High']])}</div>
    <div style="font-size:16px;opacity:.75;line-height:1.4">A controller always works when connected: left stick steers, A or RT is nitro, B or LT is drift, Start pauses. Graphics changes apply after restarting the game.</div>
    <button class="btn y" data-act="closeOverlay">DONE</button></div>`;
  ui.overlay.classList.remove('hidden');
}
const act = {
  play: () => { initAudio(); startRace(); },
  prevCar: () => { cfg = store.set({ car: STYLES[(STYLES.indexOf(cfg.car) + STYLES.length - 1) % STYLES.length] }); showGarageCar(); refreshGarageUI(); },
  nextCar: () => { cfg = store.set({ car: STYLES[(STYLES.indexOf(cfg.car) + 1) % STYLES.length] }); showGarageCar(); refreshGarageUI(); },
  color: (d) => { cfg = store.set({ color: +d.i }); setCarColor(garageCar, COLORS[cfg.color]); refreshGarageUI(); },
  pause: () => togglePause(),
  resume: () => togglePause(),
  recalibrate: () => { inp.tiltZero = inp.tilt || 0; togglePause(); },
  restart: () => startRace(),
  garage: () => toGarage(),
  settings: () => settingsPanel(),
  set: (d) => { cfg = store.set({ [d.k]: isNaN(+d.v) ? d.v : +d.v }); settingsPanel(); if (d.k === 'quality') setTimeout(() => location.reload(), 300); },
  closeOverlay: () => { ui.overlay.classList.add('hidden'); refreshGarageUI(); },
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && act[b.dataset.act]) act[b.dataset.act](b.dataset); });

// ---------------------------------------------------------------- loop
let last = performance.now(), frame = 0;
function update(dt) {
  frame++;
  if (state === 'garage') {
    garageAngle += dt * 0.25;
    const r = 8.2;
    camera.position.set(Math.sin(garageAngle) * r, 2.1, Math.cos(garageAngle) * r);
    camera.lookAt(0.9, 0.55, 0); camera.fov = 38; camera.updateProjectionMatrix();
    draw(garage);
    return;
  }
  const me = cars[0];
  if (state === 'countdown') {
    const before = Math.ceil(race.count);
    race.count -= dt;
    const n = Math.ceil(race.count);
    hud.count.textContent = race.count > 0 ? (n <= 3 ? n : '') : 'GO!';
    if (race.count <= 0) { state = 'race'; setTimeout(() => { hud.count.textContent = ''; }, 700); }
    else if (n !== before) {}
  }
  if (state === 'race') {
    race.time += dt;
    const input = readInput();
    const lapBefore = Math.floor(me.prog / track.length);
    stepPlayer(me, dt, input);
    for (let i = 1; i < cars.length; i++) if (!cars[i].done) stepAI(cars[i], dt, me); else cars[i].prog += cars[i].v * dt * 0.6;
    cars.forEach((c) => stepHeight(c, dt));
    collide();
    const lapNow = Math.floor(me.prog / track.length);
    if (lapNow > lapBefore && lapNow === LAPS - 1) banner('FINAL LAP');
    cars.forEach((c) => { if (!c.done && c.prog >= LAPS * track.length) { c.done = true; c.time = race.time; } });
    if (me.done && !race.finished) { race.finished = true; banner('FINISH!', 2); setTimeout(finishRace, 1800); }
    if (me.done) { me.v *= 1 - dt * 0.6; }
    updateAudio(me, me.nitroOn, me.drifting);
  } else if (state === 'countdown') { updateAudio(me, false, false); }
  else updateAudio(me, false, false);
  if (state !== 'paused') { cars.forEach(place); updateCamera(me, dt, false); updateHUD(dt); }
  world.tick(race.time || 0);
  draw(scene);
}
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(dt);
  requestAnimationFrame(loop);
}

window.__dbg = { startRace: () => startRace(), cars, track, stepPlayer, stepHeight, race, place, updateCamera, draw: () => draw(scene), setState: (s) => { state = s; } };
// ---------------------------------------------------------------- start
function start() {
if (SHOT) {
  window.shotReady = false;
  // deterministic screenshot mode for previews
  if (SHOT === 'garage') {
    cfg.car = Q.get('car') || 'vortex'; cfg.color = +(Q.get('col') || 0);
    toGarage(); garageAngle = +(Q.get('a') || 0.75);
    for (let i = 0; i < 2; i++) update(0);
  } else {
    cfg.car = Q.get('car') || 'vortex'; cfg.color = +(Q.get('col') || 0);
    startRace(); state = 'race';
    const me = cars[0];
    const startAt = +(Q.get('s') || 40);
    cars.forEach((c, i) => { c.prog += startAt; c.v = 55 + i; });
    const drift = SHOT === 'drift', nitro = SHOT === 'nitro';
    race.nitro = 0.8;
    for (let f = 0; f < 150; f++) {
      const smp = track.sample(me.prog, {});
      const turnMax = Math.min(1.75, 0.5 + me.v * 0.022) * me.tune.grip;
      let steer = clamp((smp.kr * me.v) / turnMax - me.head * 2.2 - me.x * 0.04, -1, 1);
      const inputs = { steer: drift && f > 110 ? clamp(steer * 1.6 + 0.35, -1, 1) : steer, brake: drift && f > 110, nitro: nitro && f > 100 };
      race.time += 1 / 60;
      stepPlayer(me, 1 / 60, inputs);
      for (let i = 1; i < cars.length; i++) stepAI(cars[i], 1 / 60, me);
      cars.forEach((c) => stepHeight(c, 1 / 60));
      collide();
      cars.forEach(place); updateCamera(me, 1 / 60, f === 0); updateHUD(1 / 60);
    }
    hud.count.textContent = '';
    draw(scene);
  }
  window.shotDebug = cars.map((c) => [c.name, c.prog.toFixed(1), c.x.toFixed(2), c.v.toFixed(1)]);
  window.shotReady = true;
} else {
  toGarage();
  requestAnimationFrame(loop);
}
}
window.shotReady = false;
ready().then(start);
