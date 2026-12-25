import * as THREE from '../vendor/three/three.module.js';
import { scene, camera, renderer, showToast } from './core.js?v=11';

// =========================================================================
// POST-PROCESSING: neon bloom glow (loaded lazily, with a safe fallback)
// =========================================================================
const STORE_KEY = 'car3d.bloom';

const fx = {
  enabled: false,
  mode: 'full',            // from the quality tier: 'off' | 'lite' | 'full'
  built: null,             // mode the current composer was built for
  composer: null,
  bloom: null,
  building: false,
  failed: false,
  strength: 0.5,
  radius: 0.55,
  threshold: 0.7
};

function readSavedPreference() {
  try {
    const v = localStorage.getItem(STORE_KEY);
    if (v === '1') return true;
    if (v === '0') return false;
  } catch (e) { /* storage may be blocked; ignore */ }
  // default: on for desktop, off for touch devices (saves battery / framerate)
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  return !coarse;
}

function savePreference() {
  try { localStorage.setItem(STORE_KEY, fx.enabled ? '1' : '0'); } catch (e) { /* ignore */ }
}

function syncButton() {
  const btn = document.getElementById('btn-bloom');
  if (!btn) return;
  const on = fx.enabled && fx.mode !== 'off';
  btn.textContent = !fx.enabled ? 'Glow FX: OFF' : on ? 'Glow FX: ON' : 'Glow FX: paused (low quality)';
  btn.classList.toggle('active', on);
}

function isActive() {
  return fx.enabled && fx.mode !== 'off';
}

function disposeComposer() {
  if (fx.composer) {
    try { fx.composer.dispose(); } catch (e) { /* ignore */ }
    try { fx.composer.renderTarget1.dispose(); fx.composer.renderTarget2.dispose(); } catch (e) { /* ignore */ }
  }
  fx.composer = null;
  fx.bloom = null;
  fx.built = null;
}

async function buildComposer() {
  if (fx.composer || fx.building || fx.failed || fx.mode === 'off') return;
  fx.building = true;
  try {
    const [
      { EffectComposer },
      { RenderPass },
      { UnrealBloomPass },
      { OutputPass }
    ] = await Promise.all([
      import('../vendor/three/addons/postprocessing/EffectComposer.js'),
      import('../vendor/three/addons/postprocessing/RenderPass.js'),
      import('../vendor/three/addons/postprocessing/UnrealBloomPass.js'),
      import('../vendor/three/addons/postprocessing/OutputPass.js')
    ]);

    const size = renderer.getSize(new THREE.Vector2());
    const pr = renderer.getPixelRatio();

    // Multisampled HDR target keeps edges smooth while bloom runs
    const target = new THREE.WebGLRenderTarget(size.x * pr, size.y * pr, {
      type: THREE.HalfFloatType,
      samples: fx.mode === 'full' ? 4 : 2
    });

    const composer = new EffectComposer(renderer, target);
    composer.setPixelRatio(pr);
    composer.setSize(size.x, size.y);
    composer.addPass(new RenderPass(scene, camera));

    const bloom = new UnrealBloomPass(
      new THREE.Vector2(size.x, size.y),
      fx.strength,
      fx.radius,
      fx.threshold
    );
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    fx.bloom = bloom;
    fx.composer = composer;
    fx.built = fx.mode;
  } catch (err) {
    console.warn('Glow FX unavailable, using standard rendering.', err);
    fx.failed = true;
    fx.enabled = false;
    syncButton();
  } finally {
    fx.building = false;
  }
}

function initPostFX() {
  fx.enabled = readSavedPreference();
  syncButton();

  const btn = document.getElementById('btn-bloom');
  if (btn) btn.addEventListener('click', () => toggleBloom());

  window.addEventListener('resize', () => {
    if (!fx.composer) return;
    fx.composer.setPixelRatio(renderer.getPixelRatio());
    fx.composer.setSize(window.innerWidth, window.innerHeight);
  });

  if (isActive()) buildComposer();
}

function toggleBloom() {
  fx.enabled = !fx.enabled;
  savePreference();
  syncButton();
  if (isActive()) buildComposer();
  showToast(fx.enabled ? 'Glow FX: ON' : 'Glow FX: OFF');
}

/** Lets each time-of-day preset tune how strongly neon glows. */
function applyBloomPreset(preset) {
  if (!preset || !preset.bloom) return;
  fx.strength = preset.bloom.strength;
  fx.radius = preset.bloom.radius;
  fx.threshold = preset.bloom.threshold;
  if (fx.bloom) {
    fx.bloom.strength = fx.strength;
    fx.bloom.radius = fx.radius;
    fx.bloom.threshold = fx.threshold;
  }
}

/** Drop-in replacement for renderer.render(scene, camera). */
/** Called by the quality system: 'off' | 'lite' (no MSAA) | 'full'. */
function setBloomMode(mode, pixelRatio) {
  const changed = fx.mode !== mode;
  fx.mode = mode;
  if (fx.composer && pixelRatio) {
    fx.composer.setPixelRatio(pixelRatio);
    fx.composer.setSize(window.innerWidth, window.innerHeight);
  }
  if (changed && fx.composer && fx.built !== mode) disposeComposer();
  if (isActive()) buildComposer();
  syncButton();
}

function renderFrame() {
  if (isActive() && fx.composer) {
    fx.composer.render();
  } else {
    renderer.render(scene, camera);
  }
}

export { initPostFX, toggleBloom, applyBloomPreset, setBloomMode, renderFrame };
