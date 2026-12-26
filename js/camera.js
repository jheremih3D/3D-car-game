import * as THREE from '../vendor/three/three.module.js';
import { CONFIG } from './config.js?v=14';
import { camera, renderer, input, carState, CAMERA_MODES, orbitState, cameraState, juiceState } from './core.js?v=14';

// =========================================================================
    // 9. 6-ANGLE PRO CAMERA SUITE (Orbit, Look-Back, Dynamic FOV & Shake)
    // =========================================================================
    const _desiredCamPos = new THREE.Vector3();
    const _desiredLookAt = new THREE.Vector3();
    const _currentLookAt = new THREE.Vector3();
    const _localOffset = new THREE.Vector3();

    function syncCameraPillsUI() {
      const pills = document.querySelectorAll('#camera-pills .cam-pill');
      pills.forEach((btn) => {
        const idx = Number(btn.getAttribute('data-cam-idx'));
        btn.classList.toggle('active', idx === cameraState.currentIndex);
      });
      const labelEl = document.getElementById('hud-camera-name');
      if (labelEl) {
        labelEl.textContent = CAMERA_MODES[cameraState.currentIndex].label;
      }
    }

    function setCameraMode(index) {
      if (index < 0 || index >= CAMERA_MODES.length) return;
      cameraState.currentIndex = index;
      cameraState.transitionAlpha = 0.0;
      orbitState.yaw = 0;
      orbitState.pitch = 0;
      syncCameraPillsUI();
    }

    function cycleCameraMode() {
      setCameraMode((cameraState.currentIndex + 1) % CAMERA_MODES.length);
    }

    function initOrbitControls() {
      const dom = renderer.domElement;

      dom.addEventListener('pointerdown', (e) => {
        if (!CAMERA_MODES[cameraState.currentIndex].allowOrbit) return;
        orbitState.isDragging = true;
        orbitState.lastX = e.clientX;
        orbitState.lastY = e.clientY;
        orbitState.idleTimer = 0;
      });

      window.addEventListener('pointermove', (e) => {
        if (!orbitState.isDragging) return;
        const dx = e.clientX - orbitState.lastX;
        const dy = e.clientY - orbitState.lastY;
        orbitState.lastX = e.clientX;
        orbitState.lastY = e.clientY;
        orbitState.yaw -= dx * 0.0075;
        orbitState.pitch = THREE.MathUtils.clamp(orbitState.pitch + dy * 0.005, -0.25, 0.65);
        orbitState.idleTimer = 0;
      });

      window.addEventListener('pointerup', () => {
        orbitState.isDragging = false;
      });

      window.addEventListener('pointercancel', () => {
        orbitState.isDragging = false;
      });

      dom.addEventListener('dblclick', () => {
        orbitState.yaw = 0;
        orbitState.pitch = 0;
      });
    }

    function computeCameraTargets(modeId, outPos, outLook) {
      carState.group.updateMatrixWorld(true);

      const headTurn = carState.steerAngle * 2.2;
      const isReverseLook = input.lookBack;

      if (modeId === 'cockpit') {
        outPos.copy(CONFIG.camera.cockpitOffset).applyMatrix4(carState.visualMeshRoot.matrixWorld);
        outLook.set(
          CONFIG.camera.cockpitLookAhead.x + (isReverseLook ? 0 : headTurn),
          CONFIG.camera.cockpitLookAhead.y,
          isReverseLook ? -CONFIG.camera.cockpitLookAhead.z : CONFIG.camera.cockpitLookAhead.z
        ).applyMatrix4(carState.visualMeshRoot.matrixWorld);
      } else if (modeId === 'hood') {
        outPos.copy(CONFIG.camera.hoodOffset).applyMatrix4(carState.visualMeshRoot.matrixWorld);
        outLook.set(
          CONFIG.camera.hoodLookAhead.x + (isReverseLook ? 0 : headTurn * 0.8),
          CONFIG.camera.hoodLookAhead.y,
          isReverseLook ? -CONFIG.camera.hoodLookAhead.z : CONFIG.camera.hoodLookAhead.z
        ).applyMatrix4(carState.visualMeshRoot.matrixWorld);
      } else if (modeId === 'fender') {
        outPos.copy(CONFIG.camera.fenderOffset).applyMatrix4(carState.visualMeshRoot.matrixWorld);
        outLook.set(
          CONFIG.camera.fenderLookAhead.x,
          CONFIG.camera.fenderLookAhead.y,
          isReverseLook ? -CONFIG.camera.fenderLookAhead.z : CONFIG.camera.fenderLookAhead.z
        ).applyMatrix4(carState.visualMeshRoot.matrixWorld);
      } else if (modeId === 'heli') {
        outPos.copy(CONFIG.camera.heliOffset);
        if (isReverseLook) outPos.z = -outPos.z;
        outPos.applyMatrix4(carState.group.matrixWorld);
        outLook.copy(CONFIG.camera.heliLook).applyMatrix4(carState.group.matrixWorld);
      } else {
        // Chase Close & Chase Far (supports 360-degree drag orbit + Look-Back 'B')
        const baseOffset = modeId === 'chaseFar'
          ? CONFIG.camera.chaseFarOffset
          : CONFIG.camera.chaseCloseOffset;
        const baseLook = modeId === 'chaseFar'
          ? CONFIG.camera.chaseFarLook
          : CONFIG.camera.chaseCloseLook;

        _localOffset.copy(baseOffset);
        if (isReverseLook) {
          _localOffset.z = Math.abs(_localOffset.z) + 1.2;
          outLook.set(0, baseLook.y, -4.5).applyMatrix4(carState.group.matrixWorld);
        } else {
          const totalYaw = orbitState.yaw;
          const dist = Math.hypot(_localOffset.x, _localOffset.z);
          const baseAngle = Math.atan2(_localOffset.x, _localOffset.z);
          _localOffset.x = Math.sin(baseAngle + totalYaw) * dist;
          _localOffset.z = Math.cos(baseAngle + totalYaw) * dist;
          _localOffset.y = Math.max(0.85, _localOffset.y + orbitState.pitch * dist * 0.55);
          outLook.copy(baseLook).applyMatrix4(carState.group.matrixWorld);
        }
        outPos.copy(_localOffset).applyMatrix4(carState.group.matrixWorld);
      }
    }

    function snapCameraImmediately() {
      const mode = CAMERA_MODES[cameraState.currentIndex];
      computeCameraTargets(mode.id, _desiredCamPos, _desiredLookAt);
      camera.position.copy(_desiredCamPos);
      _currentLookAt.copy(_desiredLookAt);
      camera.lookAt(_currentLookAt);
      cameraState.transitionAlpha = 1.0;
      cameraState.dynamicFov = mode.baseFov;
      camera.fov = mode.baseFov;
      camera.updateProjectionMatrix();
    }

    function updateCamera(dt) {
      const mode = CAMERA_MODES[cameraState.currentIndex];

      // Smoothly swing 360 orbit camera back behind the car once driving forward
      if (mode.allowOrbit && !orbitState.isDragging) {
        orbitState.idleTimer += dt;
        if (orbitState.idleTimer > 1.35 && Math.abs(carState.speed) > 2.5) {
          const recenterAlpha = 1 - Math.exp(-3.4 * dt);
          orbitState.yaw = THREE.MathUtils.lerp(orbitState.yaw, 0, recenterAlpha);
          orbitState.pitch = THREE.MathUtils.lerp(orbitState.pitch, 0, recenterAlpha);
        }
      }

      // Dynamic Speed + Nitro FOV Warp
      const speedNorm = THREE.MathUtils.clamp(Math.abs(carState.speed) / CONFIG.car.maxForwardSpeed, 0, 1.35);
      const targetFov = mode.baseFov
        + speedNorm * CONFIG.camera.maxSpeedFovBoost
        + (juiceState.isBoosting ? CONFIG.nitro.fovBoost : 0);
      cameraState.dynamicFov = THREE.MathUtils.lerp(cameraState.dynamicFov, targetFov, 1 - Math.exp(-7.5 * dt));
      if (Math.abs(camera.fov - cameraState.dynamicFov) > 0.02) {
        camera.fov = cameraState.dynamicFov;
        camera.updateProjectionMatrix();
      }

      computeCameraTargets(mode.id, _desiredCamPos, _desiredLookAt);

      if (cameraState.transitionAlpha < 1.0) {
        cameraState.transitionAlpha = Math.min(1.0, cameraState.transitionAlpha + dt * 3.2);
        const smoothStep = 1 - Math.exp(-12 * dt);
        camera.position.lerp(_desiredCamPos, smoothStep);
        _currentLookAt.lerp(_desiredLookAt, smoothStep);
      } else if (mode.id === 'cockpit' || mode.id === 'hood' || mode.id === 'fender') {
        // Rigidly mounted to chassis so hood/fender never jitters at high speed
        camera.position.copy(_desiredCamPos);
        _currentLookAt.lerp(_desiredLookAt, 1 - Math.exp(-22 * dt));
      } else {
        const posAlpha = 1 - Math.exp(-CONFIG.camera.chasePosLerp * dt);
        const lookAlpha = 1 - Math.exp(-CONFIG.camera.chaseRotLerp * dt);
        camera.position.lerp(_desiredCamPos, posAlpha);
        _currentLookAt.lerp(_desiredLookAt, lookAlpha);
      }

      // Collision & Jump Landing Camera Shake
      if (cameraState.shakeIntensity > 0.002) {
        camera.position.x += (Math.random() - 0.5) * cameraState.shakeIntensity;
        camera.position.y += (Math.random() - 0.5) * cameraState.shakeIntensity;
        cameraState.shakeIntensity *= Math.exp(-11 * dt);
      } else {
        cameraState.shakeIntensity = 0;
      }

      camera.lookAt(_currentLookAt);
    }

export { syncCameraPillsUI, setCameraMode, cycleCameraMode, initOrbitControls, snapCameraImmediately, updateCamera };
