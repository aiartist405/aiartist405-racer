// Loads the photo textures and HDR skies (all CC0: Poly Haven and ambientCG) and tracks when they're ready.
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/RGBELoader.js';

const loader = new THREE.TextureLoader();
const pending = [];

// Returns a texture straight away; it fills in when the image arrives.
export function tex(name, { srgb = true, repeat = [1, 1], aniso = 8 } = {}) {
  let done;
  pending.push(new Promise((r) => { done = r; }));
  const t = loader.load('tex/' + name, () => done(), undefined, () => done());
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = aniso;
  return t;
}

export function image(name) {
  const p = new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'tex/' + name; });
  pending.push(p);
  return p;
}

export function hdr(name) {
  const p = new RGBELoader().loadAsync('tex/' + name).then((t) => { t.mapping = THREE.EquirectangularReflectionMapping; return t; }).catch(() => null);
  pending.push(p);
  return p;
}

// Resolves once everything asked for so far has loaded (or after a time limit, so a slow load never blocks the game).
export function ready(ms = 6000) {
  return Promise.race([Promise.all(pending.slice()), new Promise((r) => setTimeout(r, ms))]);
}
