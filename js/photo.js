import * as THREE from '../vendor/three/three.module.js';
import { camera, renderer, carState, lightingState, showToast } from './core.js?v=12';
import { setPhotoMode, isGameStarted } from './menu.js?v=12';
import { setAudioPaused, playShutter } from './audio.js?v=12';
import { renderFrame } from './postfx.js?v=12';
import { snapCameraImmediately } from './camera.js?v=12';
import { renderScale, currentRenderScale, canCaptureHighRes } from './quality.js?v=12';
import { setTimeOfDay } from './world.js?v=12';

// =========================================================================
// PHOTO MODE (press X): freezes the game, hides the HUD, and gives you a free
// orbit camera, lens and time-of-day controls, then saves a PNG with an
// optional "3D CAR - by JHEREMIH" watermark. Great for posting.
// =========================================================================
const photo = {
  active: false, busy: false,
  yaw: 0, pitch: 0.28, dist: 7.5, fov: 50,
  watermark: true,
  savedFov: 62,
  target: new THREE.Vector3(),
  pointers: new Map(), lastPinch: 0
};
const el = {};

function isPhotoActive() { return photo.active; }

function syncSliders() {
  if (!el.fov) return;
  el.fov.value = String(Math.round(photo.fov));
  el.dist.value = String(photo.dist.toFixed(1));
  el.pitch.value = String(Math.round(THREE.MathUtils.radToDeg(photo.pitch)));
  el.fovVal.textContent = `${Math.round(photo.fov)}\u00b0`;
  el.distVal.textContent = `${photo.dist.toFixed(1)} m`;
  el.pitchVal.textContent = `${Math.round(THREE.MathUtils.radToDeg(photo.pitch))}\u00b0`;
}

function syncTimeButtons() {
  document.querySelectorAll('#photo-panel [data-tod]').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.tod) === lightingState.presetIndex);
  });
}

function placeCamera(immediate, dt = 0.016) {
  photo.target.set(carState.group.position.x, carState.group.position.y + 0.85, carState.group.position.z);
  const cp = Math.cos(photo.pitch);
  const want = new THREE.Vector3(
    photo.target.x + Math.sin(photo.yaw) * cp * photo.dist,
    Math.max(0.35, photo.target.y + Math.sin(photo.pitch) * photo.dist),
    photo.target.z + Math.cos(photo.yaw) * cp * photo.dist
  );
  if (immediate) camera.position.copy(want);
  else camera.position.lerp(want, 1 - Math.exp(-14 * dt));
  camera.lookAt(photo.target);
  if (Math.abs(camera.fov - photo.fov) > 0.01) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, photo.fov, 1 - Math.exp(-12 * dt));
    camera.updateProjectionMatrix();
  }
}

function enterPhotoMode() {
  if (photo.active) return;
  photo.active = true;
  photo.savedFov = camera.fov;
  photo.yaw = carState.heading + Math.PI - 0.65;       // three-quarter view from behind
  photo.pitch = 0.22;
  photo.dist = 7.2;
  photo.fov = 50;
  document.body.classList.add('photo-on');
  el.layer.classList.add('is-open');
  setPhotoMode(true);
  setAudioPaused(true);
  placeCamera(true);
  camera.fov = photo.fov;
  camera.updateProjectionMatrix();
  syncSliders();
  syncTimeButtons();
}

function exitPhotoMode() {
  if (!photo.active) return;
  photo.active = false;
  document.body.classList.remove('photo-on');
  el.layer.classList.remove('is-open');
  setPhotoMode(false);
  setAudioPaused(false);
  camera.fov = photo.savedFov;
  camera.updateProjectionMatrix();
  snapCameraImmediately();
}

function togglePhotoMode() {
  if (photo.active) exitPhotoMode(); else enterPhotoMode();
}

function updatePhoto(dt) {
  if (!photo.active) return;
  placeCamera(false, dt);
}

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

async function capturePhoto() {
  if (!photo.active || photo.busy) return;
  photo.busy = true;
  playShutter();
  el.flash.classList.remove('go'); void el.flash.offsetWidth; el.flash.classList.add('go');

  const prev = currentRenderScale();
  let raised = false;
  try {
    // render at a higher resolution (up to ~1440p wide) when the machine can afford it
    if (canCaptureHighRes()) {
      const target = Math.min(2.5, Math.max(prev, 2560 / window.innerWidth));
      if (target > prev + 0.05) { renderScale(target); raised = true; }
    }
    renderFrame();                                         // render + copy in the same task so the canvas is intact
    const src = renderer.domElement;
    const out = document.createElement('canvas');
    out.width = src.width; out.height = src.height;
    const g = out.getContext('2d');
    g.drawImage(src, 0, 0);

    if (photo.watermark) {
      const size = Math.max(14, Math.round(out.width * 0.017));
      g.font = `800 italic ${size}px Inter, Arial, sans-serif`;
      g.textAlign = 'right';
      g.textBaseline = 'bottom';
      g.shadowColor = 'rgba(0,0,0,0.65)';
      g.shadowBlur = size * 0.5;
      g.fillStyle = 'rgba(255,255,255,0.92)';
      g.fillText('3D CAR  \u00b7  by JHEREMIH', out.width - size * 1.1, out.height - size * 0.9);
    }
    if (raised) renderScale(prev);

    out.toBlob((blob) => {
      photo.busy = false;
      if (!blob) { showToast('Could not save the photo'); return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `3D-CAR_${stamp()}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast(`Photo saved (${out.width}\u00d7${out.height})`);
    }, 'image/png');
  } catch (e) {
    console.error('Photo failed', e);
    if (raised) renderScale(prev);
    photo.busy = false;
    showToast('Could not save the photo');
  }
}

function initPhoto() {
  el.layer = document.getElementById('photo-layer');
  if (!el.layer) return;
  el.panel = document.getElementById('photo-panel');
  el.flash = document.getElementById('photo-flash');
  el.fov = document.getElementById('photo-fov');
  el.dist = document.getElementById('photo-dist');
  el.pitch = document.getElementById('photo-pitch');
  el.fovVal = document.getElementById('photo-fov-val');
  el.distVal = document.getElementById('photo-dist-val');
  el.pitchVal = document.getElementById('photo-pitch-val');

  document.getElementById('btn-photo')?.addEventListener('click', togglePhotoMode);
  document.getElementById('photo-exit')?.addEventListener('click', exitPhotoMode);
  document.getElementById('photo-shoot')?.addEventListener('click', capturePhoto);

  el.fov.addEventListener('input', () => { photo.fov = Number(el.fov.value); syncSliders(); });
  el.dist.addEventListener('input', () => { photo.dist = Number(el.dist.value); syncSliders(); });
  el.pitch.addEventListener('input', () => { photo.pitch = THREE.MathUtils.degToRad(Number(el.pitch.value)); syncSliders(); });
  document.getElementById('photo-watermark')?.addEventListener('change', (e) => { photo.watermark = e.target.checked; });
  document.querySelectorAll('#photo-panel [data-tod]').forEach((b) => {
    b.addEventListener('click', () => { setTimeOfDay(Number(b.dataset.tod)); syncTimeButtons(); });
  });

  // drag to orbit, wheel / pinch to zoom
  const surface = document.getElementById('photo-surface');
  surface.addEventListener('pointerdown', (e) => {
    surface.setPointerCapture(e.pointerId);
    photo.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    photo.lastPinch = 0;
  });
  surface.addEventListener('pointermove', (e) => {
    const p = photo.pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (photo.pointers.size === 1) {
      photo.yaw -= dx * 0.006;
      photo.pitch = THREE.MathUtils.clamp(photo.pitch + dy * 0.004, THREE.MathUtils.degToRad(-6), THREE.MathUtils.degToRad(78));
    } else if (photo.pointers.size === 2) {
      const [a, b] = [...photo.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (photo.lastPinch) photo.dist = THREE.MathUtils.clamp(photo.dist * (photo.lastPinch / d), 2.5, 26);
      photo.lastPinch = d;
    }
    syncSliders();
  });
  const endPointer = (e) => { photo.pointers.delete(e.pointerId); photo.lastPinch = 0; };
  surface.addEventListener('pointerup', endPointer);
  surface.addEventListener('pointercancel', endPointer);
  surface.addEventListener('wheel', (e) => {
    e.preventDefault();
    photo.dist = THREE.MathUtils.clamp(photo.dist * Math.exp(e.deltaY * 0.0012), 2.5, 26);
    syncSliders();
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    // X opens / closes photo mode (only here, so one key press can't toggle it twice)
    if (e.code === 'KeyX' && !e.repeat) {
      if (photo.active) { e.preventDefault(); exitPhotoMode(); }
      else if (isGameStarted()) { e.preventDefault(); enterPhotoMode(); }
      return;
    }
    if (!photo.active) return;
    if (e.code === 'Escape') { e.preventDefault(); exitPhotoMode(); }
    else if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); capturePhoto(); }
    else if (e.code === 'ArrowLeft') { photo.yaw += 0.06; }
    else if (e.code === 'ArrowRight') { photo.yaw -= 0.06; }
    else if (e.code === 'ArrowUp') { photo.pitch = Math.min(THREE.MathUtils.degToRad(78), photo.pitch + 0.03); syncSliders(); }
    else if (e.code === 'ArrowDown') { photo.pitch = Math.max(THREE.MathUtils.degToRad(-6), photo.pitch - 0.03); syncSliders(); }
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') { photo.dist = Math.max(2.5, photo.dist - 0.5); syncSliders(); }
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract') { photo.dist = Math.min(26, photo.dist + 0.5); syncSliders(); }
    else if (e.code === 'KeyL') { setTimeOfDay((lightingState.presetIndex + 1) % 3); syncTimeButtons(); }
  });
}

export { initPhoto, togglePhotoMode, isPhotoActive, updatePhoto };
