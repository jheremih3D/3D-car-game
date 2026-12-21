import * as THREE from 'three';
import { CONFIG } from './config.js?v=8';
import { scene, carState, collisionState, cameraState, juiceState, arcadeState, queueArcadeEvent, showToast } from './core.js?v=8';
import { playCollisionSound, playLapChime } from './audio.js?v=8';
import { createRampChevronTexture } from './textures.js?v=8';

// =========================================================================
    // 6. COLLISIONS, STUNT RAMPS & JUMP PHYSICS, SPARKS & KNOCKABLE PROPS
    // =========================================================================
    function clearWorldColliders() {
      collisionState.staticBoxes.length = 0;
      collisionState.staticCylinders.length = 0;
      collisionState.ramps.length = 0;
      collisionState.dynamicProps.length = 0;
      collisionState.propsHitCount = 0;

      const hitsEl = document.getElementById('hud-props-hit');
      if (hitsEl) hitsEl.textContent = '0';
    }

    function registerStaticBox(cx, cz, width, depth, height = 2.0) {
      collisionState.staticBoxes.push({
        minX: cx - width * 0.5,
        maxX: cx + width * 0.5,
        minZ: cz - depth * 0.5,
        maxZ: cz + depth * 0.5,
        height
      });
    }

    function registerStaticCylinder(x, z, radius, height = 3.0) {
      collisionState.staticCylinders.push({ x, z, radius, height });
    }

    /**
     * Builds a wedge stunt ramp with glowing side rails and registers its
     * elevation & launch slope for both player and AI cars.
     */
    function spawnStuntRamp(group, cx, cz, width, length, height, dirCard = 'N', accentHex = 0x38bdf8) {
      const rampGroup = new THREE.Group();
      rampGroup.position.set(cx, 0, cz);

      let rotY = 0;
      let dirX = 0;
      let dirZ = 1;
      if (dirCard === 'S') {
        rotY = Math.PI;
        dirX = 0;
        dirZ = -1;
      } else if (dirCard === 'E') {
        rotY = Math.PI * 0.5;
        dirX = 1;
        dirZ = 0;
      } else if (dirCard === 'W') {
        rotY = -Math.PI * 0.5;
        dirX = -1;
        dirZ = 0;
      }
      rampGroup.rotation.y = rotY;
      group.add(rampGroup);

      // Wedge prism geometry (local +Z rises from y=0 at -length/2 to y=height at +length/2)
      const hw = width * 0.5;
      const hl = length * 0.5;
      // Counter-clockwise winding seen from OUTSIDE for every face, so nothing is culled/see-through.
      const vertices = new Float32Array([
        // Top sloped deck (2 triangles)
        -hw, 0, -hl,   hw, height, hl,   hw, 0, -hl,
        -hw, 0, -hl,  -hw, height, hl,   hw, height, hl,
        // Back vertical face (+Z)
        -hw, 0, hl,    hw, 0, hl,    hw, height, hl,
        -hw, 0, hl,    hw, height, hl,  -hw, height, hl,
        // Left side triangle (-X)
        -hw, 0, -hl,  -hw, 0, hl,   -hw, height, hl,
        // Right side triangle (+X)
         hw, 0, -hl,   hw, height, hl,   hw, 0, hl,
        // Underside (2 triangles)
        -hw, 0, -hl,   hw, 0, -hl,   hw, 0, hl,
        -hw, 0, -hl,   hw, 0, hl,   -hw, 0, hl
      ]);
      const wedgeGeo = new THREE.BufferGeometry();
      wedgeGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
      // UVs: only the sloped deck (first 6 vertices) is textured with chevrons;
      // every other face samples the dark corner texel.
      const uvs = new Float32Array(48);
      uvs.set([0, 0,  1, 1,  1, 0,   0, 0,  0, 1,  1, 1]);
      wedgeGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      wedgeGeo.computeVertexNormals();

      const deckMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: createRampChevronTexture(accentHex, false),
        emissive: 0xffffff,
        emissiveMap: createRampChevronTexture(accentHex, true),
        emissiveIntensity: 1.1,
        roughness: 0.65,
        metalness: 0.25,
        side: THREE.DoubleSide
      });
      const wedgeMesh = new THREE.Mesh(wedgeGeo, deckMat);
      wedgeMesh.castShadow = true;
      wedgeMesh.receiveShadow = true;
      rampGroup.add(wedgeMesh);

      // Glowing neon side rails & launch lip strip
      const slopeLen = Math.hypot(length, height);
      const slopeAngle = Math.atan2(height, length);
      // slightly over-bright (HDR) so the rails glow when bloom is on
      const railMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accentHex).multiplyScalar(1.7) });

      [-hw + 0.14, hw - 0.14].forEach((rx) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, slopeLen), railMat);
        rail.position.set(rx, height * 0.5 + 0.05, 0);
        rail.rotation.x = -slopeAngle;
        rampGroup.add(rail);
      });

      const lipBar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.16, 0.35), railMat);
      lipBar.position.set(0, height + 0.04, hl - 0.15);
      rampGroup.add(lipBar);

      const worldW = (dirCard === 'E' || dirCard === 'W') ? length : width;
      const worldD = (dirCard === 'E' || dirCard === 'W') ? width : length;

      collisionState.ramps.push({
        x: cx,
        z: cz,
        width: worldW,
        length: worldD,
        rampLen: length,
        height,
        dirX,
        dirZ,
        minX: cx - worldW * 0.5,
        maxX: cx + worldW * 0.5,
        minZ: cz - worldD * 0.5,
        maxZ: cz + worldD * 0.5,
        slopeAngle
      });
    }

    function evaluatePointRampHeight(px, pz) {
      for (const r of collisionState.ramps) {
        if (px >= r.minX && px <= r.maxX && pz >= r.minZ && pz <= r.maxZ) {
          const relAlong = (px - r.x) * r.dirX + (pz - r.z) * r.dirZ;
          const t = THREE.MathUtils.clamp((relAlong + r.rampLen * 0.5) / r.rampLen, 0, 1);
          return {
            onRamp: true,
            height: t * r.height,
            t,
            slopeAngle: r.slopeAngle,
            ramp: r
          };
        }
      }
      return { onRamp: false, height: 0, t: 0, slopeAngle: 0, ramp: null };
    }

    function evaluateCarRampAndGround(dt) {
      const sinH = Math.sin(carState.heading);
      const cosH = Math.cos(carState.heading);
      const cx = carState.group.position.x;
      const cz = carState.group.position.z;

      const frontSample = evaluatePointRampHeight(cx + sinH * 1.4, cz + cosH * 1.4);
      const centerSample = evaluatePointRampHeight(cx, cz);
      const rearSample = evaluatePointRampHeight(cx - sinH * 1.4, cz - cosH * 1.4);

      const rawSupportHeight = Math.max(frontSample.height, centerSample.height, rearSample.height);
      const activeSample = frontSample.onRamp ? frontSample : (centerSample.onRamp ? centerSample : rearSample);

      // Prevent teleporting onto the roof of a ramp if hitting its tall vertical back/side wall from ground level
      const hitTallRampWall = !carState.isAirborne && (rawSupportHeight - carState.y > 0.85);
      const supportHeight = hitTallRampWall ? 0 : rawSupportHeight;

      // Grounded or climbing a stunt ramp
      if (!carState.isAirborne && carState.y <= supportHeight + 0.12 && carState.verticalVel <= 0.6) {
        carState.y = supportHeight;
        carState.verticalVel = 0;

        if (!hitTallRampWall && activeSample.onRamp) {
          const alignment = sinH * activeSample.ramp.dirX + cosH * activeSample.ramp.dirZ;
          carState.rampSlopePitch = -activeSample.slopeAngle * alignment;

          if (activeSample.t > 0.5 && alignment > 0.45 && carState.speed > 8.5) {
            carState.pendingRampLaunchVel = Math.sin(activeSample.slopeAngle) * carState.speed * 1.18;
          }

          // Launch reliably even at 185+ km/h when crossing the upper ramp lip
          const frontClearedLip = !frontSample.onRamp && (centerSample.onRamp || rearSample.onRamp) && carState.pendingRampLaunchVel > 1.5;
          if ((activeSample.t > 0.85 && alignment > 0.45 && carState.speed > 10.0) || frontClearedLip) {
            carState.verticalVel = Math.max(
              carState.pendingRampLaunchVel,
              Math.sin(activeSample.slopeAngle) * carState.speed * 1.18
            );
            carState.pendingRampLaunchVel = 0;
            carState.isAirborne = true;
            carState.airTime = 0;
            carState.jumpDistance = 0;
          }
        } else {
          // Also launch if a very fast frame stepped completely off the top lip in one tick
          if (carState.pendingRampLaunchVel > 1.5 && carState.speed > 10.0) {
            carState.verticalVel = carState.pendingRampLaunchVel;
            carState.pendingRampLaunchVel = 0;
            carState.isAirborne = true;
            carState.airTime = 0;
            carState.jumpDistance = 0;
          } else {
            carState.pendingRampLaunchVel = 0;
            carState.rampSlopePitch = 0;
          }
        }
      } else {
        // Mid-air ballistic flight
        carState.pendingRampLaunchVel = 0;
        carState.isAirborne = true;
        carState.airTime += dt;
        carState.jumpDistance += Math.abs(carState.speed) * dt;
        carState.verticalVel -= CONFIG.car.gravity * dt;
        carState.y += carState.verticalVel * dt;

        // Touchdown check once descending back onto track or ramp
        if (carState.y <= supportHeight && carState.verticalVel <= 0) {
          carState.y = supportHeight;
          carState.verticalVel = 0;

          if (carState.airTime > 0.22) {
            carState.impactJoltPitch = 0.085;
            cameraState.shakeIntensity = Math.min(0.42, carState.airTime * 0.34);
            playCollisionSound(0.42);

            if (carState.jumpDistance >= 8.0) {
              const distMeters = Math.round(carState.jumpDistance);
              const nosBonus = Math.min(35, Math.round(carState.jumpDistance * 0.8));
              juiceState.nitro = Math.min(100, juiceState.nitro + nosBonus);
              arcadeState.lastJumpMeters = distMeters;
              queueArcadeEvent('jump', distMeters * 30, `STUNT JUMP ${distMeters}m!`);
              showToast(`Stunt Jump: ${distMeters}m! (+${nosBonus}% NOS)`);
            }
          }

          carState.isAirborne = false;
          carState.airTime = 0;
          carState.jumpDistance = 0;
          carState.rampSlopePitch = 0;
        } else {
          const flightPitch = -Math.atan2(carState.verticalVel, Math.max(10, Math.abs(carState.speed))) * 0.65;
          carState.rampSlopePitch = THREE.MathUtils.clamp(flightPitch, -0.35, 0.35);
        }
      }

      carState.group.position.y = carState.y;
    }

    function spawnKnockableCone(group, x, z) {
      const coneGroup = new THREE.Group();
      coneGroup.position.set(x, 0, z);

      const coneMesh = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.82, 12),
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 })
      );
      coneMesh.position.y = 0.41;
      coneMesh.castShadow = true;
      coneGroup.add(coneMesh);

      const baseMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.08, 0.68),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 })
      );
      baseMesh.position.y = 0.04;
      coneGroup.add(baseMesh);

      group.add(coneGroup);
      collisionState.dynamicProps.push({
        mesh: coneGroup,
        spawnPos: new THREE.Vector3(x, 0, z),
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        radius: 0.38,
        halfHeight: 0.42,
        hit: false
      });
    }

    function spawnCrashBarrel(group, x, z) {
      const barrelGroup = new THREE.Group();
      barrelGroup.position.set(x, 0, z);

      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 1.05, 14),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 })
      );
      body.position.y = 0.525;
      body.castShadow = true;
      barrelGroup.add(body);

      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.43, 0.43, 0.24, 14),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 })
      );
      stripe.position.y = 0.525;
      barrelGroup.add(stripe);

      group.add(barrelGroup);
      collisionState.dynamicProps.push({
        mesh: barrelGroup,
        spawnPos: new THREE.Vector3(x, 0, z),
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        radius: 0.46,
        halfHeight: 0.52,
        hit: false
      });
    }

    function resetDynamicProps() {
      for (const prop of collisionState.dynamicProps) {
        prop.mesh.position.copy(prop.spawnPos);
        prop.mesh.rotation.set(0, 0, 0);
        prop.vel.set(0, 0, 0);
        prop.angVel.set(0, 0, 0);
        prop.hit = false;
      }
      collisionState.propsHitCount = 0;
      const hitsEl = document.getElementById('hud-props-hit');
      if (hitsEl) hitsEl.textContent = '0';
    }

    const sparkPool = [];
    let sparkCursor = 0;

    function emitImpactSparks(worldPos, count = 8) {
      if (sparkPool.length === 0) {
        const geo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
        for (let i = 0; i < 48; i++) {
          const mat = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfacc15 : 0xf97316 });
          const m = new THREE.Mesh(geo, mat);
          m.visible = false;
          scene.add(m);
          sparkPool.push({ mesh: m, vel: new THREE.Vector3(), life: 0, maxLife: 0.35 });
        }
      }

      for (let i = 0; i < count; i++) {
        const s = sparkPool[sparkCursor];
        sparkCursor = (sparkCursor + 1) % sparkPool.length;
        s.mesh.position.copy(worldPos);
        s.mesh.visible = true;
        s.vel.set(
          (Math.random() - 0.5) * 11,
          2.5 + Math.random() * 6.5,
          (Math.random() - 0.5) * 11
        );
        s.life = 0;
        s.maxLife = 0.24 + Math.random() * 0.18;
      }
    }

    function updateSparks(dt) {
      for (const s of sparkPool) {
        if (!s.mesh.visible) continue;
        s.life += dt;
        if (s.life >= s.maxLife) {
          s.mesh.visible = false;
          continue;
        }
        s.vel.y -= 18 * dt;
        s.mesh.position.addScaledVector(s.vel, dt);
        s.mesh.scale.setScalar(1 - s.life / s.maxLife);
      }
    }

    function updateDynamicProps(dt) {
      for (const prop of collisionState.dynamicProps) {
        if (prop.vel.lengthSq() < 0.001 && prop.mesh.position.y <= 0.01) continue;

        prop.vel.y -= 20 * dt;
        prop.mesh.position.addScaledVector(prop.vel, dt);
        prop.mesh.rotation.x += prop.angVel.x * dt;
        prop.mesh.rotation.y += prop.angVel.y * dt;
        prop.mesh.rotation.z += prop.angVel.z * dt;

        if (prop.mesh.position.y < 0) {
          prop.mesh.position.y = 0;
          prop.vel.y = Math.abs(prop.vel.y) * 0.28;
          prop.vel.x *= 0.72;
          prop.vel.z *= 0.72;
          prop.angVel.multiplyScalar(0.68);
        }
      }
    }

    const _sparkPos = new THREE.Vector3();

    function resolveCarCollisions(dt) {
      const sinBody = Math.sin(carState.heading);
      const cosBody = Math.cos(carState.heading);
      let sinVel = Math.sin(carState.moveHeading);
      let cosVel = Math.cos(carState.moveHeading);
      const r = carState.colliderRadius;
      let hitWallThisFrame = false;
      let maxNormalImpact = 0;

      for (const offsetZ of carState.colliderOffsets) {
        const sx = carState.group.position.x + sinBody * offsetZ;
        const sz = carState.group.position.z + cosBody * offsetZ;

        // 0. Solid Back/High-Side Ramp Walls (when driving into the tall vertical end of a ramp from ground level)
        for (const ramp of collisionState.ramps) {
          const relAlong = (sx - ramp.x) * ramp.dirX + (sz - ramp.z) * ramp.dirZ;
          const t = THREE.MathUtils.clamp((relAlong + ramp.rampLen * 0.5) / ramp.rampLen, 0, 1);
          const rampDeckH = t * ramp.height;
          if (rampDeckH - carState.y <= 0.85) continue;

          const closestX = THREE.MathUtils.clamp(sx, ramp.minX, ramp.maxX);
          const closestZ = THREE.MathUtils.clamp(sz, ramp.minZ, ramp.maxZ);
          const dx = sx - closestX;
          const dz = sz - closestZ;
          const distSq = dx * dx + dz * dz;
          if (distSq < r * r) {
            const dist = Math.sqrt(distSq);
            const nx = dist > 0.0001 ? dx / dist : -sinVel;
            const nz = dist > 0.0001 ? dz / dist : -cosVel;
            const penetration = dist > 0.0001 ? (r - dist) : r * 0.5;
            carState.group.position.x += nx * penetration;
            carState.group.position.z += nz * penetration;

            const vDotN = (sinVel * carState.speed) * nx + (cosVel * carState.speed) * nz;
            if (vDotN < 0) {
              maxNormalImpact = Math.max(maxNormalImpact, Math.abs(vDotN));
              hitWallThisFrame = true;
              carState.speed *= 0.45;
              carState.moveHeading = carState.heading;
              sinVel = Math.sin(carState.moveHeading);
              cosVel = Math.cos(carState.moveHeading);
              _sparkPos.set(closestX, carState.y + 0.55, closestZ);
            }
          }
        }

        // 1. Static AABB Walls, Grandstands, Towers & Skyscrapers
        for (const box of collisionState.staticBoxes) {
          if (carState.y > box.height - 0.15) continue;

          const closestX = THREE.MathUtils.clamp(sx, box.minX, box.maxX);
          const closestZ = THREE.MathUtils.clamp(sz, box.minZ, box.maxZ);
          const dx = sx - closestX;
          const dz = sz - closestZ;
          const distSq = dx * dx + dz * dz;

          if (distSq < r * r) {
            const dist = Math.sqrt(distSq);
            let nx = 0;
            let nz = 0;
            let penetration = 0;

            if (dist > 0.0001) {
              nx = dx / dist;
              nz = dz / dist;
              penetration = r - dist;
            } else {
              nx = -sinVel;
              nz = -cosVel;
              penetration = r * 0.5;
            }

            carState.group.position.x += nx * penetration;
            carState.group.position.z += nz * penetration;

            const vDotN = (sinVel * carState.speed) * nx + (cosVel * carState.speed) * nz;
            if (vDotN < 0) {
              const impactMag = Math.abs(vDotN);
              maxNormalImpact = Math.max(maxNormalImpact, impactMag);
              hitWallThisFrame = true;

              const newVx = (sinVel * carState.speed) - (1 + CONFIG.collision.wallRestitution) * vDotN * nx;
              const newVz = (cosVel * carState.speed) - (1 + CONFIG.collision.wallRestitution) * vDotN * nz;
              const sign = carState.speed >= 0 ? 1 : -1;
              const deflectedMag = Math.hypot(newVx, newVz);
              if (deflectedMag > 0.25) {
                carState.moveHeading = Math.atan2(newVx * sign, newVz * sign);
                let bodyDiff = carState.moveHeading - carState.heading;
                while (bodyDiff > Math.PI) bodyDiff -= Math.PI * 2;
                while (bodyDiff < -Math.PI) bodyDiff += Math.PI * 2;
                carState.heading += bodyDiff * 0.35;
              }
              carState.speed = sign * deflectedMag * Math.max(0.4, 1 - CONFIG.collision.scrapeFriction * dt);
              sinVel = Math.sin(carState.moveHeading);
              cosVel = Math.cos(carState.moveHeading);

              _sparkPos.set(closestX, carState.y + 0.55, closestZ);
            }
          }
        }

        // 2. Static Cylindrical Poles & Gantry Posts
        for (const cyl of collisionState.staticCylinders) {
          if (carState.y > cyl.height - 0.15) continue;
          const dx = sx - cyl.x;
          const dz = sz - cyl.z;
          const minDist = r + cyl.radius;
          const distSq = dx * dx + dz * dz;

          if (distSq < minDist * minDist && distSq > 0.0001) {
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const nz = dz / dist;
            const penetration = minDist - dist;

            carState.group.position.x += nx * penetration;
            carState.group.position.z += nz * penetration;

            const vDotN = (sinVel * carState.speed) * nx + (cosVel * carState.speed) * nz;
            if (vDotN < 0) {
              maxNormalImpact = Math.max(maxNormalImpact, Math.abs(vDotN));
              hitWallThisFrame = true;
              carState.speed *= 0.65;
              carState.moveHeading = carState.heading;
              sinVel = Math.sin(carState.moveHeading);
              cosVel = Math.cos(carState.moveHeading);
              _sparkPos.set(cyl.x + nx * cyl.radius, carState.y + 0.55, cyl.z + nz * cyl.radius);
            }
          }
        }

        // 3. Knockable Traffic Cones & Crash Barrels
        if (carState.y < 1.35) {
          for (const prop of collisionState.dynamicProps) {
            const dx = prop.mesh.position.x - sx;
            const dz = prop.mesh.position.z - sz;
            const minDist = r + prop.radius;
            const distSq = dx * dx + dz * dz;

            if (distSq < minDist * minDist) {
              const dist = Math.max(0.05, Math.sqrt(distSq));
              const nx = dx / dist;
              const nz = dz / dist;
              const launchSpeed = Math.max(7.5, Math.abs(carState.speed) * 1.15);

              prop.vel.set(
                nx * launchSpeed + (Math.random() - 0.5) * 3,
                4.2 + Math.random() * 3.5,
                nz * launchSpeed + (Math.random() - 0.5) * 3
              );
              prop.angVel.set(
                (Math.random() - 0.5) * 14,
                (Math.random() - 0.5) * 14,
                (Math.random() - 0.5) * 14
              );

              if (!prop.hit) {
                prop.hit = true;
                collisionState.propsHitCount += 1;
                const hitsEl = document.getElementById('hud-props-hit');
                if (hitsEl) hitsEl.textContent = String(collisionState.propsHitCount);
                queueArcadeEvent('prop', 120, 'PROP SMASH +120');
                playCollisionSound(0.28);
              }
            }
          }
        }
      }

      if (hitWallThisFrame && maxNormalImpact > 2.2) {
        if (maxNormalImpact > 11.5) {
          arcadeState.comboBroken = true;
        }
        const intensity = THREE.MathUtils.clamp(maxNormalImpact / 28, 0.2, 1.0);
        cameraState.shakeIntensity = Math.max(cameraState.shakeIntensity, intensity * 0.45);
        carState.impactJoltPitch = 0.045 * intensity;
        collisionState.hudFlashTimer = 0.18;
        emitImpactSparks(_sparkPos, Math.ceil(6 + intensity * 10));
        playCollisionSound(intensity);
      }
    }

export {
  clearWorldColliders, registerStaticBox, registerStaticCylinder,
  spawnStuntRamp, evaluatePointRampHeight, evaluateCarRampAndGround,
  spawnKnockableCone, spawnCrashBarrel, resetDynamicProps,
  emitImpactSparks, updateSparks, updateDynamicProps, resolveCarCollisions
};
