import * as THREE from 'three';
import { scene, camera, renderer } from './core.js?v=5';
import { updateAudio } from './audio.js?v=5';
import { initEffects, updateEffects } from './effects.js?v=5';
import { updateDynamicProps, updateSparks } from './collisions.js?v=5';
import { updateTraffic } from './ai.js?v=5';
import { initArcade, updateArcade } from './arcade.js?v=5';
import { initMinimap, updateMinimap } from './minimap.js?v=5';
import { switchEnvironment, loadCustomWorldModel, initLocalWorldGlbPicker } from './world.js?v=5';
import { buildCar, loadCustomCarModel, initLocalCarGlbPicker, updateCarPhysics, updateCarWheelVisuals } from './car.js?v=5';
import { initGarage } from './garage.js?v=5';
import { initOrbitControls, syncCameraPillsUI, updateCamera } from './camera.js?v=5';
import { initInput, updateHUD } from './input.js?v=5';
import { initSky, updateSky } from './sky.js?v=5';
import { updateScenery } from './scenery.js?v=5';
import { initPostFX, renderFrame } from './postfx.js?v=5';
import { initMenu, isInputBlocked } from './menu.js?v=5';

// =========================================================================
    // 11. INITIALIZATION & MAIN GAME LOOP
    // =========================================================================
    initSky();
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
    initMenu();

    const clock = new THREE.Clock();

    function gameLoop() {
      requestAnimationFrame(gameLoop);

      const dt = Math.min(clock.getDelta(), 0.05);

      updateCarPhysics(dt);
      updateCarWheelVisuals(dt);
      updateTraffic(dt);
      updateArcade(dt);
      updateEffects(dt);
      updateDynamicProps(dt);
      updateSparks(dt);
      updateCamera(dt);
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
