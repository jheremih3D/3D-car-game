// Prepares the danfo and keke .glb files: their ~100 separate pieces are merged by
// material into a handful of meshes (far cheaper to draw) and named the way carlib expects.
import * as THREE from '../vendor/three/three.module.js';
import { mergeGeometries } from '../vendor/three/addons/utils/BufferGeometryUtils.js';

const trim = new THREE.MeshStandardMaterial({ name: 'Trim', vertexColors: true, roughness: 0.55 });

export function mergeVehicle(scene) {
  scene.updateMatrixWorld(true);
  const groups = new Map();                       // 'body' | 'trim' | 'Wheel_*' -> geometries
  scene.traverse((o) => {
    if (!o.isMesh) return;
    let wheel = null;
    for (let p = o; p; p = p.parent) if (/^Wheel_/.test(p.name) && !/_(Tire|Rim|Hubcap|Yellow_Rim)$/.test(p.name)) wheel = p.name;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    Object.keys(g.attributes).forEach((k) => { if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); });
    const isPaint = !wheel && /_Yellow$/.test(o.material.name || '');
    if (!isPaint) {
      const c = o.material.color;
      const col = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < col.length; i += 3) col.set([c.r, c.g, c.b], i);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    const key = wheel || (isPaint ? 'body' : 'trim');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(g);
  });
  const out = new THREE.Group();
  let w = 0;
  groups.forEach((list, key) => {
    const mesh = new THREE.Mesh(mergeGeometries(list),
      key === 'body' ? new THREE.MeshStandardMaterial({ name: 'Body', color: 0xfacc15, roughness: 0.4 }) : trim);
    if (key.startsWith('Wheel_')) {
      mesh.name = 'Wheel_' + 'ABCDEF'[w++];
      const centre = new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position).getCenter(new THREE.Vector3());
      mesh.geometry.translate(-centre.x, -centre.y, -centre.z);
      mesh.position.copy(centre);
    }
    out.add(mesh);
  });
  return out;
}
