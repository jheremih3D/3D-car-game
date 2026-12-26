import { carState, collisionState, aiState, minimapState, envState, juiceState, arcadeState, showToast } from './core.js?v=14';
import { ENVIRONMENTS } from './world.js?v=14';

// =========================================================================
    // 6C. HEADING-UP CORNER MINIMAP RADAR
    // =========================================================================
    let minimapCanvas = null;
    let minimapCtx = null;

    function initMinimap() {
      minimapCanvas = document.getElementById('minimap-canvas');
      if (minimapCanvas) {
        minimapCtx = minimapCanvas.getContext('2d');
      }
    }

    function cycleMinimapMode() {
      minimapState.modeIndex = (minimapState.modeIndex + 1) % minimapState.ranges.length;
      const range = minimapState.ranges[minimapState.modeIndex];
      const panel = document.getElementById('minimap-panel');
      const rangeLabel = document.getElementById('hud-radar-range');

      if (range === 0) {
        panel?.classList.add('hidden');
        showToast('Minimap Radar Hidden (Press N to restore)');
      } else {
        panel?.classList.remove('hidden');
        if (rangeLabel) rangeLabel.textContent = `${range}m`;
        showToast(`Radar Zoom: ${range}m`);
      }
    }

    function updateMinimap() {
      if (!minimapCtx || !minimapCanvas) return;
      const rangeMeters = minimapState.ranges[minimapState.modeIndex];
      if (rangeMeters === 0) return;

      const w = minimapCanvas.width;
      const h = minimapCanvas.height;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const scale = (w * 0.46) / rangeMeters;

      minimapCtx.clearRect(0, 0, w, h);

      // Subtle radar range rings
      minimapCtx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      minimapCtx.lineWidth = 1;
      [0.45, 0.9].forEach((frac) => {
        minimapCtx.beginPath();
        minimapCtx.arc(cx, cy, w * 0.46 * frac, 0, Math.PI * 2);
        minimapCtx.stroke();
      });

      const px = carState.group.position.x;
      const pz = carState.group.position.z;
      const cosH = Math.cos(carState.heading);
      const sinH = Math.sin(carState.heading);

      // Helper: transforms world (wx, wz) into heading-up radar canvas coordinates
      const toRadar = (wx, wz) => {
        const dx = wx - px;
        const dz = wz - pz;
        const localRight = dx * cosH - dz * sinH;
        const localForward = dx * sinH + dz * cosH;
        return [cx - localRight * scale, cy - localForward * scale];
      };

      const activeEnv = ENVIRONMENTS[envState.currentIndex];
      minimapCtx.lineCap = 'round';
      minimapCtx.lineJoin = 'round';

      if (activeEnv && activeEnv.id === 'circuit') {
        // Proving Circuit Oval Loop
        minimapCtx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        minimapCtx.lineWidth = Math.max(4, 16 * scale);
        minimapCtx.beginPath();
        const pts = [
          [0, -182], [0, 182], [90, 182], [90, -182]
        ];
        pts.forEach(([wx, wz], idx) => {
          const [rx, ry] = toRadar(wx, wz);
          if (idx === 0) minimapCtx.moveTo(rx, ry);
          else minimapCtx.lineTo(rx, ry);
        });
        minimapCtx.closePath();
        minimapCtx.stroke();

        // Start/Finish line marker at (0, 18)
        const [fx1, fy1] = toRadar(-8, 18);
        const [fx2, fy2] = toRadar(8, 18);
        minimapCtx.strokeStyle = '#facc15';
        minimapCtx.lineWidth = 2.5;
        minimapCtx.beginPath();
        minimapCtx.moveTo(fx1, fy1);
        minimapCtx.lineTo(fx2, fy2);
        minimapCtx.stroke();
      } else if (activeEnv && activeEnv.id === 'neonCity') {
        // Neon City Grid Avenues & Cross Streets
        minimapCtx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
        minimapCtx.lineWidth = Math.max(3.5, 16 * scale);
        [-80, 0, 80].forEach((ax) => {
          const [x1, y1] = toRadar(ax, -132);
          const [x2, y2] = toRadar(ax, 212);
          minimapCtx.beginPath();
          minimapCtx.moveTo(x1, y1);
          minimapCtx.lineTo(x2, y2);
          minimapCtx.stroke();
        });
        [60, 160].forEach((sz) => {
          const [x1, y1] = toRadar(-120, sz);
          const [x2, y2] = toRadar(120, sz);
          minimapCtx.beginPath();
          minimapCtx.moveTo(x1, y1);
          minimapCtx.lineTo(x2, y2);
          minimapCtx.stroke();
        });
      }

      if (activeEnv && activeEnv.id === 'bridge') {
        minimapCtx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
        minimapCtx.lineWidth = Math.max(4, 24 * scale);
        minimapCtx.beginPath();
        minimapCtx.moveTo(...toRadar(0, -408));
        minimapCtx.lineTo(...toRadar(0, 408));
        minimapCtx.stroke();
      }

      // Stunt Launch Ramps (Cyan dots)
      for (const r of collisionState.ramps) {
        const [rx, ry] = toRadar(r.x, r.z);
        minimapCtx.fillStyle = '#38bdf8';
        minimapCtx.beginPath();
        minimapCtx.arc(rx, ry, 3.2, 0, Math.PI * 2);
        minimapCtx.fill();
      }

      // AI Traffic / Rival Cars
      if (aiState.enabled) {
        for (const ai of aiState.cars) {
          const [ax, ay] = toRadar(ai.x, ai.z);
          minimapCtx.fillStyle = ai.colorCss || '#fbbf24';
          minimapCtx.beginPath();
          minimapCtx.arc(ax, ay, 3.8, 0, Math.PI * 2);
          minimapCtx.fill();
        }
      }

      // Roadside Speed Trap Cameras (Violet squares)
      for (const trap of arcadeState.speedTraps) {
        const [tx, ty] = toRadar(trap.x, trap.z);
        minimapCtx.fillStyle = '#c084fc';
        minimapCtx.fillRect(tx - 2.5, ty - 2.5, 5, 5);
      }

      // Flashing Red/Blue Police Interceptors
      if (arcadeState.heatLevel > 0) {
        const flashRed = Math.sin(performance.now() * 0.018) > 0;
        for (const cop of arcadeState.cops) {
          const [kx, ky] = toRadar(cop.x, cop.z);
          minimapCtx.fillStyle = flashRed ? '#ef4444' : '#3b82f6';
          minimapCtx.beginPath();
          minimapCtx.arc(kx, ky, 4.5, 0, Math.PI * 2);
          minimapCtx.fill();
        }
      }

      // Time-Attack Active Checkpoint Beacon Ring (Pulsing Gold Target)
      if (arcadeState.timeAttackActive) {
        const [bx, by] = toRadar(arcadeState.checkpointPos.x, arcadeState.checkpointPos.z);
        minimapCtx.strokeStyle = '#facc15';
        minimapCtx.lineWidth = 2.2;
        minimapCtx.beginPath();
        minimapCtx.arc(bx, by, 5.2, 0, Math.PI * 2);
        minimapCtx.stroke();
      }

      // Rotating North (N) Compass Pip on Outer Ring
      const northAngle = carState.heading;
      const nx = cx + Math.sin(northAngle) * (w * 0.42);
      const ny = cy - Math.cos(northAngle) * (h * 0.42);
      minimapCtx.fillStyle = '#f43f5e';
      minimapCtx.font = 'bold 9px Inter, sans-serif';
      minimapCtx.textAlign = 'center';
      minimapCtx.textBaseline = 'middle';
      minimapCtx.fillText('N', nx, ny);

      // Center Player Directional Chevron
      minimapCtx.fillStyle = juiceState.isBoosting ? '#22d3ee' : '#34d399';
      minimapCtx.beginPath();
      minimapCtx.moveTo(cx, cy - 6.5);
      minimapCtx.lineTo(cx + 4.8, cy + 5.0);
      minimapCtx.lineTo(cx, cy + 2.5);
      minimapCtx.lineTo(cx - 4.8, cy + 5.0);
      minimapCtx.closePath();
      minimapCtx.fill();
    }

export { initMinimap, cycleMinimapMode, updateMinimap };
