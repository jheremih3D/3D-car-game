import * as THREE from '../vendor/three/three.module.js';
import { scene, camera, renderer } from './core.js?v=14';
import { updateAudio } from './audio.js?v=14';
import { initEffects, updateEffects } from './effects.js?v=14';
import { updateDynamicProps, updateSparks } from './collisions.js?v=14';
import { updateTraffic, updateTrafficLights } from './ai.js?v=14';
import { initArcade, updateArcade } from './arcade.js?v=14';
import { initMinimap, updateMinimap } from './minimap.js?v=14';
import { switchEnvironment, loadCustomWorldModel, initLocalWorldGlbPicker } from './world.js?v=14';
import { buildCar, loadCustomCarModel, initLocalCarGlbPicker, updateCarPhysics, updateCarWheelVisuals } from './car.js?v=14';
import { initGarage } from './garage.js?v=14';
import { initOrbitControls, syncCameraPillsUI, updateCamera } from './camera.js?v=14';
import { initInput, updateHUD } from './input.js?v=14';
import { initSky, updateSky } from './sky.js?v=14';
import { initHustle, updateHustle } from './hustle.js?v=14';
import { initSeasonButton } from './season.js?v=14';
import { updateChristmas } from './christmas.js?v=14';
import { updateScenery } from './scenery.js?v=14';
import { initPostFX, renderFrame } from './postfx.js?v=14';
import { initMenu, isInputBlocked, isDrivingPaused } from './menu.js?v=14';
import { initQuality, onFrame } from './quality.js?v=14';
import { initPhoto, isPhotoActive, updatePhoto } from './photo.js?v=14';
import { updateCarLights } from './lights.js?v=14';

// =========================================================================
    // 11. INITIALIZATION & MAIN GAME LOOP
    // =========================================================================
    initSky();
    initQuality();      // before initPostFX so the glow is built once, at the right quality
    initPostFX();
    buildCar();
    initEffects();
    initArcade();
    initMinimap();
    initOrbitControls();
    initInput();
    initLocalCarGlbPicker();
    initLocalWorldGlbPicker();
    switchEnvironment(0, false);
    loadCustomWorldModel();
    syncCameraPillsUI();
    initGarage();
    initHustle();
    initSeasonButton();
    initPhoto();
    initMenu();

    const clock = new THREE.Clock();

    function gameLoop() {
      requestAnimationFrame(gameLoop);

      const dt = Math.min(clock.getDelta(), 0.05);

      // Photo mode: the world is frozen, only the orbit camera and the sky keep moving
      if (isPhotoActive()) {
        updatePhoto(dt);
        updateCarLights(dt);
        updateTrafficLights(dt);
        onFrame(dt);
        updateSky(dt);
        updateAudio(dt);
        renderFrame();
        return;
      }

      const paused = isDrivingPaused();   // title screen / garage: no police, traffic or timers

      if (!paused) {
        updateCarPhysics(dt);
        updateCarWheelVisuals(dt);
        updateTraffic(dt);
        updateArcade(dt);
        updateEffects(dt);
        updateDynamicProps(dt);
        updateSparks(dt);
      }
      updateCarLights(dt);
      updateCamera(dt);
      onFrame(dt);
      updateSky(dt);
      updateScenery(dt);
      updateChristmas(dt);
      if (!paused) updateHustle(dt);
      updateAudio(dt);
      updateMinimap();
      updateHUD(dt);

      if (!isInputBlocked()) renderFrame();   // frozen (blurred) behind the garage to save GPU
    }

    if (document.readyState === 'complete') {
      gameLoop();
    } else {
      window.addEventListener('load', gameLoop);
    }
