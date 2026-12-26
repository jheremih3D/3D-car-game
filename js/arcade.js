import * as THREE from '../vendor/three/three.module.js';
import { scene, carState, collisionState, aiState, cameraState, juiceState, arcadeState, showToast } from './core.js?v=14';
import { evaluatePointRampHeight, emitImpactSparks } from './collisions.js?v=14';
import { playCollisionSound, playArcadeChime } from './audio.js?v=14';
import { resetCar } from './car.js?v=14';
import { createGlowSpriteTexture, createPoliceDecalTexture } from './textures.js?v=14';

// =========================================================================
    // 6D. ARCADE HOOKS: COMBOS, TIME-ATTACK, POLICE PURSUIT, GHOST & GARAGE
    // =========================================================================
    const ARCADE_SAVE_KEY = 'three_car_arcade_save_v1';

    const UNDERGLOW_CATALOG = {
      off:  { label: 'Off',  cost: 0,   hex: 0x000000 },
      cyan: { label: 'Cyan', cost: 250, hex: 0x22d3ee },
      pink: { label: 'Pink', cost: 400, hex: 0xf43f5e },
      lime: { label: 'Lime', cost: 600, hex: 0x10b981 },
      gold: { label: 'Gold', cost: 900, hex: 0xf59e0b }
    };

    const FLAME_CATALOG = {
      blue:    { label: 'Blue',   cost: 0,   hex: 0x38bdf8 },
      violet:  { label: 'Plasma', cost: 350, hex: 0xc084fc },
      crimson: { label: 'Fury',   cost: 700, hex: 0xfb7185 }
    };

    const CHECKPOINT_ROUTES = {
      circuit: [
        [0, 68], [0, 148], [45, 182], [90, 140], [90, 48],
        [90, -52], [90, -148], [45, -182], [0, -125], [0, -30]
      ],
      neonCity: [
        [0, 48], [0, 130], [42, 160], [80, 118], [80, 60], [36, 60],
        [0, 160], [-44, 160], [-80, 115], [-80, 60], [-36, 60], [0, -45]
      ],
      bridge: [
        [6, 60], [-6, 160], [6, 280], [-6, 370], [6, 180], [-6, -60], [6, -200], [-6, -360]
      ],
      customGlb: [
        [0, 50], [45, 75], [75, 20], [40, -45], [-30, -50], [-65, 15], [-30, 68]
      ]
    };

    let underglowLight = null;
    let underglowPlane = null;
    let checkpointGroup = null;
    let checkpointRingMesh = null;
    let guideArrowGroup = null;

    let ghostCarGroup = null;
    let ghostRecordAccum = 0;
    let currentLapFrames = [];
    let bestLapFrames = [];
    let activeArcadeEnvId = 'circuit';

    const BEST_LAP_KEY = 'car3d.bestlap';

    function loadBestLap() {
      try {
        const d = JSON.parse(localStorage.getItem(BEST_LAP_KEY) || 'null');
        if (!d || typeof d.time !== 'number' || !Array.isArray(d.frames)) return [];
        juiceState.bestLap = d.time;
        const el = document.getElementById('hud-lap-best');
        if (el) el.textContent = `${d.time.toFixed(2).padStart(5, '0')}s`;
        return d.frames;
      } catch (_err) {
        return [];
      }
    }

    function saveBestLap(time, frames) {
      try {
        localStorage.setItem(BEST_LAP_KEY, JSON.stringify({ time, frames }));
      } catch (_err) {
        // storage blocked or full
      }
    }

    function loadArcadeSave() {
      try {
        const raw = localStorage.getItem(ARCADE_SAVE_KEY);
        if (!raw) return;
        const data = JSON.parse(raw);
        if (typeof data.cash === 'number') arcadeState.cash = Math.max(0, Math.floor(data.cash));
        if (typeof data.bestComboScore === 'number') arcadeState.bestComboScore = data.bestComboScore;
        if (typeof data.bestSpeedTrapKmh === 'number') arcadeState.bestSpeedTrapKmh = data.bestSpeedTrapKmh;
        if (typeof data.longestJumpM === 'number') arcadeState.longestJumpM = data.longestJumpM;
        if (typeof data.bestTimeAttackRings === 'number') arcadeState.bestTimeAttackRings = data.bestTimeAttackRings;
        if (Array.isArray(data.unlockedUnderglows)) arcadeState.unlockedUnderglows = data.unlockedUnderglows;
        if (typeof data.activeUnderglow === 'string') arcadeState.activeUnderglow = data.activeUnderglow;
        if (Array.isArray(data.unlockedFlames)) arcadeState.unlockedFlames = data.unlockedFlames;
        if (typeof data.activeFlame === 'string') arcadeState.activeFlame = data.activeFlame;
      } catch (_err) {
        // Safe fallback in private/sandboxed browsing
      }
    }

    function saveArcadeProgress() {
      try {
        localStorage.setItem(ARCADE_SAVE_KEY, JSON.stringify({
          cash: arcadeState.cash,
          bestComboScore: arcadeState.bestComboScore,
          bestSpeedTrapKmh: arcadeState.bestSpeedTrapKmh,
          longestJumpM: arcadeState.longestJumpM,
          bestTimeAttackRings: arcadeState.bestTimeAttackRings,
          unlockedUnderglows: arcadeState.unlockedUnderglows,
          activeUnderglow: arcadeState.activeUnderglow,
          unlockedFlames: arcadeState.unlockedFlames,
          activeFlame: arcadeState.activeFlame
        }));
      } catch (_err) {
        // Ignore storage write restrictions
      }
    }

    function applyUnderglowVisuals() {
      const spec = UNDERGLOW_CATALOG[arcadeState.activeUnderglow] || UNDERGLOW_CATALOG.off;
      const isActive = arcadeState.activeUnderglow !== 'off';
      if (underglowLight) {
        underglowLight.visible = isActive;
        underglowLight.color.setHex(spec.hex);
      }
      if (underglowPlane) {
        underglowPlane.visible = isActive;
        underglowPlane.material.color.setHex(spec.hex);
      }
    }

    function applyFlameVisuals() {
      const spec = FLAME_CATALOG[arcadeState.activeFlame] || FLAME_CATALOG.blue;
      if (juiceState.flameLeft) {
        juiceState.flameLeft.material.color.setHex(spec.hex);
      }
    }

    function syncGarageAndRecordsUI() {
      const cashEl = document.getElementById('hud-cash');
      if (cashEl) cashEl.textContent = `$${arcadeState.cash.toLocaleString()}`;

      const recSpeed = document.getElementById('rec-speed');
      const recJump = document.getElementById('rec-jump');
      const recBlitz = document.getElementById('rec-blitz');
      if (recSpeed) recSpeed.textContent = `${arcadeState.bestSpeedTrapKmh} km/h`;
      if (recJump) recJump.textContent = `${arcadeState.longestJumpM}m`;
      if (recBlitz) recBlitz.textContent = `${arcadeState.bestTimeAttackRings} rings`;

      document.querySelectorAll('.underglow-btn').forEach((btn) => {
        const id = btn.getAttribute('data-ug-id');
        const spec = UNDERGLOW_CATALOG[id];
        if (!spec) return;
        const unlocked = arcadeState.unlockedUnderglows.includes(id);
        btn.textContent = unlocked || spec.cost === 0 ? spec.label : `${spec.label} $${spec.cost}`;
        btn.classList.toggle('active', arcadeState.activeUnderglow === id);
      });

      document.querySelectorAll('.flame-btn').forEach((btn) => {
        const id = btn.getAttribute('data-flame-id');
        const spec = FLAME_CATALOG[id];
        if (!spec) return;
        const unlocked = arcadeState.unlockedFlames.includes(id);
        btn.textContent = unlocked || spec.cost === 0 ? spec.label : `${spec.label} $${spec.cost}`;
        btn.classList.toggle('active', arcadeState.activeFlame === id);
      });
    }

    function selectUnderglow(id) {
      const spec = UNDERGLOW_CATALOG[id];
      if (!spec) return;
      if (!arcadeState.unlockedUnderglows.includes(id)) {
        if (arcadeState.cash < spec.cost) {
          showToast(`Need $${spec.cost} for ${spec.label} Underglow (Drift & Jump to earn!)`);
          return;
        }
        arcadeState.cash -= spec.cost;
        arcadeState.unlockedUnderglows.push(id);
        playArcadeChime(1.25);
        showToast(`Unlocked ${spec.label} Neon Underglow!`);
      }
      arcadeState.activeUnderglow = id;
      applyUnderglowVisuals();
      saveArcadeProgress();
      syncGarageAndRecordsUI();
    }

    function selectFlameStyle(id) {
      const spec = FLAME_CATALOG[id];
      if (!spec) return;
      if (!arcadeState.unlockedFlames.includes(id)) {
        if (arcadeState.cash < spec.cost) {
          showToast(`Need $${spec.cost} for ${spec.label} Nitro Flame!`);
          return;
        }
        arcadeState.cash -= spec.cost;
        arcadeState.unlockedFlames.push(id);
        playArcadeChime(1.3);
        showToast(`Unlocked ${spec.label} Nitro Flame!`);
      }
      arcadeState.activeFlame = id;
      applyFlameVisuals();
      saveArcadeProgress();
      syncGarageAndRecordsUI();
    }

    function createGhostCarMesh() {
      const g = new THREE.Group();
      const holoMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.28,
        depthWrite: false
      });
      const wireMat = new THREE.MeshBasicMaterial({
        color: 0x67e8f9,
        wireframe: true,
        transparent: true,
        opacity: 0.45
      });

      const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.56, 4.3), holoMat);
      body.position.y = 0.62;
      g.add(body);
      const bodyWire = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.58, 4.32), wireMat);
      bodyWire.position.y = 0.62;
      g.add(bodyWire);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.6, 1.95), holoMat);
      cabin.position.set(0, 1.2, -0.2);
      g.add(cabin);

      g.visible = false;
      return g;
    }

    function toggleGhostCar() {
      arcadeState.ghostEnabled = !arcadeState.ghostEnabled;
      const btn = document.getElementById('btn-ghost-toggle');
      if (btn) {
        btn.textContent = arcadeState.ghostEnabled ? 'Ghost: ON' : 'Ghost: OFF';
        btn.classList.toggle('active', arcadeState.ghostEnabled);
      }
      if (!arcadeState.ghostEnabled && ghostCarGroup) {
        ghostCarGroup.visible = false;
      }
      showToast(arcadeState.ghostEnabled ? 'Best-Lap Ghost Enabled' : 'Best-Lap Ghost Hidden');
    }

    // ---- Police light helpers ----
    // HDR-ish linear colours: bright enough to bloom, saturated enough to read as red / blue.
    const POLICE_RED_ON = new THREE.Color().setRGB(4.0, 0.1, 0.06, THREE.LinearSRGBColorSpace);
    const POLICE_RED_OFF = new THREE.Color().setRGB(0.22, 0.012, 0.01, THREE.LinearSRGBColorSpace);
    const POLICE_BLUE_ON = new THREE.Color().setRGB(0.12, 0.42, 4.0, THREE.LinearSRGBColorSpace);
    const POLICE_BLUE_OFF = new THREE.Color().setRGB(0.012, 0.03, 0.2, THREE.LinearSRGBColorSpace);

    let _policeGlowTex = null;
    function getPoliceGlowTexture() {
      if (!_policeGlowTex) _policeGlowTex = createGlowSpriteTexture();
      return _policeGlowTex;
    }
    let _policeDecalMat = null;
    function getPoliceDecalMaterial() {
      if (!_policeDecalMat) {
        _policeDecalMat = new THREE.MeshBasicMaterial({ map: createPoliceDecalTexture(), transparent: true, depthWrite: false });
        _policeDecalMat.userData.shared = true;
      }
      return _policeDecalMat;
    }

    /** Real-style double-flash: red-red ... blue-blue ... repeating every 0.8s. */
    function updatePoliceLights(cop, dt) {
      cop.strobeClock = (cop.strobeClock + dt) % 0.8;
      const t = cop.strobeClock;
      const red = t < 0.07 || (t > 0.14 && t < 0.21);
      const blue = (t > 0.4 && t < 0.47) || (t > 0.54 && t < 0.61);
      cop.flashRed = red;
      cop.flashBlue = blue;

      cop.redBarMat.color.copy(red ? POLICE_RED_ON : POLICE_RED_OFF);
      cop.blueBarMat.color.copy(blue ? POLICE_BLUE_ON : POLICE_BLUE_OFF);
      cop.redHalo.visible = red;
      cop.redHalo.material.opacity = red ? 0.8 : 0;
      cop.blueHalo.visible = blue;
      cop.blueHalo.material.opacity = blue ? 0.8 : 0;

      cop.strobeLight.color.setHex(red ? 0xef4444 : 0x3b82f6);
      cop.strobeLight.intensity = (red || blue) ? 4.2 : 0.4;
    }

    // Red/blue edge pulse on screen when a cruiser is close (element is #police-flash)
    let _policeFlashEl = null;
    let _pfRed = 0;
    let _pfBlue = 0;
    function updatePoliceFlashOverlay(dt) {
      if (!_policeFlashEl) _policeFlashEl = document.getElementById('police-flash');
      if (!_policeFlashEl) return;

      let tr = 0;
      let tb = 0;
      if (arcadeState.heatLevel > 0 && arcadeState.cops.length > 0) {
        let nearest = null;
        let best = Infinity;
        for (const cop of arcadeState.cops) {
          const dx = cop.x - carState.group.position.x;
          const dz = cop.z - carState.group.position.z;
          const d = dx * dx + dz * dz;
          if (d < best) { best = d; nearest = cop; }
        }
        const prox = THREE.MathUtils.clamp(1 - Math.sqrt(best) / 50, 0, 1);
        const strength = prox > 0 ? 0.3 + 0.7 * prox : 0;
        if (nearest) {
          tr = nearest.flashRed ? strength : 0;
          tb = nearest.flashBlue ? strength : 0;
        }
      }
      // fast attack, slower decay -> flashes feel punchy but not harsh
      _pfRed += (tr - _pfRed) * Math.min(1, dt * (tr > _pfRed ? 45 : 10));
      _pfBlue += (tb - _pfBlue) * Math.min(1, dt * (tb > _pfBlue ? 45 : 10));
      _policeFlashEl.style.setProperty('--pf-r', _pfRed.toFixed(3));
      _policeFlashEl.style.setProperty('--pf-b', _pfBlue.toFixed(3));
    }

    function createPoliceCarMesh() {
      const group = new THREE.Group();
      const blackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.35 });
      const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.2 });
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.85 });

      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.55, 4.35), blackMat);
      chassis.position.y = 0.6;
      chassis.castShadow = true;
      group.add(chassis);

      // White Police Door Panel Accent & Roof
      const doorBand = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.42, 1.85), whiteMat);
      doorBand.position.set(0, 0.62, -0.05);
      group.add(doorBand);

      const pushBar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.44, 0.22), blackMat);
      pushBar.position.set(0, 0.55, 2.24);
      group.add(pushBar);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.58, 1.95), glassMat);
      cabin.position.set(0, 1.16, -0.15);
      group.add(cabin);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.08, 1.8), whiteMat);
      roof.position.set(0, 1.48, -0.15);
      group.add(roof);

      // Flashing Red & Blue Roof Lightbar (colours are driven each frame by updatePoliceLights)
      // toneMapped:false keeps the lenses vivid even when Glow FX is off.
      const redBarMat = new THREE.MeshBasicMaterial({ color: POLICE_RED_OFF, toneMapped: false });
      const blueBarMat = new THREE.MeshBasicMaterial({ color: POLICE_BLUE_OFF, toneMapped: false });
      const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.32), blackMat);
      barBase.position.set(0, 1.56, -0.1);
      group.add(barBase);

      const redBar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.3), redBarMat);
      redBar.position.set(0.34, 1.63, -0.1);
      group.add(redBar);

      const blueBar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.3), blueBarMat);
      blueBar.position.set(-0.34, 1.63, -0.1);
      group.add(blueBar);

      // Hidden-in-the-glass dash flashers, grille flashers and rear-deck flashers share the lens
      // materials, so every light on the car strobes together.
      const flasherGeo = new THREE.BoxGeometry(0.3, 0.07, 0.06);
      [
        [0.4, 1.3, 0.78, redBarMat], [-0.4, 1.3, 0.78, blueBarMat],     // front dash
        [0.4, 1.3, -1.06, redBarMat], [-0.4, 1.3, -1.06, blueBarMat],   // rear deck
        [0.38, 0.8, 2.2, redBarMat], [-0.38, 0.8, 2.2, blueBarMat]      // front grille
      ].forEach(([fx, fy, fz, mat]) => {
        const f = new THREE.Mesh(flasherGeo, mat);
        f.position.set(fx, fy, fz);
        group.add(f);
      });

      // Soft additive halos so the flashes visibly glow, even without bloom
      const glowTex = getPoliceGlowTexture();
      const makeHalo = (hex, x) => {
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({
          map: glowTex, color: hex, blending: THREE.AdditiveBlending,
          transparent: true, depthWrite: false, fog: false, opacity: 0
        }));
        halo.position.set(x, 1.78, -0.1);
        halo.scale.setScalar(3.2);
        halo.visible = false;
        group.add(halo);
        return halo;
      };
      const redHalo = makeHalo(0xff3b30, 0.34);
      const blueHalo = makeHalo(0x2f7bff, -0.34);

      // "POLICE" lettering on both door panels
      const decalMat = getPoliceDecalMaterial();
      [1, -1].forEach((side) => {
        const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.36), decalMat);
        decal.position.set(side * 0.985, 0.66, -0.05);
        decal.rotation.y = side * Math.PI / 2;
        group.add(decal);
      });

      const strobeLight = new THREE.PointLight(0xef4444, 3.2, 16);
      strobeLight.position.set(0, 1.85, -0.1);
      group.add(strobeLight);

      const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      const tlMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      [-0.62, 0.62].forEach((x) => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.08), hlMat);
        hl.position.set(x, 0.66, 2.18);
        group.add(hl);

        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.08), tlMat);
        tl.position.set(x, 0.66, -2.18);
        group.add(tl);
      });

      const wheels = [];
      const wheelGeo = new THREE.CylinderGeometry(0.37, 0.37, 0.27, 14);
      wheelGeo.rotateZ(Math.PI / 2);
      [
        [0.94, 0.37, 1.28],
        [-0.94, 0.37, 1.28],
        [0.94, 0.37, -1.28],
        [-0.94, 0.37, -1.28]
      ].forEach(([wx, wy, wz]) => {
        const w = new THREE.Mesh(wheelGeo, blackMat);
        w.position.set(wx, wy, wz);
        group.add(w);
        wheels.push(w);
      });

      return { group, wheels, redBar, blueBar, strobeLight, redBarMat, blueBarMat, redHalo, blueHalo };
    }

    function clearPoliceUnits() {
      for (const cop of arcadeState.cops) {
        if (cop.group.parent) cop.group.parent.remove(cop.group);
        cop.group.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material && !o.material.userData.shared) o.material.dispose();
        });
      }
      arcadeState.cops.length = 0;
    }

    function pushPointOutOfStaticBoxes(posObj, radius) {
      for (const box of collisionState.staticBoxes) {
        const closestX = THREE.MathUtils.clamp(posObj.x, box.minX, box.maxX);
        const closestZ = THREE.MathUtils.clamp(posObj.z, box.minZ, box.maxZ);
        const dx = posObj.x - closestX;
        const dz = posObj.z - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < radius * radius) {
          if (distSq > 0.0001) {
            const dist = Math.sqrt(distSq);
            const pen = radius - dist;
            posObj.x += (dx / dist) * pen;
            posObj.z += (dz / dist) * pen;
          } else {
            // Point landed inside building footprint: push out toward nearest edge
            const toLeft = Math.abs(posObj.x - box.minX);
            const toRight = Math.abs(box.maxX - posObj.x);
            const toBottom = Math.abs(posObj.z - box.minZ);
            const toTop = Math.abs(box.maxZ - posObj.z);
            const minEdge = Math.min(toLeft, toRight, toBottom, toTop);
            if (minEdge === toLeft) posObj.x = box.minX - radius;
            else if (minEdge === toRight) posObj.x = box.maxX + radius;
            else if (minEdge === toBottom) posObj.z = box.minZ - radius;
            else posObj.z = box.maxZ + radius;
          }
        }
      }
    }

    function spawnPoliceInterceptor() {
      const { group, wheels, redBar, blueBar, strobeLight, redBarMat, blueBarMat, redHalo, blueHalo } = createPoliceCarMesh();
      scene.add(group);

      // Spawn ~65m behind or ahead along player's current heading, clear of buildings
      const angleOffset = (arcadeState.cops.length % 2 === 0) ? Math.PI : (Math.random() - 0.5) * 0.8;
      const spawnDist = 58 + arcadeState.cops.length * 14;
      const spawnPos = {
        x: carState.group.position.x + Math.sin(carState.heading + angleOffset) * spawnDist,
        z: carState.group.position.z + Math.cos(carState.heading + angleOffset) * spawnDist
      };
      pushPointOutOfStaticBoxes(spawnPos, 2.2);

      const heading = Math.atan2(carState.group.position.x - spawnPos.x, carState.group.position.z - spawnPos.z);
      group.position.set(spawnPos.x, 0, spawnPos.z);
      group.rotation.y = heading;

      arcadeState.cops.push({
        group,
        wheels,
        redBar,
        blueBar,
        strobeLight,
        redBarMat,
        blueBarMat,
        redHalo,
        blueHalo,
        strobeClock: Math.random() * 0.8,
        flashRed: false,
        flashBlue: false,
        x: spawnPos.x,
        y: 0,
        z: spawnPos.z,
        heading,
        speed: 26,
        pushVelX: 0,
        pushVelZ: 0,
        radius: 1.5,
        strobePhase: Math.random() * Math.PI * 2
      });
    }

    function addPoliceHeat(points) {
      const prevLevel = arcadeState.heatLevel;
      arcadeState.heatPoints = THREE.MathUtils.clamp(arcadeState.heatPoints + points, 0, 500);
      arcadeState.heatLevel = Math.min(5, Math.ceil(arcadeState.heatPoints / 100));
      arcadeState.escapeTimer = 0;

      if (arcadeState.heatLevel > prevLevel && prevLevel === 0) {
        showToast('POLICE PURSUIT INITIATED! Outrun the Interceptors!');
      }

      const desiredCops = arcadeState.heatLevel === 0 ? 0 : Math.min(3, Math.ceil(arcadeState.heatLevel * 0.65));
      while (arcadeState.cops.length < desiredCops) {
        spawnPoliceInterceptor();
      }

      const btn = document.getElementById('btn-police-chase');
      if (btn) btn.classList.toggle('active', arcadeState.heatLevel > 0);
    }

    function clearWantedHeat(message = 'Police Pursuit Cleared') {
      arcadeState.heatPoints = 0;
      arcadeState.heatLevel = 0;
      arcadeState.escapeTimer = 0;
      arcadeState.bustedTimer = 0;
      clearPoliceUnits();
      const btn = document.getElementById('btn-police-chase');
      if (btn) btn.classList.remove('active');
      if (message) showToast(message);
    }

    function triggerOrClearPoliceHeat() {
      if (arcadeState.heatLevel > 0) {
        clearWantedHeat('Police Pursuit Called Off');
      } else {
        addPoliceHeat(140); // Start lively 2-star pursuit immediately!
      }
    }

    function spawnWorldSpeedTraps(envId, parentGroup) {
      arcadeState.speedTraps.length = 0;
      const trapCoords = envId === 'circuit'
        ? [[0, 144, 0], [90, -45, 0]]
        : (envId === 'neonCity' ? [[0, 126, 0], [80, 18, 0]] : []);

      const postMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.5 });
      const housingMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });

      for (const [tx, tz, rotY] of trapCoords) {
        const trapGroup = new THREE.Group();
        trapGroup.position.set(tx, 0, tz);
        trapGroup.rotation.y = rotY;
        parentGroup.add(trapGroup);

        [-12.2, 12.2].forEach((sideX) => {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 4.2, 10), postMat);
          post.position.set(sideX, 2.1, 0);
          trapGroup.add(post);

          const camBox = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.7), housingMat);
          camBox.position.set(sideX, 4.3, 0);
          trapGroup.add(camBox);
        });

        const flashMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.0
        });
        const flashMesh = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 10), flashMat);
        flashMesh.position.set(9.2, 4.3, 0.4);
        trapGroup.add(flashMesh);

        arcadeState.speedTraps.push({
          x: tx,
          z: tz,
          flashMesh,
          flashTimer: 0,
          cooldown: 0
        });
      }
    }

    function pickNextCheckpoint() {
      const route = CHECKPOINT_ROUTES[activeArcadeEnvId] || CHECKPOINT_ROUTES.customGlb;
      arcadeState.checkpointIndex = (arcadeState.checkpointIndex + 1) % route.length;
      const [cx, cz] = route[arcadeState.checkpointIndex];
      arcadeState.checkpointPos.set(cx, 0, cz);
      if (checkpointGroup) {
        checkpointGroup.position.set(cx, 0, cz);
        checkpointGroup.visible = true;
      }
      if (guideArrowGroup) {
        guideArrowGroup.visible = true;
      }
    }

    function toggleTimeAttack() {
      arcadeState.timeAttackActive = !arcadeState.timeAttackActive;
      const btn = document.getElementById('btn-time-attack');
      if (btn) btn.classList.toggle('active', arcadeState.timeAttackActive);

      if (arcadeState.timeAttackActive) {
        arcadeState.timeAttackTimer = 25.0;
        arcadeState.timeAttackRings = 0;
        arcadeState.checkpointIndex = -1;
        pickNextCheckpoint();
        playArcadeChime(1.1);
        showToast('TIME-ATTACK BLITZ! Follow the overhead arrow to the glowing rings!');
      } else {
        if (checkpointGroup) checkpointGroup.visible = false;
        if (guideArrowGroup) guideArrowGroup.visible = false;
        showToast('Time-Attack Stopped');
      }
    }

    function initArcade() {
      loadArcadeSave();

      // 1. Car Neon Underglow Kit (PointLight + glowing ground halo attached to car)
      underglowLight = new THREE.PointLight(0x22d3ee, 4.5, 9.5);
      underglowLight.position.set(0, 0.28, 0);
      underglowLight.visible = false;
      carState.visualMeshRoot.add(underglowLight);

      const ugGeo = new THREE.PlaneGeometry(2.15, 4.35);
      ugGeo.rotateX(-Math.PI / 2);
      const ugMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.42,
        depthWrite: false
      });
      underglowPlane = new THREE.Mesh(ugGeo, ugMat);
      underglowPlane.position.set(0, 0.045, 0);
      underglowPlane.visible = false;
      carState.visualMeshRoot.add(underglowPlane);

      // 2. Time-Attack Glowing 3D Checkpoint Beacon Ring + Sky Pillar
      checkpointGroup = new THREE.Group();
      checkpointRingMesh = new THREE.Mesh(
        new THREE.TorusGeometry(3.8, 0.26, 12, 32),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      checkpointRingMesh.position.y = 3.6;
      checkpointGroup.add(checkpointRingMesh);

      const beamMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(3.7, 3.7, 26, 20, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.18,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      beamMesh.position.y = 13;
      checkpointGroup.add(beamMesh);
      checkpointGroup.visible = false;
      scene.add(checkpointGroup);

      // 3. Overhead 3D GPS Guide Arrow pointing toward active Time-Attack Ring
      guideArrowGroup = new THREE.Group();
      const arrowCone = new THREE.Mesh(
        new THREE.ConeGeometry(0.45, 1.15, 4),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      arrowCone.rotation.x = Math.PI * 0.5;
      arrowCone.position.z = 0.45;
      const arrowStem = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.16, 0.85),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      arrowStem.position.z = -0.25;
      guideArrowGroup.add(arrowCone, arrowStem);
      guideArrowGroup.visible = false;
      scene.add(guideArrowGroup);

      // 4. Best-Lap Translucent Ghost Car
      ghostCarGroup = createGhostCarMesh();
      scene.add(ghostCarGroup);

      applyUnderglowVisuals();
      applyFlameVisuals();
      syncGarageAndRecordsUI();
    }

    function resetArcadeForMapSwitch(envId, worldGroup) {
      activeArcadeEnvId = envId;
      clearWantedHeat(null);
      currentLapFrames = [];
      bestLapFrames = envId === 'circuit' ? loadBestLap() : [];
      if (ghostCarGroup) ghostCarGroup.visible = false;

      spawnWorldSpeedTraps(envId, worldGroup);

      if (arcadeState.timeAttackActive) {
        arcadeState.checkpointIndex = -1;
        pickNextCheckpoint();
      }
    }

    function addComboPoints(points, label, bumpMult = false) {
      arcadeState.comboScore += Math.round(points);
      arcadeState.comboStepAccum += points;
      arcadeState.comboTimer = arcadeState.comboMaxTime;
      if (label) arcadeState.comboLabel = label;

      if (bumpMult || arcadeState.comboStepAccum >= 450) {
        arcadeState.comboStepAccum = arcadeState.comboStepAccum % 450;
        arcadeState.comboMult = Math.min(10, arcadeState.comboMult + 1);
      }
    }

    const _copSparkPos = new THREE.Vector3();

    function updatePolicePursuit(dt) {
      if (arcadeState.heatLevel === 0 || arcadeState.cops.length === 0) return;

      const px = carState.group.position.x;
      const pz = carState.group.position.z;
      const pSin = Math.sin(carState.heading);
      const pCos = Math.cos(carState.heading);

      let minCopDist = 999;

      for (const cop of arcadeState.cops) {
        // Strobe Red & Blue Lightbar (double-flash pattern, halos, dash/grille flashers)
        updatePoliceLights(cop, dt);

        // Intercept lead point ahead of player
        const leadDist = THREE.MathUtils.clamp(carState.speed * 0.42, -5, 16);
        const tx = px + pSin * leadDist;
        const tz = pz + pCos * leadDist;

        const dx = tx - cop.x;
        const dz = tz - cop.z;
        const desiredHeading = Math.atan2(dx, dz);
        let diff = desiredHeading - cop.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;

        cop.heading += THREE.MathUtils.clamp(diff, -3.1 * dt, 3.1 * dt);

        const distToPlayer = Math.hypot(px - cop.x, pz - cop.z);
        minCopDist = Math.min(minCopDist, distToPlayer);

        // Rubber-band interceptor speed slightly so chases stay thrilling but escapable via Nitro & Jumps!
        const baseCopSpeed = 29 + arcadeState.heatLevel * 2.3;
        const catchupBoost = distToPlayer > 55 ? 6.5 : 0;
        cop.speed = THREE.MathUtils.lerp(cop.speed, baseCopSpeed + catchupBoost, 1 - Math.exp(-3.8 * dt));

        cop.x += (Math.sin(cop.heading) * cop.speed + cop.pushVelX) * dt;
        cop.z += (Math.cos(cop.heading) * cop.speed + cop.pushVelZ) * dt;
        cop.pushVelX *= Math.exp(-6 * dt);
        cop.pushVelZ *= Math.exp(-6 * dt);

        // Respawn interceptor closer if player leaves it > 175m behind
        if (distToPlayer > 175) {
          const respawnAngle = carState.heading + (Math.random() > 0.5 ? 0.35 : Math.PI);
          cop.x = px + Math.sin(respawnAngle) * 85;
          cop.z = pz + Math.cos(respawnAngle) * 85;
        }

        // Deflect police interceptors cleanly around buildings, barriers & grandstands
        pushPointOutOfStaticBoxes(cop, cop.radius);

        const rampSample = evaluatePointRampHeight(cop.x, cop.z);
        cop.y = rampSample.height;
        cop.group.position.set(cop.x, cop.y, cop.z);
        cop.group.rotation.y = cop.heading;
        cop.group.rotation.x = rampSample.onRamp ? -rampSample.slopeAngle : 0;

        for (const w of cop.wheels) {
          w.rotation.x += (cop.speed * dt) / 0.37;
        }

        // Cop-to-Player Ramming Physics
        if (Math.abs(carState.y - cop.y) < 1.35) {
          const pdx = px - cop.x;
          const pdz = pz - cop.z;
          const minDist = carState.colliderRadius + cop.radius;
          const dSq = pdx * pdx + pdz * pdz;
          if (dSq < minDist * minDist && dSq > 0.0001) {
            const d = Math.sqrt(dSq);
            const nx = pdx / d;
            const nz = pdz / d;
            const overlap = minDist - d;

            carState.group.position.x += nx * overlap * 0.6;
            carState.group.position.z += nz * overlap * 0.6;
            cop.x -= nx * overlap * 0.4;
            cop.z -= nz * overlap * 0.4;

            cop.pushVelX -= nx * 11;
            cop.pushVelZ -= nz * 11;
            carState.speed *= 0.85;
            cameraState.shakeIntensity = Math.max(cameraState.shakeIntensity, 0.3);
            _copSparkPos.set(cop.x + nx * cop.radius, cop.y + 0.6, cop.z + nz * cop.radius);
            emitImpactSparks(_copSparkPos, 8);
            playCollisionSound(0.5);
          }
        }
      }

      arcadeState.nearestCopDist = minCopDist;

      // Escape Cooldown vs. Busted Check
      if (minCopDist > 68) {
        arcadeState.escapeTimer += dt;
        arcadeState.bustedTimer = Math.max(0, arcadeState.bustedTimer - dt * 2);
        if (arcadeState.escapeTimer >= 8.0) {
          const bounty = arcadeState.heatLevel * 200;
          arcadeState.cash += bounty;
          saveArcadeProgress();
          syncGarageAndRecordsUI();
          playArcadeChime(1.35);
          clearWantedHeat(`PURSUIT EVADED! +$${bounty} Bounty Banked!`);
        }
      } else {
        arcadeState.escapeTimer = Math.max(0, arcadeState.escapeTimer - dt * 0.7);
        if (minCopDist < 6.8 && Math.abs(carState.speed) < 3.2) {
          arcadeState.bustedTimer += dt;
          if (arcadeState.bustedTimer >= 3.0) {
            const fine = Math.min(arcadeState.cash, 75);
            arcadeState.cash -= fine;
            arcadeState.comboScore = 0;
            arcadeState.comboMult = 1;
            arcadeState.comboTimer = 0;
            saveArcadeProgress();
            syncGarageAndRecordsUI();
            clearWantedHeat(`BUSTED! (-$${fine} Fine)`);
            resetCar();
          }
        } else {
          arcadeState.bustedTimer = Math.max(0, arcadeState.bustedTimer - dt * 1.4);
        }
      }
    }

    function updateArcade(dt) {
      // 1. Drain queued events from collisions / jumps / prop smashes
      while (arcadeState.pendingEvents.length > 0) {
        const ev = arcadeState.pendingEvents.shift();
        addComboPoints(ev.points, ev.label, ev.type === 'jump');

        if (ev.type === 'prop' && activeArcadeEnvId === 'neonCity') {
          // Smashing city props gradually attracts police attention!
          if (collisionState.propsHitCount >= 4) {
            addPoliceHeat(28);
          }
        }
      }

      if (arcadeState.lastJumpMeters > arcadeState.longestJumpM) {
        arcadeState.longestJumpM = arcadeState.lastJumpMeters;
        saveArcadeProgress();
        syncGarageAndRecordsUI();
      }

      // 2. Hard Crash Combo Break Check
      if (arcadeState.comboBroken) {
        arcadeState.comboBroken = false;
        if (arcadeState.comboScore >= 120) {
          arcadeState.comboScore = 0;
          arcadeState.comboMult = 1;
          arcadeState.comboTimer = 0;
          showToast('CRASH — Unbanked Combo Lost!');
        }
      }

      // 3. Continuous Drift, Air-Time & High-Speed Near-Miss Combo Building
      const absSpeed = Math.abs(carState.speed);
      if (carState.isDrifting && absSpeed > 5.5) {
        addComboPoints(155 * dt, 'DRIFTING', false);
      } else if (carState.isAirborne && carState.airTime > 0.22) {
        addComboPoints(210 * dt, 'AIR TIME', false);
      }

      // High-Speed Traffic Near-Miss Detector (> 65 km/h passing within 4.4m without colliding)
      if (aiState.enabled && absSpeed > 18.0) {
        const px = carState.group.position.x;
        const pz = carState.group.position.z;
        for (const ai of aiState.cars) {
          ai.nearMissCd = Math.max(0, (ai.nearMissCd || 0) - dt);
          if (ai.nearMissCd > 0) continue;
          const d = Math.hypot(px - ai.x, pz - ai.z);
          if (d > carState.colliderRadius + ai.radius + 0.15 && d < 4.5) {
            ai.nearMissCd = 3.0;
            addComboPoints(250, 'NEAR MISS +250!', true);
            juiceState.nitro = Math.min(100, juiceState.nitro + 10);
            playArcadeChime(1.2);
          }
        }
      }

      // Bank Combo into Cash when timer completes cleanly
      if (arcadeState.comboScore > 0) {
        arcadeState.comboTimer -= dt;
        if (arcadeState.comboTimer <= 0) {
          const totalScore = Math.round(arcadeState.comboScore * arcadeState.comboMult);
          const cashEarned = Math.max(5, Math.round(totalScore / 16));
          arcadeState.cash += cashEarned;
          if (totalScore > arcadeState.bestComboScore) {
            arcadeState.bestComboScore = totalScore;
          }
          arcadeState.comboScore = 0;
          arcadeState.comboMult = 1;
          arcadeState.comboTimer = 0;
          arcadeState.comboStepAccum = 0;
          saveArcadeProgress();
          syncGarageAndRecordsUI();
          playArcadeChime(1.15);
          showToast(`Combo Banked: +$${cashEarned} (${totalScore.toLocaleString()} pts)!`);
        }
      }

      // 4. Roadside Radar Speed Traps
      const px = carState.group.position.x;
      const pz = carState.group.position.z;
      for (const trap of arcadeState.speedTraps) {
        if (trap.cooldown > 0) trap.cooldown -= dt;
        if (trap.flashTimer > 0) {
          trap.flashTimer -= dt;
          trap.flashMesh.material.opacity = Math.max(0, trap.flashTimer / 0.25);
        }
        if (trap.cooldown <= 0 && absSpeed > 16.5) {
          if (Math.hypot(px - trap.x, pz - trap.z) < 8.8) {
            trap.cooldown = 4.5;
            trap.flashTimer = 0.25;
            trap.flashMesh.material.opacity = 1.0;
            const kmh = Math.round(absSpeed * 3.6);
            const isRecord = kmh > arcadeState.bestSpeedTrapKmh;
            if (isRecord) {
              arcadeState.bestSpeedTrapKmh = kmh;
              arcadeState.cash += 60;
              saveArcadeProgress();
              syncGarageAndRecordsUI();
            }
            addComboPoints(300, `SPEED TRAP ${kmh} KM/H!`, true);
            playArcadeChime(isRecord ? 1.4 : 1.1);
            showToast(isRecord ? `SPEED TRAP: ${kmh} KM/H — NEW RECORD (+$60)!` : `SPEED TRAP: ${kmh} KM/H!`);

            if (activeArcadeEnvId === 'neonCity' && kmh >= 150) {
              addPoliceHeat(60);
            }
          }
        }
      }

      // 5. Checkpoint Time-Attack Blitz Update
      if (arcadeState.timeAttackActive && checkpointGroup && guideArrowGroup) {
        arcadeState.timeAttackTimer -= dt;
        checkpointRingMesh.rotation.y += dt * 2.2;

        // Hover 3D GPS Guide Arrow above player car pointing to next ring
        guideArrowGroup.position.set(px, carState.y + 2.65, pz);
        guideArrowGroup.rotation.y = Math.atan2(
          arcadeState.checkpointPos.x - px,
          arcadeState.checkpointPos.z - pz
        );

        const distToRing = Math.hypot(px - arcadeState.checkpointPos.x, pz - arcadeState.checkpointPos.z);
        if (distToRing < 5.6) {
          arcadeState.timeAttackRings += 1;
          const timeBonus = Math.max(4.0, 7.8 - arcadeState.timeAttackRings * 0.16);
          arcadeState.timeAttackTimer += timeBonus;
          arcadeState.cash += 45;
          juiceState.nitro = Math.min(100, juiceState.nitro + 25);
          if (arcadeState.timeAttackRings > arcadeState.bestTimeAttackRings) {
            arcadeState.bestTimeAttackRings = arcadeState.timeAttackRings;
          }
          addComboPoints(400, `CHECKPOINT #${arcadeState.timeAttackRings}!`, true);
          saveArcadeProgress();
          syncGarageAndRecordsUI();
          playArcadeChime(1.3);
          pickNextCheckpoint();
        } else if (arcadeState.timeAttackTimer <= 0) {
          arcadeState.timeAttackActive = false;
          checkpointGroup.visible = false;
          guideArrowGroup.visible = false;
          const btn = document.getElementById('btn-time-attack');
          if (btn) btn.classList.remove('active');
          showToast(`TIME UP! Blitz Score: ${arcadeState.timeAttackRings} Checkpoints!`);
        }
      }

      // 6. Best-Lap Ghost Car Recorder & Hologram Playback (Proving Circuit)
      if (arcadeState.ghostLapCompletedTime !== null) {
        const lapTime = arcadeState.ghostLapCompletedTime;
        arcadeState.ghostLapCompletedTime = null;
        if (currentLapFrames.length > 5) {
          bestLapFrames = currentLapFrames.slice();
          saveBestLap(lapTime, bestLapFrames);
        }
      }
      if (arcadeState.ghostLapStarted) {
        arcadeState.ghostLapStarted = false;
        currentLapFrames = [];
        ghostRecordAccum = 0;
      }

      if (activeArcadeEnvId === 'circuit' && juiceState.lapActive) {
        ghostRecordAccum += dt;
        if (ghostRecordAccum >= 0.06) {
          ghostRecordAccum = 0;
          currentLapFrames.push({
            t: juiceState.lapTime,
            x: px,
            y: carState.y,
            z: pz,
            h: carState.heading,
            p: carState.visualMeshRoot.rotation.x
          });
        }

        if (arcadeState.ghostEnabled && bestLapFrames.length > 2 && ghostCarGroup) {
          const t = juiceState.lapTime;
          const lastFrame = bestLapFrames[bestLapFrames.length - 1];
          if (t <= lastFrame.t) {
            ghostCarGroup.visible = true;
            let idx = 0;
            while (idx < bestLapFrames.length - 2 && bestLapFrames[idx + 1].t < t) {
              idx++;
            }
            const f0 = bestLapFrames[idx];
            const f1 = bestLapFrames[idx + 1];
            const alpha = THREE.MathUtils.clamp((t - f0.t) / Math.max(0.001, f1.t - f0.t), 0, 1);
            ghostCarGroup.position.set(
              THREE.MathUtils.lerp(f0.x, f1.x, alpha),
              THREE.MathUtils.lerp(f0.y, f1.y, alpha),
              THREE.MathUtils.lerp(f0.z, f1.z, alpha)
            );
            let dh = f1.h - f0.h;
            while (dh > Math.PI) dh -= Math.PI * 2;
            while (dh < -Math.PI) dh += Math.PI * 2;
            ghostCarGroup.rotation.y = f0.h + dh * alpha;
            ghostCarGroup.rotation.x = THREE.MathUtils.lerp(f0.p, f1.p, alpha);
          } else {
            ghostCarGroup.visible = false;
          }
        }
      } else if (ghostCarGroup) {
        ghostCarGroup.visible = false;
      }

      // 7. Police Pursuit AI & Heat Bar
      updatePolicePursuit(dt);
      updatePoliceFlashOverlay(dt);

      // 8. Sync Dynamic Top-Center Arcade HUD Cards
      const heatCard = document.getElementById('hud-heat-card');
      if (heatCard) {
        const showHeat = arcadeState.heatLevel > 0;
        heatCard.classList.toggle('hidden', !showHeat);
        if (showHeat) {
          const starsEl = document.getElementById('hud-heat-stars');
          const progEl = document.getElementById('hud-heat-progress');
          const statusEl = document.getElementById('hud-heat-status');
          if (starsEl) {
            starsEl.textContent = '★'.repeat(arcadeState.heatLevel) + '☆'.repeat(5 - arcadeState.heatLevel);
          }
          if (arcadeState.bustedTimer > 0.15) {
            const pct = Math.min(100, Math.round((arcadeState.bustedTimer / 3.0) * 100));
            if (progEl) progEl.style.width = `${pct}%`;
            if (statusEl) {
              statusEl.textContent = `BUSTED WARNING ${pct}%! DRIVE!`;
              statusEl.className = 'mt-0.5 text-[9px] font-extrabold uppercase tracking-wider text-rose-400 text-right';
            }
          } else {
            const pct = Math.min(100, Math.round((arcadeState.escapeTimer / 8.0) * 100));
            if (progEl) progEl.style.width = `${pct}%`;
            if (statusEl) {
              statusEl.textContent = pct > 5 ? `ESCAPING... ${pct}%` : 'OUTRUN INTERCEPTORS';
              statusEl.className = pct > 5
                ? 'mt-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-300 text-right'
                : 'mt-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-300 text-right';
            }
          }
        }
      }

      const blitzCard = document.getElementById('hud-blitz-card');
      if (blitzCard) {
        blitzCard.classList.toggle('hidden', !arcadeState.timeAttackActive);
        if (arcadeState.timeAttackActive) {
          const timerEl = document.getElementById('hud-blitz-timer');
          const ringsEl = document.getElementById('hud-blitz-rings');
          if (timerEl) timerEl.textContent = `${Math.max(0, arcadeState.timeAttackTimer).toFixed(1)}s`;
          if (ringsEl) ringsEl.textContent = String(arcadeState.timeAttackRings);
        }
      }

      const comboCard = document.getElementById('hud-combo-card');
      if (comboCard) {
        const showCombo = arcadeState.comboScore > 0;
        comboCard.classList.toggle('hidden', !showCombo);
        if (showCombo) {
          const lblEl = document.getElementById('hud-combo-label');
          const multEl = document.getElementById('hud-combo-mult');
          const ptsEl = document.getElementById('hud-combo-pts');
          const barEl = document.getElementById('hud-combo-bar');
          if (lblEl) lblEl.textContent = arcadeState.comboLabel;
          if (multEl) multEl.textContent = `x${arcadeState.comboMult}`;
          if (ptsEl) ptsEl.textContent = Math.round(arcadeState.comboScore).toLocaleString();
          if (barEl) barEl.style.width = `${Math.max(0, (arcadeState.comboTimer / arcadeState.comboMaxTime) * 100)}%`;
        }
      }
    }

export {
  initArcade, updateArcade, resetArcadeForMapSwitch,
  toggleTimeAttack, triggerOrClearPoliceHeat, addPoliceHeat, saveArcadeProgress, syncGarageAndRecordsUI, toggleGhostCar,
  selectUnderglow, selectFlameStyle
};
