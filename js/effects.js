import * as THREE from '../vendor/three/three.module.js';
import { scene, carState, envState, juiceState, arcadeState, showToast } from './core.js?v=10';
import { playLapChime } from './audio.js?v=10';
import { ENVIRONMENTS } from './world.js?v=10';

// =========================================================================
    // 5. NITRO FLAMES, TIRE SKID MARKS, DRIFT SMOKE & CIRCUIT LAP TIMER
    // =========================================================================
    const skidPool = [];
    let skidCursor = 0;
    let skidSpawnAccum = 0;

    const smokePool = [];
    let smokeCursor = 0;
    let smokeSpawnAccum = 0;

    const _rearLeftWorld = new THREE.Vector3();
    const _rearRightWorld = new THREE.Vector3();

    function initEffects() {
      // Twin Exhaust Nitro Flames attached to car visual root
      const flameGeo = new THREE.ConeGeometry(0.13, 0.72, 10);
      flameGeo.rotateX(-Math.PI / 2);
      const flameMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.88
      });

      const leftFlame = new THREE.Mesh(flameGeo, flameMat);
      leftFlame.position.set(0.46, 0.42, -2.35);
      leftFlame.visible = false;
      carState.visualMeshRoot.add(leftFlame);
      juiceState.flameLeft = leftFlame;

      const rightFlame = new THREE.Mesh(flameGeo, flameMat);
      rightFlame.position.set(-0.46, 0.42, -2.35);
      rightFlame.visible = false;
      carState.visualMeshRoot.add(rightFlame);
      juiceState.flameRight = rightFlame;

      // Asphalt Tire Skid Mark Quad Pool
      const skidGeo = new THREE.PlaneGeometry(0.28, 0.78);
      skidGeo.rotateX(-Math.PI / 2);
      const skidMat = new THREE.MeshBasicMaterial({
        color: 0x090d16,
        transparent: true,
        opacity: 0.52,
        depthWrite: false
      });
      for (let i = 0; i < 240; i++) {
        const mark = new THREE.Mesh(skidGeo, skidMat);
        mark.visible = false;
        scene.add(mark);
        skidPool.push(mark);
      }

      // 3D Drift Smoke Puff Pool
      const smokeGeo = new THREE.SphereGeometry(0.28, 8, 8);
      for (let i = 0; i < 56; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: 0xe2e8f0,
          transparent: true,
          opacity: 0.0
        });
        const puff = new THREE.Mesh(smokeGeo, mat);
        puff.visible = false;
        scene.add(puff);
        smokePool.push({
          mesh: puff,
          vel: new THREE.Vector3(),
          life: 0,
          maxLife: 0.65
        });
      }
    }

    function clearSkidMarks() {
      for (const mark of skidPool) {
        mark.visible = false;
      }
    }

    function spawnSkidPair() {
      carState.group.updateMatrixWorld();
      _rearLeftWorld.set(0.88, 0.032, -1.32).applyMatrix4(carState.group.matrixWorld);
      _rearRightWorld.set(-0.88, 0.032, -1.32).applyMatrix4(carState.group.matrixWorld);

      [_rearLeftWorld, _rearRightWorld].forEach((pos) => {
        const mark = skidPool[skidCursor];
        skidCursor = (skidCursor + 1) % skidPool.length;
        mark.position.set(pos.x, 0.032, pos.z);
        mark.rotation.y = carState.heading;
        mark.visible = true;
      });
    }

    // ---- Drift sparks: hot orange streaks thrown off the rear wheels ----
    const driftSparkPool = [];
    let driftSparkCursor = 0;
    let driftSparkAccum = 0;
    const _sparkWheel = new THREE.Vector3();

    function spawnDriftSparks() {
      if (driftSparkPool.length === 0) {
        const geo = new THREE.BoxGeometry(0.05, 0.05, 0.3);
        for (let i = 0; i < 40; i++) {
          // values above 1.0 = HDR, so the sparks bloom when Glow FX is on
          const color = new THREE.Color(i % 3 === 0 ? 0xfacc15 : 0xfb923c).multiplyScalar(2.6);
          const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }));
          mesh.visible = false;
          scene.add(mesh);
          driftSparkPool.push({ mesh, vel: new THREE.Vector3(), life: 0, maxLife: 0.3 });
        }
      }

      carState.group.updateMatrixWorld();
      const fx = Math.sin(carState.heading);
      const fz = Math.cos(carState.heading);

      for (const side of [0.88, -0.88]) {
        _sparkWheel.set(side, 0.12, -1.32).applyMatrix4(carState.group.matrixWorld);
        for (let k = 0; k < 2; k++) {
          const p = driftSparkPool[driftSparkCursor];
          driftSparkCursor = (driftSparkCursor + 1) % driftSparkPool.length;
          p.mesh.position.copy(_sparkWheel);
          p.mesh.rotation.y = carState.heading;
          p.mesh.scale.setScalar(1);
          p.mesh.visible = true;
          const back = 2.5 + Math.random() * 4.5;
          const out = (Math.random() - 0.5) * 5 + Math.sign(side) * 1.2;
          p.vel.set(
            -fx * back + fz * out,
            1.2 + Math.random() * 3.2,
            -fz * back - fx * out
          );
          p.life = 0;
          p.maxLife = 0.22 + Math.random() * 0.26;
        }
      }
    }

    function updateDriftSparks(dt) {
      for (const p of driftSparkPool) {
        if (!p.mesh.visible) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.mesh.visible = false;
          continue;
        }
        p.vel.y -= 14 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        if (p.mesh.position.y < 0.02) {
          p.mesh.position.y = 0.02;
          p.vel.y = Math.abs(p.vel.y) * 0.3;
        }
        p.mesh.scale.setScalar(1 - p.life / p.maxLife);
      }
    }

    function spawnDriftSmoke() {
      [_rearLeftWorld, _rearRightWorld].forEach((pos) => {
        const p = smokePool[smokeCursor];
        smokeCursor = (smokeCursor + 1) % smokePool.length;
        p.mesh.position.set(
          pos.x + (Math.random() - 0.5) * 0.25,
          0.22,
          pos.z + (Math.random() - 0.5) * 0.25
        );
        p.mesh.scale.setScalar(0.65);
        p.mesh.material.opacity = 0.42;
        p.mesh.visible = true;
        p.vel.set((Math.random() - 0.5) * 1.4, 1.1 + Math.random() * 0.9, (Math.random() - 0.5) * 1.4);
        p.life = 0;
        p.maxLife = 0.55 + Math.random() * 0.25;
      });
    }

    function formatLapSeconds(sec) {
      return `${sec.toFixed(2).padStart(5, '0')}s`;
    }

    function resetLapTimer() {
      juiceState.lapActive = false;
      juiceState.lapTime = 0;
      juiceState.checkpointPassed = false;
      juiceState.lastCarZ = carState.group.position.z;

      const curEl = document.getElementById('hud-lap-current');
      const secEl = document.getElementById('hud-lap-sector');
      if (curEl) curEl.textContent = '00.00s';
      if (secEl) secEl.textContent = 'START';
    }

    function updateLapTimer(dt) {
      const lapCard = document.getElementById('hud-lap-card');
      const activeEnv = ENVIRONMENTS[envState.currentIndex];
      const isCircuit = activeEnv && activeEnv.id === 'circuit';

      if (lapCard) {
        lapCard.classList.toggle('hidden', !isCircuit);
      }
      if (!isCircuit) return;

      const px = carState.group.position.x;
      const pz = carState.group.position.z;

      if (juiceState.lapActive) {
        juiceState.lapTime += dt;
        const curEl = document.getElementById('hud-lap-current');
        if (curEl) curEl.textContent = formatLapSeconds(juiceState.lapTime);
      }

      // Backstretch checkpoint sector (x around 90, z near 0)
      if (juiceState.lapActive && !juiceState.checkpointPassed && Math.abs(px - 90) < 16 && Math.abs(pz) < 25) {
        juiceState.checkpointPassed = true;
        const secEl = document.getElementById('hud-lap-sector');
        if (secEl) secEl.textContent = 'SPLIT OK';
        showToast('Sector Split Passed!');
      }

      // Crossing Start/Finish line at z = 18 on Main Straight (x within [-12, 12])
      if (Math.abs(px) < 12 && juiceState.lastCarZ < 18 && pz >= 18) {
        if (!juiceState.lapActive) {
          juiceState.lapActive = true;
          juiceState.lapTime = 0;
          juiceState.checkpointPassed = false;
          arcadeState.ghostLapStarted = true;
          const secEl = document.getElementById('hud-lap-sector');
          if (secEl) secEl.textContent = 'LAP LIVE';
          showToast('Lap Timer Started!');
        } else if (juiceState.checkpointPassed && juiceState.lapTime > 4.0) {
          const finishedTime = juiceState.lapTime;
          if (juiceState.bestLap === null || finishedTime < juiceState.bestLap) {
            juiceState.bestLap = finishedTime;
            arcadeState.ghostLapCompletedTime = finishedTime;
            const bestEl = document.getElementById('hud-lap-best');
            if (bestEl) bestEl.textContent = formatLapSeconds(finishedTime);
            showToast(`New Best Lap: ${formatLapSeconds(finishedTime)}! (Ghost Saved)`);
          } else {
            showToast(`Lap Complete: ${formatLapSeconds(finishedTime)}`);
          }
          playLapChime();
          juiceState.lapTime = 0;
          juiceState.checkpointPassed = false;
          arcadeState.ghostLapStarted = true;
          const secEl = document.getElementById('hud-lap-sector');
          if (secEl) secEl.textContent = 'LAP LIVE';
        }
      }

      juiceState.lastCarZ = pz;
    }

    function updateEffects(dt) {
      // Flickering Nitro Exhaust Flames (scales cleanly with any car size or .glb!)
      if (juiceState.flameLeft && juiceState.flameRight) {
        const showFlames = juiceState.isBoosting;
        juiceState.flameLeft.visible = showFlames;
        juiceState.flameRight.visible = showFlames;
        if (showFlames) {
          const rearZ = -(Math.abs(carState.colliderOffsets[0]) + carState.colliderRadius * 0.98);
          juiceState.flameLeft.position.z = rearZ;
          juiceState.flameRight.position.z = rearZ;
          const flicker = 0.85 + Math.random() * 0.55;
          juiceState.flameLeft.scale.set(1, 1, flicker);
          juiceState.flameRight.scale.set(1, 1, flicker);
        }
      }

      // Skid marks & Drift smoke
      if (carState.isDrifting && Math.abs(carState.speed) > 3.5) {
        skidSpawnAccum += Math.abs(carState.speed) * dt;
        if (skidSpawnAccum >= 0.65) {
          skidSpawnAccum = 0;
          spawnSkidPair();
        }

        smokeSpawnAccum += dt;
        if (smokeSpawnAccum >= 0.045) {
          smokeSpawnAccum = 0;
          spawnDriftSmoke();
        }

        if (Math.abs(carState.speed) > 9 && !carState.isAirborne) {
          driftSparkAccum += dt;
          if (driftSparkAccum >= 0.04) {
            driftSparkAccum = 0;
            spawnDriftSparks();
          }
        }
      }

      updateDriftSparks(dt);

      // Animate active smoke particles
      for (const p of smokePool) {
        if (!p.mesh.visible) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.mesh.visible = false;
          continue;
        }
        const t = p.life / p.maxLife;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.scale.setScalar(0.65 + t * 1.9);
        p.mesh.material.opacity = 0.38 * (1 - t);
      }

      updateLapTimer(dt);
    }

export { initEffects, updateEffects, resetLapTimer, clearSkidMarks };
