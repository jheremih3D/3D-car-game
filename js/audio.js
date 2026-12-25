import * as THREE from '../vendor/three/three.module.js';
import { CONFIG } from './config.js?v=12';
import { input, carState, juiceState, arcadeState, showToast } from './core.js?v=12';
import { isInputBlocked } from './menu.js?v=12';

// =========================================================================
// PROCEDURAL WEB AUDIO: multi-gear engine (per-car voice), turbo, nitro roar,
// wind, tyre screech, police siren and one-shot effects. No audio files needed.
// =========================================================================

// Engine "voice" (each car in js/carlib.js can override any of these):
//   wave        oscillator shape of the main note
//   lowHz/highHz  note frequency at idle / at the redline
//   sub / harm    mix of the octave-below and octave-above layers
//   filterLow/High  brightness at idle / redline
//   gears         number of gears (changes how often it shifts)
//   turbo         adds a turbo whistle and a blow-off "psssh" on shifts / lift-off
//   gain          overall loudness
//   lope/lopeDepth  idle burble (V8 / 3-cylinder feel)
const DEFAULT_ENGINE = {
  wave: 'sawtooth', lowHz: 62, highHz: 300, sub: 0.5, harm: 0.25,
  filterLow: 260, filterHigh: 1700, gears: 6, turbo: false, gain: 0.06, lope: 0, lopeDepth: 0
};
let engine = { ...DEFAULT_ENGINE };

const audioState = {
  ctx: null,
  muted: false,
  paused: false,          // photo mode
  unlocked: false,
  master: null,
  noiseBuffer: null,
  osc1: null, osc2: null, osc3: null, g2: null, g3: null,
  engineFilter: null, engineGain: null,
  lfo: null, lfoGain: null,
  turboOsc: null, turboGain: null,
  windFilter: null, windGain: null,
  nitroFilter: null, nitroGain: null,
  blowGain: null,
  screechFilter: null, screechGain: null,
  sirenOsc: null, sirenGain: null,
  // engine simulation
  gear: 0, rpm: 0.16, spool: 0, shiftUntil: 0, prevThrottle: false, prevBoosting: false,
  preview: null
};

function setEngineProfile(profile) {
  engine = { ...DEFAULT_ENGINE, ...(profile || {}) };
  applyProfileToNodes();
}

function applyProfileToNodes() {
  if (!audioState.ctx) return;
  const now = audioState.ctx.currentTime;
  if (audioState.osc1) audioState.osc1.type = engine.wave;
  audioState.g2?.gain.setTargetAtTime(engine.sub * 0.55, now, 0.05);
  audioState.g3?.gain.setTargetAtTime(engine.harm * 0.4, now, 0.05);
  audioState.gear = 0;
}

/** Current gear for the HUD (1-based) and how many gears this car has. */
function getEngineGear() {
  return { gear: audioState.gear + 1, total: engine.gears };
}

function setAudioPaused(paused) {
  audioState.paused = paused;
}

function makeNoiseSource(ctx) {
  const src = ctx.createBufferSource();
  src.buffer = audioState.noiseBuffer;
  src.loop = true;
  return src;
}

function unlockAudio() {
  if (audioState.unlocked) {
    if (audioState.ctx && audioState.ctx.state === 'suspended') {
      audioState.ctx.resume().catch(() => {});
    }
    return;
  }

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    audioState.ctx = ctx;
    audioState.unlocked = true;

    // everything goes through a master gain + gentle compressor so layers never clip
    const master = ctx.createGain();
    master.gain.value = 0.95;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 4;
    master.connect(comp);
    comp.connect(ctx.destination);
    audioState.master = master;

    // shared white-noise buffer
    const size = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
    audioState.noiseBuffer = buf;

    // ---- engine: main note + octave-down + octave-up, through a movable low-pass ----
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const osc3 = ctx.createOscillator();
    osc1.type = engine.wave;
    osc2.type = 'triangle';
    osc3.type = 'square';
    osc1.frequency.value = engine.lowHz;
    osc2.frequency.value = engine.lowHz * 0.5;
    osc3.frequency.value = engine.lowHz * 2;
    const g1 = ctx.createGain(); g1.gain.value = 1.0;
    const g2 = ctx.createGain(); g2.gain.value = engine.sub * 0.55;
    const g3 = ctx.createGain(); g3.gain.value = engine.harm * 0.4;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = engine.filterLow;
    filter.Q.value = 2.2;
    const engGain = ctx.createGain();
    engGain.gain.value = 0;
    osc1.connect(g1); osc2.connect(g2); osc3.connect(g3);
    g1.connect(filter); g2.connect(filter); g3.connect(filter);
    filter.connect(engGain);
    engGain.connect(master);
    osc1.start(); osc2.start(); osc3.start();

    // idle "lope" (uneven firing) as a slow wobble on the engine volume
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 6;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0;
    lfo.connect(lfoGain);
    lfoGain.connect(engGain.gain);
    lfo.start();

    Object.assign(audioState, { osc1, osc2, osc3, g2, g3, engineFilter: filter, engineGain: engGain, lfo, lfoGain });

    // ---- turbo whistle + blow-off ----
    const turboOsc = ctx.createOscillator();
    turboOsc.type = 'sine';
    turboOsc.frequency.value = 1500;
    const turboGain = ctx.createGain();
    turboGain.gain.value = 0;
    turboOsc.connect(turboGain);
    turboGain.connect(master);
    turboOsc.start();

    const blowSrc = makeNoiseSource(ctx);
    const blowFilter = ctx.createBiquadFilter();
    blowFilter.type = 'bandpass';
    blowFilter.frequency.value = 3200;
    blowFilter.Q.value = 1.1;
    const blowGain = ctx.createGain();
    blowGain.gain.value = 0;
    blowSrc.connect(blowFilter);
    blowFilter.connect(blowGain);
    blowGain.connect(master);
    blowSrc.start();
    Object.assign(audioState, { turboOsc, turboGain, blowGain });

    // ---- wind ----
    const windSrc = makeNoiseSource(ctx);
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 500;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSrc.start();
    Object.assign(audioState, { windFilter, windGain });

    // ---- nitro roar ----
    const nitroSrc = makeNoiseSource(ctx);
    const nitroFilter = ctx.createBiquadFilter();
    nitroFilter.type = 'bandpass';
    nitroFilter.frequency.value = 800;
    nitroFilter.Q.value = 0.9;
    const nitroGain = ctx.createGain();
    nitroGain.gain.value = 0;
    nitroSrc.connect(nitroFilter);
    nitroFilter.connect(nitroGain);
    nitroGain.connect(master);
    nitroSrc.start();
    Object.assign(audioState, { nitroFilter, nitroGain });

    // ---- tyre screech ----
    const screechSrc = makeNoiseSource(ctx);
    const screechFilter = ctx.createBiquadFilter();
    screechFilter.type = 'bandpass';
    screechFilter.frequency.value = 1350;
    screechFilter.Q.value = 5.5;
    const screechGain = ctx.createGain();
    screechGain.gain.value = 0;
    screechSrc.connect(screechFilter);
    screechFilter.connect(screechGain);
    screechGain.connect(master);
    screechSrc.start();
    Object.assign(audioState, { screechFilter, screechGain });

    // ---- police siren ----
    const sirenOsc = ctx.createOscillator();
    const sirenGain = ctx.createGain();
    sirenOsc.type = 'triangle';
    sirenOsc.frequency.value = 680;
    sirenGain.gain.value = 0;
    sirenOsc.connect(sirenGain);
    sirenGain.connect(master);
    sirenOsc.start();
    Object.assign(audioState, { sirenOsc, sirenGain });
  } catch (_err) {
    // Ignore if the browser blocks audio before a gesture
  }
}

function toggleAudioMute() {
  unlockAudio();
  audioState.muted = !audioState.muted;
  const btn = document.getElementById('btn-audio');
  if (btn) {
    btn.textContent = audioState.muted ? 'SFX: OFF' : 'SFX: ON';
  }
  showToast(audioState.muted ? 'Audio Muted' : 'Audio Enabled');
}

/** Plays a short idle -> redline -> idle sweep (garage "Rev" button). */
function previewRev(profile) {
  unlockAudio();
  if (!audioState.ctx) return;
  if (audioState.ctx.state === 'suspended') audioState.ctx.resume().catch(() => {});
  if (profile) setEngineProfile(profile);
  audioState.gear = 0;
  audioState.preview = { t: 0 };
}

function fadeAll(now) {
  ['engineGain', 'screechGain', 'sirenGain', 'windGain', 'turboGain', 'nitroGain', 'blowGain'].forEach((k) => {
    audioState[k]?.gain.setTargetAtTime(0, now, 0.05);
  });
}

/** The engine/gearbox simulation. Runs every frame (even with sound off) so the HUD gear stays right. */
function stepEngine(dt) {
  const t = performance.now() / 1000;
  const vmax = CONFIG.car.maxForwardSpeed;
  let spd = Math.abs(carState.speed);
  let throttle = !!(input.forward || input.backward || juiceState.isBoosting);
  let boosting = !!juiceState.isBoosting;
  const previewing = !!audioState.preview;
  let upshift = false;

  if (previewing) {
    const p = audioState.preview;
    p.t += dt;
    spd = 0;
    boosting = false;
    throttle = p.t < 1.25;
    const idle = 0.16;
    if (p.t < 0.9) audioState.rpm = idle + (1 - idle) * (1 - Math.pow(1 - p.t / 0.9, 2));
    else if (p.t < 1.25) audioState.rpm = 1;
    else audioState.rpm = Math.max(idle, audioState.rpm - dt * 1.1);
    if (p.t > 2.1) audioState.preview = null;
  }

  const G = engine.gears;
  const tops = [];
  for (let i = 0; i < G; i++) tops.push(vmax * 1.05 * Math.pow((i + 1) / G, 0.85));
  let g = audioState.gear;
  if (!previewing) {
    while (g < G - 1 && spd > tops[g] * 0.97) g++;
    while (g > 0 && spd < tops[g - 1] * 0.62) g--;
    if (g !== audioState.gear) {
      upshift = g > audioState.gear;
      audioState.shiftUntil = t + 0.14;                  // short clutch dip
      audioState.gear = g;
    }
  }
  const lo = g === 0 ? 0 : tops[g - 1] * 0.62;
  const hi = tops[g] * 0.97;
  const idle = 0.16;
  if (!previewing) {
    let target = idle + (0.99 - idle) * THREE.MathUtils.clamp((spd - lo) / Math.max(0.001, hi - lo), 0, 1);
    if (spd < 2 && throttle) target = Math.max(target, 0.5);    // revving while pulling away
    const rate = target > audioState.rpm ? 10 : 5;
    audioState.rpm += (target - audioState.rpm) * (1 - Math.exp(-rate * dt));
  }
  return { vmax, spd, throttle, boosting, previewing, upshift, rpm: audioState.rpm, shifting: t < audioState.shiftUntil ? 0.35 : 1 };
}

function updateAudio(dt) {
  const m = stepEngine(dt);
  if (!audioState.unlocked || !audioState.ctx) return;
  const ctx = audioState.ctx;
  const now = ctx.currentTime;

  if (audioState.muted || audioState.paused || (isInputBlocked() && !m.previewing)) {
    fadeAll(now);
    return;
  }

  const { vmax, spd, throttle, boosting, rpm, shifting } = m;
  if (m.upshift && throttle && engine.turbo) {
    audioState.blowGain?.gain.cancelScheduledValues(now);
    audioState.blowGain?.gain.setValueAtTime(0.03, now);
    audioState.blowGain?.gain.setTargetAtTime(0, now + 0.02, 0.09);
  }

  // ---------- engine voice ----------
  const f = (engine.lowHz + (engine.highHz - engine.lowHz) * rpm) * (boosting ? 1.05 : 1);
  audioState.osc1?.frequency.setTargetAtTime(f, now, 0.03);
  audioState.osc2?.frequency.setTargetAtTime(f * 0.5, now, 0.03);
  audioState.osc3?.frequency.setTargetAtTime(f * 2, now, 0.03);
  const open = throttle ? 1 : 0.3;
  const bright = (engine.filterLow + (engine.filterHigh - engine.filterLow) * rpm * (0.55 + 0.45 * open)) * (boosting ? 1.25 : 1);
  audioState.engineFilter?.frequency.setTargetAtTime(bright, now, 0.04);

  let level = engine.gain * (throttle ? 1 : 0.55) * (0.6 + 0.4 * rpm) * shifting;
  if (rpm > 0.985 && throttle) level *= Math.sin(now * 70) > 0 ? 1 : 0.45;    // rev limiter bounce
  audioState.engineGain?.gain.setTargetAtTime(level, now, 0.045);

  if (engine.lope > 0) {
    audioState.lfo?.frequency.setTargetAtTime(engine.lope * (0.6 + rpm * 1.8), now, 0.1);
    audioState.lfoGain?.gain.setTargetAtTime(level * engine.lopeDepth * (1 - rpm * 0.8), now, 0.1);
  } else {
    audioState.lfoGain?.gain.setTargetAtTime(0, now, 0.1);
  }

  // ---------- turbo ----------
  if (engine.turbo) {
    const spoolTarget = throttle ? THREE.MathUtils.clamp(rpm * 1.1, 0, 1) : 0;
    audioState.spool += (spoolTarget - audioState.spool) * (1 - Math.exp(-(spoolTarget > audioState.spool ? 2.2 : 4) * dt));
    audioState.turboOsc?.frequency.setTargetAtTime(1300 + audioState.spool * 2900, now, 0.05);
    audioState.turboGain?.gain.setTargetAtTime(audioState.spool * 0.011 * (throttle ? 1 : 0.3), now, 0.05);
    if (audioState.prevThrottle && !throttle && audioState.spool > 0.55) {
      audioState.blowGain?.gain.cancelScheduledValues(now);
      audioState.blowGain?.gain.setValueAtTime(0.045, now);
      audioState.blowGain?.gain.setTargetAtTime(0, now + 0.03, 0.12);          // lift-off "psssh"
    }
  } else {
    audioState.spool = 0;
    audioState.turboGain?.gain.setTargetAtTime(0, now, 0.05);
  }
  audioState.prevThrottle = throttle;

  // ---------- nitro roar ----------
  if (boosting && !audioState.prevBoosting) {
    audioState.nitroGain?.gain.cancelScheduledValues(now);
    audioState.nitroGain?.gain.setValueAtTime(0.085, now);                      // ignition burst
  }
  audioState.nitroGain?.gain.setTargetAtTime(boosting ? 0.034 : 0, now + (boosting && !audioState.prevBoosting ? 0.06 : 0), boosting ? 0.1 : 0.15);
  audioState.nitroFilter?.frequency.setTargetAtTime(700 + rpm * 700, now, 0.08);
  audioState.prevBoosting = boosting;

  // ---------- wind ----------
  const windNorm = THREE.MathUtils.clamp(spd / vmax, 0, 1.4);
  audioState.windGain?.gain.setTargetAtTime(windNorm * windNorm * 0.05, now, 0.1);
  audioState.windFilter?.frequency.setTargetAtTime(350 + spd * 22, now, 0.1);

  // ---------- tyre screech ----------
  const targetScreech = carState.isDrifting
    ? THREE.MathUtils.clamp((Math.abs(carState.speed) / CONFIG.car.maxForwardSpeed) * 0.055, 0.015, 0.055)
    : 0;
  audioState.screechGain?.gain.setTargetAtTime(targetScreech, now, 0.04);

  // ---------- police siren ----------
  if (arcadeState.heatLevel > 0 && arcadeState.cops.length > 0) {
    arcadeState.sirenPhase += dt * 4.8;
    const sirenFreq = 760 + Math.sin(arcadeState.sirenPhase) * 210;
    const distFactor = THREE.MathUtils.clamp(1 - arcadeState.nearestCopDist / 95, 0.08, 1.0);
    audioState.sirenOsc?.frequency.setTargetAtTime(sirenFreq, now, 0.03);
    audioState.sirenGain?.gain.setTargetAtTime(0.032 * distFactor, now, 0.06);
  } else {
    audioState.sirenGain?.gain.setTargetAtTime(0, now, 0.06);
  }
}

function playArcadeChime(pitchMult = 1.0) {
  if (audioState.muted || !audioState.unlocked || !audioState.ctx) return;
  const ctx = audioState.ctx;
  const now = ctx.currentTime;
  [587.33 * pitchMult, 880.0 * pitchMult].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const t0 = now + idx * 0.055;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.075, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
    osc.connect(gain);
    gain.connect(audioState.master || ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.2);
  });
}

function playCollisionSound(intensity = 0.6) {
  if (audioState.muted || !audioState.unlocked || !audioState.ctx) return;
  const ctx = audioState.ctx;
  const now = ctx.currentTime;
  const clamped = THREE.MathUtils.clamp(intensity, 0.15, 1.0);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(115 + clamped * 45, now);
  osc.frequency.exponentialRampToValueAtTime(28, now + 0.18);

  gain.gain.setValueAtTime(0.18 * clamped, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

  osc.connect(gain);
  gain.connect(audioState.master || ctx.destination);
  osc.start(now);
  osc.stop(now + 0.2);
}

function playLapChime() {
  if (audioState.muted || !audioState.unlocked || !audioState.ctx) return;
  const ctx = audioState.ctx;
  const now = ctx.currentTime;

  [523.25, 659.25, 783.99].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const t0 = now + idx * 0.08;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.09, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.26);
    osc.connect(gain);
    gain.connect(audioState.master || ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.28);
  });
}

/** Camera shutter: two quick noise clicks (photo mode). */
function playShutter() {
  if (audioState.muted || !audioState.unlocked || !audioState.ctx || !audioState.noiseBuffer) return;
  const ctx = audioState.ctx;
  const now = ctx.currentTime;
  [0, 0.075].forEach((dt, i) => {
    const src = ctx.createBufferSource();
    src.buffer = audioState.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = i === 0 ? 1800 : 1200;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now + dt);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dt + 0.05);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(audioState.master || ctx.destination);
    src.start(now + dt, Math.random());
    src.stop(now + dt + 0.07);
  });
}

export { unlockAudio, toggleAudioMute, updateAudio, playArcadeChime, playCollisionSound, playLapChime, playShutter, setEngineProfile, previewRev, getEngineGear, setAudioPaused };
