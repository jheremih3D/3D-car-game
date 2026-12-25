import { camera, renderer, handlingState, HANDLING_PRESETS, modelFitState, input, carState, collisionState, juiceState, showToast } from './core.js?v=12';
import { setCarClass, setCarPaintColor, refreshActiveCarModelTransform, resetCar } from './car.js?v=12';
import { setCameraMode, cycleCameraMode } from './camera.js?v=12';
import { cycleEnvironment, setTimeOfDay, cycleTimeOfDay, toggleCustomMapFloor } from './world.js?v=12';
import { unlockAudio, toggleAudioMute, getEngineGear } from './audio.js?v=12';
import { toggleTraffic } from './ai.js?v=12';
import { toggleTimeAttack, triggerOrClearPoliceHeat, toggleGhostCar, selectUnderglow, selectFlameStyle } from './arcade.js?v=12';
import { cycleMinimapMode } from './minimap.js?v=12';
import { isGameStarted } from './menu.js?v=12';
import { toggleBloom } from './postfx.js?v=12';
import { cyclePreference, toggleFps } from './quality.js?v=12';

// =========================================================================
    // 10. KEYBOARD, TOUCH, LIVE TUNING SLIDERS & HUD UPDATER
    // =========================================================================
    const hudSpeedEl = document.getElementById('hud-speed');
    const hudGearEl = document.getElementById('hud-gear');
    const hudNitroBar = document.getElementById('hud-nitro-bar');
    const hudSpeedCard = document.getElementById('hud-speed-card');
    const hudGaugeArc = document.getElementById('gauge-arc');
    const hudGaugeNeedle = document.getElementById('gauge-needle');
    const speedLinesEl = document.getElementById('speed-lines');
    const GAUGE_MAX_KMH = 240;
    const GAUGE_SWEEP_LEN = 2 * Math.PI * 54 * 0.75;   // arc length of the 270-degree sweep (r = 54)
    let speedLinesTimer = 0;

    // On-screen steering wheel: drag around it to turn, let go and it centres.
    const WHEEL_LOCK = 100;   // degrees of wheel travel for full steering
    let wheelAngle = 0;

    function setWheelAngle(deg) {
      wheelAngle = deg;
      const art = document.getElementById('wheel-art');
      if (art) art.style.transform = `rotate(${deg}deg)`;
      const x = -deg / WHEEL_LOCK;
      input.steer = Math.abs(x) < 0.04 ? 0 : Math.sign(x) * Math.pow(Math.abs(x), 1.25);
    }

    function bindWheel() {
      const wheel = document.getElementById('touch-wheel');
      if (!wheel) return;
      let pointer = null;
      let last = 0;
      const angleAt = (e) => {
        const r = wheel.getBoundingClientRect();
        return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI;
      };
      wheel.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        unlockAudio();
        pointer = e.pointerId;
        last = angleAt(e);
        wheel.setPointerCapture(pointer);
      });
      wheel.addEventListener('pointermove', (e) => {
        if (e.pointerId !== pointer) return;
        const now = angleAt(e);
        const delta = ((now - last + 540) % 360) - 180;
        last = now;
        setWheelAngle(Math.max(-WHEEL_LOCK, Math.min(WHEEL_LOCK, wheelAngle + delta)));
      });
      const release = (e) => {
        if (e.pointerId !== pointer) return;
        pointer = null;
        setWheelAngle(0);
      };
      wheel.addEventListener('pointerup', release);
      wheel.addEventListener('pointercancel', release);
    }

    function initInput() {
      bindWheel();
      const toggleDrawer = (drawerId, arrowId, btnId) => {
        const drawer = document.getElementById(drawerId);
        const arrow = document.getElementById(arrowId);
        const btn = document.getElementById(btnId);
        if (!drawer) return;
        const willOpen = drawer.classList.contains('hidden');
        drawer.classList.toggle('hidden', !willOpen);
        if (arrow) arrow.style.transform = willOpen ? 'rotate(180deg)' : 'rotate(0deg)';
        if (btn) btn.setAttribute('aria-expanded', String(willOpen));
      };

      const toggleLeftDrawer = () => toggleDrawer('left-drawer', 'left-drawer-arrow', 'btn-toggle-left-drawer');
      const toggleRightDrawer = () => toggleDrawer('right-drawer', 'right-drawer-arrow', 'btn-toggle-right-drawer');

      const clearAllDrivingInputs = () => {
        input.forward = false;
        input.backward = false;
        input.left = false;
        input.right = false;
        input.handbrake = false;
        input.nitro = false;
        input.lookBack = false;
        input.steer = 0;
        setWheelAngle(0);
      };

      window.addEventListener('keydown', (e) => {
        unlockAudio();

        // Prevent arrow keys or spacebar from moving a previously dragged HUD range slider while driving
        if (
          document.activeElement &&
          document.activeElement.classList?.contains('hud-slider') &&
          ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)
        ) {
          document.activeElement.blur();
        }

        if (!isGameStarted()) return;

        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
          e.preventDefault();
        }

        if (e.repeat && ['KeyC', 'KeyR', 'KeyM', 'KeyH', 'KeyG', 'KeyL', 'KeyV', 'KeyT', 'KeyN', 'KeyP', 'KeyK', 'KeyO', 'KeyQ', 'KeyF', 'KeyX', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].includes(e.code)) {
          return;
        }

        switch (e.code) {
          case 'KeyW':
          case 'ArrowUp':
            input.forward = true;
            break;
          case 'KeyS':
          case 'ArrowDown':
            input.backward = true;
            break;
          case 'KeyA':
          case 'ArrowLeft':
            input.left = true;
            break;
          case 'KeyD':
          case 'ArrowRight':
            input.right = true;
            break;
          case 'Space':
            input.handbrake = true;
            break;
          case 'ShiftLeft':
          case 'ShiftRight':
            input.nitro = true;
            break;
          case 'KeyB':
            input.lookBack = true;
            break;
          case 'KeyC':
            cycleCameraMode();
            break;
          case 'Digit1':
          case 'Digit2':
          case 'Digit3':
          case 'Digit4':
          case 'Digit5':
          case 'Digit6':
            setCameraMode(Number(e.code.replace('Digit', '')) - 1);
            break;
          case 'KeyM':
            cycleEnvironment();
            break;
          case 'KeyL':
            cycleTimeOfDay();
            break;
          case 'KeyR':
            resetCar();
            showToast('Car & Track Props Reset');
            break;
          case 'KeyH':
            toggleLeftDrawer();
            break;
          case 'KeyG':
            toggleRightDrawer();
            break;
          case 'KeyV':
            toggleAudioMute();
            break;
          case 'KeyT':
            toggleTraffic();
            break;
          case 'KeyN':
            cycleMinimapMode();
            break;
          case 'KeyP':
            toggleTimeAttack();
            break;
          case 'KeyO':
            toggleBloom();
            break;
          case 'KeyQ':
            cyclePreference();
            break;
          case 'KeyF':
            toggleFps();
            break;
          case 'KeyK':
            triggerOrClearPoliceHeat();
            break;
        }
      });

      window.addEventListener('keyup', (e) => {
        switch (e.code) {
          case 'KeyW':
          case 'ArrowUp':
            input.forward = false;
            break;
          case 'KeyS':
          case 'ArrowDown':
            input.backward = false;
            break;
          case 'KeyA':
          case 'ArrowLeft':
            input.left = false;
            break;
          case 'KeyD':
          case 'ArrowRight':
            input.right = false;
            break;
          case 'Space':
            input.handbrake = false;
            break;
          case 'ShiftLeft':
          case 'ShiftRight':
            input.nitro = false;
            break;
          case 'KeyB':
            input.lookBack = false;
            break;
        }
      });

      window.addEventListener('blur', clearAllDrivingInputs);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) clearAllDrivingInputs();
      });

      // Top-Right & Top-Left HUD Buttons
      document.getElementById('btn-camera')?.addEventListener('click', (e) => {
        e.currentTarget.blur();
        cycleCameraMode();
      });

      document.getElementById('btn-map')?.addEventListener('click', (e) => {
        e.currentTarget.blur();
        cycleEnvironment();
      });

      document.querySelectorAll('.tod-btn').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.currentTarget.blur();
          setTimeOfDay(Number(btn.getAttribute('data-tod-idx')), true);
        });
      });

      document.getElementById('btn-toggle-map-floor')?.addEventListener('click', (e) => {
        e.currentTarget.blur();
        toggleCustomMapFloor();
      });

      document.getElementById('btn-reset')?.addEventListener('click', (e) => {
        e.currentTarget.blur();
        resetCar();
        showToast('Car & Track Props Reset');
      });

      document.getElementById('btn-toggle-left-drawer')?.addEventListener('click', (e) => {
        e.currentTarget.blur();
        toggleLeftDrawer();
      });

      document.getElementById('btn-toggle-right-drawer')?.addEventListener('click', (e) => {
        e.currentTarget.blur();
        toggleRightDrawer();
      });

      document.querySelectorAll('.car-class-btn').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.currentTarget.blur();
          setCarClass(btn.getAttribute('data-car-class'));
        });
      });

      document.querySelectorAll('.car-paint-swatch').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.currentTarget.blur();
          setCarPaintColor(btn.getAttribute('data-paint'));
        });
      });

      document.getElementById('btn-audio')?.addEventListener('click', (e) => {
        e.currentTarget.blur();
        toggleAudioMute();
      });

      document.getElementById('btn-traffic')?.addEventListener('click', (e) => {
        e.currentTarget.blur();
        toggleTraffic();
      });

      document.getElementById('btn-time-attack')?.addEventListener('click', (e) => {
        e.currentTarget.blur();
        toggleTimeAttack();
      });

      document.getElementById('btn-police-chase')?.addEventListener('click', (e) => {
        e.currentTarget.blur();
        triggerOrClearPoliceHeat();
      });

      document.getElementById('btn-ghost-toggle')?.addEventListener('click', (e) => {
        e.currentTarget.blur();
        toggleGhostCar();
      });

      document.querySelectorAll('.underglow-btn').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.currentTarget.blur();
          selectUnderglow(btn.getAttribute('data-ug-id'));
        });
      });

      document.querySelectorAll('.flame-btn').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.currentTarget.blur();
          selectFlameStyle(btn.getAttribute('data-flame-id'));
        });
      });

      document.getElementById('minimap-panel')?.addEventListener('click', () => {
        cycleMinimapMode();
      });

      // Direct Camera Quick-Select Pills (1 - 6)
      document.querySelectorAll('#camera-pills .cam-pill').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.currentTarget.blur();
          setCameraMode(Number(btn.getAttribute('data-cam-idx')));
        });
      });

      // Handling Sensitivity & Stability Sliders + 1-Click Presets
      const sensSlider = document.getElementById('slider-sensitivity');
      const stabSlider = document.getElementById('slider-stability');
      const sensValEl = document.getElementById('val-sensitivity');
      const stabValEl = document.getElementById('val-stability');
      const presetButtons = document.querySelectorAll('.handling-preset');

      const clearActivePresetHighlight = () => {
        presetButtons.forEach((b) => b.classList.remove('active'));
      };

      sensSlider?.addEventListener('input', (e) => {
        handlingState.sensitivity = Number(e.target.value);
        if (sensValEl) sensValEl.textContent = `${handlingState.sensitivity}%`;
        clearActivePresetHighlight();
      });

      stabSlider?.addEventListener('input', (e) => {
        handlingState.stability = Number(e.target.value);
        if (stabValEl) stabValEl.textContent = `${handlingState.stability}%`;
        clearActivePresetHighlight();
      });

      presetButtons.forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.currentTarget.blur();
          const key = btn.getAttribute('data-preset');
          const preset = HANDLING_PRESETS[key];
          if (!preset) return;

          handlingState.sensitivity = preset.sensitivity;
          handlingState.stability = preset.stability;
          if (sensSlider) sensSlider.value = String(preset.sensitivity);
          if (stabSlider) stabSlider.value = String(preset.stability);
          if (sensValEl) sensValEl.textContent = `${preset.sensitivity}%`;
          if (stabValEl) stabValEl.textContent = `${preset.stability}%`;

          clearActivePresetHighlight();
          btn.classList.add('active');
          showToast(`Handling Preset: ${btn.textContent}`);
        });
      });

      // Car Size Fine-Tune Slider & Facing Rotation Buttons
      const scaleSlider = document.getElementById('slider-car-scale');
      const scaleValEl = document.getElementById('val-car-scale');

      scaleSlider?.addEventListener('input', (e) => {
        modelFitState.userScalePercent = Number(e.target.value);
        if (scaleValEl) scaleValEl.textContent = `${modelFitState.userScalePercent}%`;
        refreshActiveCarModelTransform();
      });

      // Release focus from range sliders after dragging so Arrow keys only steer the car
      document.querySelectorAll('.hud-slider').forEach((slider) => {
        slider.addEventListener('change', () => slider.blur());
      });

      document.getElementById('btn-rot-90')?.addEventListener('click', (e) => {
        e.currentTarget.blur();
        modelFitState.yawOffsetSteps = (modelFitState.yawOffsetSteps + 1) % 4;
        refreshActiveCarModelTransform();
        showToast(`Car Model Rotated (${modelFitState.yawOffsetSteps * 90}°)`);
      });

      document.getElementById('btn-flip-180')?.addEventListener('click', (e) => {
        e.currentTarget.blur();
        modelFitState.yawOffsetSteps = (modelFitState.yawOffsetSteps + 2) % 4;
        refreshActiveCarModelTransform();
        showToast('Car Model Flipped 180°');
      });

      // Mobile Touch Controls
      const bindTouchButton = (id, inputKey) => {
        const btn = document.getElementById(id);
        if (!btn) return;
        const setPressed = (pressed, ev) => {
          if (ev) ev.preventDefault();
          unlockAudio();
          input[inputKey] = pressed;
          btn.classList.toggle('active', pressed);
        };
        btn.addEventListener('touchstart', (ev) => setPressed(true, ev), { passive: false });
        btn.addEventListener('touchend', (ev) => setPressed(false, ev), { passive: false });
        btn.addEventListener('touchcancel', (ev) => setPressed(false, ev), { passive: false });
        btn.addEventListener('mousedown', (ev) => setPressed(true, ev));
        btn.addEventListener('mouseup', (ev) => setPressed(false, ev));
        btn.addEventListener('mouseleave', () => setPressed(false));
      };

      bindTouchButton('touch-gas', 'forward');
      bindTouchButton('touch-brake', 'backward');
      bindTouchButton('touch-left', 'left');
      bindTouchButton('touch-right', 'right');
      bindTouchButton('touch-handbrake', 'handbrake');
      bindTouchButton('touch-nitro', 'nitro');

      window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
      });
    }

    function updateHUD(dt) {
      const kmh = Math.round(Math.abs(carState.speed) * 3.6);
      if (hudSpeedEl) hudSpeedEl.textContent = String(kmh);

      // Round speedometer: glowing arc + needle
      const gaugeFrac = Math.min(1, kmh / GAUGE_MAX_KMH);
      if (hudGaugeArc) {
        hudGaugeArc.setAttribute('stroke-dasharray', `${(GAUGE_SWEEP_LEN * gaugeFrac).toFixed(1)} 999`);
      }
      if (hudGaugeNeedle) {
        hudGaugeNeedle.setAttribute('transform', `rotate(${(135 + 270 * gaugeFrac).toFixed(1)} 70 70)`);
      }

      // Speed lines: fade in past ~70 km/h, stronger under Nitro
      if (speedLinesEl) {
        const base = Math.max(0, Math.min(1, (kmh - 80) / 110)) * 0.42;
        const target = base + (juiceState.isBoosting ? 0.3 : 0);
        speedLinesEl.style.opacity = target.toFixed(2);
        speedLinesTimer -= dt;
        if (speedLinesTimer <= 0 && target > 0.02) {
          speedLinesTimer = 0.07;
          speedLinesEl.style.transform = `rotate(${((Math.random() - 0.5) * 3).toFixed(2)}deg) scale(1.06)`;
        }
      }

      if (hudNitroBar) {
        hudNitroBar.style.width = `${Math.round(juiceState.nitro)}%`;
      }

      if (hudGearEl) {
        if (carState.isAirborne) {
          hudGearEl.textContent = 'AIR';
          hudGearEl.className = 'text-lg sm:text-xl font-extrabold text-amber-300';
        } else if (input.handbrake) {
          hudGearEl.textContent = 'P';
          hudGearEl.className = 'text-xl sm:text-2xl font-extrabold text-amber-400';
        } else if (carState.speed < -0.4) {
          hudGearEl.textContent = 'R';
          hudGearEl.className = 'text-xl sm:text-2xl font-extrabold text-rose-400';
        } else if (kmh < 2) {
          hudGearEl.textContent = 'N';
          hudGearEl.className = 'text-xl sm:text-2xl font-extrabold text-slate-300';
        } else {
          const gear = getEngineGear().gear;       // the same gear the engine sound is using
          hudGearEl.textContent = `D${gear}`;
          hudGearEl.className = juiceState.isBoosting
            ? 'text-xl sm:text-2xl font-extrabold text-cyan-300'
            : 'text-xl sm:text-2xl font-extrabold text-emerald-400';
        }
      }

      if (hudSpeedCard) {
        if (collisionState.hudFlashTimer > 0) {
          collisionState.hudFlashTimer = Math.max(0, collisionState.hudFlashTimer - dt);
          hudSpeedCard.style.borderColor = 'rgba(248, 113, 113, 0.85)';
        } else if (juiceState.isBoosting) {
          hudSpeedCard.style.borderColor = 'rgba(34, 211, 238, 0.75)';
        } else {
          hudSpeedCard.style.borderColor = 'rgba(255, 255, 255, 0.12)';
        }
      }
    }

export { initInput, updateHUD };
