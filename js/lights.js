import * as THREE from 'three';
import { carState, input, lightingState } from './core.js?v=8';
import { createGlowSpriteTexture } from './textures.js?v=8';

// =========================================================================
// CAR LIGHTS: tail / brake / reverse lights and headlights for every car.
// The player's car also gets visible beams, a pool of light on the road and a
// real spotlight, all of which fade in as the time of day gets darker.
// =========================================================================
const DARKNESS_BY_PRESET = [0, 0.5, 1];       // Day, Sunset, Night
const lin = THREE.LinearSRGBColorSpace;
const RED_OFF = new THREE.Color().setRGB(0.22, 0.012, 0.01, lin);
const RED_RUN = new THREE.Color().setRGB(1.3, 0.03, 0.02, lin);
const RED_BRAKE = new THREE.Color().setRGB(4.6, 0.1, 0.06, lin);
const REV_OFF = new THREE.Color().setRGB(0.25, 0.25, 0.25, lin);
const REV_ON = new THREE.Color().setRGB(3.4, 3.4, 3.1, lin);
const HEAD_OFF = new THREE.Color().setRGB(0.5, 0.5, 0.46, lin);
const HEAD_ON = new THREE.Color().setRGB(3.2, 3.0, 2.5, lin);

let lightQuality = 3;          // 3 beams + pool + spotlight, 2 beams + pool, 1 glow only, 0 none
let glowTex = null;
let playerLights = null;
const aiLights = new Set();

const getGlow = () => (glowTex || (glowTex = createGlowSpriteTexture()));
const darkness = () => DARKNESS_BY_PRESET[lightingState.presetIndex] ?? 0;
const ease = (current, target, rate, dt) => current + (target - current) * (1 - Math.exp(-rate * dt));

/** A cone of light along +Z that fades out with distance (alpha lives in the vertex colours). */
function makeBeamGeometry(length = 17, r0 = 0.1, r1 = 3.4, seg = 14) {
  const pos = [], col = [], idx = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    pos.push(Math.cos(a) * r0, Math.sin(a) * r0, 0);
    col.push(1, 0.93, 0.76, 0.9);
  }
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    pos.push(Math.cos(a) * r1, Math.sin(a) * r1 * 0.5, length);
    col.push(1, 0.93, 0.76, 0.0);
  }
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    idx.push(i, seg + i, j, j, seg + i, seg + j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  return g;
}

const additive = (extra = {}) => ({
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, ...extra
});

function glowSprite(hex, scale) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: getGlow(), color: hex, opacity: 0, fog: false, ...additive() }));
  s.scale.setScalar(scale);
  return s;
}

/**
 * Builds all lights for one car (dimensions come from the prepared car instance).
 * Add `.group` to the car's root; call `.update(dt, { braking, reversing })` every frame.
 */
function createCarLights(inst, { player = false } = {}) {
  const L = inst.length, hw = inst.halfWidth, H = inst.height;
  const group = new THREE.Group();
  group.name = 'carLights';

  const tailY = H * 0.42, tailZ = -L / 2 + 0.1, tailX = hw * 0.5;
  const headY = H * 0.3, headZ = L / 2 - 0.06, headX = hw * 0.6;

  // tail / brake bars
  const tailMat = new THREE.MeshBasicMaterial({ color: RED_OFF, toneMapped: false });
  const barGeo = new THREE.BoxGeometry(Math.min(0.3, hw * 0.28), 0.085, 0.05);
  const tailGlows = [];
  [-1, 1].forEach((s) => {
    const bar = new THREE.Mesh(barGeo, tailMat);
    bar.position.set(s * tailX, tailY, tailZ);
    group.add(bar);
    const glow = glowSprite(0xff2a1a, Math.max(0.62, L * 0.15));
    glow.position.set(s * tailX, tailY, tailZ - 0.12);
    group.add(glow);
    tailGlows.push(glow);
  });

  // reverse lamps
  const revMat = new THREE.MeshBasicMaterial({ color: REV_OFF, toneMapped: false });
  const revGeo = new THREE.BoxGeometry(0.15, 0.07, 0.05);
  [-1, 1].forEach((s) => {
    const lamp = new THREE.Mesh(revGeo, revMat);
    lamp.position.set(s * hw * 0.26, tailY - 0.07, tailZ);
    group.add(lamp);
  });

  // headlight lamps + glow
  const headMat = new THREE.MeshBasicMaterial({ color: HEAD_OFF, toneMapped: false });
  const headGeo = new THREE.BoxGeometry(0.22, 0.09, 0.05);
  const headGlows = [];
  [-1, 1].forEach((s) => {
    const lamp = new THREE.Mesh(headGeo, headMat);
    lamp.position.set(s * headX, headY, headZ);
    group.add(lamp);
    const glow = glowSprite(0xffe9c0, Math.max(1.0, L * 0.26));
    glow.position.set(s * headX, headY, headZ + 0.14);
    group.add(glow);
    headGlows.push(glow);
  });

  let beams = null, beamGeo = null, pool = null, spot = null;
  if (player) {
    const beamMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, opacity: 0, fog: true, ...additive() });
    beamGeo = makeBeamGeometry();
    beams = new THREE.Group();
    [-1, 1].forEach((s) => {
      const b = new THREE.Mesh(beamGeo, beamMat);
      b.position.set(s * headX, headY, headZ + 0.05);
      b.rotation.x = 0.045;                         // aim slightly down at the road
      beams.add(b);
    });
    beams.userData.mat = beamMat;
    group.add(beams);

    const poolMat = new THREE.MeshBasicMaterial({ map: getGlow(), color: 0xffe2a8, opacity: 0, fog: false, ...additive() });
    pool = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 13), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.05, L / 2 + 7.2);
    pool.renderOrder = 2;
    group.add(pool);

    spot = new THREE.SpotLight(0xffeccb, 0, 62, 0.52, 0.6, 1.5);
    spot.position.set(0, headY + 0.1, headZ - 0.2);
    spot.target.position.set(0, 0.2, L / 2 + 24);
    group.add(spot, spot.target);
  }

  const lights = {
    group, player, spot, beams, pool,
    dark: darkness(), brake: 0, rev: 0,
    update(dt, { braking = false, reversing = false } = {}) {
      this.dark = ease(this.dark, darkness(), 3.5, dt);
      this.brake = ease(this.brake, braking ? 1 : 0, braking ? 30 : 9, dt);
      this.rev = ease(this.rev, reversing ? 1 : 0, 20, dt);
      const d = this.dark;
      const q = lightQuality;
      group.visible = q > 0;
      if (q === 0) return;

      // tail lights: dim by day, glowing at night, flaring when braking
      const run = 0.18 + 0.82 * d;
      tailMat.color.copy(RED_OFF).lerp(RED_RUN, run);
      tailMat.color.lerp(RED_BRAKE, this.brake);
      const glowOp = Math.min(0.9, d * 0.3 + this.brake * 0.75);
      tailGlows.forEach((g) => { g.material.opacity = glowOp; });

      revMat.color.copy(REV_OFF).lerp(REV_ON, this.rev);

      // headlights
      headMat.color.copy(HEAD_OFF).lerp(HEAD_ON, Math.min(1, d * 1.2));
      const headOp = d * 0.7 + 0.04;
      headGlows.forEach((g) => { g.material.opacity = headOp; });

      // lamp lenses of the model itself light up too
      if (inst.opticsMats) inst.opticsMats.forEach((m) => { m.emissiveIntensity = d * 1.0 + this.brake * 0.4; });

      if (player) {
        const showBeams = q >= 2;
        beams.visible = showBeams;
        pool.visible = showBeams;
        if (showBeams) {
          const k = Math.pow(d, 1.15);
          beams.userData.mat.opacity = k * 0.5;
          pool.material.opacity = k * 0.6;
        }
        spot.intensity = q >= 3 ? d * 110 : 0;
      }
    },
    dispose() {
      group.parent?.remove(group);
      const geos = new Set();
      const mats = new Set();
      group.traverse((o) => {
        if (o.geometry) geos.add(o.geometry);
        if (o.material) {
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m) mats.add(m); });
        }
      });
      geos.forEach((g) => g.dispose?.());
      mats.forEach((m) => m.dispose?.());
    }
  };
  return lights;
}

/** Replaces the player's lights (called whenever a new car is chosen). */
function attachPlayerLights(inst) {
  if (playerLights) playerLights.dispose();
  playerLights = createCarLights(inst, { player: true });
  inst.root.add(playerLights.group);
  playerLights.update(0, {});
}

/** Per-frame: brake when pressing S while rolling forward (or handbrake); reverse lamps when going backwards. */
function updateCarLights(dt) {
  if (!playerLights) return;
  const speed = carState.speed;
  const braking = (input.backward && speed > 0.4) || (input.handbrake && Math.abs(speed) > 0.8);
  const reversing = speed < -0.5;
  playerLights.update(dt, { braking, reversing });
}

/** 3 = beams + spotlight, 2 = beams, 1 = glows only, 0 = off. Set by the quality system. */
function setCarLightQuality(q) {
  lightQuality = q;
  if (playerLights) playerLights.update(0, {});
}

export { createCarLights, attachPlayerLights, updateCarLights, setCarLightQuality };
