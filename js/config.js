import * as THREE from '../vendor/three/three.module.js';

// =========================================================================
    // 1. CONFIGURATION & TUNING CONSTANTS
    // =========================================================================
    const CONFIG = {
      model: {
        // ---------------------------------------------------------------------
        // CUSTOM CAR & ENVIRONMENT .GLB PATHS & AUTO-SCALE SETTINGS:
        // Many 3D car .glb files are exported in centimeters (100x too big) or
        // millimeters (1000x too big). `autoNormalizeScale` measures any loaded
        // .glb car and automatically scales it to `targetCarLength` (4.4m),
        // centers X/Z over the wheels, and rests the tires flush on y = 0!
        // ---------------------------------------------------------------------
        carUrl: './models/my_car.glb',
        worldUrl: '',              // Optional: e.g. './models/my_track.glb'
        autoNormalizeScale: true,  // Automatically fits any .glb car to road scale
        targetCarLength: 4.4,      // Standard car length in meters
        defaultScalePercent: 100   // Extra fine-tune percentage (adjustable via "Car Size" slider)
      },
      car: {
        maxForwardSpeed: 38.0,     // units/sec (~136 km/h base, ~185 km/h with Nitro)
        maxReverseSpeed: 14.0,     // units/sec
        acceleration: 23.0,        // forward acceleration rate
        brakingForce: 48.0,        // active braking force when pressing opposite direction
        reverseAccel: 15.0,        // reverse acceleration rate
        rollingResistance: 10.0,    // natural coasting slowdown when no throttle
        handbrakeForce: 48.0,      // strong deceleration on Spacebar
        gravity: 22.0,             // downward gravity for stunt ramps & mid-air jumps
        defaultSensitivity: 45,    // 10 - 100 (controlled live via Steer Sensitivity slider)
        defaultStability: 75       // 10 - 100 (controlled live via Grip & Centering slider)
      },
      nitro: {
        speedMultiplier: 1.36,     // boosts top speed to ~185 km/h
        accelMultiplier: 1.7,      // strong surge when holding Shift
        drainRate: 30.0,           // % drained per second while boosting
        passiveRegenRate: 8.0,     // % recharged per second while driving normally
        driftRegenRate: 22.0,      // extra fast NOS recharge while drifting / handbraking
        fovBoost: 8.5              // extra speed-warp FOV kick under Nitro
      },
      collision: {
        defaultRadius: 0.96,
        defaultOffsets: [1.28, 0.0, -1.28],
        wallRestitution: 0.32,
        scrapeFriction: 2.2
      },
      camera: {
        // NOTE: If your custom .glb car has a higher/lower driver seat, tweak
        // `cockpitOffset` here (X = left/right, Y = up/down, Z = forward/back).
        cockpitOffset: new THREE.Vector3(0.0, 1.38, -0.08),
        cockpitLookAhead: new THREE.Vector3(0.0, 1.18, 12.0),

        hoodOffset: new THREE.Vector3(0.0, 1.14, 0.92),
        hoodLookAhead: new THREE.Vector3(0.0, 1.02, 16.0),

        chaseCloseOffset: new THREE.Vector3(0.0, 2.75, -6.5),
        chaseCloseLook: new THREE.Vector3(0.0, 1.05, 3.8),

        chaseFarOffset: new THREE.Vector3(0.0, 4.35, -10.2),
        chaseFarLook: new THREE.Vector3(0.0, 1.15, 4.5),

        fenderOffset: new THREE.Vector3(1.18, 0.72, 0.45),
        fenderLookAhead: new THREE.Vector3(0.85, 0.68, 14.0),

        heliOffset: new THREE.Vector3(0.0, 24.0, -10.0),
        heliLook: new THREE.Vector3(0.0, 0.5, 4.0),

        chasePosLerp: 8.8,
        chaseRotLerp: 10.5,
        maxSpeedFovBoost: 8.5
      }
    };

export { CONFIG };
