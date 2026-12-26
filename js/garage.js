import * as THREE from '../vendor/three/three.module.js';
import { CONFIG } from './config.js?v=14';
import { carState, showToast } from './core.js?v=14';
import { GLTFLoader } from '../vendor/three/addons/loaders/GLTFLoader.js';
import {
  CAR_CATALOG, PAINT_SWATCHES, getEntry, isModelReady, loadCatalogModel, preloadCatalog,
  instantiateCatalogCar, instantiateCustomCar, paintInstance
} from './carlib.js?v=14';
import { applyPreparedCar, setCarClass, setCarPaintColor, getCarClassSpec, getTunedStats } from './car.js?v=14';
import { refreshTrafficModels, recolorTraffic } from './ai.js?v=14';
import { markStarted, setInputBlocked } from './menu.js?v=14';
import { prewarm } from './quality.js?v=14';
import { setEngineProfile, previewRev } from './audio.js?v=14';
import { attachPlayerLights } from './lights.js?v=14';

// =========================================================================
// GARAGE: pick a car, paint it, or bring your own .glb. Opens after PLAY NOW
// and any time from "Change Car" in the Tune & Shop panel.
// =========================================================================
const STORE_KEY = 'car3d.garage';

const state = {
  index: 0,
  color: PAINT_SWATCHES[0],
  custom: null,            // { name, scene } for a player-supplied .glb
  open: false,
  firstTime: true,
  inst: null,              // preview instance
  loadToken: 0
};

const ui = {};
const preview = { renderer: null, scene: null, camera: null, stage: null, raf: 0, ready: false, failed: false, lastT: 0, dragging: false, pauseUntil: 0 };

function items() {
  const list = CAR_CATALOG.map((c) => ({ ...c }));
  if (state.custom) {
    list.push({ id: 'custom', name: state.custom.name.replace(/\.(glb|gltf)$/i, ''), custom: true, classKey: 'gt', tune: null, engine: null, blurb: 'Your own car. Looks and sizes are auto-fitted.' });
  }
  return list;
}

function currentItem() {
  const list = items();
  return list[Math.min(state.index, list.length - 1)];
}

function loadSaved() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (!s) return;
    const i = CAR_CATALOG.findIndex((c) => c.id === s.id);
    if (i >= 0) state.index = i;
    if (typeof s.color === 'string' && /^#[0-9a-f]{6}$/i.test(s.color)) state.color = s.color;
  } catch (e) { /* ignore */ }
}

function save() {
  try {
    const it = currentItem();
    if (!it.custom) localStorage.setItem(STORE_KEY, JSON.stringify({ id: it.id, color: state.color }));
  } catch (e) { /* ignore */ }
}

// ---------------- preview (own small renderer so the game renderer is untouched) -------------
async function ensurePreview() {
  if (preview.ready || preview.failed) return;
  try {
    const canvas = ui.canvas;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    const scene = new THREE.Scene();

    try {
      const { RoomEnvironment } = await import('../vendor/three/addons/environments/RoomEnvironment.js');
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    } catch (e) {
      scene.add(new THREE.HemisphereLight(0xffffff, 0x334466, 1.6));
    }
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(-5, 8, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x67e8f9, 1.6);
    rim.position.set(6, 3, -6);
    scene.add(rim);

    // turntable stage: dark disc + neon ring
    const stage = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 0.08, 64), new THREE.MeshStandardMaterial({ color: 0x070b1c, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.08 }));
    disc.position.y = -0.045;
    stage.add(disc);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.04, 8, 96), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
    ring.rotation.x = Math.PI / 2;
    stage.add(ring);
    scene.add(stage);

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(-6.5, 2.7, 8.2);
    camera.lookAt(0, 0.65, 0);

    Object.assign(preview, { renderer, scene, camera, stage, ready: true });
    resizePreview();
  } catch (e) {
    console.warn('Garage preview unavailable:', e);
    preview.failed = true;
    ui.canvas.style.display = 'none';
  }
}

function resizePreview() {
  if (!preview.ready) return;
  const w = window.innerWidth, h = window.innerHeight;
  preview.renderer.setSize(w, h, false);
  preview.camera.aspect = w / h;
  // keep the car comfortably framed on tall (phone) screens
  preview.camera.fov = w / h < 0.8 ? 46 : 32;
  // slide the picture up so the car sits in the free space above the info panel
  const panel = document.querySelector('.garage-panel');
  const panelTop = panel ? panel.getBoundingClientRect().top : h;
  const shift = panelTop > 0 && state.open ? Math.max(0, Math.round(h * 0.41 - (70 + panelTop) / 2)) : 0;
  preview.camera.setViewOffset(w, h, 0, shift, w, h);
  preview.camera.updateProjectionMatrix();
}

function previewLoop(t) {
  if (!state.open || !preview.ready) { preview.raf = 0; return; }
  const dt = Math.min(0.05, (t - (preview.lastT || t)) / 1000);
  preview.lastT = t;
  if (state.inst && !preview.dragging && performance.now() > preview.pauseUntil) {
    state.inst.root.rotation.y += dt * 0.55;
  }
  if (state.inst) state.inst.wheels.forEach((w) => { w.spin.rotation.x += dt * 2.2; });
  preview.renderer.render(preview.scene, preview.camera);
  preview.raf = requestAnimationFrame(previewLoop);
}

/** While driving, the preview canvas shrinks to 1px so it holds almost no GPU memory (the context is reused on reopen). */
function parkPreview() {
  if (preview.raf) { cancelAnimationFrame(preview.raf); preview.raf = 0; }
  if (state.inst && preview.stage) preview.stage.remove(state.inst.root);
  state.inst = null;
  if (preview.renderer) preview.renderer.setSize(1, 1, false);
}

function startPreviewLoop() {
  if (!preview.ready || preview.raf) return;
  preview.lastT = 0;
  preview.raf = requestAnimationFrame(previewLoop);
}

function setPreviewInstance(inst) {
  if (!preview.ready) { state.inst = null; return; }     // preview still starting; selectIndex runs again when ready
  if (state.inst) preview.stage.remove(state.inst.root);
  state.inst = inst;
  if (inst) {
    inst.root.rotation.y = -0.5;
    preview.stage.add(inst.root);
    // frame long vehicles a bit further away
    // narrow (upright phone) screens need the camera further back to fit the whole vehicle
    const d = (5.2 + inst.length * 0.5) * Math.min(2.2, Math.max(1, 1.2 / preview.camera.aspect));
    preview.camera.position.set(-d * 0.62, 2.0 + inst.height * 0.25, d * 0.78);
    preview.camera.lookAt(0, -0.2, 0);
  }
}

// ---------------- UI ----------------
function setBar(el, v) {
  if (el) el.style.width = Math.round(THREE.MathUtils.clamp(v, 0.06, 1) * 100) + '%';
}

function updateStats(item) {
  const st = getTunedStats(item.classKey, item.tune);
  setBar(ui.barSpeed, (st.speed - 28) / 24);
  setBar(ui.barAccel, (st.accel - 14) / 20);
  setBar(ui.barHandling, (st.handling - 28) / 50);
  setBar(ui.barGrip, (st.grip - 28) / 62);
}

function renderStrip() {
  const list = items();
  ui.strip.innerHTML = '';
  list.forEach((it, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'garage-chip' + (i === state.index ? ' active' : '');
    b.textContent = it.name;
    b.addEventListener('click', () => selectIndex(i));
    ui.strip.appendChild(b);
  });
}

function renderSwatches(paintable) {
  ui.colors.style.display = paintable ? '' : 'none';
  ui.noPaint.style.display = paintable ? 'none' : '';
  ui.swatchBox.querySelectorAll('.garage-swatch').forEach((s) => {
    s.classList.toggle('active', s.dataset.color.toLowerCase() === state.color.toLowerCase());
  });
  ui.colorInput.value = state.color;
}

async function selectIndex(i) {
  const list = items();
  state.index = (i + list.length) % list.length;
  const item = currentItem();
  const token = ++state.loadToken;

  // danfo and keke start yellow; your own colour comes back on the other cars
  if (item.id !== state.shownId) {
    if (item.defaultPaint) { if (!state.userColor) state.userColor = state.color; state.color = item.defaultPaint; }
    else if (state.userColor) { state.color = state.userColor; state.userColor = null; }
    state.shownId = item.id;
  }

  ui.name.textContent = item.name;
  ui.blurb.textContent = item.blurb || '';
  ui.count.textContent = `${state.index + 1} / ${list.length}`;
  ui.classLabel.textContent = item.label || (item.custom ? 'Custom model' : (getCarClassSpec(item.classKey)?.label || ''));
  updateStats(item);
  renderStrip();

  if (item.custom) {
    ui.loading.classList.remove('show');
    const inst = instantiateCustomCar(state.custom.scene, state.color);
    setPreviewInstance(inst);
    renderSwatches(inst.paintable);
    return;
  }

  if (!isModelReady(item.id)) ui.loading.classList.add('show');
  ui.drive.disabled = true;
  try {
    await loadCatalogModel(item.id);
  } catch (e) {
    ui.loading.textContent = 'Could not load this car';
    return;
  }
  if (token !== state.loadToken) return;           // user moved on
  ui.loading.classList.remove('show');
  ui.loading.textContent = 'Loading car\u2026';
  ui.drive.disabled = false;
  const inst = instantiateCatalogCar(item.id, state.color);
  setPreviewInstance(inst);
  renderSwatches(true);
}

function selectColor(hex) {
  state.color = hex;
  if (state.inst) paintInstance(state.inst, hex);
  renderSwatches(state.inst ? state.inst.paintable : true);
}

async function drive() {
  const item = currentItem();
  try {
    let inst;
    if (item.custom) {
      inst = instantiateCustomCar(state.custom.scene, state.color);
    } else {
      await loadCatalogModel(item.id);
      // finish loading the traffic cars here, so nothing loads mid-drive (give up waiting after 20s)
      ui.drive.disabled = true;
      ui.loading.textContent = 'Loading traffic\u2026';
      ui.loading.classList.add('show');
      await Promise.race([preloadCatalog(item.id), new Promise((r) => setTimeout(r, 20000))]);
      ui.loading.classList.remove('show');
      ui.loading.textContent = 'Loading car\u2026';
      ui.drive.disabled = false;
      inst = instantiateCatalogCar(item.id, state.color);
    }
    applyPreparedCar(inst, item.name);
    attachPlayerLights(inst);

    if (!item.custom) {
      setCarClass(item.classKey, true, item.tune);
      carState.catalogId = item.id;
    } else {
      carState.catalogId = null;
    }
    setEngineProfile(item.engine);
    carState.paintHex = state.color;
    if (inst.paintable) setCarPaintColor(state.color);
    save();
    recolorTraffic(state.color);
    refreshTrafficModels();
    prewarm();     // upload textures + compile shaders now, behind the garage, so driving starts smoothly
    showToast(`Driving: ${item.name}`);
  } catch (e) {
    console.error('Could not apply car', e);
    showToast('Could not load that car, using the default');
  }
  closeGarage();
  markStarted();
}

function openGarage({ firstTime = false } = {}) {
  if (!ui.root) { markStarted(); return; }
  state.firstTime = firstTime;
  state.open = true;
  setInputBlocked(true);
  ui.root.classList.add('is-open');
  ui.back.style.display = firstTime ? 'none' : '';
  ensurePreview().then(() => {
    resizePreview();
    startPreviewLoop();
    selectIndex(state.index);
  });
  if (!preview.ready && !preview.failed) { /* ensurePreview in flight */ }
  selectIndex(state.index);   // UI text right away; preview fills in when ready
}

function closeGarage() {
  state.open = false;
  ui.root.classList.remove('is-open');
  setInputBlocked(false);
  parkPreview();
}

// ---------------- custom .glb ----------------
function handleCustomFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    new GLTFLoader().parse(
      ev.target.result,
      '',
      (gltf) => {
        state.custom = { name: file.name, scene: gltf.scene };
        selectIndex(items().length - 1);
        showToast(`Loaded ${file.name}`);
      },
      (err) => {
        console.error('Failed to parse .glb', err);
        showToast('Could not read that .glb file');
      }
    );
  };
  reader.readAsArrayBuffer(file);
}

// drag to rotate the preview
function bindCanvasEvents() {
  const c = ui.canvas;
  c.addEventListener('pointerdown', (e) => { preview.dragging = true; preview.lastX = e.clientX; c.setPointerCapture(e.pointerId); });
  c.addEventListener('pointermove', (e) => {
    if (!preview.dragging || !state.inst) return;
    state.inst.root.rotation.y += (e.clientX - preview.lastX) * 0.012;
    preview.lastX = e.clientX;
  });
  const endDrag = () => { preview.dragging = false; preview.pauseUntil = performance.now() + 2500; };
  c.addEventListener('pointerup', endDrag);
  c.addEventListener('pointercancel', endDrag);
}

// ---------------- init ----------------
function initGarage() {
  ui.root = document.getElementById('garage');
  if (!ui.root) return;
  ui.canvas = document.getElementById('garage-canvas');
  ui.name = document.getElementById('garage-name');
  ui.blurb = document.getElementById('garage-blurb');
  ui.count = document.getElementById('garage-count');
  ui.classLabel = document.getElementById('garage-class');
  ui.strip = document.getElementById('garage-strip');
  ui.loading = document.getElementById('garage-loading');
  ui.drive = document.getElementById('garage-drive');
  ui.back = document.getElementById('garage-back');
  ui.colors = document.getElementById('garage-colors');
  ui.noPaint = document.getElementById('garage-nopaint');
  ui.swatchBox = document.getElementById('garage-swatches');
  ui.colorInput = document.getElementById('garage-custom-color');
  ui.barSpeed = document.getElementById('bar-speed');
  ui.barAccel = document.getElementById('bar-accel');
  ui.barHandling = document.getElementById('bar-handling');
  ui.barGrip = document.getElementById('bar-grip');

  loadSaved();

  PAINT_SWATCHES.forEach((hex) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'garage-swatch';
    b.dataset.color = hex;
    b.style.background = hex;
    b.setAttribute('aria-label', 'Paint ' + hex);
    b.addEventListener('click', () => selectColor(hex));
    ui.swatchBox.appendChild(b);
  });
  ui.colorInput.addEventListener('input', (e) => selectColor(e.target.value));

  document.getElementById('garage-prev').addEventListener('click', () => selectIndex(state.index - 1));
  document.getElementById('garage-next').addEventListener('click', () => selectIndex(state.index + 1));
  ui.drive.addEventListener('click', drive);
  const revBtn = document.getElementById('garage-rev');
  if (revBtn) revBtn.addEventListener('click', () => previewRev(currentItem().engine));
  ui.back.addEventListener('click', closeGarage);

  const fileInput = document.getElementById('garage-file');
  document.getElementById('garage-own').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', (e) => { handleCustomFile(e.target.files && e.target.files[0]); fileInput.value = ''; });

  const changeBtn = document.getElementById('btn-change-car');
  if (changeBtn) changeBtn.addEventListener('click', () => openGarage({ firstTime: false }));

  window.addEventListener('keydown', (e) => {
    if (!state.open) return;
    if (e.code === 'ArrowLeft') { e.preventDefault(); selectIndex(state.index - 1); }
    else if (e.code === 'ArrowRight') { e.preventDefault(); selectIndex(state.index + 1); }
    else if (e.code === 'Enter' && !ui.drive.disabled && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); drive(); }
    else if (e.code === 'Escape' && !state.firstTime) { closeGarage(); }
  });

  bindCanvasEvents();
  window.addEventListener('resize', resizePreview);

  // download every car while the player is on the title screen / in the garage (nothing is rendering then),
  // so there are no loading hitches once they are driving. The saved car goes first.
  preloadCatalog(CAR_CATALOG[state.index].id);
}

export { initGarage, openGarage };
