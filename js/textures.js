import * as THREE from 'three';
import { renderer } from './core.js';

// =========================================================================
    // 3. PROCEDURAL CANVAS TEXTURES (Asphalt Grid, Checkered Flag, Neon Windows)
    // =========================================================================
    function createGroundTexture(baseHex = '#334155', subLineHex = '#3e4e63', borderHex = '#475569') {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, 512, 512);

      ctx.strokeStyle = subLineHex;
      ctx.lineWidth = 2;
      const step = 64;
      for (let i = 0; i <= 512; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 512);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(512, i);
        ctx.stroke();
      }

      ctx.strokeStyle = borderHex;
      ctx.lineWidth = 4;
      ctx.strokeRect(0, 0, 512, 512);

      const texture = new THREE.CanvasTexture(canvas);
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(110, 110);
      texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
      return texture;
    }

    function createCheckeredTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 64;
      const ctx = canvas.getContext('2d');
      const sq = 16;

      for (let y = 0; y < 64; y += sq) {
        for (let x = 0; x < 256; x += sq) {
          ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#f8fafc' : '#0f172a';
          ctx.fillRect(x, y, sq, sq);
        }
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      return tex;
    }

    function createRumbleCurbTexture(colorAHex = '#ef4444', colorBHex = '#f8fafc') {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = colorAHex;
      ctx.fillRect(0, 0, 64, 128);
      ctx.fillStyle = colorBHex;
      ctx.fillRect(0, 128, 64, 128);

      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      return tex;
    }

    function createBuildingWindowTexture(accentCss = '#38bdf8') {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#0b1120';
      ctx.fillRect(0, 0, 128, 256);

      for (let y = 10; y < 244; y += 16) {
        for (let x = 10; x < 116; x += 18) {
          const lit = Math.random() > 0.34;
          if (lit) {
            ctx.fillStyle = Math.random() > 0.78 ? accentCss : '#fef08a';
            ctx.globalAlpha = 0.45 + Math.random() * 0.45;
            ctx.fillRect(x, y, 11, 9);
          }
        }
      }
      ctx.globalAlpha = 1.0;

      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      return tex;
    }

export { createGroundTexture, createCheckeredTexture, createRumbleCurbTexture, createBuildingWindowTexture };
