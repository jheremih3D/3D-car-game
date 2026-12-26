// Danfo Hustle (passengers, fares, the owner's "delivery") plus Lagos road life:
// go-slow, potholes, hawkers and LASTMA.
import * as THREE from '../vendor/three/three.module.js';
import { mergeGeometries } from '../vendor/three/addons/utils/BufferGeometryUtils.js';
import { carState, cameraState, collisionState, arcadeState, envState, showToast } from './core.js?v=14';
import { addPoliceHeat, saveArcadeProgress, syncGarageAndRecordsUI } from './arcade.js?v=14';
import { loadCatalogModel } from './carlib.js?v=14';
import { part, box, cyl, solid, sign, instanced } from './lagos.js?v=14';

const SHIFT_SECONDS = 240;
const RIDE = {
  danfo: { seats: 8, delivery: 3000, fare: 1 },
  keke: { seats: 3, delivery: 1500, fare: 0.65 }
};
const MAPS = {
  neonCity: {
    stops: [['Oshodi', -14.5, 12], ['CMS', 14.5, 112], ['Obalende', -14.5, -44], ['Yaba', 94.5, 20], ['Ikeja', -94.5, 105], ['Ojota', 42, 74.5]],
    potholes: [[-4, -80], [5, -36], [-6, 6], [3, 68], [6, 135], [-2, 178], [84, 40], [-76, 80], [40, 57], [-50, 163]],
    jam: { z: [20, 34], x: [[-8.8, -4.4, 0, 4.4, 8.8], [-7.7, -3.3, 1.1, 5.5, 9.7]] },
    officers: [[13, -22], [13, 100]]
  },
  bridge: {
    stops: [['Oworonshoki', 9.5, -360], ['Makoko', -9.5, -190], ['Iyana', 9.5, -30], ['Ebute Metta', -9.5, 190], ['Adeniji', -9.5, 365]],
    potholes: [[4, -300], [-5, -240], [7, -130], [-3, -70], [5, 50], [-6, 140], [3, 240], [-4, 310]],
    jam: { z: [92, 106], x: [[3.3, 7.8], [2.4, 6.9]] },          // the right-hand side only
    officers: [[11.5, -120]]
  }
};

const s = {
  map: null, group: null, waiting: [], markers: [], jamMeshes: [], jamBoxes: [], jamOn: true, jamClock: 0, jamToken: 0,
  hawkers: null, holes: [], shift: null, lastSpeed: 0, crashCool: 0, boardCool: 0, lastma: null, lastmaCool: 0, clock: 0
};
const car = () => carState.group.position;
const dist = (x, z) => Math.hypot(car().x - x, car().z - z);
const naira = (n) => '\u20A6' + Math.round(n).toLocaleString();

// ---------------- building the road life for a map ----------------
function person(shirt, extra) {
  const p = [part(cyl(0.22, 0.3, 0.8, 6), 0x27313f, 0, 0.4), part(cyl(0.3, 0.24, 0.7, 6), shirt, 0, 1.15),
    part(new THREE.IcosahedronGeometry(0.24, 1), 0x5a3620, 0, 1.72)];
  if (extra === 'tray') p.push(part(box(0.9, 0.1, 0.6), 0x2457a6, 0, 2.02), part(box(0.6, 0.18, 0.35), 0xffa31a, 0, 2.16));
  if (extra === 'cap') p.push(part(cyl(0.27, 0.27, 0.14, 8), 0xffd60a, 0, 1.95));
  return mergeGeometries(p);
}

async function buildJam(group, jam) {
  const token = ++s.jamToken;
  const models = await Promise.all([loadCatalogModel('danfo'), loadCatalogModel('keke')]);
  if (token !== s.jamToken) return;                     // the map changed while loading
  models.forEach((gltf, kind) => {
    const spots = [];
    jam.z.forEach((z, row) => jam.x[row].forEach((x, col) => { if ((col + row) % 2 === kind) spots.push([x, z]); }));
    const length = kind === 0 ? 4.6 : 2.7;
    const bounds = new THREE.Box3().setFromObject(gltf.scene);
    const k = length / (bounds.max.z - bounds.min.z);
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld).scale(k, k, k);
      const mesh = instanced(group, g, spots, o.material);
      mesh.visible = s.jamOn;
      s.jamMeshes.push(mesh);
    });
    spots.forEach(([x, z]) => s.jamBoxes.push({ minX: x - 1.15, maxX: x + 1.15, minZ: z - length / 2, maxZ: z + length / 2, height: 2.2 }));
  });
  if (s.jamOn) collisionState.staticBoxes.push(...s.jamBoxes);
}

function setJam(on) {
  s.jamOn = on;
  s.jamMeshes.forEach((m) => { m.visible = on; });
  if (on) collisionState.staticBoxes.push(...s.jamBoxes);
  else s.jamBoxes.forEach((b) => { const i = collisionState.staticBoxes.indexOf(b); if (i >= 0) collisionState.staticBoxes.splice(i, 1); });
}

function buildRoadLife(group, envId) {
  if (s.shift) endShift(true);
  Object.assign(s, { map: MAPS[envId] || null, group, markers: [], jamMeshes: [], jamBoxes: [], jamOn: true, jamClock: 0, hawkers: null, holes: [], lastma: null });
  s.jamToken++;
  if (!s.map) return;

  s.holes = s.map.potholes.map(([x, z]) => ({ x, z, cool: 0 }));
  const rim = new THREE.CircleGeometry(1.7, 9).rotateX(-Math.PI / 2).translate(0, 0.035, 0);
  const pit = new THREE.CircleGeometry(1.15, 7).rotateX(-Math.PI / 2).translate(0.1, 0.045, 0);
  instanced(group, mergeGeometries([part(rim, 0x6b5844), part(pit, 0x070707)]), s.map.potholes.map(([x, z], i) => [x, z, i]));

  s.map.stops.forEach(([name, x, z]) => {
    const side = Math.sign(x);
    const board = sign([name.toUpperCase(), 'BUS STOP'], '#ffffff', '#0b3d91', 3, 1.6);
    board.position.set(x + side * 1.4, 3, z); board.rotation.y = Math.PI;
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 9, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }));
    beacon.position.set(x - side * 3, 4.5, z);
    beacon.visible = false;
    const queue = instanced(group, person([0xd7152a, 0x1d6fd6, 0x2f9e44][s.markers.length % 3]), [[x, z - 1.6], [x + side * 0.7, z], [x, z + 1.6]]);
    group.add(board, beacon);
    s.markers.push({ name, x: x - side * 3, z, beacon, queue });
  });

  const jamMid = (s.map.jam.z[0] + s.map.jam.z[1]) / 2;
  s.hawkers = instanced(group, person(0xff7a00, 'tray'), [0, 1, 2, 3].map(() => [0, jamMid]));
  s.hawkers.frustumCulled = false;
  s.hawkers.userData.z = jamMid;
  instanced(group, person(0xf4d000, 'cap'), s.map.officers);
  s.map.officers.forEach(([x, z]) => {
    const board = sign(['LASTMA'], '#7a0c0c', '#ffffff', 2.4, 0.8);
    board.position.set(x, 2.7, z); board.rotation.y = Math.PI;
    group.add(board);
  });
  buildJam(group, s.map.jam).catch((e) => console.warn('Go-slow not built', e));
}

// ---------------- the shift ----------------
function passengerFor(from) {
  const others = s.markers.filter((m) => m !== from);
  const to = others[Math.floor(Math.random() * others.length)];
  const d = Math.hypot(to.x - from.x, to.z - from.z);
  const fare = Math.round((120 + d * 2) * RIDE[s.shift.kind].fare / 50) * 50;
  return { to, fare, patience: 30 + d / 7 };
}

function startShift() {
  const kind = carState.catalogId;
  if (!s.map) return showToast('Danfo Hustle runs in Lagos City and on the Third Mainland Bridge. Tap the map button.');
  if (!RIDE[kind]) return showToast('Pick the Danfo or Keke Napep in the garage (Tune & Shop) first');
  s.shift = { kind, time: SHIFT_SECONDS, earned: 0, comfort: 100, aboard: [], trips: 0 };
  s.waiting = s.markers.map((m) => ({ stop: m, people: 0, next: Math.random() * 6 }));
  s.waiting.forEach((w, i) => { if (i % 2 === 0) w.people = 3; });
  showToast(`Shift don start! Oga wants ${naira(RIDE[kind].delivery)} delivery. Stop at a green light to load.`);
}

function endShift(cancelled = false) {
  const sh = s.shift;
  s.shift = null;
  s.markers.forEach((m) => { m.beacon.visible = false; });
  if (!sh) return;
  if (cancelled) return showToast('Shift cancelled');
  const profit = sh.earned - RIDE[sh.kind].delivery;
  if (profit >= 0) {
    const reward = 50 + Math.round(profit / 10);
    arcadeState.cash += reward;
    showToast(`Delivery paid! ${sh.trips} passengers, ${naira(profit)} is yours: +$${reward}`);
  } else {
    showToast(`Oga is vexed! You're ${naira(-profit)} short of delivery.`);
  }
  saveArcadeProgress();
  syncGarageAndRecordsUI();
}

function upset(amount, words) {
  if (!s.shift || !s.shift.aboard.length) return;
  s.shift.comfort = Math.max(0, s.shift.comfort - amount);
  showToast(words);
}

function updateShift(dt, speed) {
  const sh = s.shift;
  sh.time -= dt;
  sh.comfort = Math.min(100, sh.comfort + dt * 1.5);
  if (sh.time <= 0) return endShift();
  if (carState.catalogId !== sh.kind) return endShift(true);
  sh.aboard.forEach((p) => { p.patience -= dt; });
  s.boardCool -= dt;
  s.waiting.forEach((w) => {
    w.next -= dt;
    if (w.next <= 0) { w.people = Math.min(3, w.people + 1); w.next = 9 + Math.random() * 10; }
    const here = dist(w.stop.x, w.stop.z) < 9 && speed < 4;
    if (!here || s.boardCool > 0) return;
    const i = sh.aboard.findIndex((p) => p.to === w.stop);
    if (i >= 0) {                                        // drop someone off
      const p = sh.aboard.splice(i, 1)[0];
      const late = p.patience <= 0;
      const tip = late ? 0 : Math.round(p.fare * 0.3 * sh.comfort / 100 / 10) * 10;
      sh.earned += (late ? p.fare / 2 : p.fare) + tip;
      sh.trips++;
      s.boardCool = 0.45;
      showToast(late ? `"You too slow!" Half fare: ${naira(p.fare / 2)}` : `${w.stop.name}: ${naira(p.fare)} + ${naira(tip)} tip`);
    } else if (w.people > 0 && sh.aboard.length < RIDE[sh.kind].seats) {   // load
      const p = passengerFor(w.stop);
      sh.aboard.push(p);
      w.people--;
      s.boardCool = 0.45;
      showToast(`"${p.to.name}! I dey go ${p.to.name}!"`);
    }
  });
  if (!s.shift) return;
  s.waiting.forEach((w) => {
    const drop = sh.aboard.some((p) => p.to === w.stop);
    w.stop.queue.visible = w.people > 0;
    w.stop.beacon.visible = drop || (w.people > 0 && sh.aboard.length < RIDE[sh.kind].seats);
    w.stop.beacon.material.color.setHex(drop ? 0xfacc15 : 0x22c55e);
  });
}

// ---------------- road life, every frame ----------------
function updateRoadLife(dt, speed) {
  s.jamClock += dt;
  const far = Math.abs(car().z - s.hawkers.userData.z) > 16 || Math.abs(car().x) > 16;
  if (s.jamOn && s.jamClock > 35) { setJam(false); s.jamClock = 0; showToast('Go-slow don clear!'); }
  else if (!s.jamOn && s.jamClock > 18 && far) { setJam(true); s.jamClock = 0; }

  s.holes.forEach((h) => {
    h.cool -= dt;
    if (h.cool > 0 || speed < 6 || carState.y > 0.3 || dist(h.x, h.z) > 1.8) return;
    h.cool = 2.5;
    carState.speed *= 0.7;
    cameraState.shakeIntensity = Math.max(cameraState.shakeIntensity, 0.45);
    upset(12, '"Driver! Pothole! Take am easy!"');
  });

  // hawkers stroll between the stuck vehicles and always step out of your way
  const o = new THREE.Object3D();
  for (let i = 0; i < 4; i++) {
    const x = (s.map === MAPS.bridge ? 6 : 0) + Math.sin(s.clock * 0.35 + i * 1.7) * (s.map === MAPS.bridge ? 5 : 9);
    let z = s.hawkers.userData.z + (i % 2 ? 2.5 : -2.5);
    const near = dist(x, z);
    if (near < 6) z += Math.sign(z - car().z || 1) * (6 - near);
    o.position.set(x, 0, z); o.updateMatrix();
    s.hawkers.setMatrixAt(i, o.matrix);
  }
  s.hawkers.instanceMatrix.needsUpdate = true;
  s.hawkers.visible = s.jamOn;

  s.lastmaCool -= dt;
  if (!s.lastma && s.lastmaCool <= 0 && arcadeState.heatLevel === 0 && speed > 26) {
    const officer = s.map.officers.find(([x, z]) => dist(x, z) < 16);
    if (officer) { s.lastma = { time: 6 }; showToast('LASTMA: "Stop there!" Brake to a stop, or run...'); }
  }
  if (s.lastma) {
    s.lastma.time -= dt;
    if (speed < 3) {
      if (s.shift) s.shift.earned -= 300;
      else { arcadeState.cash = Math.max(0, arcadeState.cash - 30); saveArcadeProgress(); syncGarageAndRecordsUI(); }
      showToast(s.shift ? `LASTMA fine: ${naira(300)}` : 'LASTMA fine: $30');
      s.lastma = null; s.lastmaCool = 25;
    } else if (s.lastma.time <= 0) {
      s.lastma = null; s.lastmaCool = 45;
      addPoliceHeat(140);
    }
  }
}

// ---------------- HUD + main hooks ----------------
let ui = null, hudClock = 0;

function updateHud() {
  const sh = s.shift;
  ui.root.hidden = !s.map;
  ui.button.textContent = sh ? 'End' : 'Start Shift';
  ui.info.hidden = !sh;
  if (!sh) return;
  let target = null, best = Infinity;
  const dropping = sh.aboard.length >= RIDE[sh.kind].seats || s.waiting.every((w) => !w.people);
  const list = sh.aboard.length && (dropping || sh.aboard.length >= 2) ? sh.aboard.map((p) => p.to) : s.waiting.filter((w) => w.people).map((w) => w.stop);
  list.forEach((m) => { const d = dist(m.x, m.z); if (d < best) { best = d; target = m; } });
  const t = Math.max(0, Math.ceil(sh.time));
  ui.stats.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}  ${naira(sh.earned)} / ${naira(RIDE[sh.kind].delivery)}  \uD83D\uDC64${sh.aboard.length}/${RIDE[sh.kind].seats}`;
  ui.comfort.style.width = Math.round(sh.comfort) + '%';
  if (target) {
    const angle = Math.atan2(target.x - car().x, target.z - car().z) - carState.heading;
    ui.arrow.style.transform = `rotate(${-angle}rad)`;
    ui.goal.textContent = `${target.name} ${Math.round(best)}m`;
  }
}

function initHustle() {
  const root = document.createElement('div');
  root.id = 'hustle';
  root.innerHTML = '<button type="button">Start Shift</button><div class="h-info" hidden><div class="h-stats"></div>' +
    '<div class="h-bar"><i></i></div><div class="h-goal"><b>\u2191</b><span></span></div></div>';
  document.body.appendChild(root);
  const q = (sel) => root.querySelector(sel);
  ui = { root, button: q('button'), info: q('.h-info'), stats: q('.h-stats'), comfort: q('.h-bar i'), arrow: q('.h-goal b'), goal: q('.h-goal span') };
  root.hidden = true;
  ui.button.addEventListener('click', () => { if (s.shift) endShift(true); else startShift(); ui.button.blur(); });
}

function updateHustle(dt) {
  if (!ui) return;
  s.clock += dt;
  const speed = Math.abs(carState.speed);
  s.crashCool -= dt;
  if (s.map && s.hawkers) {
    const drop = s.lastSpeed - speed;
    if (drop > 3.5 && s.crashCool <= 0) { upset(15, '"Ah! Driver, you wan kill us?"'); s.crashCool = 1.5; }
    else if (dt > 0 && drop / dt > 40 && speed > 18 && s.crashCool <= 0) { upset(6, '"Abeg, no jam brake like that!"'); s.crashCool = 2; }
    updateRoadLife(dt, speed);
    if (s.shift) updateShift(dt, speed);
  }
  s.lastSpeed = Math.abs(carState.speed);
  hudClock += dt;
  if (hudClock > 0.1) { hudClock = 0; updateHud(); }
}

export { initHustle, updateHustle, buildRoadLife };
