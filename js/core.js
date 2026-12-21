import * as THREE from 'three';
import { CONFIG } from './config.js?v=8';

// =========================================================================
    // 2. SHARED GAME STATE, SCENE, RENDERER & HELPERS
    // =========================================================================
    const handlingState = {
      sensitivity: CONFIG.car.defaultSensitivity,
      stability: CONFIG.car.defaultStability
    };

    const HANDLING_PRESETS = {
      smooth: { sensitivity: 28, stability: 90 },
      planted: { sensitivity: 45, stability: 75 },
      arcade: { sensitivity: 74, stability: 46 }
    };

    const modelFitState = {
      baseAutoScale: 1.0,
      userScalePercent: CONFIG.model.defaultScalePercent,
      yawOffsetSteps: 0,           // multiples of 90 deg (Math.PI / 2)
      centerOffset: new THREE.Vector3(),
      rawSize: new THREE.Vector3(1.9, 1.5, 4.3),
      customModelRoot: null
    };

    const input = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      handbrake: false,
      nitro: false,
      lookBack: false
    };

    const carState = {
      group: new THREE.Group(),
      visualMeshRoot: new THREE.Group(),
      placeholderCar: null,
      frontLeftPivot: new THREE.Group(),
      frontRightPivot: new THREE.Group(),
      wheelMeshes: [],
      brakeLightMat: null,
      bodyPaintMat: null,
      rearWing: null,
      headlights: [],

      // Physics & collision variables
      speed: 0,
      heading: 0,
      moveHeading: 0,
      slipAngle: 0,
      y: 0,
      verticalVel: 0,
      pendingRampLaunchVel: 0,
      isAirborne: false,
      airTime: 0,
      jumpDistance: 0,
      rampSlopePitch: 0,
      steerAngle: 0,
      steerHoldTime: 0,
      wheelRotation: 0,
      isDrifting: false,
      impactJoltPitch: 0,
      impactJoltRoll: 0,
      colliderRadius: CONFIG.collision.defaultRadius,
      colliderOffsets: [...CONFIG.collision.defaultOffsets]
    };

    const collisionState = {
      staticBoxes: [],       // { minX, maxX, minZ, maxZ, height }
      staticCylinders: [],   // { x, z, radius, height }
      ramps: [],             // { x, z, width, length, height, dirX, dirZ, minX, maxX, minZ, maxZ, slopeAngle }
      dynamicProps: [],      // { mesh, spawnPos, spawnRotY, vel, angVel, radius, halfHeight, hit, active }
      sparks: [],            // { mesh, vel, life, maxLife }
      propsHitCount: 0,
      lastSparkTime: 0,
      hudFlashTimer: 0
    };

    const aiState = {
      enabled: true,
      cars: []               // { group, wheels, waypoints, wpIndex, x, y, z, heading, speed, baseSpeed, pushVelX, pushVelZ, radius, colorCss }
    };

    const minimapState = {
      modeIndex: 0,          // 0 = 125m Close, 1 = 240m Wide, 2 = Hidden
      ranges: [125, 240, 0]
    };

    const CAMERA_MODES = [
      { id: 'cockpit', label: 'Cockpit (1st Person)', baseFov: 68, allowOrbit: false },
      { id: 'hood', label: 'Hood / Bonnet Cam', baseFov: 66, allowOrbit: false },
      { id: 'chaseClose', label: 'Chase Close (3rd Person)', baseFov: 60, allowOrbit: true },
      { id: 'chaseFar', label: 'Chase Far (3rd Person)', baseFov: 58, allowOrbit: true },
      { id: 'fender', label: 'Fender Action Cam', baseFov: 70, allowOrbit: false },
      { id: 'heli', label: 'Helicopter Top-Down', baseFov: 54, allowOrbit: false }
    ];

    const orbitState = {
      isDragging: false,
      lastX: 0,
      lastY: 0,
      yaw: 0,
      pitch: 0,
      idleTimer: 0
    };

    const cameraState = {
      currentIndex: 2,          // 2 = Chase Close (3rd person, behind and above the car)
      transitionAlpha: 1.0,
      shakeIntensity: 0,
      dynamicFov: 68
    };

    const envState = {
      currentIndex: 0,
      worldGroup: new THREE.Group(),
      customWorldScene: null,
      fallbackGroundMesh: null
    };

    const lightingState = {
      presetIndex: 0, // 0 = Day, 1 = Sunset, 2 = Night
      customMapFloorVisible: true,
      sunOffset: new THREE.Vector3(45, 75, 35)
    };

    const juiceState = {
      nitro: 100,
      isBoosting: false,
      flameLeft: null,
      flameRight: null,
      lapActive: false,
      lapTime: 0,
      bestLap: null,
      checkpointPassed: false,
      lastCarZ: 0
    };

    const arcadeState = {
      cash: 300,
      bestComboScore: 0,
      bestSpeedTrapKmh: 0,
      longestJumpM: 0,
      bestTimeAttackRings: 0,
      unlockedUnderglows: ['off'],
      activeUnderglow: 'off',
      unlockedFlames: ['blue'],
      activeFlame: 'blue',

      // Live Stunt & Drift Combo state
      comboScore: 0,
      comboMult: 1,
      comboTimer: 0,
      comboMaxTime: 3.2,
      comboLabel: '',
      comboStepAccum: 0,
      comboBroken: false,
      pendingEvents: [],
      lastJumpMeters: 0,

      // Checkpoint Time-Attack Blitz state
      timeAttackActive: false,
      timeAttackTimer: 0,
      timeAttackRings: 0,
      checkpointPos: new THREE.Vector3(),
      checkpointIndex: 0,

      // Wanted Police Pursuit state
      heatPoints: 0,
      heatLevel: 0,          // 0 .. 5 stars
      escapeTimer: 0,
      bustedTimer: 0,
      cops: [],              // active police interceptor units
      nearestCopDist: 999,
      sirenPhase: 0,

      // Roadside Speed Traps
      speedTraps: [],        // { x, z, flashMesh, flashTimer, cooldown }

      // Best-Lap Ghost Replay state
      ghostEnabled: true,
      ghostLapStarted: false,
      ghostLapCompletedTime: null
    };

    function queueArcadeEvent(type, points, label) {
      arcadeState.pendingEvents.push({ type, points, label });
    }

    let toastTimeoutId = null;
    function showToast(message) {
      const toast = document.getElementById('hud-toast');
      if (!toast) return;
      toast.textContent = message;
      toast.classList.remove('opacity-0', '-translate-y-2');
      toast.classList.add('opacity-100', 'translate-y-0');

      if (toastTimeoutId) clearTimeout(toastTimeoutId);
      toastTimeoutId = setTimeout(() => {
        toast.classList.add('opacity-0', '-translate-y-2');
        toast.classList.remove('opacity-100', 'translate-y-0');
      }, 2500);
    }

    /**
     * Safely resolves relative `.glb` URLs on HTTP/HTTPS servers (like GitHub Pages
     * or localhost) while returning `null` inside sandboxed `blob:` or `file:` frames
     * so `GLTFLoader` never throws `TypeError: Failed to parse URL`.
     */
    function resolveModelUrl(relativePath) {
      if (!relativePath) return null;
      if (/^https?:\/\//i.test(relativePath)) return relativePath;
      const protocol = window.location.protocol;
      if (protocol !== 'http:' && protocol !== 'https:') {
        return null;
      }
      try {
        return new URL(relativePath, window.location.href).href;
      } catch (_err) {
        return null;
      }
    }

    /**
     * Computes an accurate mesh-only world bounding box (ignoring empty helper nodes
     * or distant stray lights inside exported Blender/Sketchfab `.glb` files).
     */
    function computeMeshBoundingBox(rootObject) {
      rootObject.updateWorldMatrix(true, true);
      const box = new THREE.Box3();
      const tempBox = new THREE.Box3();
      let hasMesh = false;

      rootObject.traverse((child) => {
        if (child.isMesh && child.geometry) {
          if (!child.geometry.boundingBox) {
            child.geometry.computeBoundingBox();
          }
          tempBox.copy(child.geometry.boundingBox).applyMatrix4(child.matrixWorld);
          box.union(tempBox);
          hasMesh = true;
        }
      });

      if (!hasMesh) {
        box.setFromObject(rootObject);
      }
      return box;
    }

    // Core Three.js Scene, Camera, Renderer & Lights
    const container = document.getElementById('canvas-container');
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87b8de);
    scene.fog = new THREE.Fog(0x87b8de, 95, 360);
    scene.add(envState.worldGroup);

    const camera = new THREE.PerspectiveCamera(
      68,
      window.innerWidth / window.innerHeight,
      0.1,
      550
    );

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    // Procedural Sky Reflection Map so metallic clearcoat paint & glass reflect the sky
    (() => {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envScene = new THREE.Scene();
      const skyDome = new THREE.Mesh(
        new THREE.SphereGeometry(40, 24, 16),
        new THREE.MeshBasicMaterial({ color: 0xbae6fd, side: THREE.BackSide })
      );
      const groundDisc = new THREE.Mesh(
        new THREE.CircleGeometry(40, 24),
        new THREE.MeshBasicMaterial({ color: 0x334155 })
      );
      groundDisc.rotation.x = -Math.PI / 2;
      groundDisc.position.y = -2;
      envScene.add(skyDome, groundDisc);
      scene.environment = pmrem.fromScene(envScene, 0.04).texture;
      scene.environmentIntensity = 0.65;
      pmrem.dispose();
    })();

    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x334155, 0.85);
    hemiLight.position.set(0, 60, 0);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.55);
    sunLight.position.set(45, 75, 35);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 230;
    const shadowExtent = 80;
    sunLight.shadow.camera.left = -shadowExtent;
    sunLight.shadow.camera.right = shadowExtent;
    sunLight.shadow.camera.top = shadowExtent;
    sunLight.shadow.camera.bottom = -shadowExtent;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);
    scene.add(sunLight.target);

export {
  handlingState, HANDLING_PRESETS, modelFitState, input,
  carState, collisionState, aiState, minimapState, CAMERA_MODES, orbitState,
  cameraState, envState, lightingState, juiceState, arcadeState, queueArcadeEvent,
  showToast, resolveModelUrl, computeMeshBoundingBox,
  container, scene, camera, renderer, hemiLight, sunLight
};
