import * as THREE from '../vendor/three/three.module.js';
import { renderer, scene, camera, sunLight, showToast } from './core.js?v=12';
import { setBloomMode } from './postfx.js?v=12';
import { setSceneryQuality } from './scenery.js?v=12';
import { setSkyQuality } from './sky.js?v=12';
import { isInputBlocked } from './menu.js?v=12';
import { setCarLightQuality } from './lights.js?v=12';

// =========================================================================
// GRAPHICS QUALITY: High / Medium / Low / Minimum, plus an Auto mode that
// watches the real frame rate and steps down by itself when the game struggles.
// Press Q to cycle, F to show an FPS counter.
// =========================================================================
const PREF_KEY = 'car3d.quality';        // 'auto' | 'high' | 'medium' | 'low' | 'min'
const AUTO_KEY = 'car3d.autoTier';       // where Auto last settled
const FPS_KEY = 'car3d.fps';

const TIERS = {
  high: {
    label: 'High', pixelRatio: 2, bloom: 'full', shadowSize: 2048, shadowType: THREE.PCFSoftShadowMap, shadowEvery: 1,
    density: 1.0, castShadows: true, flowers: true, crowdAnimated: true, cloud: 2, lights: 3
  },
  medium: {
    label: 'Medium', pixelRatio: 1.5, bloom: 'lite', shadowSize: 1024, shadowType: THREE.PCFShadowMap, shadowEvery: 1,
    density: 0.7, castShadows: false, flowers: true, crowdAnimated: true, cloud: 1, lights: 2
  },
  low: {
    label: 'Low', pixelRatio: 1, bloom: 'off', shadowSize: 1024, shadowType: THREE.PCFShadowMap, shadowEvery: 2,
    density: 0.4, castShadows: false, flowers: false, crowdAnimated: false, cloud: 1, lights: 1
  },
  min: {
    label: 'Minimum', pixelRatio: 0.8, bloom: 'off', shadowSize: 512, shadowType: THREE.BasicShadowMap, shadowEvery: 3,
    density: 0.2, castShadows: false, flowers: false, crowdAnimated: false, cloud: 0, lights: 0
  }
};
const ORDER = ['high', 'medium', 'low', 'min'];
const CYCLE = ['auto', 'high', 'medium', 'low', 'min'];

const state = {
  pref: 'auto',
  tier: 'high',
  frame: 0,
  frameTimes: [],
  settleUntil: 0,          // ignore measurements until this time (ms)
  lowStreak: 0,
  fpsEl: null,
  fpsShown: false,
  fpsAcc: 0,
  fpsFrames: 0
};

function read(key, fallback) {
  try { return localStorage.getItem(key) ?? fallback; } catch (e) { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, value); } catch (e) { /* ignore */ }
}

function applyTier(name, { quiet = true } = {}) {
  const t = TIERS[name] || TIERS.high;
  state.tier = name in TIERS ? name : 'high';

  // render resolution
  const pr = Math.min(window.devicePixelRatio || 1, t.pixelRatio);
  renderer.setPixelRatio(pr);
  renderer.setSize(window.innerWidth, window.innerHeight);

  // shadows
  if (sunLight.shadow.mapSize.x !== t.shadowSize) {
    sunLight.shadow.mapSize.set(t.shadowSize, t.shadowSize);
    if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
  }
  if (renderer.shadowMap.type !== t.shadowType) {
    renderer.shadowMap.type = t.shadowType;
    scene.traverse((o) => {
      if (!o.material) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.needsUpdate = true; });
    });
  }
  renderer.shadowMap.autoUpdate = t.shadowEvery === 1;

  // glow, sky, scenery
  setBloomMode(t.bloom, pr);
  setSkyQuality(t.cloud);
  setSceneryQuality(t);
  setCarLightQuality(t.lights);

  state.settleUntil = performance.now() + 5000;
  state.frameTimes.length = 0;
  state.lowStreak = 0;
  updateButton();
  if (!quiet) showToast(`Graphics: ${t.label}`);
}

function updateButton() {
  const btn = document.getElementById('btn-quality');
  if (!btn) return;
  const t = TIERS[state.tier];
  btn.textContent = state.pref === 'auto' ? `Quality: Auto (${t.label})` : `Quality: ${t.label}`;
}

function setPreference(pref, { quiet = false } = {}) {
  state.pref = CYCLE.includes(pref) ? pref : 'auto';
  write(PREF_KEY, state.pref);
  if (state.pref === 'auto') {
    applyTier(read(AUTO_KEY, defaultAutoTier()), { quiet: true });
    if (!quiet) showToast(`Graphics: Auto (${TIERS[state.tier].label})`);
  } else {
    applyTier(state.pref, { quiet });
  }
}

function cyclePreference() {
  const i = CYCLE.indexOf(state.pref);
  setPreference(CYCLE[(i + 1) % CYCLE.length]);
}

function defaultAutoTier() {
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  return coarse ? 'medium' : 'high';
}

function toggleFps() {
  state.fpsShown = !state.fpsShown;
  write(FPS_KEY, state.fpsShown ? '1' : '0');
  if (state.fpsEl) state.fpsEl.style.display = state.fpsShown ? 'block' : 'none';
}

function initQuality() {
  state.fpsEl = document.getElementById('fps-counter');
  state.fpsShown = read(FPS_KEY, '0') === '1';
  if (state.fpsEl) state.fpsEl.style.display = state.fpsShown ? 'block' : 'none';

  const btn = document.getElementById('btn-quality');
  if (btn) btn.addEventListener('click', cyclePreference);

  const saved = read(PREF_KEY, 'auto');
  state.pref = CYCLE.includes(saved) ? saved : 'auto';
  applyTier(state.pref === 'auto' ? read(AUTO_KEY, defaultAutoTier()) : state.pref, { quiet: true });
}

/** Uploads every texture and compiles every shader up front (call while a loading screen is up). */
function prewarm() {
  try {
    const seen = new Set();
    const keys = ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap'];
    scene.traverse((o) => {
      if (!o.material) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
        keys.forEach((k) => {
          const t = m[k];
          if (t && t.isTexture && !seen.has(t)) {
            seen.add(t);
            try { renderer.initTexture(t); } catch (e) { /* ignore */ }
          }
        });
      });
    });
    renderer.compile(scene, camera);
  } catch (e) {
    console.warn('Prewarm skipped:', e);
  }
}

/** Call once per frame with the frame time in seconds. */
function onFrame(dt) {
  state.frame++;

  // shadows refreshed less often on weaker tiers
  const every = TIERS[state.tier].shadowEvery;
  if (every > 1) renderer.shadowMap.needsUpdate = state.frame % every === 0;

  // FPS counter
  if (state.fpsShown && state.fpsEl) {
    state.fpsAcc += dt; state.fpsFrames++;
    if (state.fpsAcc >= 0.5) {
      state.fpsEl.textContent = `${Math.round(state.fpsFrames / state.fpsAcc)} FPS \u00b7 ${TIERS[state.tier].label}${state.pref === 'auto' ? ' (auto)' : ''}`;
      state.fpsAcc = 0; state.fpsFrames = 0;
    }
  }

  // Auto: judge by the MEDIAN frame time of recent frames (one-off hitches are ignored)
  if (state.pref !== 'auto' || isInputBlocked() || document.hidden) return;
  if (performance.now() < state.settleUntil) return;
  state.frameTimes.push(dt);
  if (state.frameTimes.length < 90) return;
  const sorted = state.frameTimes.slice().sort((a, b) => a - b);
  const median = sorted[sorted.length >> 1];
  state.frameTimes.length = 0;
  if (median > 1 / 42) state.lowStreak++; else state.lowStreak = 0;
  if (state.lowStreak >= 2) {
    const i = ORDER.indexOf(state.tier);
    if (i < ORDER.length - 1) {
      const next = ORDER[i + 1];
      write(AUTO_KEY, next);
      applyTier(next, { quiet: true });
      showToast(`Graphics lowered to ${TIERS[next].label} for smoother play (Auto)`);
    } else {
      state.lowStreak = 0;
    }
  }
}

/** Renders at a different resolution (used by photo mode for sharper pictures). */
function renderScale(pr) {
  renderer.setPixelRatio(pr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  setBloomMode(TIERS[state.tier].bloom, pr);
}
const currentRenderScale = () => renderer.getPixelRatio();

/** Only machines running at High/Medium on a mouse-and-keyboard device take photos at a higher resolution. */
function canCaptureHighRes() {
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  return !coarse && (state.tier === 'high' || state.tier === 'medium');
}

export { initQuality, onFrame, prewarm, cyclePreference, toggleFps, renderScale, currentRenderScale, canCaptureHighRes };
