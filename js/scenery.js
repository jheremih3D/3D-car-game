import * as THREE from '../vendor/three/three.module.js';
import { HARMATTAN } from './season.js?v=14';
import { mergeGeometries } from '../vendor/three/addons/utils/BufferGeometryUtils.js';
import { registerStaticCylinder } from './collisions.js?v=14';
import { renderer, camera } from './core.js?v=14';

// =========================================================================
// SCENERY: grass, trees, bushes, rocks, flowers, hills and a cheering crowd.
// Everything is instanced (a handful of draw calls) and laid out with a seeded
// random generator, so the world looks the same every time it loads.
// Tweak DENSITY (1 = full, 0.5 = half) if you want a lighter world.
// =========================================================================
const COARSE = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
const DENSITY = COARSE ? 0.55 : 1.0;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pointSegDist(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az;
  const l2 = vx * vx + vz * vz || 1;
  const t = THREE.MathUtils.clamp(((px - ax) * vx + (pz - az) * vz) / l2, 0, 1);
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

const nonIndexed = (g) => (g.index ? g.toNonIndexed() : g);

// ---- quality scaling: meshes whose instance count can be thinned out ----
// kind: 'tree' | 'small' (bushes, rocks) | 'flower'. Instances are in random order, so
// showing only the first N thins the scenery evenly everywhere.
const scalables = [];
let quality = { density: 1, castShadows: true, flowers: true, crowdAnimated: true };

function registerScalable(meshes, full, kind) {
  scalables.push({ meshes, full, kind });
  applyQualityTo(scalables[scalables.length - 1]);
}

function applyQualityTo(entry) {
  const n = entry.kind === 'flower' && !quality.flowers ? 0 : Math.max(0, Math.floor(entry.full * quality.density));
  entry.meshes.forEach((m) => {
    m.count = n;
    m.visible = n > 0;
    if (entry.kind !== 'flower') m.castShadow = quality.castShadows;
  });
}

function setSceneryQuality(q) {
  quality = { density: q.density, castShadows: q.castShadows, flowers: q.flowers, crowdAnimated: q.crowdAnimated };
  for (let i = scalables.length - 1; i >= 0; i--) {
    if (!scalables[i].meshes[0].parent) { scalables.splice(i, 1); continue; }   // world was switched away
    applyQualityTo(scalables[i]);
  }
  crowds.forEach((c) => {
    const n = Math.floor(c.people.length * Math.max(quality.density, 0.35));
    c.torso.count = n; c.head.count = n;
    c.activeCount = n;
  });
}

// ---------------- reusable low-poly models ----------------
function roundTreeGeos() {
  const trunk = new THREE.CylinderGeometry(0.22, 0.32, 2.4, 6);
  trunk.translate(0, 1.2, 0);
  const a = new THREE.IcosahedronGeometry(1.75, 0); a.translate(0, 3.6, 0);
  const b = new THREE.IcosahedronGeometry(1.3, 0);  b.translate(0.55, 4.75, 0.2);
  const c = new THREE.IcosahedronGeometry(1.15, 0); c.translate(-0.65, 4.3, -0.35);
  return { trunk, foliage: mergeGeometries([a, b, c].map(nonIndexed)) };
}

function pineTreeGeos() {
  const trunk = new THREE.CylinderGeometry(0.18, 0.28, 2.0, 6);
  trunk.translate(0, 1.0, 0);
  const c1 = new THREE.ConeGeometry(2.0, 2.7, 7); c1.translate(0, 3.0, 0);
  const c2 = new THREE.ConeGeometry(1.5, 2.4, 7); c2.translate(0, 4.6, 0);
  const c3 = new THREE.ConeGeometry(1.0, 2.1, 7); c3.translate(0, 6.0, 0);
  return { trunk, foliage: mergeGeometries([c1, c2, c3].map(nonIndexed)) };
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _c = new THREE.Color();

function composeInstance(mesh, i, x, y, z, sx, sy, sz, ry) {
  _p.set(x, y, z);
  _q.setFromEuler(_e.set(0, ry, 0));
  _s.set(sx, sy, sz);
  _m.compose(_p, _q, _s);
  mesh.setMatrixAt(i, _m);
}

/** Builds an InstancedMesh from a list of {x,y,z,sx,sy,sz,ry,color}. */
function makeInstanced(group, geometry, material, items, { castShadow = false, receiveShadow = false } = {}) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  items.forEach((it, i) => {
    composeInstance(mesh, i, it.x, it.y ?? 0, it.z, it.sx ?? 1, it.sy ?? it.sx ?? 1, it.sz ?? it.sx ?? 1, it.ry ?? 0);
    if (it.color !== undefined) mesh.setColorAt(i, _c.set(it.color));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  mesh.computeBoundingSphere();
  group.add(mesh);
  return mesh;
}

const flat = (color, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, flatShading: true });

function addTrees(group, roundItems, pineItems, glow = 0) {
  const trunkMat = flat(0x6b4a2f, 1);
  const leafMat = flat(0xffffff, 0.95);          // tinted per instance
  if (glow) { leafMat.emissive = new THREE.Color(0x0d3b1c); leafMat.emissiveIntensity = glow; }
  if (roundItems.length) {
    const g = roundTreeGeos();
    const a = makeInstanced(group, g.trunk, trunkMat, roundItems.map((t) => ({ ...t, color: 0xffffff })), { castShadow: true });
    const b = makeInstanced(group, g.foliage, leafMat, roundItems, { castShadow: true });
    registerScalable([a, b], roundItems.length, 'tree');
  }
  if (pineItems.length) {
    const g = pineTreeGeos();
    const a = makeInstanced(group, g.trunk, trunkMat, pineItems.map((t) => ({ ...t, color: 0xffffff })), { castShadow: true });
    const b = makeInstanced(group, g.foliage, leafMat, pineItems, { castShadow: true });
    const caps = [[1.0, 0.8, 4.0], [0.8, 0.7, 5.5], [0.6, 0.9, 6.65]].map(([r, h, y]) => new THREE.ConeGeometry(r, h, 7).translate(0, y, 0));
    const c = makeInstanced(group, mergeGeometries(caps.map(nonIndexed)), flat(0xf4f8ff, 0.9), pineItems.map((t) => ({ ...t, color: 0xffffff })));
    c.visible = !HARMATTAN;   // no snow caps in harmattan
    registerScalable([a, b, c], pineItems.length, 'tree');
  }
}

function addHills(group, cx, cz, radiusMin, radiusMax, count, palette, seed) {
  const r = rng(seed);
  const items = [];
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + (r() - 0.5) * 0.25;
    const rad = radiusMin + r() * (radiusMax - radiusMin);
    const sy = 18 + r() * 26;
    items.push({
      x: cx + Math.cos(ang) * rad, y: -sy * 0.34, z: cz + Math.sin(ang) * rad,
      sx: 60 + r() * 55, sy, sz: 60 + r() * 55, ry: r() * Math.PI,
      color: palette[Math.floor(r() * palette.length)]
    });
  }
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  makeInstanced(group, new THREE.IcosahedronGeometry(1, 2), mat, items);
}

// ---------------- grass ground ----------------
function createGrassTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const g = canvas.getContext('2d');
  g.fillStyle = (HARMATTAN ? '#b59a68' : '#dfe8f4');
  g.fillRect(0, 0, size, size);
  const r = rng(91);
  const tones = (HARMATTAN ? ['#c9ae78', '#a98d5c', '#d4bb86', '#9d8a55', '#c2a46e', '#b09560'] : ['#ffffff', '#d3deee', '#eef4ff', '#c6d4e8', '#f6f9ff', '#dbe5f3']);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = tones[Math.floor(r() * tones.length)];
    const w = 1 + r() * 3, h = 1 + r() * 4;
    g.fillRect(r() * size, r() * size, w, h);
  }
  // soft darker / lighter patches for large-scale variation
  for (let i = 0; i < 26; i++) {
    const x = r() * size, y = r() * size, rad = 14 + r() * 30;
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    const dark = r() > 0.5;
    grad.addColorStop(0, dark ? (HARMATTAN ? 'rgba(110,80,40,0.2)' : 'rgba(120,145,190,0.18)') : (HARMATTAN ? 'rgba(230,200,140,0.25)' : 'rgba(255,255,255,0.35)'));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

/** Swaps the circuit's asphalt-grid ground for grass (roads sit above it). */
function applyGrassGround(groundMesh) {
  const tex = createGrassTexture();
  tex.repeat.set(1100 / 12, 1100 / 12);
  groundMesh.material.map = tex;
  groundMesh.material.color.set(0xffffff);
  groundMesh.material.roughness = 0.96;
  groundMesh.material.metalness = 0;
  groundMesh.material.needsUpdate = true;
}

// =========================================================================
// PROVING CIRCUIT
// =========================================================================
const CIRCUIT_ROADS = [
  { ax: 0, az: -190, bx: 0, bz: 190, hw: 11 },
  { ax: 90, az: -190, bx: 90, bz: 190, hw: 11 },
  { ax: -8, az: 182, bx: 98, bz: 182, hw: 12 },
  { ax: -8, az: -182, bx: 98, bz: -182, hw: 12 }
];
// [x1, z1, x2, z2] areas that must stay clear (grandstands, tower, pillars, open drift pad)
const CIRCUIT_KEEP_OUT = [
  [6, -10, 30, 56],        // main grandstand
  [-32, 100, -4, 152],     // north grandstand
  [-30, 16, -8, 40],       // pit tower
  [20, -75, 70, 75],       // open infield drift pad
  [40, -8, 50, 8], [40, 82, 50, 98], [40, -98, 50, -82], [-40, -44, -32, -36], [-40, 116, -32, 124]
];

function circuitEdgeDist(x, z) {
  let best = Infinity;
  for (const s of CIRCUIT_ROADS) best = Math.min(best, pointSegDist(x, z, s.ax, s.az, s.bx, s.bz) - s.hw);
  return best;
}
function inKeepOut(x, z, rects) {
  return rects.some(([x1, z1, x2, z2]) => x >= x1 && x <= x2 && z >= z1 && z <= z2);
}

function populateCircuit(group) {
  const r = rng(20260);
  const D = DENSITY;
  const roundTrees = [], pines = [], bushes = [], rocks = [], flowers = [];
  const greens = HARMATTAN ? [0x8a8b45, 0xa0904c, 0x767c3c, 0xb09a58, 0x8f7f42, 0x6f7d40] : [0xbfd6d2, 0xd5e6ea, 0x9fbfb4, 0xe8f1f8, 0xaecbc4, 0xf4f8fc];
  const pineGreens = [0x1f6b3a, 0x25783f, 0x2b7d46, 0x1a5c33];
  let colliders = 0;

  // trees: denser near the track so they are actually seen while driving
  const targetTrees = Math.round(330 * D);
  let tries = 0;
  while (roundTrees.length + pines.length < targetTrees && tries++ < 20000) {
    const x = -260 + r() * 620, z = -290 + r() * 580;
    const edge = circuitEdgeDist(x, z);
    if (edge < 9 || inKeepOut(x, z, CIRCUIT_KEEP_OUT)) continue;
    const accept = edge < 45 ? 1 : edge < 90 ? 0.55 : edge < 150 ? 0.25 : 0.1;
    if (r() > accept) continue;
    const s = 0.75 + r() * 0.8;
    const isPine = r() < 0.4;
    const item = { x, z, sx: s, sy: s * (0.9 + r() * 0.3), sz: s, ry: r() * 6.28, color: (isPine ? pineGreens : greens)[Math.floor(r() * 4)] };
    (isPine ? pines : roundTrees).push(item);
    if (edge < 38 && colliders < 150) { registerStaticCylinder(x, z, 0.5 * s, 4); colliders++; }
  }

  // bushes hugging the verges
  const targetBush = Math.round(240 * D);
  tries = 0;
  while (bushes.length < targetBush && tries++ < 20000) {
    const x = -60 + r() * 220, z = -215 + r() * 430;
    const edge = circuitEdgeDist(x, z);
    if (edge < 3.5 || edge > 13 || inKeepOut(x, z, CIRCUIT_KEEP_OUT.slice(0, 3))) continue;
    const s = 0.7 + r() * 0.9;
    const flowering = r() < 0.06;
    bushes.push({ x, y: 0.3 * s, z, sx: s, sy: s * 0.75, sz: s * (0.9 + r() * 0.3), ry: r() * 6.28,
      color: flowering ? [0xf472b6, 0xfacc15, 0xf87171][Math.floor(r() * 3)] : greens[Math.floor(r() * greens.length)] });
  }

  // rocks
  const targetRocks = Math.round(70 * D);
  tries = 0;
  while (rocks.length < targetRocks && tries++ < 20000) {
    const x = -200 + r() * 520, z = -260 + r() * 520;
    const edge = circuitEdgeDist(x, z);
    if (edge < 10 || inKeepOut(x, z, CIRCUIT_KEEP_OUT)) continue;
    const s = 0.5 + Math.pow(r(), 2) * 2.2;
    rocks.push({ x, y: 0.25 * s, z, sx: s, sy: s * (0.6 + r() * 0.4), sz: s * (0.8 + r() * 0.5), ry: r() * 6.28,
      color: [0x8b95a5, 0x778194, 0x9aa3b2, 0x6b7587][Math.floor(r() * 4)] });
    if (s > 1.5 && edge < 40 && colliders < 170) { registerStaticCylinder(x, z, 0.8 * s, 1.2 * s); colliders++; }
  }

  // flower meadows
  const meadows = 0;   // no flowers in winter
  const petals = [0xffffff, 0xfacc15, 0xf472b6, 0xef4444, 0xa78bfa, 0xfb923c];
  for (let m = 0; m < meadows; m++) {
    let cx, cz, ok = false;
    for (let k = 0; k < 40 && !ok; k++) {
      cx = -150 + r() * 380; cz = -230 + r() * 460;
      ok = circuitEdgeDist(cx, cz) > 12 && !inKeepOut(cx, cz, CIRCUIT_KEEP_OUT);
    }
    if (!ok) continue;
    const tone = petals[Math.floor(r() * petals.length)];
    for (let i = 0; i < 14; i++) {
      flowers.push({ x: cx + (r() - 0.5) * 9, y: 0.18, z: cz + (r() - 0.5) * 9, sx: 0.8 + r() * 0.7, color: r() < 0.75 ? tone : petals[Math.floor(r() * petals.length)] });
    }
  }

  addTrees(group, roundTrees, pines);
  if (bushes.length) registerScalable([makeInstanced(group, new THREE.IcosahedronGeometry(0.75, 1), flat(0xffffff, 0.95), bushes, { castShadow: true })], bushes.length, 'small');
  if (rocks.length) registerScalable([makeInstanced(group, new THREE.DodecahedronGeometry(0.9, 0), flat(0xffffff, 0.95), rocks, { castShadow: true, receiveShadow: true })], rocks.length, 'small');
  if (flowers.length) registerScalable([makeInstanced(group, new THREE.IcosahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), flowers)], flowers.length, 'flower');

  addHills(group, 45, 0, 300, 360, 22, [0xdbe6f5, 0xc9d8ee, 0xeef4ff, 0xb8cbe6], 77);
}

// =========================================================================
// NEON CITY: street trees along the avenues + a dark skyline of hills
// =========================================================================
function populateCity(group) {
  const r = rng(555);
  const D = DENSITY;
  const round = [];
  const addAt = (x, z) => {
    if (r() > Math.min(1, D + 0.15)) return;
    const s = 0.7 + r() * 0.35;
    round.push({ x, z, sx: s, sy: s, sz: s, ry: r() * 6.28, color: [0x2f8a4a, 0x3a9a55, 0x2a7a45, 0x46a65e][Math.floor(r() * 4)] });
    registerStaticCylinder(x, z, 0.4, 4);
  };
  [-80, 0, 80].forEach((ax) => {
    for (let z = -118; z <= 206; z += 15) {
      if (Math.abs(z - 60) < 13 || Math.abs(z - 160) < 13) continue;
      [-1, 1].forEach((sg) => {
        const x = ax + sg * 16.2;
        addAt(x, z + (sg > 0 ? 0 : 7.5));
      });
    }
  });
  [60, 160].forEach((sz) => {
    for (let x = -112; x <= 112; x += 15) {
      if ([-80, 0, 80].some((ax) => Math.abs(x - ax) < 13)) continue;
      [-1, 1].forEach((sg) => addAt(x + (sg > 0 ? 0 : 7.5), sz + sg * 16.2));
    }
  });
  addTrees(group, round, [], 0.9);   // slight emissive so they stay readable at night

  addHills(group, 0, 40, 330, 400, 22, [0x7f93b8, 0x93a6c8, 0x6d82a8, 0xa5b6d4], 303);
}

// =========================================================================
// GRANDSTAND CROWD (called from addGrandstand; bobs and cheers)
// =========================================================================
const crowds = [];
let crowdClock = 0;
let crowdAccum = 0;
const _dummy = new THREE.Object3D();

function addCrowd(standGroup, { depthX, lengthZ, tierCount, tierDepth, accentHex }) {
  const r = rng(Math.floor(lengthZ * 31 + depthX * 7));
  const shirts = [accentHex, 0xf8fafc, 0x38bdf8, 0xfacc15, 0x34d399, 0xf97316, 0xe11d48, 0x1e293b];
  const skins = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0x6b4423, 0xffdbac];
  const people = [];
  for (let i = 0; i < tierCount; i++) {
    const tierHeight = 1.4 + i * 1.15;
    const tierX = (depthX * 0.5 - 0.6) - (i + 0.5) * tierDepth;
    for (let z = -lengthZ / 2 + 1.2; z <= lengthZ / 2 - 1.2; z += 0.85) {
      if (r() < 0.14) continue;
      people.push({ x: tierX + (r() - 0.5) * 0.25, y: tierHeight + 0.3, z: z + (r() - 0.5) * 0.25,
        phase: r() * 6.28, speed: 5 + r() * 4, cheer: 0.4 + r() * 0.8, shirt: shirts[Math.floor(r() * (r() < 0.45 ? 1 : shirts.length))], skin: skins[Math.floor(r() * skins.length)] });
    }
  }
  if (!people.length) return;
  const torsoGeo = new THREE.BoxGeometry(0.4, 0.55, 0.28);
  torsoGeo.translate(0, 0.28, 0);
  const headGeo = new THREE.IcosahedronGeometry(0.15, 0);
  headGeo.translate(0, 0.72, 0);
  const torso = new THREE.InstancedMesh(torsoGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), people.length);
  const head = new THREE.InstancedMesh(headGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, flatShading: true }), people.length);
  people.forEach((p, i) => {
    _dummy.position.set(p.x, p.y, p.z); _dummy.rotation.set(0, 0, 0); _dummy.scale.setScalar(1); _dummy.updateMatrix();
    torso.setMatrixAt(i, _dummy.matrix); head.setMatrixAt(i, _dummy.matrix);
    torso.setColorAt(i, _c.set(p.shirt)); head.setColorAt(i, _c.set(p.skin));
  });
  [torso, head].forEach((m) => { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); standGroup.add(m); });
  const n = Math.floor(people.length * Math.max(quality.density, 0.35));
  torso.count = n; head.count = n;
  crowds.push({ standGroup, torso, head, people, activeCount: n, center: new THREE.Vector3() });
}

function updateScenery(dt) {
  if (crowds.length === 0 || !quality.crowdAnimated) return;
  crowdClock += dt;
  crowdAccum += dt;
  if (crowdAccum < 0.05) return;           // ~20 updates per second is plenty
  crowdAccum = 0;
  for (let c = crowds.length - 1; c >= 0; c--) {
    const crowd = crowds[c];
    if (!crowd.standGroup.parent) { crowds.splice(c, 1); continue; }   // world was switched
    crowd.standGroup.getWorldPosition(crowd.center);
    if (crowd.center.distanceToSquared(camera.position) > 170 * 170) continue;   // too far to notice
    const { people, torso, head } = crowd;
    for (let i = 0; i < crowd.activeCount; i++) {
      const p = people[i];
      const hop = Math.max(0, Math.sin(crowdClock * p.speed + p.phase)) * 0.16 * p.cheer;
      _dummy.position.set(p.x, p.y + hop, p.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      torso.setMatrixAt(i, _dummy.matrix);
      head.setMatrixAt(i, _dummy.matrix);
    }
    torso.instanceMatrix.needsUpdate = true;
    head.instanceMatrix.needsUpdate = true;
  }
}

export { applyGrassGround, populateCircuit, populateCity, addCrowd, updateScenery, setSceneryQuality };
