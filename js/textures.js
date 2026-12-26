import * as THREE from '../vendor/three/three.module.js';
import { renderer } from './core.js?v=14';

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

    /**
     * Glowing launch-ramp deck: rows of chevrons pointing up the slope (toward the lip).
     * emissive=true gives the black-background copy used as an emissive map, so the
     * chevrons light up like neon and feed the bloom pass.
     */
    function createRampChevronTexture(accentHex = 0x38bdf8, emissive = false) {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 384;
      const g = canvas.getContext('2d');
      const accent = '#' + accentHex.toString(16).padStart(6, '0');

      g.fillStyle = emissive ? '#000000' : '#1e293b';
      g.fillRect(0, 0, 128, 384);

      g.lineWidth = 15;
      g.lineJoin = 'miter';
      g.lineCap = 'butt';
      g.strokeStyle = accent;
      for (let i = 0; i < 4; i++) {
        const y = 64 + i * 84;               // canvas top = ramp lip, so chevrons brighten toward it
        g.globalAlpha = 1 - i * 0.18;
        g.beginPath();
        g.moveTo(20, y + 30);
        g.lineTo(64, y - 14);
        g.lineTo(108, y + 30);
        g.stroke();
      }
      g.globalAlpha = 1;

      // thin edge lines
      g.fillStyle = accent;
      g.fillRect(4, 0, 4, 384);
      g.fillRect(120, 0, 4, 384);

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      return tex;
    }

    /** Soft white radial glow, tinted per-sprite via material.color (used for light halos). */
    function createGlowSpriteTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const g = canvas.getContext('2d');
      const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0.0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.18, 'rgba(255,255,255,0.75)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.18)');
      grad.addColorStop(1.0, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    /** "POLICE" door lettering (transparent background). */
    function createPoliceDecalTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 64;
      const g = canvas.getContext('2d');
      g.font = '900 italic 46px Arial, Helvetica, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#0b1b3a';
      g.fillText('POLICE', 128, 34);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      return tex;
    }

export { createGroundTexture, createCheckeredTexture, createRumbleCurbTexture, createBuildingWindowTexture, createRampChevronTexture, createGlowSpriteTexture, createPoliceDecalTexture };
