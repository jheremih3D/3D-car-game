import * as THREE from '../vendor/three/three.module.js';
import { GLTFLoader } from '../vendor/three/addons/loaders/GLTFLoader.js';
import { CONFIG } from './config.js?v=12';
import { scene, sunLight, handlingState, modelFitState, input, carState, lightingState, juiceState, arcadeState, showToast, resolveModelUrl, computeMeshBoundingBox } from './core.js?v=12';
import { evaluateCarRampAndGround, resetDynamicProps, resolveCarCollisions } from './collisions.js?v=12';
import { resetLapTimer } from './effects.js?v=12';
import { snapCameraImmediately } from './camera.js?v=12';

// =========================================================================
    // 8. CAR BUILDER, AUTO-NORMALIZED .GLB LOADER & ARCADE PHYSICS
    // =========================================================================
    function buildCar() {
      scene.add(carState.group);
      carState.group.add(carState.visualMeshRoot);

      const placeholderCar = new THREE.Group();
      carState.placeholderCar = placeholderCar;
      carState.visualMeshRoot.add(placeholderCar);

      const bodyPaintMat = new THREE.MeshPhysicalMaterial({
        color: 0xe11d48,
        roughness: 0.24,
        metalness: 0.35,
        clearcoat: 0.9,
        clearcoatRoughness: 0.12
      });
      carState.bodyPaintMat = bodyPaintMat;
      const darkTrimMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.7
      });
      const cabinGlassMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.15,
        metalness: 0.8,
        transparent: true,
        opacity: 0.45,
        side: THREE.FrontSide
      });
      const headlightMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xfef08a,
        emissiveIntensity: 0.95
      });
      carState.brakeLightMat = new THREE.MeshStandardMaterial({
        color: 0x991b1b,
        emissive: 0xff0000,
        emissiveIntensity: 0.28
      });
      const tireMat = new THREE.MeshStandardMaterial({
        color: 0x171717,
        roughness: 0.85
      });
      const rimMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.3,
        metalness: 0.7
      });

      // Main Lower Chassis
      const chassisMesh = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.56, 4.3), bodyPaintMat);
      chassisMesh.position.set(0, 0.62, 0);
      chassisMesh.castShadow = true;
      chassisMesh.receiveShadow = true;
      placeholderCar.add(chassisMesh);

      // Sculpted Front Hood Line
      const hoodScoop = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 1.35), darkTrimMat);
      hoodScoop.position.set(0, 0.92, 1.25);
      hoodScoop.castShadow = true;
      placeholderCar.add(hoodScoop);

      // Front & Rear Bumpers
      const bumperGeo = new THREE.BoxGeometry(1.96, 0.24, 0.22);
      const frontBumper = new THREE.Mesh(bumperGeo, darkTrimMat);
      frontBumper.position.set(0, 0.44, 2.14);
      placeholderCar.add(frontBumper);

      const rearBumper = new THREE.Mesh(bumperGeo, darkTrimMat);
      rearBumper.position.set(0, 0.44, -2.14);
      placeholderCar.add(rearBumper);

      // Cabin Greenhouse & Roof
      const cabinMesh = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.62, 2.0), cabinGlassMat);
      cabinMesh.position.set(0, 1.21, -0.2);
      cabinMesh.castShadow = true;
      placeholderCar.add(cabinMesh);

      const roofMesh = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 1.85), bodyPaintMat);
      roofMesh.position.set(0, 1.54, -0.22);
      roofMesh.castShadow = true;
      placeholderCar.add(roofMesh);

      // Sport GT Rear Wing (scales taller on Apex Hyper class)
      const rearWing = new THREE.Group();
      const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.07, 0.34), darkTrimMat);
      wingBlade.position.set(0, 1.08, -1.96);
      wingBlade.castShadow = true;
      rearWing.add(wingBlade);
      [-0.62, 0.62].forEach((sx) => {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.22), darkTrimMat);
        strut.position.set(sx, 0.96, -1.96);
        rearWing.add(strut);
      });
      carState.rearWing = rearWing;
      placeholderCar.add(rearWing);

      // Cockpit Dashboard & Wing Mirrors
      const dashMesh = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.22, 0.42), darkTrimMat);
      dashMesh.position.set(0, 1.0, 0.62);
      placeholderCar.add(dashMesh);

      const mirrorGeo = new THREE.BoxGeometry(0.22, 0.14, 0.12);
      const leftMirror = new THREE.Mesh(mirrorGeo, bodyPaintMat);
      leftMirror.position.set(1.04, 1.06, 0.58);
      placeholderCar.add(leftMirror);

      const rightMirror = new THREE.Mesh(mirrorGeo, bodyPaintMat);
      rightMirror.position.set(-1.04, 1.06, 0.58);
      placeholderCar.add(rightMirror);

      // Headlights & Brake Lights
      const lightGeo = new THREE.BoxGeometry(0.36, 0.16, 0.08);
      [-0.64, 0.64].forEach((x) => {
        const hl = new THREE.Mesh(lightGeo, headlightMat);
        hl.position.set(x, 0.68, 2.13);
        placeholderCar.add(hl);

        const tl = new THREE.Mesh(lightGeo, carState.brakeLightMat);
        tl.position.set(x, 0.70, -2.13);
        placeholderCar.add(tl);
      });

      // Active Headlight Beams (illuminates road in Sunset Neon City!)
      carState.headlights.length = 0;
      [-0.6, 0.6].forEach((x) => {
        const spot = new THREE.SpotLight(0xfffbeb, 5.5, 48, Math.PI / 5.2, 0.45, 1.2);
        spot.position.set(x, 0.78, 2.05);
        spot.target.position.set(x * 0.8, 0.1, 18.0);
        spot.visible = false;
        carState.visualMeshRoot.add(spot);
        carState.visualMeshRoot.add(spot.target);
        carState.headlights.push(spot);
      });

      // 4 Rolling Wheels (Front wheels on steering pivots)
      const createWheelAssembly = () => {
        const wheelSpinGroup = new THREE.Group();

        const tireGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 24);
        tireGeo.rotateZ(Math.PI / 2);
        const tire = new THREE.Mesh(tireGeo, tireMat);
        tire.castShadow = true;
        wheelSpinGroup.add(tire);

        const rimGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.29, 16);
        rimGeo.rotateZ(Math.PI / 2);
        const rim = new THREE.Mesh(rimGeo, rimMat);
        wheelSpinGroup.add(rim);

        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.07, 0.40), darkTrimMat);
        wheelSpinGroup.add(spoke);

        carState.wheelMeshes.push(wheelSpinGroup);
        return wheelSpinGroup;
      };

      carState.frontLeftPivot.position.set(0.95, 0.38, 1.32);
      carState.frontLeftPivot.add(createWheelAssembly());
      placeholderCar.add(carState.frontLeftPivot);

      carState.frontRightPivot.position.set(-0.95, 0.38, 1.32);
      carState.frontRightPivot.add(createWheelAssembly());
      placeholderCar.add(carState.frontRightPivot);

      const rearLeftWheel = createWheelAssembly();
      rearLeftWheel.position.set(0.95, 0.38, -1.32);
      placeholderCar.add(rearLeftWheel);

      const rearRightWheel = createWheelAssembly();
      rearRightWheel.position.set(-0.95, 0.38, -1.32);
      placeholderCar.add(rearRightWheel);
    }

    const CAR_CLASSES = {
      gt: {
        label: 'GT Coupe',
        maxForwardSpeed: 38.0,
        acceleration: 23.0,
        nitroSpeedMult: 1.36,
        wingScaleY: 1.0,
        sensitivity: 45,
        stability: 75
      },
      hyper: {
        label: 'Apex Hyper',
        maxForwardSpeed: 46.5,
        acceleration: 29.0,
        nitroSpeedMult: 1.44,
        wingScaleY: 1.45,
        sensitivity: 54,
        stability: 82
      },
      drift: {
        label: 'Drift Spec',
        maxForwardSpeed: 39.5,
        acceleration: 25.5,
        nitroSpeedMult: 1.38,
        wingScaleY: 1.15,
        sensitivity: 72,
        stability: 42
      }
    };

    function getCarClassSpec(classKey) {
      return CAR_CLASSES[classKey] || null;
    }

    // Original driving constants, remembered so every car's tune is applied from the same baseline.
    const BASE_CAR = { ...CONFIG.car };

    /** The real numbers a class + tune produces (also used by the garage's stat bars). */
    function computeTuned(classKey, tune) {
      const spec = CAR_CLASSES[classKey] || CAR_CLASSES.gt;
      const t = { speed: 1, accel: 1, brake: 1, drag: 1, steer: 0, stab: 0, drift: 1, nitro: 1, ...(tune || {}) };
      return {
        spec,
        maxForwardSpeed: spec.maxForwardSpeed * t.speed,
        acceleration: spec.acceleration * t.accel,
        brakingForce: BASE_CAR.brakingForce * t.brake,
        handbrakeForce: BASE_CAR.handbrakeForce * t.brake,
        rollingResistance: BASE_CAR.rollingResistance * t.drag,
        nitroSpeedMult: spec.nitroSpeedMult * t.nitro,
        sensitivity: THREE.MathUtils.clamp(spec.sensitivity + t.steer, 12, 100),
        stability: THREE.MathUtils.clamp(spec.stability + t.stab, 12, 100),
        drift: t.drift
      };
    }

    function getTunedStats(classKey, tune) {
      const v = computeTuned(classKey, tune);
      return { speed: v.maxForwardSpeed, accel: v.acceleration, brake: v.brakingForce, handling: v.sensitivity, grip: v.stability };
    }

    function setCarClass(classKey, quiet = false, tune = null) {
      const spec = CAR_CLASSES[classKey];
      if (!spec) return;
      const v = computeTuned(classKey, tune);

      CONFIG.car.maxForwardSpeed = v.maxForwardSpeed;
      CONFIG.car.acceleration = v.acceleration;
      CONFIG.car.brakingForce = v.brakingForce;
      CONFIG.car.handbrakeForce = v.handbrakeForce;
      CONFIG.car.rollingResistance = v.rollingResistance;
      CONFIG.nitro.speedMultiplier = v.nitroSpeedMult;
      handlingState.sensitivity = v.sensitivity;
      handlingState.stability = v.stability;
      carState.driftMul = v.drift;

      if (carState.rearWing) {
        carState.rearWing.scale.y = spec.wingScaleY;
      }

      const sensSlider = document.getElementById('slider-sensitivity');
      const stabSlider = document.getElementById('slider-stability');
      const sensValEl = document.getElementById('val-sensitivity');
      const stabValEl = document.getElementById('val-stability');
      const classValEl = document.getElementById('val-car-class');

      if (sensSlider) sensSlider.value = String(Math.round(v.sensitivity));
      if (stabSlider) stabSlider.value = String(Math.round(v.stability));
      if (sensValEl) sensValEl.textContent = `${Math.round(v.sensitivity)}%`;
      if (stabValEl) stabValEl.textContent = `${Math.round(v.stability)}%`;
      if (classValEl) classValEl.textContent = spec.label;

      document.querySelectorAll('.car-class-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-car-class') === classKey);
      });

      if (!quiet) showToast(`Car Class: ${spec.label}`);
    }

    function setCarPaintColor(hexCss) {
      if (carState.bodyPaintMat) {
        carState.bodyPaintMat.color.set(hexCss);
      }
      carState.paintHex = hexCss;
      if (carState.catalogBodyMats) {
        carState.catalogBodyMats.forEach((m) => m.color.set(hexCss));
      }
      // lets the AI cars pick colours that differ from the player's
      window.dispatchEvent(new CustomEvent('car-paint-changed', { detail: hexCss }));
      document.querySelectorAll('.car-paint-swatch').forEach((btn) => {
        const isSelected = btn.getAttribute('data-paint') === hexCss;
        btn.classList.toggle('border-2', isSelected);
        btn.classList.toggle('border-white', isSelected);
        btn.classList.toggle('border', !isSelected);
        btn.classList.toggle('border-white/40', !isSelected);
      });
    }

    /**
     * Re-applies live Car Size (%) and Rot 90 / Flip 180 facing adjustments,
     * grounds tires flush on y = 0, and updates the 3-sphere collision hitbox!
     */
    function refreshActiveCarModelTransform() {
      const userMult = modelFitState.userScalePercent / 100;
      const yawRad = modelFitState.yawOffsetSteps * (Math.PI * 0.5);

      if (modelFitState.customModelRoot) {
        const wrapper = modelFitState.customModelRoot;
        const finalScale = modelFitState.baseAutoScale * userMult;
        wrapper.scale.setScalar(finalScale);
        wrapper.rotation.y = yawRad;

        // Temporarily zero world car heading/pitch/roll while measuring axis-aligned bounds
        // so resizing or rotating a .glb mid-drive never skews width/length colliders!
        const savedPos = carState.group.position.clone();
        const savedGroupRot = carState.group.rotation.clone();
        const savedVisRot = carState.visualMeshRoot.rotation.clone();

        carState.group.position.set(0, 0, 0);
        carState.group.rotation.set(0, 0, 0);
        carState.visualMeshRoot.rotation.set(0, 0, 0);
        wrapper.position.set(0, 0, 0);
        carState.group.updateMatrixWorld(true);

        const alignedBox = computeMeshBoundingBox(wrapper);
        const size = new THREE.Vector3();
        alignedBox.getSize(size);

        // Ground bottom of tires flush at local y = 0
        wrapper.position.y = -alignedBox.min.y;

        // Restore car's live world transform immediately
        carState.group.position.copy(savedPos);
        carState.group.rotation.copy(savedGroupRot);
        carState.visualMeshRoot.rotation.copy(savedVisRot);
        carState.group.updateMatrixWorld(true);

        // Fit 3-sphere collider & cockpit camera height proportionally
        const halfW = modelFitState.colliderHalfWidth
          ? modelFitState.colliderHalfWidth * userMult
          : THREE.MathUtils.clamp(size.x * 0.48, 0.65, 2.2);
        const halfL = THREE.MathUtils.clamp(size.z * 0.5, 1.4, 4.2);
        carState.colliderRadius = halfW;
        const sphereSpan = Math.max(0.45, halfL - halfW * 0.82);
        carState.colliderOffsets = [sphereSpan, 0, -sphereSpan];

        CONFIG.camera.cockpitOffset.y = THREE.MathUtils.clamp(size.y * 0.86, 1.05, 2.5);
        CONFIG.camera.hoodOffset.y = THREE.MathUtils.clamp(size.y * 0.72, 0.85, 2.1);
      } else if (carState.placeholderCar) {
        carState.placeholderCar.scale.setScalar(userMult);
        carState.placeholderCar.rotation.y = yawRad;
        carState.colliderRadius = CONFIG.collision.defaultRadius * userMult;
        carState.colliderOffsets = CONFIG.collision.defaultOffsets.map((o) => o * userMult);
        CONFIG.camera.cockpitOffset.y = 1.38 * userMult;
        CONFIG.camera.hoodOffset.y = 1.14 * userMult;
      }
    }

    /**
     * Attaches a loaded glTF/GLB car scene into `carState.visualMeshRoot`,
     * hides the placeholder box car, enables shadows, and auto-normalizes scale
     * to `CONFIG.model.targetCarLength` (4.4m) so centimeter/millimeter exports fit!
     */
    function applyLoadedCarModel(gltfScene, labelName = 'my_car.glb') {
      if (carState.placeholderCar) {
        carState.placeholderCar.visible = false;
      }

      if (modelFitState.customModelRoot) {
        carState.visualMeshRoot.remove(modelFitState.customModelRoot);
        modelFitState.customModelRoot = null;
      }
      // this older loader path has no wheel/paint rigging
      modelFitState.colliderHalfWidth = undefined;
      carState.catalogWheels = [];
      carState.catalogBodyMats = [];

      gltfScene.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });

      // Measure raw model dimensions at identity transform
      gltfScene.position.set(0, 0, 0);
      gltfScene.rotation.set(0, 0, 0);
      gltfScene.scale.set(1, 1, 1);
      const rawBox = computeMeshBoundingBox(gltfScene);
      const rawSize = new THREE.Vector3();
      const rawCenter = new THREE.Vector3();
      rawBox.getSize(rawSize);
      rawBox.getCenter(rawCenter);

      // Center raw mesh horizontally & place tires at y = 0 inside a clean pivot wrapper
      gltfScene.position.set(-rawCenter.x, -rawBox.min.y, -rawCenter.z);

      const pivotWrapper = new THREE.Group();
      pivotWrapper.add(gltfScene);

      const maxHorizontalSpan = Math.max(rawSize.x, rawSize.z, 0.001);
      modelFitState.baseAutoScale = CONFIG.model.autoNormalizeScale
        ? (CONFIG.model.targetCarLength / maxHorizontalSpan)
        : 1.0;

      // If model was exported sideways (wider along X than Z), auto-align along +Z
      if (rawSize.x > rawSize.z * 1.25) {
        modelFitState.yawOffsetSteps = 1;
      } else {
        modelFitState.yawOffsetSteps = 0;
      }

      modelFitState.customModelRoot = pivotWrapper;
      carState.visualMeshRoot.add(pivotWrapper);

      refreshActiveCarModelTransform();
      showToast(`Loaded ${labelName} (Auto-fit to ${CONFIG.model.targetCarLength}m)`);
    }

    /**
     * Installs a car prepared by carlib.js (garage choice): grounded, +Z forward,
     * already scaled to its real length, wheels rigged for spin + steering.
     */
    function applyPreparedCar(inst, label = 'Car') {
      if (carState.placeholderCar) carState.placeholderCar.visible = false;
      if (modelFitState.customModelRoot) {
        carState.visualMeshRoot.remove(modelFitState.customModelRoot);
      }
      const wrapper = new THREE.Group();
      wrapper.add(inst.root);
      modelFitState.customModelRoot = wrapper;
      modelFitState.baseAutoScale = 1.0;
      modelFitState.yawOffsetSteps = 0;
      modelFitState.colliderHalfWidth = inst.halfWidth;
      carState.visualMeshRoot.add(wrapper);
      carState.catalogWheels = inst.wheels;
      carState.catalogWheelRadius = inst.wheelRadius;
      carState.catalogBodyMats = inst.bodyMats;
      refreshActiveCarModelTransform();
    }

    /** Spins the wheels with speed and turns the front pair with the steering. */
    function updateCarWheelVisuals(dt) {
      const wheels = carState.catalogWheels;
      if (!wheels || wheels.length === 0) return;
      const r = Math.max(0.2, (carState.catalogWheelRadius || 0.33) * (modelFitState.userScalePercent / 100));
      const spin = (carState.speed * dt) / r;
      const steer = THREE.MathUtils.clamp(carState.steerAngle || 0, -0.5, 0.5);
      for (const w of wheels) {
        w.spin.rotation.x += spin;
        if (w.isFront) w.steer.rotation.y = steer;
      }
    }

    function loadCustomCarModel() {
      // -----------------------------------------------------------------------
      // TO CHANGE YOUR CAR MODEL PATH OR FILENAME:
      // Edit `CONFIG.model.carUrl` at the top of this script (default: './models/my_car.glb').
      // If your car faces backwards, click "Flip 180°" in the HUD or set:
      //   `modelFitState.yawOffsetSteps = 2;` (which applies rotation.y = Math.PI)
      // -----------------------------------------------------------------------
      const resolvedUrl = resolveModelUrl(CONFIG.model.carUrl);
      if (!resolvedUrl) return;

      const loader = new GLTFLoader();
      loader.load(
        resolvedUrl,
        (gltf) => {
          applyLoadedCarModel(gltf.scene, 'my_car.glb');
        },
        undefined,
        (_err) => {
          console.info('Using placeholder car (./models/my_car.glb not found yet).');
        }
      );
    }

    function initLocalCarGlbPicker() {
      const btn = document.getElementById('btn-load-glb');
      const fileInput = document.getElementById('input-glb-file');
      if (!btn || !fileInput) return;

      btn.addEventListener('click', (e) => {
        e.currentTarget.blur();
        fileInput.click();
      });

      fileInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (ev) => {
          const loader = new GLTFLoader();
          loader.parse(
            ev.target.result,
            '',
            (gltf) => {
              applyLoadedCarModel(gltf.scene, file.name);
            },
            (err) => {
              console.error('Failed to parse car .glb:', err);
              showToast('Could not parse Car .glb file');
            }
          );
        };
        reader.readAsArrayBuffer(file);
      });
    }

    function resetCar() {
      carState.group.position.set(0, 0, 0);
      carState.group.rotation.set(0, 0, 0);
      carState.visualMeshRoot.rotation.set(0, 0, 0);
      carState.speed = 0;
      carState.heading = 0;
      carState.y = 0;
      carState.verticalVel = 0;
      carState.pendingRampLaunchVel = 0;
      carState.isAirborne = false;
      carState.airTime = 0;
      carState.jumpDistance = 0;
      carState.rampSlopePitch = 0;
      carState.steerAngle = 0;
      carState.steerHoldTime = 0;
      carState.isDrifting = false;
      carState.impactJoltPitch = 0;
      carState.impactJoltRoll = 0;
      juiceState.nitro = 100;
      juiceState.isBoosting = false;
      arcadeState.bustedTimer = 0;
      resetDynamicProps();
      resetLapTimer();
      snapCameraImmediately();
    }

    function updateCarPhysics(dt) {
      const cfg = CONFIG.car;
      let isBrakingVisual = false;

      // 0. Nitro Boost Management (Shift or NOS Touch Pedal)
      const wantsNitro = input.nitro && (input.forward || carState.speed > 4.0);
      if (wantsNitro && juiceState.nitro > 1.0) {
        juiceState.isBoosting = true;
        juiceState.nitro = Math.max(0, juiceState.nitro - CONFIG.nitro.drainRate * dt);
      } else {
        juiceState.isBoosting = false;
        const regen = carState.isDrifting
          ? CONFIG.nitro.driftRegenRate
          : CONFIG.nitro.passiveRegenRate;
        juiceState.nitro = Math.min(100, juiceState.nitro + regen * dt);
      }

      const activeMaxSpeed = juiceState.isBoosting
        ? cfg.maxForwardSpeed * CONFIG.nitro.speedMultiplier
        : cfg.maxForwardSpeed;
      const activeAccel = juiceState.isBoosting
        ? cfg.acceleration * CONFIG.nitro.accelMultiplier
        : cfg.acceleration;

      // 1. Throttle, Active Braking, Reverse & Handbrake
      if (input.handbrake && !carState.isAirborne) {
        isBrakingVisual = true;
        if (Math.abs(carState.speed) > 0.1) {
          const decel = cfg.handbrakeForce * dt;
          carState.speed -= Math.sign(carState.speed) * Math.min(Math.abs(carState.speed), decel);
        } else {
          carState.speed = 0;
        }
      } else if (input.forward && !input.backward) {
        if (carState.speed < -0.2) {
          carState.speed += cfg.brakingForce * dt;
          isBrakingVisual = true;
        } else {
          carState.speed = Math.min(activeMaxSpeed, carState.speed + activeAccel * dt);
        }
      } else if (input.backward && !input.forward) {
        if (carState.speed > 0.2) {
          carState.speed -= cfg.brakingForce * dt;
          isBrakingVisual = true;
        } else {
          carState.speed = Math.max(-cfg.maxReverseSpeed, carState.speed - cfg.reverseAccel * dt);
        }
      } else {
        // Smooth coasting drag (plus gentle speed settle if coming off Nitro boost)
        const dragRate = carState.speed > cfg.maxForwardSpeed ? cfg.rollingResistance * 1.8 : cfg.rollingResistance;
        if (Math.abs(carState.speed) > 0.08) {
          const drag = dragRate * dt;
          carState.speed -= Math.sign(carState.speed) * Math.min(Math.abs(carState.speed), drag);
        } else {
          carState.speed = 0;
        }
      }

      // 2. Planted, Customizable Progressive Steering
      const sensNorm = handlingState.sensitivity / 100; // 0.10 .. 1.00
      const stabNorm = handlingState.stability / 100;   // 0.10 .. 1.00

      const maxSteerAngle = THREE.MathUtils.lerp(0.28, 0.62, sensNorm);
      const steerEngageSpeed = THREE.MathUtils.lerp(3.2, 8.8, sensNorm);
      const steerCenterSpeed = THREE.MathUtils.lerp(10.0, 22.0, stabNorm);
      const highSpeedDamping = THREE.MathUtils.lerp(0.34, 0.72, stabNorm);
      const turnRadiusFactor = THREE.MathUtils.lerp(3.1, 2.15, sensNorm);

      const keySteer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
      const rawSteerDir = keySteer || input.steer || 0;   // input.steer = on-screen wheel, -1..1
      if (keySteer !== 0) {
        carState.steerHoldTime = Math.min(0.35, carState.steerHoldTime + dt);
      } else {
        carState.steerHoldTime = 0;
      }

      // Progressive tap ramp so quick A/D taps make gentle lane adjustments instead of jerking
      const progressiveRamp = keySteer !== 0
        ? THREE.MathUtils.clamp(0.35 + (carState.steerHoldTime / 0.24) * 0.65, 0.35, 1.0)
        : (rawSteerDir !== 0 ? 1 : 0);

      const speedRatio = Math.min(1.0, Math.abs(carState.speed) / cfg.maxForwardSpeed);
      const effectiveTargetSteer = rawSteerDir * maxSteerAngle * progressiveRamp * (1.0 - speedRatio * highSpeedDamping);
      const activeLerpRate = rawSteerDir !== 0 ? steerEngageSpeed : steerCenterSpeed;

      carState.steerAngle = THREE.MathUtils.lerp(
        carState.steerAngle,
        effectiveTargetSteer,
        1 - Math.exp(-activeLerpRate * dt)
      );

      // 3. Bicycle Kinematic Yaw Turning (gentle mid-air trim when jumping, crisp turn on asphalt)
      if (Math.abs(carState.speed) > 0.05) {
        const airControlMult = carState.isAirborne ? 0.22 : 1.0;
        const hbTurnBoost = (!carState.isAirborne && input.handbrake && Math.abs(carState.speed) > 5.0) ? 1.28 : 1.0;
        const angularVelocity = (carState.speed / turnRadiusFactor) * Math.tan(carState.steerAngle) * hbTurnBoost * airControlMult;
        carState.heading += angularVelocity * dt;
      }

      // Detect active tire slip / drifting for skid marks, smoke & tire screech audio
      const absSpd = Math.abs(carState.speed);
      const dm = carState.driftMul || 1;      // > 1: this car breaks traction more easily
      carState.isDrifting = !carState.isAirborne && (
        (input.handbrake && absSpd > 3.5) ||
        (absSpd > 24.0 / dm && Math.abs(carState.steerAngle) > 0.24 / dm) ||
        (isBrakingVisual && absSpd > 28.0)
      );

      // 4. Integrate Horizontal Position + Vertical Ramp & Jump Physics
      const forwardX = Math.sin(carState.heading);
      const forwardZ = Math.cos(carState.heading);
      carState.group.position.x += forwardX * carState.speed * dt;
      carState.group.position.z += forwardZ * carState.speed * dt;
      carState.group.rotation.y = carState.heading;

      evaluateCarRampAndGround(dt);

      // 5. Resolve Collisions with Walls, Pillars, Ramp Edges, Cones & Barrels
      resolveCarCollisions(dt);

      // 6. Visual Wheel Spin, Chassis Roll/Pitch (including Ramp & Mid-Air Attitude) & Brake Lights
      carState.frontLeftPivot.rotation.y = carState.steerAngle;
      carState.frontRightPivot.rotation.y = carState.steerAngle;

      carState.wheelRotation += (carState.speed * dt) / 0.38;
      for (const wheel of carState.wheelMeshes) {
        wheel.rotation.x = carState.wheelRotation;
      }

      carState.impactJoltPitch = THREE.MathUtils.lerp(carState.impactJoltPitch, 0, 1 - Math.exp(-10 * dt));
      carState.impactJoltRoll = THREE.MathUtils.lerp(carState.impactJoltRoll, 0, 1 - Math.exp(-10 * dt));

      const targetBodyRoll = carState.steerAngle * speedRatio * 0.07 + carState.impactJoltRoll;
      const accelPitch = carState.isAirborne ? 0 : (isBrakingVisual ? 0.02 : (input.forward ? -0.014 : 0));
      const targetBodyPitch = accelPitch + carState.rampSlopePitch + carState.impactJoltPitch;
      carState.visualMeshRoot.rotation.z = THREE.MathUtils.lerp(carState.visualMeshRoot.rotation.z, targetBodyRoll, 1 - Math.exp(-10 * dt));
      carState.visualMeshRoot.rotation.x = THREE.MathUtils.lerp(carState.visualMeshRoot.rotation.x, targetBodyPitch, 1 - Math.exp(-12 * dt));

      if (carState.brakeLightMat) {
        carState.brakeLightMat.emissiveIntensity = isBrakingVisual ? 2.4 : 0.28;
      }

      // Keep directional sun shadow centered near player car using active Time-of-Day angle
      sunLight.position.set(
        carState.group.position.x + lightingState.sunOffset.x,
        lightingState.sunOffset.y,
        carState.group.position.z + lightingState.sunOffset.z
      );
      sunLight.target.position.copy(carState.group.position);
    }

export { buildCar, setCarClass, getCarClassSpec, getTunedStats, setCarPaintColor, refreshActiveCarModelTransform, applyLoadedCarModel, applyPreparedCar, updateCarWheelVisuals, loadCustomCarModel, initLocalCarGlbPicker, resetCar, updateCarPhysics };
