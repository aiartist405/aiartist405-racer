// Procedural supercar: an original design built from lofted cross-sections. No licensed car shapes or badges.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

export const CAR_STYLES = {
  // len, half-width, wheelbase, low/high factors and a few signature tweaks per model
  vortex: { name: 'Vortex GT', len: 4.6, hw: 1.0, roof: 1.13, nose: 0.46, deck: 0.88, wing: true, cabinBack: 0.74, desc: 'Balanced all-rounder' },
  striker: { name: 'Striker R', len: 4.4, hw: 0.98, roof: 1.08, nose: 0.42, deck: 0.84, wing: false, cabinBack: 0.70, desc: 'Light and agile' },
  monarch: { name: 'Monarch V12', len: 4.9, hw: 1.03, roof: 1.16, nose: 0.5, deck: 0.93, wing: true, cabinBack: 0.66, desc: 'Highest top speed' },
  // 3D model made in Tripo (test). Paint colour is baked into the model, so the swatches don't change it.
  viper3d: { name: 'Viper 3D (test)', len: 4.4, model: 'cars/green.glb', desc: 'Tripo test model' },
};

// ---- cars loaded from .glb model files (made in Tripo) ----
const gltfCache = {};
function loadModel(url) {
  if (!gltfCache[url]) gltfCache[url] = new GLTFLoader().loadAsync(url).then((g) => g.scene).catch((e) => { console.warn('car model failed', url, e); return null; });
  return gltfCache[url];
}
export function preloadModels() { return Promise.all(Object.values(CAR_STYLES).filter((s) => s.model).map((s) => loadModel(s.model))); }

function buildModelCar(st) {
  const car = new THREE.Group();
  const holder = new THREE.Group(); car.add(holder);
  loadModel(st.model).then((scene) => {
    if (!scene) return;
    const m = scene.clone(true);
    // scale so the car is st.len long, sit it on the ground, centre it
    const box = new THREE.Box3().setFromObject(m);
    const size = box.getSize(new THREE.Vector3());
    const s = st.len / Math.max(size.z, size.x);
    m.scale.setScalar(s);
    const c = box.getCenter(new THREE.Vector3());
    m.position.set(-c.x * s, -box.min.y * s, -c.z * s);
    m.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; if (o.material) o.material.envMapIntensity = 1.2; } });
    holder.add(m);
  });
  // nitro flames behind the car
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const flames = [];
  for (const sx of [-0.25, 0.25]) {
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.7, 10, 1, true), flameMat.clone());
    fl.rotation.x = -Math.PI / 2; fl.position.set(sx, 0.35, -st.len / 2 - 0.4); car.add(fl); flames.push(fl);
  }
  // wheels are part of the model, so there's nothing to spin; paint is a stand-in so colour picks do nothing
  car.userData = { wheels: [], flames, paint: new THREE.MeshBasicMaterial(), style: st, length: st.len };
  return car;
}

function superPt(theta, n) {
  const c = Math.cos(theta), s = Math.sin(theta);
  return [Math.sign(c) * Math.pow(Math.abs(c), 2 / n), Math.sign(s) * Math.pow(Math.abs(s), 2 / n)];
}

// Build a lofted surface along z. section(t) returns {w, yBot, yTop, n, yMidK}
function loft(stations, ring, section, zOf, warp) {
  const pos = [], idx = [], uv = [];
  for (let i = 0; i <= stations; i++) {
    const t = i / stations;
    const s = section(t);
    const z = zOf(t);
    for (let j = 0; j <= ring; j++) {
      const th = (j / ring) * Math.PI * 2;
      const [px, py] = superPt(th, s.n);
      const mid = lerp(s.yBot, s.yTop, s.yMidK ?? 0.5);
      let y = py >= 0 ? mid + py * (s.yTop - mid) : mid + py * (mid - s.yBot);
      let x = px * s.w * (py > 0 ? lerp(1, s.topPinch ?? 1, py) : 1);
      if (warp) { const r = warp(x, y, z, t); x = r[0]; y = r[1]; }
      pos.push(x, y, z);
      uv.push(j / ring, t);
    }
  }
  const rl = ring + 1;
  for (let i = 0; i < stations; i++) for (let j = 0; j < ring; j++) {
    const a = i * rl + j, b = a + rl;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  // close both ends with a fan so the shell has no holes
  for (const [i, flip] of [[0, true], [stations, false]]) {
    let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j < ring; j++) { const o = (i * rl + j) * 3; cx += pos[o]; cy += pos[o + 1]; cz += pos[o + 2]; }
    const c = pos.length / 3; pos.push(cx / ring, cy / ring, cz / ring); uv.push(0.5, i / stations);
    for (let j = 0; j < ring; j++) { const a = i * rl + j; flip ? idx.push(c, a + 1, a) : idx.push(c, a, a + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

let sharedMats = null;
function mats(envMap) {
  if (sharedMats) return sharedMats;
  sharedMats = {
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0b0e14, metalness: 0.2, roughness: 0.04, envMapIntensity: 1.6, clearcoat: 1, transparent: true, opacity: 0.92 }),
    black: new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.55, metalness: 0.3 }),
    carbon: new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.32, metalness: 0.5 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.92, metalness: 0 }),
    rim: new THREE.MeshStandardMaterial({ color: 0xb9bcc2, roughness: 0.18, metalness: 1, envMapIntensity: 1.3 }),
    rimDark: new THREE.MeshStandardMaterial({ color: 0x2a2c31, roughness: 0.25, metalness: 1 }),
    caliper: new THREE.MeshStandardMaterial({ color: 0xd0201a, roughness: 0.35, metalness: 0.4 }),
    disc: new THREE.MeshStandardMaterial({ color: 0x55575c, roughness: 0.5, metalness: 0.9 }),
    head: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xeaf3ff, emissiveIntensity: 2.2, roughness: 0.2 }),
    tail: new THREE.MeshStandardMaterial({ color: 0xff1a1a, emissive: 0xff0808, emissiveIntensity: 3.2, roughness: 0.3 }),
    exhaust: new THREE.MeshStandardMaterial({ color: 0x222, roughness: 0.3, metalness: 1 }),
    flame: new THREE.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
  };
  return sharedMats;
}

function wheel(m, r, width, dark) {
  const g = new THREE.Group();
  const tyre = new THREE.Mesh(new THREE.CylinderGeometry(r, r, width, 28, 1), m.tyre);
  tyre.rotation.z = Math.PI / 2; g.add(tyre);
  // sidewall bevel
  const side = new THREE.Mesh(new THREE.TorusGeometry(r * 0.86, r * 0.14, 8, 28), m.tyre);
  side.rotation.y = Math.PI / 2; side.position.x = width / 2 - 0.01; g.add(side);
  const rimMat = dark ? m.rimDark : m.rim;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r * 0.72, width * 0.9, 24, 1, true), rimMat);
  barrel.rotation.z = Math.PI / 2; g.add(barrel);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.52, r * 0.52, 0.03, 20), m.disc);
  disc.rotation.z = Math.PI / 2; disc.position.x = width * 0.12; g.add(disc);
  const cal = new THREE.Mesh(new THREE.BoxGeometry(0.06, r * 0.36, r * 0.24), m.caliper);
  cal.position.set(width * 0.2, r * 0.35, -r * 0.2); g.add(cal);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.12, r * 0.12, 0.05, 12), rimMat);
  hub.rotation.z = Math.PI / 2; hub.position.x = width * 0.44; g.add(hub);
  const spokes = new THREE.Group();
  for (let k = 0; k < 5; k++) {
    for (const off of [-0.09, 0.09]) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.035, r * 0.6, 0.045), rimMat);
      sp.position.y = r * 0.34;
      const holder = new THREE.Group(); holder.rotation.x = (k / 5) * Math.PI * 2 + off; holder.add(sp);
      spokes.add(holder);
    }
  }
  spokes.position.x = width * 0.42; g.add(spokes);
  g.userData.spin = g; // rotate whole group around x
  return g;
}

export function buildCar(styleKey, color, envMap, opts = {}) {
  const st = CAR_STYLES[styleKey] || CAR_STYLES.vortex;
  if (st.model) return buildModelCar(st);
  const m = mats(envMap);
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.45, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.25 });
  const car = new THREE.Group();
  const L = st.len, HW = st.hw;
  const zOf = (t) => L / 2 - t * L; // t=0 nose (+z forward), t=1 tail
  const wheelR = 0.375, wheelY = 0.375;
  const zF = L / 2 - L * 0.2, zR = -L / 2 + L * 0.19;

  const archR = wheelR + 0.07;
  const tF = (L / 2 - zF) / L, tR = (L / 2 - zR) / L;
  const archAt = (t) => {
    let y = 0;
    for (const ta of [tF, tR]) {
      const dz = (t - ta) * L;
      if (Math.abs(dz) < archR) y = Math.max(y, wheelY + Math.sqrt(archR * archR - dz * dz) * 0.98);
    }
    return y;
  };
  const body = (t) => {
    const nose = sstep(0, 0.14, t), tail = 1 - sstep(0.94, 1, t);
    let w = HW * (0.66 + 0.34 * nose) * lerp(0.86, 1, tail);
    w *= 1 + 0.04 * Math.exp(-Math.pow((t - tF) / 0.08, 2)) + 0.06 * Math.exp(-Math.pow((t - tR) / 0.1, 2)) - 0.035 * Math.exp(-Math.pow((t - 0.5) / 0.12, 2));
    // hood slopes down to a low nose; rear deck rises gently to the tail
    let top = lerp(st.nose, 0.84, sstep(0.0, 0.34, t));
    top = lerp(top, st.deck, sstep(0.5, 0.86, t));
    top = lerp(top, top - 0.06, sstep(0.94, 1, t));
    // fenders bulge above the hood line
    top += 0.035 * Math.exp(-Math.pow((t - tF) / 0.06, 2));
    let bot = 0.18 + 0.06 * (1 - nose) + 0.08 * sstep(0.92, 1, t);
    bot = Math.max(bot, archAt(t));
    return { w, yBot: bot, yTop: Math.max(bot + 0.06, top), n: lerp(4.6, 5.2, nose), yMidK: 0.32, topPinch: 0.8 };
  };
  const bodyMesh = new THREE.Mesh(loft(110, 48, body, zOf), paint);
  car.add(bodyMesh);
  // dark chassis tub between the arches so you can't see through the body
  const tub = new THREE.Mesh(new THREE.BoxGeometry(HW * 1.25, 0.42, L * 0.86), m.black);
  tub.position.set(0, 0.4, -0.02); car.add(tub);
  for (const za of [zF, zR]) {
    const liner = new THREE.Mesh(new THREE.CylinderGeometry(archR, archR, HW * 1.9, 24, 1, true, Math.PI * 0.5, Math.PI), m.black);
    liner.rotation.z = Math.PI / 2; liner.position.set(0, wheelY, za); liner.material.side = THREE.DoubleSide; car.add(liner);
  }

  // cabin / glasshouse
  const cabin = (t) => {
    const a = 0.3, b = st.cabinBack;
    const u = (t - a) / (b - a);
    const k = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);
    const shape = Math.pow(Math.max(0, k), 0.6);
    const peak = 0.82 + (st.roof - 0.82) * shape * (u < 0.45 ? sstep(0, 0.45, u) * 0.98 + 0.02 : 1 - 0.25 * sstep(0.6, 1, u));
    return { w: (0.5 + 0.17 * shape) * HW, yBot: 0.62, yTop: Math.max(0.84, peak), n: 2.6, yMidK: 0.55, topPinch: 0.72 };
  };
  const zc = (t) => zOf(t);
  const cab = new THREE.Mesh(loft(50, 36, (t) => cabin(lerp(0.3, st.cabinBack, t)), (t) => zc(lerp(0.3, st.cabinBack, t))), m.glass);
  car.add(cab);
  // roof panel in paint over the glass
  const roof = new THREE.Mesh(loft(30, 24, (t) => { const c = cabin(lerp(0.42, st.cabinBack - 0.06, t)); return { ...c, w: c.w * 0.82, yBot: c.yTop - 0.06, yTop: c.yTop + 0.012, n: 4 }; }, (t) => zc(lerp(0.42, st.cabinBack - 0.06, t))), paint);
  car.add(roof);

  // side intakes
  for (const sx of [-1, 1]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.6), m.carbon);
    intake.position.set(sx * HW * 0.9, 0.5, -L * 0.08); intake.rotation.y = sx * 0.12; car.add(intake);
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, L * 0.42), m.carbon);
    skirt.position.set(sx * HW * 0.9, 0.2, -0.05); car.add(skirt);
    const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), paint);
    mirror.scale.set(1, 0.45, 0.7); mirror.position.set(sx * HW * 0.7, 0.9, L / 2 - L * 0.36); car.add(mirror);
  }
  // front splitter & grille
  const split = new THREE.Mesh(new THREE.BoxGeometry(HW * 1.6, 0.04, 0.35), m.carbon);
  split.position.set(0, 0.14, L / 2 - 0.2); car.add(split);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(HW * 0.9, 0.08, 0.05), m.black);
  grille.position.set(0, 0.26, L / 2 - 0.06); car.add(grille);
  // headlights: slim blades
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.03, 0.1), m.head);
    hl.position.set(sx * HW * 0.58, st.nose - 0.01, L / 2 - 0.36); hl.rotation.y = -sx * 0.32; hl.rotation.x = 0.25; car.add(hl);
  }
  // tail: dark rear panel, slim full-width light bar, compact diffuser
  const zt = -L / 2 + 0.02;
  const panel = new THREE.Mesh(new THREE.BoxGeometry(HW * 1.62, st.deck - 0.38, 0.04), m.black);
  panel.position.set(0, (st.deck + 0.32) / 2 + 0.02, zt - 0.005); car.add(panel);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(HW * 1.56, 0.035, 0.04), m.tail);
  bar.position.set(0, st.deck - 0.1, zt - 0.02); car.add(bar);
  for (const sx of [-1, 1]) {
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.04), m.tail);
    v.position.set(sx * HW * 0.76, st.deck - 0.2, zt - 0.02); car.add(v);
  }
  const diff = new THREE.Mesh(new THREE.BoxGeometry(HW * 1.3, 0.12, 0.26), m.carbon);
  diff.position.set(0, 0.2, zt + 0.06); car.add(diff);
  for (let k = 0; k < 5; k++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.13, 0.28), m.black);
    fin.position.set(-HW * 0.5 + k * HW * 0.25, 0.2, zt + 0.04); car.add(fin);
  }
  const flames = [];
  for (const sx of [-0.18, 0.18]) {
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 14, 1, true), m.exhaust);
    ex.rotation.x = Math.PI / 2; ex.position.set(sx, 0.3, zt - 0.03); car.add(ex);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.7, 10, 1, true), m.flame.clone());
    fl.rotation.x = -Math.PI / 2; fl.position.set(sx, 0.3, zt - 0.45); car.add(fl); flames.push(fl);
  }
  if (st.wing) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(HW * 1.75, 0.035, 0.32), m.carbon);
    wing.position.set(0, st.deck + 0.3, -L / 2 + 0.32); wing.rotation.x = -0.12; car.add(wing);
    for (const sx of [-1, 1]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.3, 0.12), m.carbon);
      strut.position.set(sx * HW * 0.45, st.deck + 0.15, -L / 2 + 0.36); car.add(strut);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.38), m.carbon);
      plate.position.set(sx * HW * 0.875, st.deck + 0.3, -L / 2 + 0.32); car.add(plate);
    }
  } else {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(HW * 1.5, 0.03, 0.14), m.carbon);
    lip.position.set(0, st.deck + 0.02, -L / 2 + 0.2); lip.rotation.x = -0.25; car.add(lip);
  }
  // wheels
  const wheels = [];
  for (const [z, front] of [[zF, true], [zR, false]]) for (const sx of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(sx * (HW - 0.15), wheelY, z);
    const w = wheel(m, wheelR, front ? 0.27 : 0.32, !!opts.darkRims);
    w.scale.x = sx; piv.add(w); car.add(piv);
    wheels.push({ pivot: piv, wheel: w, front });
  }
  // under-body shadow plate (dark) to ground the car visually
  const under = new THREE.Mesh(new THREE.PlaneGeometry(HW * 1.8, L * 0.9), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  under.rotation.x = -Math.PI / 2; under.position.y = 0.17; car.add(under);

  car.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  car.userData = { wheels, flames, paint, style: st, length: L };
  return car;
}

export function setCarColor(car, color) { car.userData.paint.color.set(color); }
