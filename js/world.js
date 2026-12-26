import * as THREE from '../vendor/three/three.module.js';
import { decorateForLagos, buildBridge } from './lagos.js?v=14';
import { buildRoadLife } from './hustle.js?v=14';
import { HARMATTAN } from './season.js?v=14';
import { decorateForChristmas } from './christmas.js?v=14';
import { GLTFLoader } from '../vendor/three/addons/loaders/GLTFLoader.js';
import { CONFIG } from './config.js?v=14';
import { scene, hemiLight, sunLight, renderer, carState, envState, lightingState, showToast, resolveModelUrl } from './core.js?v=14';
import { createGroundTexture, createCheckeredTexture, createRumbleCurbTexture, createBuildingWindowTexture } from './textures.js?v=14';
import { clearWorldColliders, registerStaticBox, registerStaticCylinder, spawnStuntRamp, spawnKnockableCone, spawnCrashBarrel } from './collisions.js?v=14';
import { clearTraffic, spawnEnvironmentTraffic } from './ai.js?v=14';
import { resetArcadeForMapSwitch } from './arcade.js?v=14';
import { clearSkidMarks } from './effects.js?v=14';
import { resetCar } from './car.js?v=14';
import { applySkyPreset } from './sky.js?v=14';
import { applyGrassGround, populateCircuit, populateCity, addCrowd } from './scenery.js?v=14';
import { prewarm } from './quality.js?v=14';
import { applyBloomPreset } from './postfx.js?v=14';

// =========================================================================
    // 7. MULTI-ENVIRONMENT BUILDER, CURBS, GRANDSTANDS & TIME-OF-DAY LIGHTING
    // =========================================================================
    const TIME_OF_DAY_PRESETS = [
      {
        id: 'day',
        label: 'Daylight',
        skyHex: 0xa9cfe9,
        sky: { top: 0x2f78c4, mid: 0x74b4e6, sunColor: 0xfff1c4, sunSize: 0.99965, sunDisc: 1.0, sunGlow: 0.32, stars: 0.0 },
        cloud: { lit: 0xffffff, shade: 0xaebdd0, cover: 0.56, opacity: 0.92 },
        bloom: { strength: 0.22, radius: 0.5, threshold: 0.92 },
        fogNear: 95,
        fogFar: 380,
        hemiSky: 0xdbeafe,
        hemiGround: 0x334155,
        hemiIntensity: 0.88,
        sunHex: 0xfffbeb,
        sunIntensity: 1.55,
        sunOffset: [45, 75, 35],
        envIntensity: 0.65,
        exposure: 1.08,
        headlightsOn: false
      },
      {
        id: 'sunset',
        label: 'Golden Sunset',
        skyHex: 0xf08a4b,
        sky: { top: 0x2a1a63, mid: 0xc2457a, sunColor: 0xffb04a, sunSize: 0.9991, sunDisc: 1.0, sunGlow: 0.85, stars: 0.0 },
        cloud: { lit: 0xffc08a, shade: 0x6b3a72, cover: 0.62, opacity: 0.92 },
        bloom: { strength: 0.42, radius: 0.6, threshold: 0.86 },
        fogNear: 75,
        fogFar: 330,
        hemiSky: 0xfdba74,
        hemiGround: 0x1e1b4b,
        hemiIntensity: 0.80,
        sunHex: 0xfb923c,
        sunIntensity: 1.48,
        sunOffset: [50, 20, 80],
        envIntensity: 0.55,
        exposure: 1.06,
        headlightsOn: true
      },
      {
        id: 'night',
        label: 'Midnight Night',
        skyHex: 0x161240,
        sky: { top: 0x04061a, mid: 0x15174a, sunColor: 0xcfe0ff, sunSize: 0.99985, sunDisc: 0.9, sunGlow: 0.16, stars: 1.0 },
        cloud: { lit: 0x6d78c4, shade: 0x14183d, cover: 0.5, opacity: 0.5 },
        bloom: { strength: 0.62, radius: 0.6, threshold: 0.5 },
        fogNear: 55,
        fogFar: 265,
        hemiSky: 0x3b82f6,
        hemiGround: 0x090d1a,
        hemiIntensity: 0.54,
        sunHex: 0x93c5fd,
        sunIntensity: 0.52,
        sunOffset: [-42, 65, -28],
        envIntensity: 0.35,
        exposure: 1.02,
        headlightsOn: true
      }
    ];

    const ENVIRONMENTS = [
      {
        id: 'circuit',
        name: 'Proving Circuit',
        defaultTodIndex: 0
      },
      {
        id: 'neonCity',
        name: 'Lagos City',
        defaultTodIndex: 2
      },
      {
        id: 'bridge',
        name: 'Third Mainland Bridge',
        defaultTodIndex: 1
      }
    ];

    function setTimeOfDay(index, showNotification = true) {
      const count = TIME_OF_DAY_PRESETS.length;
      lightingState.presetIndex = ((index % count) + count) % count;
      let preset = TIME_OF_DAY_PRESETS[lightingState.presetIndex];
      if (HARMATTAN) {                                  // dusty sky, short visibility
        const night = new THREE.Color(preset.skyHex).getHSL({}).l < 0.2;
        const haze = night ? 0x4d3d2c : 0xd8b888;
        preset = { ...preset, skyHex: haze, fogNear: 25, fogFar: 230,
          sky: { ...preset.sky, top: night ? 0x2a2118 : 0xb99b72, mid: haze }, cloud: { lit: haze, shade: haze, cover: 0, opacity: 0 } };
      }

      scene.background = new THREE.Color(preset.skyHex);
      scene.fog = new THREE.Fog(preset.skyHex, preset.fogNear, preset.fogFar);
      applySkyPreset(preset);
      applyBloomPreset(preset);

      hemiLight.color.setHex(preset.hemiSky);
      hemiLight.groundColor.setHex(preset.hemiGround);
      hemiLight.intensity = preset.hemiIntensity;

      sunLight.color.setHex(preset.sunHex);
      sunLight.intensity = preset.sunIntensity;
      lightingState.sunOffset.set(preset.sunOffset[0], preset.sunOffset[1], preset.sunOffset[2]);

      scene.environmentIntensity = preset.envIntensity;
      renderer.toneMappingExposure = preset.exposure;

      for (const hl of carState.headlights) {
        hl.visible = Boolean(preset.headlightsOn);
      }

      const todLabel = document.getElementById('val-tod-name');
      if (todLabel) todLabel.textContent = preset.label;

      document.querySelectorAll('.tod-btn').forEach((btn) => {
        btn.classList.toggle('active', Number(btn.getAttribute('data-tod-idx')) === lightingState.presetIndex);
      });

      if (showNotification) {
        showToast(`Lighting: ${preset.label}`);
      }
    }

    function cycleTimeOfDay() {
      setTimeOfDay(lightingState.presetIndex + 1, true);
    }

    function toggleCustomMapFloor() {
      lightingState.customMapFloorVisible = !lightingState.customMapFloorVisible;
      if (envState.fallbackGroundMesh) {
        envState.fallbackGroundMesh.visible = lightingState.customMapFloorVisible;
      }
      const btn = document.getElementById('btn-toggle-map-floor');
      if (btn) {
        btn.textContent = lightingState.customMapFloorVisible
          ? 'Custom Map Floor: ON'
          : 'Custom Map Floor: OFF';
      }
      showToast(
        lightingState.customMapFloorVisible
          ? 'Custom Map Grid Floor Visible'
          : 'Custom Map Grid Floor Hidden'
      );
    }

    function addRoadCurbStrip(group, x1, z1, x2, z2, curbWidth = 0.72, colorA = '#ef4444', colorB = '#f8fafc') {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const length = Math.hypot(dx, dz);
      if (length < 0.5) return;

      const tex = createRumbleCurbTexture(colorA, colorB);
      tex.repeat.set(1, Math.max(1, Math.round(length / 3.2)));

      const curbMesh = new THREE.Mesh(
        new THREE.BoxGeometry(curbWidth, 0.07, length),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72 })
      );
      curbMesh.position.set((x1 + x2) * 0.5, 0.035, (z1 + z2) * 0.5);
      curbMesh.rotation.y = Math.atan2(dx, dz);
      curbMesh.receiveShadow = true;
      group.add(curbMesh);
    }

    /**
     * Builds a tiered spectator grandstand with stepped seating rows, canopy roof,
     * support columns, trackside sponsor wall, and solid AABB collision bounds.
     */
    function addGrandstand(group, cx, cz, lengthZ, facingSignX = -1, accentHex = 0xe11d48) {
      const standGroup = new THREE.Group();
      standGroup.position.set(cx, 0, cz);
      // Local +X faces the track when facingSignX = +1; rotate PI when facingSignX = -1
      standGroup.rotation.y = facingSignX > 0 ? 0 : Math.PI;
      group.add(standGroup);

      const depthX = 8.4;
      const concreteMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78 });
      const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.6 });
      const bannerMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.45 });

      // Trackside front retaining wall + colored racing banner
      const frontWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.35, lengthZ), concreteMat);
      frontWall.position.set(depthX * 0.5 - 0.22, 0.675, 0);
      frontWall.castShadow = true;
      frontWall.receiveShadow = true;
      standGroup.add(frontWall);

      const banner = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.48, lengthZ - 0.6), bannerMat);
      banner.position.set(depthX * 0.5 - 0.2, 0.92, 0);
      standGroup.add(banner);

      // 5 Stepped Spectator Seating Tiers rising away from the track
      const tierCount = 5;
      const tierDepth = (depthX - 0.8) / tierCount;
      const seatColors = [0x38bdf8, 0xf8fafc, accentHex, 0xfacc15, 0x34d399];

      for (let i = 0; i < tierCount; i++) {
        const tierHeight = 1.4 + i * 1.15;
        const tierX = (depthX * 0.5 - 0.6) - (i + 0.5) * tierDepth;

        const deck = new THREE.Mesh(
          new THREE.BoxGeometry(tierDepth + 0.08, tierHeight, lengthZ - 0.3),
          concreteMat
        );
        deck.position.set(tierX, tierHeight * 0.5, 0);
        deck.castShadow = true;
        deck.receiveShadow = true;
        standGroup.add(deck);

        // Colored spectator bench row on top of each tier
        const bench = new THREE.Mesh(
          new THREE.BoxGeometry(tierDepth * 0.62, 0.26, lengthZ - 1.2),
          new THREE.MeshStandardMaterial({ color: seatColors[i % seatColors.length], roughness: 0.55 })
        );
        bench.position.set(tierX, tierHeight + 0.13, 0);
        standGroup.add(bench);
      }

      // Rear back wall & angled cantilever roof canopy
      const backHeight = 8.4;
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, backHeight, lengthZ), concreteMat);
      backWall.position.set(-depthX * 0.5 + 0.22, backHeight * 0.5, 0);
      backWall.castShadow = true;
      standGroup.add(backWall);

      const roofCanopy = new THREE.Mesh(new THREE.BoxGeometry(depthX + 1.4, 0.32, lengthZ + 0.8), steelMat);
      roofCanopy.position.set(0.35, backHeight + 0.35, 0);
      roofCanopy.rotation.z = -0.09;
      roofCanopy.castShadow = true;
      standGroup.add(roofCanopy);

      const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, lengthZ + 0.9), bannerMat);
      roofTrim.position.set(depthX * 0.5 + 0.95, backHeight - 0.05, 0);
      standGroup.add(roofTrim);

      // Register solid collision footprint in world space
      registerStaticBox(cx, cz, depthX, lengthZ, backHeight);

      // Cheering spectators on the seating tiers
      addCrowd(standGroup, { depthX, lengthZ, tierCount, tierDepth, accentHex });
    }

    function addBarrierWall(group, cx, cz, width, depth, colorHex = 0xef4444, height = 1.25) {
      const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.55 });
      const wall = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat);
      wall.position.set(cx, height * 0.5, cz);
      wall.castShadow = true;
      wall.receiveShadow = true;
      group.add(wall);
      registerStaticBox(cx, cz, width, depth, height);
    }

    function buildProvingCircuit(group) {
      // 1. Expansive Asphalt Grid Ground
      const groundMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1100, 1100),
        new THREE.MeshStandardMaterial({
          map: createGroundTexture('#334155', '#3e4e63', '#475569'),
          roughness: 0.9,
          metalness: 0.05
        })
      );
      groundMesh.rotation.x = -Math.PI / 2;
      // keep the ground behind the road in the depth buffer, so the road never flickers or vanishes
      Object.assign(groundMesh.material, { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 });
      groundMesh.receiveShadow = true;
      applyGrassGround(groundMesh);          // green meadow instead of the bare asphalt grid
      group.add(groundMesh);

      const roadMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.84 });
      const dashMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

      // Main Straight (x = 0) & Backstretch (x = 90)
      [0, 90].forEach((rx) => {
        const strip = new THREE.Mesh(new THREE.PlaneGeometry(22, 376), roadMat);
        strip.rotation.x = -Math.PI / 2;
        strip.position.set(rx, 0.015, 0);
        strip.receiveShadow = true;
        group.add(strip);

        const dashGeo = new THREE.PlaneGeometry(0.34, 3.2);
        for (let z = -172; z <= 172; z += 9) {
          const dash = new THREE.Mesh(dashGeo, dashMat);
          dash.rotation.x = -Math.PI / 2;
          dash.position.set(rx, 0.025, z);
          group.add(dash);
        }
      });

      // Red & White Racing Road Curbs lining Main Straight, Backstretch & Hairpins
      addRoadCurbStrip(group, -11.35, -170, -11.35, 170, 0.72);
      addRoadCurbStrip(group, 11.35, -170, 11.35, 170, 0.72);
      addRoadCurbStrip(group, 78.65, -170, 78.65, 170, 0.72);
      addRoadCurbStrip(group, 101.35, -170, 101.35, 170, 0.72);
      // North & South Hairpin Outer & Inner Apex Curbs
      addRoadCurbStrip(group, -11.0, 194.3, 101.0, 194.3, 0.78);
      addRoadCurbStrip(group, 11.5, 169.7, 78.5, 169.7, 0.72);
      addRoadCurbStrip(group, -11.0, -194.3, 101.0, -194.3, 0.78);
      addRoadCurbStrip(group, 11.5, -169.7, 78.5, -169.7, 0.72);

      // North & South Hairpin Connector Straights (z = +182 & z = -182)
      [-182, 182].forEach((rz) => {
        const crossRoad = new THREE.Mesh(new THREE.PlaneGeometry(112, 24), roadMat);
        crossRoad.rotation.x = -Math.PI / 2;
        crossRoad.position.set(45, 0.016, rz);
        crossRoad.receiveShadow = true;
        group.add(crossRoad);
      });

      // Start / Finish Checkered Strip & Overhead Race Gantry at z = 18
      const finishStrip = new THREE.Mesh(
        new THREE.PlaneGeometry(22, 3.2),
        new THREE.MeshBasicMaterial({ map: createCheckeredTexture() })
      );
      finishStrip.rotation.x = -Math.PI / 2;
      finishStrip.position.set(0, 0.026, 18);
      group.add(finishStrip);

      const gantryMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.5, roughness: 0.4 });
      [-12.2, 12.2].forEach((gx) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 6.2, 12), gantryMat);
        post.position.set(gx, 3.1, 18);
        post.castShadow = true;
        group.add(post);
        registerStaticCylinder(gx, 18, 0.45, 6.2);
      });
      const beam = new THREE.Mesh(new THREE.BoxGeometry(25.6, 1.1, 0.9), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
      beam.position.set(0, 6.0, 18);
      beam.castShadow = true;
      group.add(beam);

      // Outer Guardrails at North & South Turnarounds
      addBarrierWall(group, 45, 197, 120, 1.4, 0xef4444, 1.3);
      addBarrierWall(group, 45, -197, 120, 1.4, 0xef4444, 1.3);

      // Backstretch Red/White Chicane S-Curve Barriers
      addBarrierWall(group, 94.5, 42, 5.5, 1.2, 0xf8fafc, 1.2);
      addBarrierWall(group, 85.5, -2, 5.5, 1.2, 0xef4444, 1.2);

      // Tiered Spectator Grandstands (Main Straight East & North Hairpin West)
      addGrandstand(group, 20.5, 22, 54, -1, 0xe11d48);
      addGrandstand(group, -20.5, 126, 38, 1, 0x0284c7);

      // Pit Control Tower beside Main Straight
      const towerMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 });
      const tower = new THREE.Mesh(new THREE.BoxGeometry(8, 13, 12), towerMat);
      tower.position.set(-21, 6.5, 28);
      tower.castShadow = true;
      tower.receiveShadow = true;
      group.add(tower);
      registerStaticBox(-21, 28, 8, 12, 13);

      const glassBand = new THREE.Mesh(
        new THREE.BoxGeometry(8.3, 2.6, 12.3),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.8 })
      );
      glassBand.position.set(-21, 10.6, 28);
      group.add(glassBand);

      // Runway Knockable Traffic Cones
      for (let z = 25; z <= 155; z += 18) {
        spawnKnockableCone(group, -11.4, z);
        spawnKnockableCone(group, 11.4, z);
      }

      // Barrel Smash Pyramid at z = 78 on Main Straight
      [-2.0, -1.0, 0, 1.0, 2.0].forEach((bx) => {
        spawnCrashBarrel(group, bx, 78);
      });
      [-1.5, -0.5, 0.5, 1.5].forEach((bx) => {
        spawnCrashBarrel(group, bx, 80.2);
      });

      // Stunt Launch Ramps (Main Straight Northbound + Backstretch Southbound)
      spawnStuntRamp(group, -4.4, 112, 5.0, 13.5, 2.35, 'N', 0x38bdf8);
      spawnStuntRamp(group, 86.4, -95, 5.0, 13.5, 2.35, 'S', 0xf97316);

      // Landmark Pillars
      const pillarGeo = new THREE.BoxGeometry(2.2, 5.0, 2.2);
      const tealMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.55 });
      [
        [45, 0], [45, 90], [45, -90], [-36, -40], [-36, 120]
      ].forEach(([px, pz]) => {
        const p = new THREE.Mesh(pillarGeo, tealMat);
        p.position.set(px, 2.5, pz);
        p.castShadow = true;
        p.receiveShadow = true;
        group.add(p);
        registerStaticBox(px, pz, 2.2, 2.2, 5.0);
      });

      // Trees, bushes, rocks, flowers & hills
      populateCircuit(group);

      // Spawn the AI circuit traffic
      spawnEnvironmentTraffic('circuit', group);
    }

    function buildSunsetNeonCity(group) {
      // 1. Dark Twilight Urban Ground Grid
      const groundMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1100, 1100),
        new THREE.MeshStandardMaterial({
          map: (HARMATTAN ? createGroundTexture('#9a7b55', '#a98a62', '#b89a70') : createGroundTexture('#aebdd6', '#c3d0e6', '#d9e3f3')),
          roughness: 0.72,
          metalness: 0.16
        })
      );
      groundMesh.rotation.x = -Math.PI / 2;
      // keep the ground behind the road in the depth buffer, so the road never flickers or vanishes
      Object.assign(groundMesh.material, { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 });
      groundMesh.receiveShadow = true;
      group.add(groundMesh);

      const aveMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.65, metalness: 0.15 });
      const cyanLineMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
      const pinkLineMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });

      // 3 North-South Avenues (x = -80, 0, +80)
      [-80, 0, 80].forEach((ax) => {
        const road = new THREE.Mesh(new THREE.PlaneGeometry(24, 344), aveMat);
        road.rotation.x = -Math.PI / 2;
        road.position.set(ax, 0.016, 40);
        road.receiveShadow = true;
        group.add(road);

        const dashGeo = new THREE.PlaneGeometry(0.28, 3.4);
        for (let z = -124; z <= 204; z += 10) {
          const dash = new THREE.Mesh(dashGeo, cyanLineMat);
          dash.rotation.x = -Math.PI / 2;
          dash.position.set(ax, 0.026, z);
          group.add(dash);
        }
      });

      // Cyan & Dark-Slate Avenue Curbs along Central Boulevard
      addRoadCurbStrip(group, -12.35, -128, -12.35, 208, 0.72, '#06b6d4', '#1e293b');
      addRoadCurbStrip(group, 12.35, -128, 12.35, 208, 0.72, '#06b6d4', '#1e293b');

      // 2 East-West Cross Streets (z = 60 & z = 160)
      [60, 160].forEach((sz) => {
        const street = new THREE.Mesh(new THREE.PlaneGeometry(240, 24), aveMat);
        street.rotation.x = -Math.PI / 2;
        street.position.set(0, 0.017, sz);
        street.receiveShadow = true;
        group.add(street);

        const dashGeo = new THREE.PlaneGeometry(3.4, 0.28);
        for (let x = -114; x <= 114; x += 10) {
          const dash = new THREE.Mesh(dashGeo, pinkLineMat);
          dash.rotation.x = -Math.PI / 2;
          dash.position.set(x, 0.027, sz);
          group.add(dash);
        }
      });

      // Glowing Skyscrapers in City Blocks between Avenues
      const neonAccents = [
        { hex: 0x38bdf8, css: '#38bdf8' },
        { hex: 0xf43f5e, css: '#f43f5e' },
        { hex: 0xa855f7, css: '#a855f7' },
        { hex: 0x34d399, css: '#34d399' }
      ];

      const blockCenters = [
        [-40, -15], [40, -15],
        [-40, 110], [40, 110],
        [-112, 20], [112, 20],
        [-112, 110], [112, 110],
        [-40, 192], [40, 192]
      ];

      blockCenters.forEach(([bx, bz], idx) => {
        const accent = neonAccents[idx % neonAccents.length];
        const w = 18 + (idx % 3) * 4;
        const d = 18 + ((idx + 1) % 3) * 4;
        const h = 22 + (idx % 4) * 11;

        const winTex = createBuildingWindowTexture(accent.css);
        winTex.repeat.set(1, Math.max(1, Math.round(h / 18)));

        const bldgMat = new THREE.MeshStandardMaterial({
          map: winTex,
          roughness: 0.45,
          metalness: 0.3
        });
        const bldg = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bldgMat);
        bldg.position.set(bx, h * 0.5, bz);
        bldg.castShadow = true;
        bldg.receiveShadow = true;
        group.add(bldg);
        registerStaticBox(bx, bz, w, d, h);

        // Glowing Neon Roof Crown
        const crown = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.5, 0.55, d + 0.5),
          new THREE.MeshBasicMaterial({ color: accent.hex })
        );
        crown.position.set(bx, h + 0.25, bz);
        group.add(crown);
      });

      // Boulevard Streetlamp Poles along Central Avenue
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6 });
      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      for (let z = -60; z <= 190; z += 36) {
        if (Math.abs(z - 60) < 12 || Math.abs(z - 160) < 12) continue;
        [-13.2, 13.2].forEach((lx) => {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 5.4, 8), poleMat);
          pole.position.set(lx, 2.7, z);
          group.add(pole);
          registerStaticCylinder(lx, z, 0.25, 5.4);

          const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.2, 0.4), bulbMat);
          lampHead.position.set(lx - Math.sign(lx) * 0.35, 5.4, z);
          group.add(lampHead);
        });
      }

      // Intersection Crash Barrels & Cones
      [-1.8, -0.6, 0.6, 1.8].forEach((bx) => {
        spawnCrashBarrel(group, bx, 52);
        spawnCrashBarrel(group, bx, 152);
      });
      for (let z = 12; z <= 42; z += 10) {
        spawnKnockableCone(group, -10.8, z);
        spawnKnockableCone(group, 10.8, z);
      }

      // Neon Boulevard Stunt Ramps (Central Avenue Northbound + West Avenue Southbound)
      spawnStuntRamp(group, -4.4, 96, 5.2, 14.0, 2.45, 'N', 0x22d3ee);
      spawnStuntRamp(group, -84.4, 15, 5.0, 13.0, 2.3, 'S', 0xf43f5e);

      // Perimeter Neon Barriers at North & South Avenue Ends
      addBarrierWall(group, 0, 214, 190, 1.5, 0xe11d48);
      addBarrierWall(group, 0, -134, 190, 1.5, 0x0284c7);

      // Street trees along the avenues & a skyline of hills
      populateCity(group);

      // Spawn the autonomous Neon City traffic
      spawnEnvironmentTraffic('neonCity', group);
    }

    function buildCustomGlbEnvironment(group) {
      // Fallback ground plane beneath custom .glb map (toggleable via "Custom Map Floor")
      const fallbackGround = new THREE.Mesh(
        new THREE.PlaneGeometry(1200, 1200),
        new THREE.MeshStandardMaterial({
          map: createGroundTexture('#273449', '#334155', '#475569'),
          roughness: 0.92
        })
      );
      fallbackGround.rotation.x = -Math.PI / 2;
      fallbackGround.position.y = -0.04;
      fallbackGround.receiveShadow = true;
      fallbackGround.visible = lightingState.customMapFloorVisible;
      envState.fallbackGroundMesh = fallbackGround;
      group.add(fallbackGround);

      if (envState.customWorldScene) {
        group.add(envState.customWorldScene);
      }
    }

    function switchEnvironment(index, showNotification = true) {
      envState.currentIndex = ((index % ENVIRONMENTS.length) + ENVIRONMENTS.length) % ENVIRONMENTS.length;
      envState.fallbackGroundMesh = null;

      // Clear previous world meshes, traffic, tire skid marks & colliders
      while (envState.worldGroup.children.length > 0) {
        envState.worldGroup.remove(envState.worldGroup.children[0]);
      }
      clearTraffic();
      clearWorldColliders();
      clearSkidMarks();

      const activeEnv = ENVIRONMENTS[envState.currentIndex];
      if (typeof activeEnv.defaultTodIndex === 'number') {
        setTimeOfDay(activeEnv.defaultTodIndex, false);
      } else {
        setTimeOfDay(lightingState.presetIndex, false);
      }

      if (activeEnv.id === 'circuit') {
        buildProvingCircuit(envState.worldGroup);
      } else if (activeEnv.id === 'neonCity') {
        buildSunsetNeonCity(envState.worldGroup);
      } else if (activeEnv.id === 'bridge') {
        buildBridge(envState.worldGroup);
      } else {
        buildCustomGlbEnvironment(envState.worldGroup);
      }

      decorateForChristmas(envState.worldGroup, activeEnv.id);
      decorateForLagos(envState.worldGroup, activeEnv.id);
      buildRoadLife(envState.worldGroup, activeEnv.id);

      const mapNameEl = document.getElementById('hud-map-name');
      if (mapNameEl) mapNameEl.textContent = activeEnv.name;

      resetArcadeForMapSwitch(activeEnv.id, envState.worldGroup);
      resetCar();
      if (showNotification) {
        showToast(`Switched Map: ${activeEnv.name}`);
        prewarm();      // upload new textures / compile shaders now rather than mid-drive
      }
    }

    function cycleEnvironment() {
      switchEnvironment(envState.currentIndex + 1, true);
    }

    function registerAndActivateCustomWorld(gltfScene, labelName = 'Custom Map (.glb)') {
      gltfScene.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });

      envState.customWorldScene = gltfScene;

      let customIdx = ENVIRONMENTS.findIndex((e) => e.id === 'customGlb');
      if (customIdx === -1) {
        ENVIRONMENTS.push({
          id: 'customGlb',
          name: labelName
        });
        customIdx = ENVIRONMENTS.length - 1;
      } else {
        ENVIRONMENTS[customIdx].name = labelName;
      }

      switchEnvironment(customIdx, true);
    }

    function loadCustomWorldModel() {
      const resolvedUrl = resolveModelUrl(CONFIG.model.worldUrl);
      if (!resolvedUrl) return;

      const loader = new GLTFLoader();
      loader.load(
        resolvedUrl,
        (gltf) => {
          registerAndActivateCustomWorld(gltf.scene, 'Custom Map (.glb)');
        },
        undefined,
        (err) => {
          console.warn('Could not load CONFIG.model.worldUrl:', err);
        }
      );
    }

    function initLocalWorldGlbPicker() {
      const btn = document.getElementById('btn-load-world-glb');
      const fileInput = document.getElementById('input-world-glb-file');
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
              registerAndActivateCustomWorld(gltf.scene, file.name);
            },
            (err) => {
              console.error('Failed to parse world .glb:', err);
              showToast('Could not parse Map .glb file');
            }
          );
        };
        reader.readAsArrayBuffer(file);
      });
    }

export { ENVIRONMENTS, TIME_OF_DAY_PRESETS, setTimeOfDay, cycleTimeOfDay, toggleCustomMapFloor, switchEnvironment, cycleEnvironment, loadCustomWorldModel, initLocalWorldGlbPicker };
