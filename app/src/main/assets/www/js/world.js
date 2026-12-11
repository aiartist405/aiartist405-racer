// Coastal city circuit at sunset: track ribbon, kerbs, barriers, lamps, skyline, sea and sky.
import * as THREE from 'three';
import { tex, image } from './assets.js';

let seed = 1337;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

export const SUN_DIR = new THREE.Vector3(-0.55, 0.12, -0.82).normalize();

// ---------------------------------------------------------------- sky
export function makeSky() {
  const geo = new THREE.SphereGeometry(4000, 48, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: SUN_DIR } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 sunDir; varying vec3 vDir;
      void main(){
        float h = vDir.y;
        vec3 top = vec3(0.10,0.16,0.36);
        vec3 mid = vec3(0.56,0.42,0.62);
        vec3 hor = vec3(1.0,0.62,0.42);
        vec3 col = mix(hor, mid, smoothstep(0.0,0.18,h));
        col = mix(col, top, smoothstep(0.15,0.65,h));
        if (h < 0.0) col = mix(hor*0.9, vec3(0.16,0.2,0.28), smoothstep(0.0,-0.2,h));
        float d = max(dot(normalize(vDir), sunDir), 0.0);
        col += vec3(1.0,0.72,0.45) * pow(d, 8.0) * 0.55;
        col += vec3(1.0,0.85,0.6) * pow(d, 200.0) * 3.0;
        col += vec3(1.0,0.95,0.85) * smoothstep(0.9993,0.9996,d) * 6.0;
        // soft clouds band
        float c = sin(vDir.x*9.0 + vDir.z*4.0) * sin(vDir.z*13.0 - vDir.x*3.0);
        col = mix(col, col*1.12 + vec3(0.08,0.04,0.06), smoothstep(0.3,0.9,c) * smoothstep(0.05,0.12,h) * (1.0 - smoothstep(0.25,0.4,h)) * 0.6);
        gl_FragColor = vec4(col,1.0);
      }`,
  });
  return new THREE.Mesh(geo, mat);
}

// ---------------------------------------------------------------- textures
function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 8;
  return t;
}
function roadMarkings(g, w, h) {
    // tyre-darkened racing lines
    for (const cx of [0.37, 0.63]) {
      const gr = g.createLinearGradient((cx - 0.08) * w, 0, (cx + 0.08) * w, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect((cx - 0.08) * w, 0, 0.16 * w, h);
    }
    g.fillStyle = 'rgba(245,245,240,0.92)';
    g.fillRect(0.025 * w, 0, 0.012 * w, h); g.fillRect(0.963 * w, 0, 0.012 * w, h);
    g.fillStyle = 'rgba(245,245,240,0.85)';
    for (const lx of [0.333, 0.666]) for (let y = 0; y < h; y += h / 2) g.fillRect(lx * w - w / 170, y, w / 85, h * 0.29);
}
function asphaltTex() {
  const t = canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#3a3b3f'; g.fillRect(0, 0, w, h);
    roadMarkings(g, w, h);
  });
  image('asphalt_c.jpg').then((im) => {
    if (!im) return;
    const c = t.image, g = c.getContext('2d'), w = c.width, h = c.height;
    g.drawImage(im, 0, 0, w, h);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = '#6e6f74'; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
    roadMarkings(g, w, h);
    t.needsUpdate = true;
  });
  return t;
}
function kerbTex() {
  return canvasTex(64, 256, (g, w, h) => {
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#f2f2ee' : '#d4201c'; g.fillRect(0, i * h / 4, w, h / 4); }
  });
}
function wallTex() {
  return canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#c9c7c2'; g.fillRect(0, 0, w, h);
    const id = g.getImageData(0, 0, w, h); const d = id.data;
    for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 18; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(id, 0, 0);
    g.fillStyle = '#d61e24'; g.fillRect(0, h * 0.72, w, h * 0.12);
    g.fillStyle = '#1b2a52'; for (let x = 0; x < w; x += 64) g.fillRect(x, h * 0.12, 40, h * 0.42);
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.font = 'bold 20px sans-serif'; for (let x = 0; x < w; x += 64) g.fillText('APX', x + 2, h * 0.45);
  });
}
function windowTex() {
  return canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#22242c'; g.fillRect(0, 0, w, h);
    for (let y = 4; y < h; y += 16) for (let x = 4; x < w; x += 16) {
      const lit = rnd();
      g.fillStyle = lit > 0.62 ? `rgba(255,${200 + Math.floor(rnd() * 40)},${130 + Math.floor(rnd() * 60)},${0.65 + rnd() * 0.35})` : `rgba(${60 + rnd() * 30},${80 + rnd() * 30},${110 + rnd() * 30},0.9)`;
      g.fillRect(x, y, 10, 11);
    }
  });
}
function checkerTex() {
  return canvasTex(256, 64, (g, w, h) => {
    const s = 16; for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) { g.fillStyle = ((x + y) / s) % 2 ? '#111' : '#f5f5f5'; g.fillRect(x, y, s, s); }
  });
}

// ---------------------------------------------------------------- track
export function makeTrack() {
  // Original circuit: seafront straight, hairpin, fast sweepers and a climbing section.
  const P = [
    [0, 0, 0], [0, 0, 260], [10, 1, 420], [70, 3, 520], [170, 5, 540], [250, 6, 470], [240, 6, 360],
    [300, 5, 290], [420, 3, 300], [520, 2, 230], [540, 1, 100], [470, 0, 0], [380, 0, -60], [260, 2, -40],
    [170, 3, -120], [80, 2, -160], [10, 0, -110],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(P, true, 'centripetal');
  const length = curve.getLength();
  const N = Math.round(length / 2);
  const pts = [], tan = [], right = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < N; i++) {
    const u = i / N;
    const p = curve.getPointAt(u), t = curve.getTangentAt(u).normalize();
    const r = new THREE.Vector3().crossVectors(t, up).normalize();
    pts.push(p); tan.push(t); right.push(r);
  }
  // curvature (signed, + = turning right)
  const curv = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = tan[(i - 3 + N) % N], b = tan[(i + 3) % N];
    const cross = a.x * b.z - a.z * b.x;
    curv[i] = -cross / (6 * (length / N));
  }
  // kr: how fast the road bends towards its right-hand side (rad per metre)
  const kr = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = tan[(i - 3 + N) % N], b = tan[(i + 3) % N], r = right[i];
    kr[i] = ((b.x - a.x) * r.x + (b.z - a.z) * r.z) / (6 * (length / N));
  }
  const RW = 9;
  const step = length / N;
  const sample = (s, out = {}) => {
    s = ((s % length) + length) % length;
    const f = s / step, i = Math.floor(f) % N, j = (i + 1) % N, k = f - Math.floor(f);
    out.p = (out.p || new THREE.Vector3()).lerpVectors(pts[i], pts[j], k);
    out.t = (out.t || new THREE.Vector3()).lerpVectors(tan[i], tan[j], k).normalize();
    out.r = (out.r || new THREE.Vector3()).lerpVectors(right[i], right[j], k).normalize();
    out.k = curv[i] * (1 - k) + curv[j] * k;
    out.kr = kr[i] * (1 - k) + kr[j] * k;
    return out;
  };
    // ramps go on the straightest stretches, each with a boost pad just before it
  const ramps = [], boosts = [];
  // hand-placed on the two straightest stretches: the seafront and the back straight
  for (const s of [230, 1300]) {
    ramps.push({ s, len: 14, half: 4.5, h: 1.9 });
    boosts.push({ s: s - 48, len: 22, half: 4.5 });
  }
  return { curve, length, N, pts, tan, right, curv, kr, RW, sample, step, ramps, boosts };
}

function ribbon(track, offA, offB, yA, yB, vScale, mat, closeLoop = true) {
  const { N, pts, right } = track;
  const pos = [], uv = [], idx = [];
  let dist = 0;
  for (let i = 0; i <= N; i++) {
    const k = i % N, p = pts[k], r = right[k];
    if (i > 0) dist += pts[k].distanceTo(pts[(i - 1) % N]);
    pos.push(p.x + r.x * offA, p.y + yA, p.z + r.z * offA, p.x + r.x * offB, p.y + yB, p.z + r.z * offB);
    uv.push(0, dist / vScale, 1, dist / vScale);
  }
  for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}

// ---------------------------------------------------------------- world
export function buildWorld(scene, envMap, quality) {
  seed = 1337;
  const track = makeTrack();
  const { RW } = track;
  const group = new THREE.Group(); scene.add(group);

  const asphalt = asphaltTex();
  const road = ribbon(track, -RW, RW, 0.02, 0.02, 18, new THREE.MeshStandardMaterial({ map: asphalt, normalMap: tex('asphalt_n.jpg', { srgb: false }), normalScale: new THREE.Vector2(0.8, 0.8), roughnessMap: tex('asphalt_r.jpg', { srgb: false }), roughness: 0.95, metalness: 0.05, envMap, envMapIntensity: 0.5 }));
  group.add(road);
  const kerbM = new THREE.MeshStandardMaterial({ map: kerbTex(), roughness: 0.6 });
  group.add(ribbon(track, -RW - 1.4, -RW, 0.06, 0.03, 6, kerbM));
  group.add(ribbon(track, RW, RW + 1.4, 0.03, 0.06, 6, kerbM));
  // run-off and verge
  const verge = new THREE.MeshStandardMaterial({ map: tex('grass_c.jpg'), normalMap: tex('grass_n.jpg', { srgb: false }), color: 0xc4c8a8, roughness: 1 });
  group.add(ribbon(track, -RW - 3.2, -RW - 1.4, 0.0, 0.06, 1.8, verge));
  group.add(ribbon(track, RW + 1.4, RW + 3.2, 0.06, 0.0, 1.8, verge));
  // barriers (both faces), plus skirts down to the ground
  const wallM = new THREE.MeshStandardMaterial({ map: wallTex(), roughness: 0.7, side: THREE.DoubleSide });
  const wallOff = RW + 3.2;
  for (const sgn of [-1, 1]) {
    const { N, pts, right } = track;
    const pos = [], uv = [], idx = [];
    let dist = 0;
    for (let i = 0; i <= N; i++) {
      const k = i % N, p = pts[k], r = right[k];
      if (i > 0) dist += pts[k].distanceTo(pts[(i - 1) % N]);
      const x = p.x + r.x * wallOff * sgn, z = p.z + r.z * wallOff * sgn;
      pos.push(x, p.y - 3, z, x, p.y + 1.15, z);
      uv.push(dist / 8, -0.2, dist / 8, 1);
    }
    for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    group.add(new THREE.Mesh(g, wallM));
  }
  // road underside skirt so elevated bits don't float
  const skirtM = new THREE.MeshStandardMaterial({ color: 0x6b6a66, roughness: 1, side: THREE.DoubleSide });
  for (const sgn of [-1, 1]) {
    const { N, pts, right } = track; const pos = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const k = i % N, p = pts[k], r = right[k];
      const x = p.x + r.x * RW * sgn, z = p.z + r.z * RW * sgn;
      pos.push(x, p.y, z, x, -3, z);
    }
    for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    group.add(new THREE.Mesh(g, skirtM));
  }

  // land + sea
  const seaN = tex('water_n.jpg', { srgb: false, repeat: [260, 260] });
  const land = new THREE.Mesh(new THREE.CircleGeometry(900, 64), new THREE.MeshStandardMaterial({ map: tex('concrete_c.jpg', { repeat: [90, 90] }), color: 0x958e84, roughness: 1 }));
  land.rotation.x = -Math.PI / 2; land.position.set(270, -0.4, 190); group.add(land);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshStandardMaterial({ color: 0x1b3f58, normalMap: seaN, normalScale: new THREE.Vector2(0.45, 0.45), roughness: 0.06, metalness: 0.8, envMap, envMapIntensity: 1.2 }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -1.2; group.add(sea);

  // occupancy grid to keep scenery off the track
  const cell = 10, occ = new Set();
  const key = (x, z) => Math.floor(x / cell) + ',' + Math.floor(z / cell);
  track.pts.forEach((p) => { for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) occ.add(key(p.x + dx * cell, p.z + dz * cell)); });
  const free = (x, z) => !occ.has(key(x, z));

  // buildings
  const ns = { srgb: false };
  const FAC = [
    { P: 15, mat: new THREE.MeshStandardMaterial({ map: tex('fa_c.jpg'), normalMap: tex('fa_n.jpg', ns), roughnessMap: tex('fa_r.jpg', ns), roughness: 0.9, metalness: 0.55, envMap, envMapIntensity: 1.0, emissive: 0x2a2018, emissiveIntensity: 0.4 }) },
    { P: 13, mat: new THREE.MeshStandardMaterial({ map: tex('fb_c.jpg'), normalMap: tex('fb_n.jpg', ns), roughnessMap: tex('fb_r.jpg', ns), roughness: 1, metalness: 0.1, envMap, envMapIntensity: 0.6, emissiveMap: tex('fb_e.jpg'), emissive: 0xffc98a, emissiveIntensity: 0.9 }) },
    { P: 11, mat: new THREE.MeshStandardMaterial({ map: tex('fc_c.jpg'), normalMap: tex('fc_n.jpg', ns), roughnessMap: tex('fc_r.jpg', ns), roughness: 0.8, metalness: 0.65, envMap, envMapIntensity: 1.1 }) },
  ];
  const bCount = quality === 'low' ? 160 : 320;
  // buildings merged into one mesh, with window UVs scaled to each building's real size
  const B = FAC.map(() => ({ pos: [], uv: [], norm: [], col: [], idx: [] }));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  const nrm = new THREE.Matrix3(), vv = new THREE.Vector3();
  let placed = 0, tries = 0;
  while (placed < bCount && tries < 20000) {
    tries++;
    const a = rnd() * Math.PI * 2, rad = 120 + rnd() * 720;
    const x = 270 + Math.cos(a) * rad * 1.1, z = 190 + Math.sin(a) * rad * 0.9;
    if (Math.hypot(x - 270, z - 190) > 860 || !free(x, z)) continue;
    const near = rad < 300;
    const w = 16 + rnd() * 22, d = 16 + rnd() * 22, h = near ? 12 + rnd() * 36 : 30 + rnd() * 110 * (1 - rad / 1100);
    const box = new THREE.BoxGeometry(w, h, d); box.translate(0, h / 2, 0);
    const fi = near ? (rnd() < 0.6 ? 1 : 0) : (rnd() < 0.55 ? 0 : 2), P = FAC[fi].P, Bk = B[fi]; // metres of facade per texture tile
    const uv = box.attributes.uv;
    const faceDims = [[d, h], [d, h], [0, 0], [0, 0], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
      const i = f * 4 + v, [fw, fh] = faceDims[f];
      if (!fw) uv.setXY(i, 0.01, 0.01); else uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(fw / P)), uv.getY(i) * Math.max(1, Math.round(fh / P)));
    }
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * Math.PI);
    m4.compose(ps.set(x, -0.4, z), q, sc.set(1, 1, 1)); nrm.getNormalMatrix(m4);
    const base = Bk.pos.length / 3, tint = 0.82 + rnd() * 0.25;
    const p = box.attributes.position, n = box.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      vv.fromBufferAttribute(p, i).applyMatrix4(m4); Bk.pos.push(vv.x, vv.y, vv.z);
      vv.fromBufferAttribute(n, i).applyMatrix3(nrm).normalize(); Bk.norm.push(vv.x, vv.y, vv.z);
      Bk.uv.push(uv.getX(i), uv.getY(i)); Bk.col.push(tint, tint * 0.98, tint * 0.96);
    }
    box.index.array.forEach((ix) => Bk.idx.push(base + ix));
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) occ.add(key(x + dx * cell, z + dz * cell));
    placed++;
  }
  B.forEach((Bk, fi) => {
    if (!Bk.idx.length) return;
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.Float32BufferAttribute(Bk.pos, 3));
    bGeo.setAttribute('normal', new THREE.Float32BufferAttribute(Bk.norm, 3));
    bGeo.setAttribute('uv', new THREE.Float32BufferAttribute(Bk.uv, 2));
    bGeo.setAttribute('color', new THREE.Float32BufferAttribute(Bk.col, 3));
    bGeo.setIndex(Bk.idx);
    FAC[fi].mat.vertexColors = true;
    group.add(new THREE.Mesh(bGeo, FAC[fi].mat));
  });

  // palms along the seafront and lamp posts along the track
  const lampM = new THREE.MeshStandardMaterial({ color: 0x777b82, roughness: 0.4, metalness: 0.8, envMap });
  const lampHeadM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd9a0, emissiveIntensity: 3 });
  const nL = Math.floor(track.length / 45);
  const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.16, 9, 6).translate(0, 4.5, 0), lampM, nL);
  const head = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.25, 0.5), lampHeadM, nL);
  for (let i = 0; i < nL; i++) {
    const s = i * 45, side = i % 2 ? 1 : -1;
    const smp = track.sample(s);
    const off = (RW + 4.2) * side;
    m4.compose(ps.set(smp.p.x + smp.r.x * off, smp.p.y, smp.p.z + smp.r.z * off), q.identity(), sc.set(1, 1, 1));
    pole.setMatrixAt(i, m4);
    const hx = smp.p.x + smp.r.x * (off - side * 1.2), hz = smp.p.z + smp.r.z * (off - side * 1.2);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(smp.r.x, smp.r.z));
    m4.compose(ps.set(hx, smp.p.y + 9, hz), q, sc.set(1, 1, 1));
    head.setMatrixAt(i, m4);
  }
  group.add(pole, head);

  const trunkM = new THREE.MeshStandardMaterial({ color: 0x6b5340, roughness: 1 });
  const leafM = new THREE.MeshStandardMaterial({ color: 0x2f5a2a, roughness: 0.9, side: THREE.DoubleSide });
  const nP = quality === 'low' ? 60 : 140;
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.4, 10, 6).translate(0, 5, 0), trunkM, nP);
  const leafGeo = new THREE.BufferGeometry();
  { // star of drooping fronds
    const pos = [];
    for (let f = 0; f < 8; f++) {
      const a = f / 8 * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const pA = [0, 10, 0], pB = [ca * 4.5, 9.2, sa * 4.5], pC = [ca * 3 - sa * 0.9, 9.9, sa * 3 + ca * 0.9], pD = [ca * 3 + sa * 0.9, 9.9, sa * 3 - ca * 0.9];
      pos.push(...pA, ...pC, ...pB, ...pA, ...pB, ...pD);
    }
    leafGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); leafGeo.computeVertexNormals();
  }
  const leaves = new THREE.InstancedMesh(leafGeo, leafM, nP);
  let pc = 0;
  for (let i = 0; i < nP * 3 && pc < nP; i++) {
    const s = rnd() * track.length, side = rnd() < 0.5 ? -1 : 1;
    const smp = track.sample(s);
    const off = (RW + 7 + rnd() * 10) * side;
    const x = smp.p.x + smp.r.x * off, z = smp.p.z + smp.r.z * off;
    const h = 0.8 + rnd() * 0.5;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28);
    m4.compose(ps.set(x, smp.p.y - 0.3, z), q, sc.set(h, h, h));
    trunk.setMatrixAt(pc, m4); leaves.setMatrixAt(pc, m4); pc++;
  }
  trunk.count = leaves.count = pc; group.add(trunk, leaves);

  // start/finish gantry
  const s0 = track.sample(0);
  const gant = new THREE.Group();
  const legM = new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.4, metalness: 0.7, envMap });
  for (const sx of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.8, 9, 0.8), legM); leg.position.set(sx * (RW + 2.2), 4.5, 0); gant.add(leg); }
  const ban = new THREE.Mesh(new THREE.BoxGeometry(RW * 2 + 5.2, 1.8, 0.6), new THREE.MeshStandardMaterial({ map: checkerTex(), roughness: 0.5, emissive: 0x222222 }));
  ban.material.map.repeat.set(6, 1); ban.position.y = 8.6; gant.add(ban);
  gant.position.copy(s0.p); gant.rotation.y = Math.atan2(s0.t.x, s0.t.z); group.add(gant);
  // grid line
  const line = new THREE.Mesh(new THREE.PlaneGeometry(RW * 2, 1.2), new THREE.MeshStandardMaterial({ map: checkerTex(), roughness: 0.7 }));
  line.material.map.repeat.set(9, 1); line.rotation.x = -Math.PI / 2; line.rotation.z = -Math.atan2(s0.t.x, s0.t.z);
  line.position.set(s0.p.x, s0.p.y + 0.04, s0.p.z); group.add(line);

  // boost pads and ramps
  const chevTex = canvasTex(128, 256, (g, cw, ch) => {
    g.fillStyle = '#062a3a'; g.fillRect(0, 0, cw, ch);
    g.strokeStyle = '#5fe1ff'; g.lineWidth = 18; g.lineJoin = 'miter';
    for (let y = 40; y < ch; y += 90) { g.beginPath(); g.moveTo(14, y + 40); g.lineTo(cw / 2, y); g.lineTo(cw - 14, y + 40); g.stroke(); }
  });
  const boostM = new THREE.MeshStandardMaterial({ map: chevTex, emissiveMap: chevTex, emissive: 0xffffff, emissiveIntensity: 1.6, roughness: 0.4 });
  const rampTex = canvasTex(256, 64, (g, cw, ch) => {
    for (let x = -ch; x < cw + ch; x += 40) { g.fillStyle = (x / 40) % 2 ? '#111' : '#ffcc00'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 20, 0); g.lineTo(x + 20 - ch, ch); g.lineTo(x - ch, ch); g.fill(); }
  });
  const rampTopTex = rampTex.clone(); rampTopTex.needsUpdate = true; rampTopTex.repeat.set(2, 3); rampTopTex.wrapS = rampTopTex.wrapT = THREE.RepeatWrapping;
  const rampTopM = new THREE.MeshStandardMaterial({ map: rampTopTex, roughness: 0.55, metalness: 0.2 });
  const rampEdgeM = new THREE.MeshStandardMaterial({ map: rampTex, roughness: 0.5 });
  const patch = (s0, len, half, h0, h1, mat, lift, sideMat) => {
    const segs = 10, pos = [], uv = [], idx = [], o = {};
    for (let i = 0; i <= segs; i++) {
      const s = s0 + len * i / segs; track.sample(s, o);
      const h = h0 + (h1 - h0) * i / segs + lift;
      for (const sx of [-half, half]) pos.push(o.p.x + o.r.x * sx, o.p.y + h, o.p.z + o.r.z * sx);
      uv.push(0, i / segs, 1, i / segs);
    }
    for (let i = 0; i < segs; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.material.side = THREE.DoubleSide; group.add(m);
    if (sideMat) { // side walls and the vertical back face
      for (const sx of [-half, half]) {
        const sp = [], si = [];
        for (let i = 0; i <= segs; i++) { const s = s0 + len * i / segs; track.sample(s, o); const h = h0 + (h1 - h0) * i / segs + lift; sp.push(o.p.x + o.r.x * sx, o.p.y + 0.02, o.p.z + o.r.z * sx, o.p.x + o.r.x * sx, o.p.y + h, o.p.z + o.r.z * sx); }
        for (let i = 0; i < segs; i++) { const a = i * 2; si.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setIndex(si); sg.computeVertexNormals();
        group.add(new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0x2a2c31, roughness: 0.8, side: THREE.DoubleSide })));
      }
      track.sample(s0 + len, o);
      const back = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, h1), sideMat);
      back.position.set(o.p.x, o.p.y + h1 / 2, o.p.z); back.rotation.y = Math.atan2(o.t.x, o.t.z) + Math.PI; group.add(back);
    }
  };
  track.boosts.forEach((b) => patch(b.s, b.len, b.half, 0, 0, boostM, 0.045, null));
  track.ramps.forEach((r) => patch(r.s, r.len, r.half, 0.02, r.h, rampTopM, 0.02, rampEdgeM));

  // distant hills
  const hillM = new THREE.MeshStandardMaterial({ color: 0x5d6478, roughness: 1, flatShading: true });
  for (let i = 0; i < 26; i++) {
    const a = 1.6 + i / 26 * 3.4, r = 1500 + rnd() * 400;
    const h = 90 + rnd() * 220;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(220 + rnd() * 200, h, 7), hillM);
    hill.position.set(270 + Math.cos(a) * r, h / 2 - 10, 190 + Math.sin(a) * r); group.add(hill);
  }
  const tick = (t) => { seaN.offset.set(t * 0.004, t * 0.0025); };
  return { track, group, tick };
}

// blob shadow texture for cars
export function blobShadow() {
  const t = canvasTex(128, 256, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.7, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.save(); g.scale(1, 2); g.beginPath(); g.arc(w / 2, h / 4, w / 2, 0, 7); g.fill(); g.restore();
  }, false);
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.85 });
}
