import * as THREE from 'three';
import { CONFIG } from './config.js?v=5';
import { input, carState, juiceState, arcadeState, showToast } from './core.js?v=5';

// =========================================================================
    // 4. PROCEDURAL WEB AUDIO ENGINE, DRIFT SCREECH & IMPACT SYNTHESIZER
    // =========================================================================
    const audioState = {
      ctx: null,
      muted: false,
      unlocked: false,
      engineOsc1: null,
      engineOsc2: null,
      engineFilter: null,
      engineGain: null,
      screechFilter: null,
      screechGain: null,
      sirenOsc: null,
      sirenGain: null
    };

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

        // Twin oscillators through a warm low-pass filter for engine rumble
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        osc1.type = 'sawtooth';
        osc2.type = 'triangle';
        osc1.frequency.value = 52;
        osc2.frequency.value = 104;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 190;
        filter.Q.value = 2.5;

        const engGain = ctx.createGain();
        engGain.gain.value = 0.0;

        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(engGain);
        engGain.connect(ctx.destination);
        osc1.start();
        osc2.start();

        audioState.engineOsc1 = osc1;
        audioState.engineOsc2 = osc2;
        audioState.engineFilter = filter;
        audioState.engineGain = engGain;

        // Filtered white-noise loop for tire drift screech
        const bufferSize = ctx.sampleRate * 1.5;
        const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          data[i] = Math.random() * 2 - 1;
        }

        const noiseSource = ctx.createBufferSource();
        noiseSource.buffer = noiseBuffer;
        noiseSource.loop = true;

        const screechFilter = ctx.createBiquadFilter();
        screechFilter.type = 'bandpass';
        screechFilter.frequency.value = 1350;
        screechFilter.Q.value = 5.5;

        const screechGain = ctx.createGain();
        screechGain.gain.value = 0.0;

        noiseSource.connect(screechFilter);
        screechFilter.connect(screechGain);
        screechGain.connect(ctx.destination);
        noiseSource.start();

        audioState.screechFilter = screechFilter;
        audioState.screechGain = screechGain;

        // Police Pursuit Wailing Siren Oscillator (active only during Wanted Heat)
        const sirenOsc = ctx.createOscillator();
        const sirenGain = ctx.createGain();
        sirenOsc.type = 'triangle';
        sirenOsc.frequency.value = 680;
        sirenGain.gain.value = 0.0;
        sirenOsc.connect(sirenGain);
        sirenGain.connect(ctx.destination);
        sirenOsc.start();

        audioState.sirenOsc = sirenOsc;
        audioState.sirenGain = sirenGain;
      } catch (_err) {
        // Ignore if browser blocks audio before gesture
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

    function updateAudio(dt) {
      if (!audioState.unlocked || !audioState.ctx) return;
      const now = audioState.ctx.currentTime;

      if (audioState.muted) {
        audioState.engineGain?.gain.setTargetAtTime(0, now, 0.05);
        audioState.screechGain?.gain.setTargetAtTime(0, now, 0.05);
        audioState.sirenGain?.gain.setTargetAtTime(0, now, 0.05);
        return;
      }

      const kmh = Math.abs(carState.speed) * 3.6;
      const gear = Math.min(5, Math.max(1, Math.ceil(Math.max(1, kmh) / 28)));
      const gearMinKmh = (gear - 1) * 26;
      const rpmNorm = THREE.MathUtils.clamp((kmh - gearMinKmh) / 34, 0.08, 1.0);
      const boostPitch = juiceState.isBoosting ? 24 : 0;

      const baseFreq = 44 + rpmNorm * 82 + boostPitch;
      audioState.engineOsc1?.frequency.setTargetAtTime(baseFreq, now, 0.04);
      audioState.engineOsc2?.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.04);
      audioState.engineFilter?.frequency.setTargetAtTime(160 + rpmNorm * 420 + (juiceState.isBoosting ? 220 : 0), now, 0.05);

      const throttleLoad = (input.forward || input.backward || juiceState.isBoosting) ? 0.055 : 0.028;
      audioState.engineGain?.gain.setTargetAtTime(throttleLoad, now, 0.06);

      const targetScreech = carState.isDrifting
        ? THREE.MathUtils.clamp((Math.abs(carState.speed) / CONFIG.car.maxForwardSpeed) * 0.055, 0.015, 0.055)
        : 0;
      audioState.screechGain?.gain.setTargetAtTime(targetScreech, now, 0.04);

      // Modulate Police Siren Wail based on proximity of nearest interceptor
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
        gain.connect(ctx.destination);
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
      gain.connect(ctx.destination);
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
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.28);
      });
    }

export { unlockAudio, toggleAudioMute, updateAudio, playArcadeChime, playCollisionSound, playLapChime };
