import * as THREE from '../vendor/three/three.module.js';
import { GLTFLoader } from '../vendor/three/addons/loaders/GLTFLoader.js';
import { CONFIG } from './config.js?v=14';

// =========================================================================
// CAR LIBRARY: the selectable .glb cars, shared by the garage, player and AI.
// To add a car: drop its .glb in models/cars/ and add ONE entry below.
//   length   = real in-game length in metres (the model is scaled to this)
//   classKey = handling class: 'gt' | 'hyper' | 'drift'
//   tune     = this car's handling personality (see the comment on CAR_CATALOG)
//   engine   = this car's engine sound
// =========================================================================
import { mergeVehicle } from './vehicles.js?v=14';

const TOUCH = window.matchMedia('(pointer: coarse)').matches;
const MODELS_DIR = './models/cars/';

const CAR_CATALOG = [
  // tune: multipliers on the class values (speed, accel, brake, drag, nitro) and offsets on the
  //       steering (steer) / stability (stab) sliders; drift > 1 = breaks traction more easily.
  // engine: voice used by the sound system (see js/audio.js DEFAULT_ENGINE).
  { id: 'sport', name: 'Sport', file: 'car_2.glb', length: 3.94, classKey: 'hyper',
    blurb: 'Low, wide and fast. Sharp but a little twitchy.',
    tune: { speed: 1.0, accel: 1.0, brake: 1.1, drag: 1.0, steer: 4, stab: -4, drift: 1.0, nitro: 1.0 },
    engine: { wave: 'sawtooth', lowHz: 78, highHz: 520, sub: 0.35, harm: 0.38, filterLow: 380, filterHigh: 2900, gears: 6, turbo: true, gain: 0.062 } },
  { id: 'coupe', name: 'Coupe', file: 'car_6.glb', length: 4.75, classKey: 'gt',
    blurb: 'Smooth, quick all-rounder with a long nose.',
    tune: { speed: 1.05, accel: 1.0, brake: 1.0, drag: 1.0, steer: 2, stab: 0, drift: 1.0, nitro: 1.0 },
    engine: { wave: 'sawtooth', lowHz: 66, highHz: 430, sub: 0.5, harm: 0.3, filterLow: 300, filterHigh: 2300, gears: 6, turbo: true, gain: 0.06 } },
  { id: 'sedan', name: 'Sedan', file: 'car_7.glb', length: 4.36, classKey: 'gt',
    blurb: 'Stable, predictable and easy to drive.',
    tune: { speed: 1.0, accel: 1.0, brake: 1.0, drag: 1.0, steer: 0, stab: 4, drift: 0.9, nitro: 1.0 },
    engine: { wave: 'sawtooth', lowHz: 58, highHz: 330, sub: 0.55, harm: 0.2, filterLow: 240, filterHigh: 1700, gears: 5, turbo: false, gain: 0.058 } },
  { id: 'hatch', name: 'Hatchback', file: 'car_3.glb', length: 3.99, classKey: 'drift',
    blurb: 'Light and playful. Loves a tight corner.',
    tune: { speed: 0.96, accel: 1.04, brake: 1.0, drag: 1.0, steer: 4, stab: 6, drift: 1.15, nitro: 1.0 },
    engine: { wave: 'sawtooth', lowHz: 74, highHz: 460, sub: 0.3, harm: 0.35, filterLow: 320, filterHigh: 2400, gears: 5, turbo: true, gain: 0.058 } },
  { id: 'compact', name: 'Compact', file: 'car_8.glb', length: 3.29, classKey: 'drift',
    blurb: 'Tiny, quick off the line and very agile.',
    tune: { speed: 0.9, accel: 1.18, brake: 1.05, drag: 0.9, steer: 10, stab: -2, drift: 1.25, nitro: 1.05 },
    engine: { wave: 'square', lowHz: 88, highHz: 470, sub: 0.2, harm: 0.3, filterLow: 360, filterHigh: 2100, gears: 5, turbo: false, gain: 0.05, lope: 7, lopeDepth: 0.22 } },
  { id: 'wagon', name: 'Wagon', file: 'car_10.glb', length: 4.41, classKey: 'gt',
    blurb: 'Roomy cruiser with loads of grip.',
    tune: { speed: 0.96, accel: 0.95, brake: 1.05, drag: 1.0, steer: -3, stab: 8, drift: 0.85, nitro: 1.0 },
    engine: { wave: 'sawtooth', lowHz: 56, highHz: 300, sub: 0.6, harm: 0.2, filterLow: 230, filterHigh: 1500, gears: 5, turbo: false, gain: 0.056 } },
  { id: 'suv', name: 'SUV', file: 'car_4.glb', length: 4.61, classKey: 'gt',
    blurb: 'Big, heavy and planted. Slow to get going.',
    tune: { speed: 0.93, accel: 0.88, brake: 0.9, drag: 1.15, steer: -6, stab: 12, drift: 0.8, nitro: 1.08 },
    engine: { wave: 'sawtooth', lowHz: 44, highHz: 235, sub: 0.8, harm: 0.15, filterLow: 190, filterHigh: 1100, gears: 5, turbo: false, gain: 0.064, lope: 6, lopeDepth: 0.3 } },
  { id: 'minivan', name: 'Minivan', file: 'car_5.glb', length: 4.62, classKey: 'gt',
    blurb: 'Surprisingly fun. Don\u2019t tell anyone.',
    tune: { speed: 0.88, accel: 0.85, brake: 0.85, drag: 1.2, steer: -8, stab: 14, drift: 0.75, nitro: 1.0 },
    engine: { wave: 'triangle', lowHz: 50, highHz: 260, sub: 0.5, harm: 0.2, filterLow: 200, filterHigh: 1100, gears: 5, turbo: false, gain: 0.06 } },
  { id: 'pickup', name: 'Pickup', file: 'car_1.glb', length: 5.18, classKey: 'drift',
    blurb: 'Heavy hauler with a loose, sliding rear.',
    tune: { speed: 0.94, accel: 1.0, brake: 0.9, drag: 1.1, steer: -6, stab: -6, drift: 1.3, nitro: 1.05 },
    engine: { wave: 'sawtooth', lowHz: 40, highHz: 210, sub: 0.9, harm: 0.1, filterLow: 170, filterHigh: 950, gears: 5, turbo: false, gain: 0.066, lope: 6.5, lopeDepth: 0.35 } },
  { id: 'danfo', name: 'Danfo', file: 'danfo.glb', own: true, label: 'Lagos Bus', defaultPaint: '#facc15', length: 4.6, classKey: 'gt',
    blurb: 'The yellow Lagos bus. Owa o! Heavy, loud and unstoppable.',
    tune: { speed: 0.9, accel: 0.9, brake: 0.9, drag: 1.15, steer: -5, stab: 10, drift: 0.9, nitro: 1.1 },
    engine: { wave: 'sawtooth', lowHz: 46, highHz: 240, sub: 0.8, harm: 0.2, filterLow: 200, filterHigh: 1200, gears: 4, turbo: false, gain: 0.064, lope: 8, lopeDepth: 0.3 } },
  { id: 'keke', name: 'Keke Napep', file: 'keke.glb', own: true, label: 'Lagos Tricycle', defaultPaint: '#facc15', length: 2.7, classKey: 'drift',
    blurb: 'Three wheels, tight turns, squeezes through anywhere.',
    tune: { speed: 0.72, accel: 1.0, brake: 1.0, drag: 1.0, steer: 12, stab: 6, drift: 0.9, nitro: 0.9 },
    engine: { wave: 'square', lowHz: 95, highHz: 340, sub: 0.2, harm: 0.4, filterLow: 420, filterHigh: 1900, gears: 4, turbo: false, gain: 0.048, lope: 11, lopeDepth: 0.35 } }
];

const PAINT_SWATCHES = [
  '#e11d48', '#f97316', '#facc15', '#22c55e', '#14b8a6',
  '#0ea5e9', '#2563eb', '#8b5cf6', '#ec4899', '#e5e7eb', '#1e293b'
];

const loader = new GLTFLoader();
const cache = new Map();          // id -> { gltf, promise }
const readyListeners = [];

function getEntry(id) {
  return CAR_CATALOG.find((c) => c.id === id) || null;
}

function isModelReady(id) {
  const c = cache.get(id);
  return !!(c && c.gltf);
}

function onModelReady(fn) {
  readyListeners.push(fn);
}

/** Loads (once) the .glb for a catalog car. Resolves to the cached gltf. */
function loadCatalogModel(id) {
  const entry = getEntry(id);
  if (!entry) return Promise.reject(new Error('Unknown car: ' + id));
  let c = cache.get(id);
  if (c) return c.promise;
  c = { gltf: null, promise: null };
  c.promise = new Promise((resolve, reject) => {
    loader.load(
      MODELS_DIR + entry.file,
      (gltf) => {
        try { if (entry.own) gltf.scene = mergeVehicle(gltf.scene); else lighten(gltf.scene); } catch (e) { console.warn(e); }
        c.gltf = gltf;
        readyListeners.forEach((fn) => { try { fn(id); } catch (e) { console.warn(e); } });
        resolve(gltf);
      },
      undefined,
      (err) => { cache.delete(id); reject(err); }
    );
  });
  cache.set(id, c);
  return c.promise;
}

/** On phones, shrink the 1024px textures to 512px (a quarter of the memory), and do the
 *  repaint preparation now, while loading, instead of in the middle of a drive. */
function lighten(sceneRoot) {
  const done = new Set();
  sceneRoot.traverse((o) => {
    if (!o.isMesh) return;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
      ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'].forEach((k) => {
        const t = m[k];
        if (!TOUCH || !t || !t.image || done.has(t.image) || t.image.width <= 512) return;
        const small = document.createElement('canvas');
        small.width = small.height = 512;
        small.getContext('2d').drawImage(t.image, 0, 0, 512, 512);
        done.add(small);
        t.image = small;
        t.needsUpdate = true;
      });
      if (BODY_MAT.test(m.name || '') && m.map) neutralizeTexture(m.map);
    });
  });
}

/** Loads the rest of the catalog quietly in the background, one at a time. */
async function preloadCatalog(firstId) {
  const order = CAR_CATALOG.map((c) => c.id);
  if (firstId) order.sort((a, b) => (a === firstId ? -1 : b === firstId ? 1 : 0));
  for (const id of order) {
    try { await loadCatalogModel(id); } catch (e) { console.warn('Could not load car', id, e); }
  }
}

// ---- Neutral (grey) body textures, so ANY paint colour looks right ----------
// The source models have colours baked into their body textures (green, blue,
// black...). Multiplying a colour on top gives muddy results, so we convert each
// body texture to brightness-normalised grey once, then tint it with the paint.
const neutralCache = new Map();

function neutralizeTexture(tex) {
  if (!tex || !tex.image) return tex;
  if (neutralCache.has(tex.uuid)) return neutralCache.get(tex.uuid);
  let result = tex;
  try {
    const img = tex.image;
    const w = img.width, h = img.height;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, w, h);
    const px = data.data;
    const hist = new Uint32Array(256);
    for (let i = 0; i < px.length; i += 4) {
      const l = (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) | 0;
      hist[l]++;
    }
    // brightness at the 90th percentile -> scale so the body panels read as ~light grey
    const target = w * h * 0.9;
    let acc = 0, p90 = 255;
    for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= target) { p90 = i; break; } }
    const gain = THREE.MathUtils.clamp(225 / Math.max(p90, 16), 0.8, 12);
    for (let i = 0; i < px.length; i += 4) {
      const l = (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) * gain;
      const v = l > 255 ? 255 : l;
      px[i] = px[i + 1] = px[i + 2] = v;
    }
    ctx.putImageData(data, 0, 0);
    const neutral = new THREE.CanvasTexture(canvas);
    neutral.flipY = false;                       // glTF UV convention
    neutral.colorSpace = THREE.SRGBColorSpace;
    neutral.wrapS = tex.wrapS; neutral.wrapT = tex.wrapT;
    neutral.channel = tex.channel;
    neutral.anisotropy = 4;
    result = neutral;
  } catch (e) {
    console.warn('Could not neutralise body texture; falling back to tinting.', e);
  }
  neutralCache.set(tex.uuid, result);
  return result;
}

// Wheel parts are meshes named like Wheel_A_Wheel_0, Wheel_A001_Wheel_0, Wheel_E_Body_0 (+ optional .001 suffixes).
// The 'key' (Wheel_A, Wheel_A001...) groups the parts that belong to one wheel.
const WHEEL_PART = /^(wheel_?[a-z]\d{0,3})(?:_(whee[lk]|body)_0)?\.?\d*$/i;
const BODY_MAT = /^body/i;
const CUSTOM_BODY_MAT = /body|paint|carpaint|exterior|shell/i;

function hasMesh(obj) {
  let found = false;
  obj.traverse((o) => { if (o.isMesh) found = true; });
  return found;
}

/**
 * Turns a (cloned) loaded scene into a ready-to-drive car:
 *  - centred, grounded, +Z forward, scaled to `length` metres
 *  - body materials cloned (so each car can have its own colour)
 *  - each wheel wrapped in steer + spin pivots
 */
function prepareCar(model, { length, paintHex, bodyMatTest = BODY_MAT, turnSideways = false }) {
  const bodyMats = [];
  const opticsMats = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const out = mats.map((m) => {
      if (m && /^optics/i.test(m.name || '') && m.map) {
        const c = m.clone();
        c.emissive = new THREE.Color(0xffffff);
        c.emissiveMap = c.map;
        c.emissiveIntensity = 0;
        opticsMats.push(c);
        return c;
      }
      if (!m || !bodyMatTest.test(m.name || '')) return m;
      const c = m.clone();
      if (c.map) c.map = neutralizeTexture(c.map);
      c.metalness = 0.35;
      c.roughness = 0.38;
      if (paintHex) c.color.set(paintHex);
      bodyMats.push(c);
      return c;
    });
    o.material = Array.isArray(o.material) ? out : out[0];
  });

  // Optional 90 degree turn for sideways exports (custom models)
  const turner = new THREE.Group();
  turner.add(model);
  if (turnSideways) turner.rotation.y = Math.PI / 2;

  // ---- wheels: wrap in steer/spin pivots ----
  const wheelGroups = new Map();      // key -> [parts]
  model.traverse((o) => {
    if (!o.isMesh) return;
    const m = WHEEL_PART.exec(o.name);
    if (!m) return;
    const key = m[1].toLowerCase();
    if (!wheelGroups.has(key)) wheelGroups.set(key, []);
    wheelGroups.get(key).push(o);
  });
  const holder = new THREE.Group();
  holder.add(turner);
  holder.updateMatrixWorld(true);

  const wheelInfo = [];
  let wheelRadiusModel = 0.33;
  wheelGroups.forEach((parts) => {
    // centre + radius come from the tyre/rim mesh itself, not from attached trim
    const tyre = parts.filter((p) => /whee[lk]_0/i.test(p.name));
    const wb = new THREE.Box3();
    (tyre.length ? tyre : parts).forEach((p) => wb.expandByObject(p));
    const wc = wb.getCenter(new THREE.Vector3());
    wheelRadiusModel = Math.max(0.1, (wb.max.y - wb.min.y) / 2);
    const local = holder.worldToLocal(wc.clone());
    const steer = new THREE.Group();
    steer.position.copy(local);
    const spin = new THREE.Group();
    steer.add(spin);
    holder.add(steer);
    holder.updateMatrixWorld(true);
    parts.forEach((p) => spin.attach(p));
    wheelInfo.push({ steer, spin, x: local.x, z: local.z, isFront: false });
  });
  if (wheelInfo.length) {
    const meanZ = wheelInfo.reduce((s, w) => s + w.z, 0) / wheelInfo.length;
    wheelInfo.forEach((w) => { w.isFront = w.z > meanZ; });
  }

  // ---- centre, ground, scale ----
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  holder.position.set(-center.x, -box.min.y, -center.z);
  const scale = length / Math.max(size.z, 0.001);

  const scaler = new THREE.Group();
  scaler.scale.setScalar(scale);
  scaler.add(holder);
  const root = new THREE.Group();
  root.add(scaler);

  const maxAbsX = wheelInfo.length ? Math.max(...wheelInfo.map((w) => Math.abs(w.x))) : size.x / 2;
  return {
    root,
    wheels: wheelInfo,
    bodyMats,
    opticsMats,
    paintable: bodyMats.length > 0,
    length,
    halfWidth: THREE.MathUtils.clamp(maxAbsX * scale + 0.28, 0.75, 1.5),
    height: size.y * scale,
    wheelRadius: wheelRadiusModel * scale
  };
}

/** A fresh, independently paintable copy of a catalog car (model must be loaded). */
function instantiateCatalogCar(id, paintHex) {
  const entry = getEntry(id);
  const c = cache.get(id);
  if (!entry || !c || !c.gltf) return null;
  return prepareCar(c.gltf.scene.clone(true), { length: entry.length, paintHex });
}

/** A player-supplied .glb scene (already parsed). Auto-scales to the game's standard length. */
function instantiateCustomCar(gltfScene, paintHex) {
  const clone = gltfScene.clone(true);
  const box = new THREE.Box3().setFromObject(clone);
  const size = box.getSize(new THREE.Vector3());
  const sideways = size.x > size.z * 1.25;
  return prepareCar(clone, {
    length: CONFIG.model.targetCarLength,
    paintHex,
    bodyMatTest: CUSTOM_BODY_MAT,
    turnSideways: sideways
  });
}

function paintInstance(inst, hex) {
  if (!inst) return;
  inst.bodyMats.forEach((m) => m.color.set(hex));
}

// ---- AI helpers: different models and colours from the player's -------------
function colorDistance(a, b) {
  const ca = new THREE.Color(a), cb = new THREE.Color(b);
  return Math.hypot(ca.r - cb.r, ca.g - cb.g, ca.b - cb.b);
}

function pickAiColors(count, playerHex) {
  const pool = PAINT_SWATCHES.filter((c) => !playerHex || colorDistance(c, playerHex) > 0.42);
  const colours = [];
  const start = Math.floor(Math.random() * pool.length);
  for (let i = 0; i < count; i++) colours.push(pool[(start + i * 3) % pool.length]);
  return colours;
}

function pickAiModels(count, playerId) {
  const ids = CAR_CATALOG.filter((c) => !c.own && c.id !== playerId).map((c) => c.id);   // your .glb cars only
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const out = [];
  for (let i = 0; i < count; i++) out.push(ids[i % ids.length]);
  return out;
}

export {
  CAR_CATALOG, PAINT_SWATCHES, getEntry, isModelReady, onModelReady,
  loadCatalogModel, preloadCatalog,
  instantiateCatalogCar, instantiateCustomCar, paintInstance,
  pickAiColors, pickAiModels
};
