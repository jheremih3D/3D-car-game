// Christmas theme: falling snow plus decorations on both maps.
// To switch it off after the holidays, set CHRISTMAS to false (snowy ground stays until you revert this update).
import * as THREE from '../vendor/three/three.module.js';
import { mergeGeometries } from '../vendor/three/addons/utils/BufferGeometryUtils.js';
import { scene, camera } from './core.js?v=14';
import { registerStaticCylinder } from './collisions.js?v=14';

import { HARMATTAN } from './season.js?v=14';

const CHRISTMAS = true;

const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, flatShading: true });
const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
const LIGHTS = [0xff3b30, 0xffd60a, 0x30d158, 0x0a84ff, 0xff66d9];

// ---- tiny model kit: coloured parts merged into one mesh per object ----
function part(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1)));
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
const cyl = (a, b, h, s = 8) => new THREE.CylinderGeometry(a, b, h, s);
const cone = (r, h, s = 10) => new THREE.ConeGeometry(r, h, s);

function treeModel() {
  const body = [part(cyl(0.45, 0.6, 1.4), 0x6b4a2f, 0, 0.7)];
  const bulbs = [part(ball(0.55, 0), 0xffe066, 0, 10.1)];
  [[3.6, 3.4, 2.9], [2.8, 3.0, 4.9], [2.1, 2.7, 6.8], [1.3, 2.2, 8.6]].forEach(([r, h, y], t) => {
    body.push(part(cone(r, h), 0x14653a, 0, y));
    body.push(part(cone(r * 0.42, h * 0.3), 0xf4f8ff, 0, y + h * 0.36));
    const count = 14 - t * 2;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + t;
      const rr = r * 0.8;
      bulbs.push(part(ball(0.17, 0), LIGHTS[(i + t) % LIGHTS.length], Math.cos(a) * rr, y - h * 0.3, Math.sin(a) * rr));
    }
  });
  return { body: mergeGeometries(body), bulbs: mergeGeometries(bulbs) };
}

function giftModel(wrap, ribbon) {
  return mergeGeometries([
    part(box(1.1, 0.9, 1.1), wrap, 0, 0.45),
    part(box(1.14, 0.94, 0.22), ribbon, 0, 0.45),
    part(box(0.22, 0.94, 1.14), ribbon, 0, 0.45),
    part(new THREE.TorusGeometry(0.2, 0.07, 6, 10), ribbon, -0.17, 1.03, 0, 0, 0, 0.6),
    part(new THREE.TorusGeometry(0.2, 0.07, 6, 10), ribbon, 0.17, 1.03, 0, 0, 0, -0.6)
  ]);
}

function snowmanModel() {
  return mergeGeometries([
    part(ball(0.75, 2), 0xf5f9ff, 0, 0.65),
    part(ball(0.55, 2), 0xf5f9ff, 0, 1.6),
    part(ball(0.4, 2), 0xf5f9ff, 0, 2.35),
    part(cone(0.09, 0.45, 6), 0xff8c1a, 0, 2.35, 0.55, Math.PI / 2),
    part(ball(0.06, 0), 0x111111, -0.14, 2.48, 0.36),
    part(ball(0.06, 0), 0x111111, 0.14, 2.48, 0.36),
    part(cyl(0.45, 0.45, 0.16), 0xc8102e, 0, 2.0),
    part(cyl(0.45, 0.45, 0.08), 0x151515, 0, 2.66),
    part(cyl(0.28, 0.28, 0.45), 0x151515, 0, 2.9)
  ]);
}

function caneModel() {
  const parts = [];
  for (let i = 0; i < 8; i++) parts.push(part(cyl(0.16, 0.16, 0.34), i % 2 ? 0xffffff : 0xd7152a, 0, 0.17 + i * 0.34));
  for (let i = 0; i < 6; i++) {
    const a = (i + 0.5) * Math.PI / 6;
    parts.push(part(cyl(0.16, 0.16, 0.32), i % 2 ? 0xd7152a : 0xffffff,
      0.45 - Math.cos(a) * 0.45, 2.72 + Math.sin(a) * 0.45, 0, 0, 0, -a));
  }
  return mergeGeometries(parts);
}

function deerParts(out, x, z, redNose) {
  const fur = 0x8b5a2b, dark = 0x4a2e17;
  out.push(part(box(0.7, 0.75, 1.6), fur, x, 1.45, z));
  [[-0.22, 0.55], [0.22, 0.55], [-0.22, -0.55], [0.22, -0.55]].forEach(([lx, lz]) =>
    out.push(part(box(0.16, 1.1, 0.16), dark, x + lx, 0.55, z + lz)));
  out.push(part(box(0.32, 0.9, 0.34), fur, x, 2.05, z + 0.8, 0.45));
  out.push(part(box(0.44, 0.44, 0.7), fur, x, 2.55, z + 1.15));
  out.push(part(ball(redNose ? 0.16 : 0.11, 1), redNose ? 0xff1f1f : 0x1c1008, x, 2.5, z + 1.55));
  [-1, 1].forEach((s) => {
    out.push(part(cyl(0.05, 0.06, 0.8, 5), 0xd9b98c, x + s * 0.26, 3.1, z + 1.0, 0, 0, -s * 0.5));
    out.push(part(cyl(0.04, 0.04, 0.45, 5), 0xd9b98c, x + s * 0.46, 3.2, z + 1.05, 0.7, 0, -s * 1.1));
  });
}

function sleighModel() {
  const p = [];
  deerParts(p, -0.8, 3.0, false); deerParts(p, 0.8, 3.0, false); deerParts(p, 0, 5.4, true);
  p.push(part(box(1.8, 0.9, 2.4), 0xc8102e, 0, 1.0, -0.8));
  p.push(part(box(1.8, 1.0, 0.3), 0xc8102e, 0, 1.75, -1.9));
  [-0.85, 0.85].forEach((s) => {
    p.push(part(box(0.14, 0.12, 3.4), 0xffd60a, s, 0.2, -0.6));
    p.push(part(box(0.1, 0.4, 0.1), 0xffd60a, s, 0.4, -1.4));
    p.push(part(box(0.1, 0.4, 0.1), 0xffd60a, s, 0.4, 0.1));
  });
  p.push(part(ball(0.55, 1), 0xd7152a, 0, 1.85, -0.9));         // Santa
  p.push(part(ball(0.32, 1), 0xf1c27d, 0, 2.55, -0.85));
  p.push(part(ball(0.26, 1), 0xffffff, 0, 2.35, -0.65));
  p.push(part(cone(0.34, 0.65, 8), 0xd7152a, 0, 3.05, -0.9));
  p.push(part(ball(0.11, 0), 0xffffff, 0, 3.4, -0.9));
  p.push(part(ball(0.75, 1), 0x2f7d32, 0, 1.8, -1.6));           // sack
  return mergeGeometries(p);
}

/** A garland of bulbs hung between two striped posts, high above the road. */
function archModel(halfW) {
  const posts = [], bulbs = [];
  [-halfW, halfW].forEach((x) => posts.push(part(cyl(0.18, 0.18, 7.2), 0x1f7a3d, x, 3.6)));
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    bulbs.push(part(ball(0.22, 0), LIGHTS[i % LIGHTS.length], -halfW + t * halfW * 2, 7.2 - Math.sin(t * Math.PI) * 1.1));
  }
  return { posts: mergeGeometries(posts), bulbs: mergeGeometries(bulbs) };
}

// ---- placement ----
function place(group, geo, mat, x, z, ry = 0, s = 1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, 0, z);
  m.rotation.y = ry;
  m.scale.setScalar(s);
  m.castShadow = mat === solid;
  group.add(m);
  return m;
}

function instances(group, geo, spots) {
  const mesh = new THREE.InstancedMesh(geo, solid, spots.length);
  const o = new THREE.Object3D();
  spots.forEach(([x, z, ry = 0, s = 1], i) => {
    o.position.set(x, 0, z); o.rotation.set(0, ry, 0); o.scale.setScalar(s); o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  });
  mesh.castShadow = true;
  mesh.computeBoundingSphere();
  group.add(mesh);
}

let flyer = null;

function decorateForChristmas(group, envId) {
  flyer = null;
  if (!CHRISTMAS || HARMATTAN) return;
  if (envId === 'bridge') {                                   // just the string lights on the bridge
    const lights = archModel(12.6);
    for (let z = -330; z <= 330; z += 110) { place(group, lights.posts, solid, 0, z); place(group, lights.bulbs, glow, 0, z); }
    return;
  }
  if (envId !== 'circuit' && envId !== 'neonCity') return;
  const city = envId === 'neonCity';

  // Spots are all beside the road, never on it.
  const trees = city ? [[24, 28], [-24, 100], [24, 136]] : [[-17, 4], [34, 96], [-19, 74], [71, 40]];
  const sleighs = city ? [[-21, 24, 0]] : [[-16.5, 54, 0]];
  const archZ = city ? [24, 84, 134] : [-24, 42, 68, 160];
  const archHalf = city ? 13.9 : 12.3;
  const caneX = city ? 14.6 : 12.9;
  const giftX = city ? 19.5 : 15.5;

  const tree = treeModel();
  trees.forEach(([x, z]) => {
    place(group, tree.body, solid, x, z);
    place(group, tree.bulbs, glow, x, z);
    registerStaticCylinder(x, z, 1.2, 6);
    [[3.6, 0.5], [-2.8, 2.8], [1, -3.8]].forEach(([dx, dz], i) =>
      place(group, giftModel(LIGHTS[i], 0xffffff), solid, x + dx, z + dz, i, 1.2));
  });

  const sleigh = sleighModel();
  sleighs.forEach(([x, z, ry]) => {
    place(group, sleigh, solid, x, z, ry);
    [-1.5, 1.5, 4.5].forEach((dz) => registerStaticCylinder(x, z + dz, 1.1, 2.5));
  });

  const arch = archModel(archHalf);
  archZ.forEach((z) => {
    place(group, arch.posts, solid, 0, z);
    place(group, arch.bulbs, glow, 0, z);
    [-archHalf, archHalf].forEach((x) => registerStaticCylinder(x, z, 0.3, 7));
  });

  const canes = [], red = [], green = [], snowmen = [];
  const roads = city ? [0] : [0, 90];
  roads.forEach((rx) => {
    for (let z = -110; z <= 170; z += 14) {
      if (city && (Math.abs(z - 60) < 13 || Math.abs(z - 160) < 13)) continue;
      canes.push([rx - caneX, z, 0, 1], [rx + caneX, z, Math.PI, 1]);
    }
    let i = 0;
    for (let z = -96; z <= 150; z += 23, i++) {
      if (city && (Math.abs(z - 60) < 14 || Math.abs(z - 160) < 14)) continue;
      const side = i % 2 ? 1 : -1;
      const x = rx + side * giftX;
      // leave the grandstands and pit tower clear
      if (!city && rx === 0 && ((side > 0 && z > -12 && z < 58) || (side < 0 && ((z > 14 && z < 42) || (z > 98 && z < 154))))) continue;
      red.push([x, z, 0.4, 1.3]);
      green.push([x + side * 0.4, z + 1.7, 1.1, 0.9]);
      snowmen.push([x, z - 4, -side * Math.PI / 2, 1.1]);
      registerStaticCylinder(x, z - 4, 0.7, 3);
    }
  });
  instances(group, caneModel(), canes);
  instances(group, giftModel(0xd7152a, 0xffd60a), red);
  instances(group, giftModel(0x1f8a4c, 0xffffff), green);
  instances(group, snowmanModel(), snowmen);

  flyer = place(group, sleigh, solid, 0, 0, 0, 1.6);              // Santa flying overhead
}

// ---- falling snow that follows the camera ----
const SPAN = 70, HEIGHT = 30;
let snow = null, clock = 0;

function makeSnow() {
  const count = window.matchMedia('(pointer: coarse)').matches ? 900 : 2200;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) pos.set([Math.random() * SPAN, Math.random() * HEIGHT, Math.random() * SPAN], i * 3);
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  snow = new THREE.Points(geo, new THREE.PointsMaterial({
    size: HARMATTAN ? 0.13 : 0.3, color: HARMATTAN ? 0xc9a066 : 0xffffff, opacity: HARMATTAN ? 0.7 : 1, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false
  }));
  snow.frustumCulled = false;
  scene.add(snow);
}

const wrap = (v, centre) => centre + ((((v - centre + SPAN / 2) % SPAN) + SPAN) % SPAN) - SPAN / 2;

function updateChristmas(dt) {
  if (!CHRISTMAS) return;
  if (!snow) makeSnow();
  clock += dt;
  const p = snow.geometry.attributes.position;
  const a = p.array;
  for (let i = 0; i < a.length; i += 3) {
    a[i] = wrap(a[i] + Math.sin(clock + i) * 0.4 * dt, camera.position.x);
    a[i + 1] -= (HARMATTAN ? 0.25 : 2.2 + (i % 7) * 0.2) * dt;
    if (HARMATTAN) a[i] += 1.6 * dt;   // dust drifts sideways
    if (a[i + 1] < 0) a[i + 1] += HEIGHT;
    a[i + 2] = wrap(a[i + 2], camera.position.z);
  }
  p.needsUpdate = true;
  if (flyer) {
    const t = clock * 0.12;
    flyer.position.set(Math.cos(t) * 55, 24 + Math.sin(clock) * 1.5, 60 + Math.sin(t) * 75);
    flyer.rotation.y = Math.atan2(-Math.sin(t) * 55, Math.cos(t) * 75);
  }
}

export { decorateForChristmas, updateChristmas };
