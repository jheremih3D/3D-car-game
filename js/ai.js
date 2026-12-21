import * as THREE from 'three';
import { carState, aiState, cameraState, showToast } from './core.js?v=8';
import { evaluatePointRampHeight, emitImpactSparks } from './collisions.js?v=8';
import { playCollisionSound } from './audio.js?v=8';
import { createCarLights } from './lights.js?v=8';
import { CAR_CATALOG, isModelReady, onModelReady, instantiateCatalogCar, paintInstance, pickAiColors, pickAiModels } from './carlib.js?v=8';

// =========================================================================
    // 6B. AUTONOMOUS AI RIVAL RACERS & NEON CITY TRAFFIC CARS
    // =========================================================================
    function createAiCarMesh(bodyHex) {
      const group = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: bodyHex,
        roughness: 0.35,
        metalness: 0.3
      });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2, metalness: 0.8 });

      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.54, 4.15), bodyMat);
      chassis.position.y = 0.6;
      chassis.castShadow = true;
      chassis.receiveShadow = true;
      group.add(chassis);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.56, 1.85), glassMat);
      cabin.position.set(0, 1.15, -0.15);
      cabin.castShadow = true;
      group.add(cabin);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.07, 1.72), bodyMat);
      roof.position.set(0, 1.45, -0.15);
      group.add(roof);

      const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      const tlMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      [-0.6, 0.6].forEach((x) => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), hlMat);
        hl.position.set(x, 0.65, 2.08);
        group.add(hl);

        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), tlMat);
        tl.position.set(x, 0.65, -2.08);
        group.add(tl);
      });

      const wheels = [];
      const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 14);
      wheelGeo.rotateZ(Math.PI / 2);
      [
        [0.92, 0.36, 1.25],
        [-0.92, 0.36, 1.25],
        [0.92, 0.36, -1.25],
        [-0.92, 0.36, -1.25]
      ].forEach(([wx, wy, wz]) => {
        const w = new THREE.Mesh(wheelGeo, darkMat);
        w.position.set(wx, wy, wz);
        group.add(w);
        wheels.push(w);
      });

      return { group, wheels };
    }

    function disposeAiPlaceholderOrOwned(root, isGlb) {
      const geos = new Set();
      const mats = new Set();
      root.traverse((o) => {
        if (!isGlb && o.geometry) geos.add(o.geometry);
        if (o.material) {
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
            if (m && (!isGlb || (m.userData && m.userData.instanceOwned))) mats.add(m);
          });
        }
      });
      geos.forEach((g) => g.dispose?.());
      mats.forEach((m) => m.dispose?.());
    }

    function clearTraffic() {
      for (const ai of aiState.cars) {
        if (ai.lights) { ai.lights.dispose(); ai.lights = null; }
        if (ai.group.parent) ai.group.parent.remove(ai.group);
        disposeAiPlaceholderOrOwned(ai.group, Boolean(ai.isGlb));
      }
      aiState.cars.length = 0;
    }

    function spawnEnvironmentTraffic(envId, parentGroup) {
      clearTraffic();

      const configs = envId === 'circuit'
        ? [
            {
              colorHex: 0x38bdf8,
              colorCss: '#38bdf8',
              speed: 24.5,
              startIdx: 1,
              waypoints: [
                [4.2, -140], [4.2, 168], [45, 182],
                [86.5, 168], [86.5, 58], [89.5, 42], [93.5, -2], [90.0, -168],
                [45, -182]
              ]
            },
            {
              colorHex: 0x10b981,
              colorCss: '#34d399',
              speed: 22.0,
              startIdx: 4,
              waypoints: [
                [4.2, -140], [4.2, 168], [45, 182],
                [86.5, 168], [86.5, 58], [89.5, 42], [93.5, -2], [90.0, -168],
                [45, -182]
              ]
            },
            {
              colorHex: 0xf59e0b,
              colorCss: '#fbbf24',
              speed: 26.0,
              startIdx: 7,
              waypoints: [
                [4.2, -140], [4.2, 168], [45, 182],
                [86.5, 168], [86.5, 58], [89.5, 42], [93.5, -2], [90.0, -168],
                [45, -182]
              ]
            },
            {
              colorHex: 0xe11d48,
              colorCss: '#fb7185',
              speed: 23.0,
              startIdx: 0,
              waypoints: [
                [4.2, -140], [4.2, 168], [45, 182],
                [86.5, 168], [86.5, 58], [89.5, 42], [93.5, -2], [90.0, -168],
                [45, -182]
              ]
            },
            {
              colorHex: 0xa855f7,
              colorCss: '#c084fc',
              speed: 25.5,
              startIdx: 3,
              waypoints: [
                [4.2, -140], [4.2, 168], [45, 182],
                [86.5, 168], [86.5, 58], [89.5, 42], [93.5, -2], [90.0, -168],
                [45, -182]
              ]
            },
            {
              colorHex: 0xf8fafc,
              colorCss: '#f1f5f9',
              speed: 21.0,
              startIdx: 5,
              waypoints: [
                [4.2, -140], [4.2, 168], [45, 182],
                [86.5, 168], [86.5, 58], [89.5, 42], [93.5, -2], [90.0, -168],
                [45, -182]
              ]
            },
            {
              colorHex: 0x14b8a6,
              colorCss: '#2dd4bf',
              speed: 24.0,
              startIdx: 8,
              waypoints: [
                [4.2, -140], [4.2, 168], [45, 182],
                [86.5, 168], [86.5, 58], [89.5, 42], [93.5, -2], [90.0, -168],
                [45, -182]
              ]
            }
          ]
        : [
            {
              colorHex: 0x22d3ee,
              colorCss: '#22d3ee',
              speed: 17.5,
              startIdx: 0,
              waypoints: [
                [4.5, 40], [4.5, 160], [80, 160], [80, 60], [4.5, 60]
              ]
            },
            {
              colorHex: 0xf43f5e,
              colorCss: '#fb7185',
              speed: 16.5,
              startIdx: 2,
              waypoints: [
                [-4.5, 160], [-4.5, 60], [-80, 60], [-80, 160]
              ]
            },
            {
              colorHex: 0xa855f7,
              colorCss: '#c084fc',
              speed: 18.5,
              startIdx: 1,
              waypoints: [
                [80, -80], [80, 160], [-80, 160], [-80, -80]
              ]
            },
            {
              colorHex: 0xfacc15,
              colorCss: '#fde047',
              speed: 20.5,
              startIdx: 0,
              waypoints: [
                [84.5, -100], [84.5, 200], [75.5, 200], [75.5, -100]
              ]
            },
            {
              colorHex: 0x34d399,
              colorCss: '#6ee7b7',
              speed: 17.0,
              startIdx: 2,
              waypoints: [
                [-75.5, 60], [-75.5, 160], [-4.5, 160], [-4.5, 60]
              ]
            },
            {
              colorHex: 0xf97316,
              colorCss: '#fdba74',
              speed: 19.0,
              startIdx: 1,
              waypoints: [
                [4.5, 60], [4.5, 160], [75.5, 160], [75.5, 60]
              ]
            }
          ];

      for (const cfg of configs) {
        const { group, wheels } = createAiCarMesh(cfg.colorHex);
        group.visible = aiState.enabled;
        parentGroup.add(group);

        const wp = cfg.waypoints[cfg.startIdx % cfg.waypoints.length];
        const nextWp = cfg.waypoints[(cfg.startIdx + 1) % cfg.waypoints.length];
        const heading = Math.atan2(nextWp[0] - wp[0], nextWp[1] - wp[1]);

        group.position.set(wp[0], 0, wp[1]);
        group.rotation.y = heading;

        aiState.cars.push({
          group,
          wheels,
          waypoints: cfg.waypoints,
          wpIndex: (cfg.startIdx + 1) % cfg.waypoints.length,
          x: wp[0],
          y: 0,
          z: wp[1],
          heading,
          speed: cfg.speed,
          baseSpeed: cfg.speed,
          pushVelX: 0,
          pushVelZ: 0,
          radius: 1.45,
          colorCss: cfg.colorCss
        });
      }
      refreshTrafficModels();
    }

    // ---- Swap the plain box cars for the real .glb models (different model + colour from the player's) ----
    function refreshTrafficModels() {
      const cars = aiState.cars;
      if (cars.length === 0) return;
      const models = pickAiModels(cars.length, carState.catalogId);
      const colours = pickAiColors(cars.length, carState.paintHex);
      cars.forEach((ai, i) => {
        if (ai.isGlb) return;
        if (!isModelReady(models[i])) return;
        const inst = instantiateCatalogCar(models[i], colours[i]);
        if (!inst) return;
        disposeAiPlaceholderOrOwned(ai.group, false);
        while (ai.group.children.length) ai.group.remove(ai.group.children[0]);
        ai.group.add(inst.root);
        ai.wheels = inst.wheels.map((w) => w.spin);
        ai.wheelRadius = inst.wheelRadius;
        ai.radius = THREE.MathUtils.clamp(inst.length * 0.33, 1.2, 1.8);
        ai.inst = inst;
        ai.lights = createCarLights(inst, { player: false });
        inst.root.add(ai.lights.group);
        ai.isGlb = true;
        ai.colorCss = colours[i];
      });
    }

    /** Re-picks AI colours so none match the player's current paint. */
    function recolorTraffic(playerHex) {
      const glbCars = aiState.cars.filter((a) => a.isGlb && a.inst);
      if (glbCars.length === 0) return;
      const colours = pickAiColors(glbCars.length, playerHex || carState.paintHex);
      glbCars.forEach((ai, i) => {
        paintInstance(ai.inst, colours[i]);
        ai.colorCss = colours[i];
      });
    }

    window.addEventListener('car-paint-changed', (e) => recolorTraffic(e.detail));
    onModelReady(() => refreshTrafficModels());

    /** Keeps the lights of the (frozen) traffic in step with the time of day, e.g. in photo mode. */
    function updateTrafficLights(dt) {
      aiState.cars.forEach((ai) => { if (ai.lights) ai.lights.update(dt, { braking: false, reversing: false }); });
    }

    function toggleTraffic() {
      aiState.enabled = !aiState.enabled;
      for (const ai of aiState.cars) {
        ai.group.visible = aiState.enabled;
      }
      const btn = document.getElementById('btn-traffic');
      if (btn) {
        btn.textContent = aiState.enabled ? 'AI: ON' : 'AI: OFF';
        btn.classList.toggle('active', aiState.enabled);
      }
      showToast(aiState.enabled ? 'AI Traffic Enabled' : 'AI Traffic Hidden');
    }

    const _aiSparkPos = new THREE.Vector3();

    function updateTraffic(dt) {
      if (!aiState.enabled || aiState.cars.length === 0) return;

      for (let i = 0; i < aiState.cars.length; i++) {
        const ai = aiState.cars[i];
        const targetWp = ai.waypoints[ai.wpIndex];
        const dx = targetWp[0] - ai.x;
        const dz = targetWp[1] - ai.z;
        const distToWp = Math.hypot(dx, dz);

        if (distToWp < 6.5) {
          ai.wpIndex = (ai.wpIndex + 1) % ai.waypoints.length;
        }

        const desiredHeading = Math.atan2(dx, dz);
        let headingDiff = desiredHeading - ai.heading;
        while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;
        while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;

        ai.heading += THREE.MathUtils.clamp(headingDiff, -2.4 * dt, 2.4 * dt);

        // Gentle spacing behind other AI cars ahead
        let targetSpeed = ai.baseSpeed;
        for (let j = 0; j < aiState.cars.length; j++) {
          if (i === j) continue;
          const other = aiState.cars[j];
          const odx = other.x - ai.x;
          const odz = other.z - ai.z;
          const odist = Math.hypot(odx, odz);
          if (odist < 12.0) {
            const forwardDot = (odx * Math.sin(ai.heading) + odz * Math.cos(ai.heading)) / Math.max(0.1, odist);
            if (forwardDot > 0.78) {
              targetSpeed = Math.min(targetSpeed, other.speed * 0.72);
            }
          }
        }

        const speedBefore = ai.speed;
        ai.speed = THREE.MathUtils.lerp(ai.speed, targetSpeed, 1 - Math.exp(-3.5 * dt));
        // brake lights come on when the car is slowing down noticeably
        if (ai.lights && dt > 0) ai.lights.update(dt, { braking: (speedBefore - ai.speed) / dt > 2.4, reversing: false });

        ai.x += (Math.sin(ai.heading) * ai.speed + ai.pushVelX) * dt;
        ai.z += (Math.cos(ai.heading) * ai.speed + ai.pushVelZ) * dt;
        ai.pushVelX *= Math.exp(-6 * dt);
        ai.pushVelZ *= Math.exp(-6 * dt);

        const rampSample = evaluatePointRampHeight(ai.x, ai.z);
        ai.y = rampSample.height;

        ai.group.position.set(ai.x, ai.y, ai.z);
        ai.group.rotation.y = ai.heading;
        ai.group.rotation.x = rampSample.onRamp ? -rampSample.slopeAngle : 0;

        for (const w of ai.wheels) {
          w.rotation.x += (ai.speed * dt) / (ai.wheelRadius || 0.36);
        }

        // Player-to-AI Car Collision
        if (Math.abs(carState.y - ai.y) < 1.35) {
          const pdx = carState.group.position.x - ai.x;
          const pdz = carState.group.position.z - ai.z;
          const minDist = carState.colliderRadius + ai.radius;
          const pDistSq = pdx * pdx + pdz * pdz;

          if (pDistSq < minDist * minDist && pDistSq > 0.0001) {
            const pDist = Math.sqrt(pDistSq);
            const nx = pdx / pDist;
            const nz = pdz / pDist;
            const overlap = minDist - pDist;

            carState.group.position.x += nx * overlap * 0.65;
            carState.group.position.z += nz * overlap * 0.65;
            ai.x -= nx * overlap * 0.35;
            ai.z -= nz * overlap * 0.35;

            const bumpForce = Math.max(6.0, Math.abs(carState.speed) * 0.65);
            ai.pushVelX -= nx * bumpForce;
            ai.pushVelZ -= nz * bumpForce;
            carState.speed *= 0.82;
            cameraState.shakeIntensity = Math.max(cameraState.shakeIntensity, 0.26);

            _aiSparkPos.set(ai.x + nx * ai.radius, ai.y + 0.6, ai.z + nz * ai.radius);
            emitImpactSparks(_aiSparkPos, 7);
            playCollisionSound(0.45);
          }
        }
      }
    }

export { spawnEnvironmentTraffic, clearTraffic, toggleTraffic, updateTraffic, updateTrafficLights, refreshTrafficModels, recolorTraffic };
