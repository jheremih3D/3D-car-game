import * as THREE from '../vendor/three/three.module.js';
import { carState, aiState, cameraState, showToast } from './core.js?v=14';
import { evaluatePointRampHeight, emitImpactSparks } from './collisions.js?v=14';
import { playCollisionSound } from './audio.js?v=14';
import { createCarLights } from './lights.js?v=14';
import { CAR_CATALOG, isModelReady, onModelReady, instantiateCatalogCar, getEntry, loadCatalogModel, paintInstance, pickAiColors, pickAiModels } from './carlib.js?v=14';

// =========================================================================
    // 6B. AUTONOMOUS AI RIVAL RACERS & NEON CITY TRAFFIC CARS
    // =========================================================================
    // Empty until the real model arrives, so no stand-in box cars are ever shown.
    function createAiCarMesh() {
      return { group: new THREE.Group(), wheels: [] };
    }

    function clearTraffic() {
      for (const ai of aiState.cars) {
        if (ai.group.parent) ai.group.parent.remove(ai.group);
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
                [5.8, -140], [5.8, 168], [45, 182],
                [84.5, 168], [84.5, 58], [89.5, 42], [93.5, -2], [90.0, -168],
                [45, -182]
              ]
            },
            {
              colorHex: 0x10b981,
              colorCss: '#34d399',
              speed: 22.0,
              startIdx: 4,
              waypoints: [
                [5.8, -140], [5.8, 168], [45, 182],
                [84.5, 168], [84.5, 58], [89.5, 42], [93.5, -2], [90.0, -168],
                [45, -182]
              ]
            },
            {
              colorHex: 0xf59e0b,
              colorCss: '#fbbf24',
              speed: 26.0,
              startIdx: 7,
              waypoints: [
                [5.8, -140], [5.8, 168], [45, 182],
                [84.5, 168], [84.5, 58], [89.5, 42], [93.5, -2], [90.0, -168],
                [45, -182]
              ]
            },
            {
              colorHex: 0xe11d48,
              colorCss: '#fb7185',
              speed: 23.0,
              startIdx: 0,
              waypoints: [
                [5.8, -140], [5.8, 168], [45, 182],
                [84.5, 168], [84.5, 58], [89.5, 42], [93.5, -2], [90.0, -168],
                [45, -182]
              ]
            },
            {
              colorHex: 0xa855f7,
              colorCss: '#c084fc',
              speed: 25.5,
              startIdx: 3,
              waypoints: [
                [5.8, -140], [5.8, 168], [45, 182],
                [84.5, 168], [84.5, 58], [89.5, 42], [93.5, -2], [90.0, -168],
                [45, -182]
              ]
            },
            {
              colorHex: 0xf8fafc,
              colorCss: '#f1f5f9',
              speed: 21.0,
              startIdx: 5,
              waypoints: [
                [5.8, -140], [5.8, 168], [45, 182],
                [84.5, 168], [84.5, 58], [89.5, 42], [93.5, -2], [90.0, -168],
                [45, -182]
              ]
            },
            {
              colorHex: 0x14b8a6,
              colorCss: '#2dd4bf',
              speed: 24.0,
              startIdx: 8,
              waypoints: [
                [5.8, -140], [5.8, 168], [45, 182],
                [84.5, 168], [84.5, 58], [89.5, 42], [93.5, -2], [90.0, -168],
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
                [6, 40], [6, 160], [80, 160], [80, 60], [6, 60]
              ]
            },
            {
              colorHex: 0xf43f5e,
              colorCss: '#fb7185',
              speed: 16.5,
              startIdx: 2,
              waypoints: [
                [-6, 160], [-6, 60], [-80, 60], [-80, 160]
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
                [-75.5, 60], [-75.5, 160], [-6, 160], [-6, 60]
              ]
            },
            {
              colorHex: 0xf97316,
              colorCss: '#fdba74',
              speed: 19.0,
              startIdx: 1,
              waypoints: [
                [6, 60], [6, 160], [75.5, 160], [75.5, 60]
              ]
            }
          ];

      const bridgeCars = [-3.5, -9, -3.5, -9].map((x, i) => ({ colorCss: '#38bdf8', speed: 17 + i * 2, startIdx: [0, 1, 2, 3][i],
        waypoints: [[x, -385], [x, -130], [x, 130], [x, 385]] }));
      const limit = window.matchMedia('(pointer: coarse)').matches ? 5 : configs.length;
      for (const cfg of (envId === 'bridge' ? bridgeCars : configs).slice(0, limit)) {
        const { group, wheels } = createAiCarMesh();
        group.visible = aiState.enabled;
        parentGroup.add(group);

        const wp = cfg.waypoints[cfg.startIdx % cfg.waypoints.length];
        const nextWp = cfg.waypoints[(cfg.startIdx + 1) % cfg.waypoints.length];
        const heading = Math.atan2(nextWp[0] - wp[0], nextWp[1] - wp[1]);

        group.position.set(wp[0], 0, wp[1]);
        group.rotation.y = heading;

        aiState.cars.push({
          envId,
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
      if (cars[0].envId !== 'circuit') { models[1] = 'danfo'; models[3] = 'keke'; loadCatalogModel('danfo'); loadCatalogModel('keke'); }
      const colours = pickAiColors(cars.length, carState.paintHex);
      cars.forEach((ai, i) => {
        if (ai.isGlb) return;
        if (!isModelReady(models[i])) return;
        const paint = getEntry(models[i]).defaultPaint || colours[i];
        const inst = instantiateCatalogCar(models[i], paint);
        if (!inst) return;
        ai.group.add(inst.root);
        ai.wheels = inst.wheels.map((w) => w.spin);
        ai.wheelRadius = inst.wheelRadius;
        ai.radius = THREE.MathUtils.clamp(inst.length * 0.33, 1.2, 1.8);
        ai.inst = inst;
        ai.lights = createCarLights(inst, { player: false });
        inst.root.add(ai.lights.group);
        ai.isGlb = true;
        ai.colorCss = paint;
        ai.fixedPaint = !!getEntry(models[i]).defaultPaint;
        if (window.matchMedia('(pointer: coarse)').matches) inst.root.traverse((o) => { o.castShadow = false; });
      });
    }

    /** Re-picks AI colours so none match the player's current paint. */
    function recolorTraffic(playerHex) {
      const glbCars = aiState.cars.filter((a) => a.isGlb && a.inst && !a.fixedPaint);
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
        if (!ai.isGlb) continue;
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
