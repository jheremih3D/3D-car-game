import * as THREE from 'three';
import { scene, camera, renderer } from './core.js';
import { updateAudio } from './audio.js';
import { initEffects, updateEffects } from './effects.js';
import { updateDynamicProps, updateSparks } from './collisions.js';
import { updateTraffic } from './ai.js';
import { initArcade, updateArcade } from './arcade.js';
import { initMinimap, updateMinimap } from './minimap.js';
import { switchEnvironment, loadCustomWorldModel, initLocalWorldGlbPicker } from './world.js';
import { buildCar, loadCustomCarModel, initLocalCarGlbPicker, updateCarPhysics } from './car.js';
import { initOrbitControls, syncCameraPillsUI, updateCamera } from './camera.js';
import { initInput, updateHUD } from './input.js';
import { initSky, updateSky } from './sky.js';
import { initPostFX, renderFrame } from './postfx.js';
import { initMenu } from './menu.js';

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
    loadCustomCarModel();
    loadCustomWorldModel();
    syncCameraPillsUI();
    initMenu();

    const clock = new THREE.Clock();

    function gameLoop() {
      requestAnimationFrame(gameLoop);

      const dt = Math.min(clock.getDelta(), 0.05);

      updateCarPhysics(dt);
      updateTraffic(dt);
      updateArcade(dt);
      updateEffects(dt);
      updateDynamicProps(dt);
      updateSparks(dt);
      updateCamera(dt);
      updateSky();
      updateAudio(dt);
      updateMinimap();
      updateHUD(dt);

      renderFrame();
    }

    if (document.readyState === 'complete') {
      gameLoop();
    } else {
      window.addEventListener('load', gameLoop);
    }
