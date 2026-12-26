// Lagos scenery, including the Third Mainland Bridge map.
import * as THREE from '../vendor/three/three.module.js';
import { mergeGeometries } from '../vendor/three/addons/utils/BufferGeometryUtils.js';
import { registerStaticCylinder, registerStaticBox } from './collisions.js?v=14';
import { spawnEnvironmentTraffic } from './ai.js?v=14';

export const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, flatShading: true });

export function part(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
  const c = new THREE.Color(color);
  const col = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < col.length; i += 3) col.set([c.r, c.g, c.b], i);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (a, b, h, s = 8) => new THREE.CylinderGeometry(a, b, h, s);
const merged = (list) => new THREE.Mesh(mergeGeometries(list), solid);
const DARK = 0x333a44, WHITE = 0xf4f4f4;

export function instanced(group, geo, spots, material = solid) {
  const mesh = new THREE.InstancedMesh(geo, material, spots.length);
  const o = new THREE.Object3D();
  spots.forEach(([x, z, ry = 0, y = 0], i) => { o.position.set(x, y, z); o.rotation.y = ry; o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
  mesh.computeBoundingSphere();
  group.add(mesh);
  return mesh;
}

export function sign(lines, bg, fg, w, h) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = Math.round(256 * h / w);
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((t, i) => {
    g.font = `900 ${Math.min(c.height / (lines.length + 0.6), 46)}px sans-serif`;
    g.fillText(t, 128, c.height * (i + 0.5) / lines.length, 240);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
}

function billboard(group, x, z, lines, bg, fg) {
  const s = sign(lines, bg, fg, 9, 4);
  s.position.set(x, 7, z);
  s.rotation.y = Math.PI + (x > 0 ? 0.35 : -0.35);
  group.add(s, merged([part(box(0.3, 5, 0.3), DARK, x, 2.5, z + 0.2)]));
  registerStaticCylinder(x, z, 0.4, 6);
}

function stallModel(colour) {
  const p = [part(box(2.2, 0.9, 1.2), 0x8a5a33, 0, 0.45), part(cyl(0.07, 0.07, 2.4), DARK, 0, 1.6),
    part(new THREE.ConeGeometry(1.9, 0.7, 8), colour, 0, 3.0)];
  [0xff8c1a, 0xd7152a, 0x2f9e44, 0xffd60a, 0xd7152a, 0x2f9e44].forEach((c, i) =>
    p.push(part(new THREE.IcosahedronGeometry(0.18, 0), c, -0.85 + i * 0.34, 1.05, (i % 2) * 0.35 - 0.15)));
  return mergeGeometries(p);
}

function palmModel() {
  const p = [part(cyl(0.18, 0.3, 6), 0x7b5a36, 0, 3)];
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2;
    p.push(part(box(0.55, 0.08, 2.8), 0x1f8a3d, Math.sin(a) * 1.25, 5.85, Math.cos(a) * 1.25, 0.35, a, 0));
  }
  return mergeGeometries(p);
}

function theatre(group, x, z) {
  const p = [part(cyl(24, 26, 4, 28), 0xd9d3c4, 0, 2), part(cyl(27, 23, 7, 28), 0xece7da, 0, 7.5),
    part(cyl(20, 29, 3, 28), 0x8fa39a, 0, 12.5), part(cyl(8, 19, 4, 28), 0x7d9389, 0, 16)];
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * Math.PI * 2;
    p.push(part(box(1.2, 11, 2.5), 0xb9b09c, Math.sin(a) * 26, 5.5, Math.cos(a) * 26, 0, a, 0));
  }
  const m = merged(p);
  m.position.set(x, 0, z);
  const s = sign(['NATIONAL THEATRE'], '#0f5132', '#ffffff', 22, 3);
  s.position.set(x, 6, z - 28.5); s.rotation.y = Math.PI;
  group.add(m, s);
}

function cablePylon(group, z) {
  const p = [], rod = (a, b, r, colour) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const g = cyl(r, r, d.length(), 5);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    const m = a.clone().add(b).multiplyScalar(0.5);
    p.push(part(g, colour, m.x, m.y, m.z));
  };
  const v = (x, y, zz) => new THREE.Vector3(x, y, zz);
  [-1, 1].forEach((s) => {
    rod(v(s * 14, 0, z), v(0, 30, z), 0.55, 0xe8ebef);
    for (let i = 1; i <= 6; i++) [-1, 1].forEach((f) => rod(v(0, 30 - i * 1.6, z), v(s * 13.4, 0.2, z + f * i * 5), 0.05, WHITE));
    registerStaticCylinder(s * 14, z, 0.8, 8);
  });
  group.add(merged(p));
}

export function decorateForLagos(group, envId) {
  if (envId === 'circuit') {
    billboard(group, -23, 76, ['EKO O NI BAJE'], '#facc15', '#111111');
    billboard(group, 23, 128, ['WELCOME TO', 'LAGOS'], '#0f5132', '#ffffff');
    return;
  }
  if (envId !== 'neonCity') return;

  theatre(group, 0, 262);
  cablePylon(group, -62);
  billboard(group, 22, 44, ['EKO O NI BAJE'], '#facc15', '#111111');
  billboard(group, -22, 76, ['THIS IS LAGOS'], '#0f5132', '#ffffff');
  billboard(group, 22, -40, ['OWAMBE', 'THIS SATURDAY'], '#7e22ce', '#ffffff');

  const stalls = [[-23, -18], [23, -2], [-23, 42], [23, 82], [-23, 118], [23, 122], [-23, -70]];
  stalls.forEach(([x, z], i) => {
    const m = new THREE.Mesh(stallModel([0xffd60a, 0xd7152a, 0x1d6fd6, 0x2f9e44][i % 4]), solid);
    m.position.set(x, 0, z); m.rotation.y = x > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.add(m);
    registerStaticCylinder(x, z, 1.3, 2);
  });

  const spots = [];
  for (let z = -100; z <= 190; z += 29) if (Math.abs(z - 60) > 16 && Math.abs(z - 160) > 16) spots.push([-26, z], [26, z + 9]);
  instanced(group, palmModel(), spots);
}

/** Third Mainland Bridge: a long, wide deck over the lagoon. */
export function buildBridge(group) {
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400),
    new THREE.MeshStandardMaterial({ color: 0x2b5d78, roughness: 0.35, metalness: 0.2 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = -8;
  const deck = new THREE.Mesh(box(27, 1.2, 840), new THREE.MeshStandardMaterial({ color: 0x252b36, roughness: 0.85 }));
  deck.position.y = -0.62;
  deck.receiveShadow = true;
  group.add(water, deck);

  const lines = [];
  for (let z = -396; z <= 396; z += 10) lines.push(part(box(0.3, 0.02, 4), 0xfacc15, 0, 0.01, z));
  [-1, 1].forEach((s) => {
    lines.push(part(box(0.7, 1.1, 820), 0xc9ced6, s * 12.9, 0.55, 0));
    registerStaticBox(s * 13.1, 0, 1, 820, 1.2);
  });
  [-408, 408].forEach((z) => { lines.push(part(box(27, 1.4, 1), 0xd7152a, 0, 0.7, z)); registerStaticBox(0, z, 27, 1, 1.4); });
  group.add(merged(lines));

  const piers = [], lamps = [], canoes = [];
  for (let z = -390; z <= 390; z += 30) piers.push([0, z]);
  for (let z = -380; z <= 380; z += 55) lamps.push([-13.4, z], [13.4, z]);
  for (let i = 0; i < 26; i++) canoes.push([(i % 2 ? 1 : -1) * (28 + (i * 17) % 60), -370 + i * 29, i * 1.7, -7.7]);
  instanced(group, mergeGeometries([part(box(20, 7, 3), 0x8d95a1, 0, -4.7)]), piers);
  instanced(group, mergeGeometries([part(cyl(0.14, 0.18, 7), DARK, 0, 3.5), part(box(0.8, 0.25, 0.4), 0xfff1a8, 0, 7)]), lamps);
  instanced(group, mergeGeometries([part(box(1.4, 0.5, 5), 0x6b4a2f), part(box(0.5, 1.1, 0.4), 0xd7152a, 0, 0.8, 0.6),
    part(new THREE.IcosahedronGeometry(0.28, 1), 0x5a3620, 0, 1.6, 0.6)]), canoes);

  const towers = [];
  for (let i = 0; i < 22; i++) {
    const h = 25 + (i * 13) % 45;
    towers.push(part(box(14, h, 14), [0x53647f, 0x6e7f99, 0x46556d][i % 3], -150 + (i % 11) * 30, h / 2 - 8, i < 11 ? 450 : -470));
  }
  group.add(merged(towers));
  billboard(group, -18, 70, ['THIRD MAINLAND', 'BRIDGE'], '#0f5132', '#ffffff');

  spawnEnvironmentTraffic('bridge', group);
}
