import * as THREE from 'three';
import { scene, camera, renderer } from './core.js?v=8';
import { updateAudio } from './audio.js?v=8';
import { initEffects, updateEffects } from './effects.js?v=8';
import { updateDynamicProps, updateSparks } from './collisions.js?v=8';
import { updateTraffic, updateTrafficLights } from './ai.js?v=8';
import { initArcade, updateArcade } from './arcade.js?v=8';
import { initMinimap, updateMinimap } from './minimap.js?v=8';
import { switchEnvironment, loadCustomWorldModel, initLocalWorldGlbPicker } from './world.js?v=8';
import { buildCar, loadCustomCarModel, initLocalCarGlbPicker, updateCarPhysics, updateCarWheelVisuals } from './car.js?v=8';
import { initGarage } from './garage.js?v=8';
import { initOrbitControls, syncCameraPillsUI, updateCamera } from './camera.js?v=8';
import { initInput, updateHUD } from './input.js?v=8';
import { initSky, updateSky } from './sky.js?v=8';
import { updateScenery } from './scenery.js?v=8';
import { initPostFX, renderFrame } from './postfx.js?v=8';
import { initMenu, isInputBlocked } from './menu.js?v=8';
import { initQuality, onFrame } from './quality.js?v=8';
import { initPhoto, isPhotoActive, updatePhoto } from './photo.js?v=8';
import { updateCarLights } from './lights.js?v=8';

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

      updateCarPhysics(dt);
      updateCarWheelVisuals(dt);
      updateCarLights(dt);
      updateTraffic(dt);
      updateArcade(dt);
      updateEffects(dt);
      updateDynamicProps(dt);
      updateSparks(dt);
      updateCamera(dt);
      onFrame(dt);
      updateSky(dt);
      updateScenery(dt);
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
