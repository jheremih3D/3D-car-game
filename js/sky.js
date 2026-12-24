import * as THREE from '../vendor/three/three.module.js';
import { scene, camera } from './core.js?v=10';

// =========================================================================
// GRADIENT SKY DOME: sunset gradients, glowing sun / moon disc, night stars
// =========================================================================
const skyUniforms = {
  uTop: { value: new THREE.Color(0x3f86c9) },
  uMid: { value: new THREE.Color(0x8fc2ea) },
  uHorizon: { value: new THREE.Color(0xa9cfe9) },
  uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.5).normalize() },
  uSunColor: { value: new THREE.Color(0xfff2c9) },
  uSunSize: { value: 0.9997 },   // cosine of the sun disc's angular radius
  uSunDisc: { value: 1.0 },      // 0 = hidden disc, 1 = full
  uSunGlow: { value: 0.35 },
  uStars: { value: 0.0 },
  uTime: { value: 0.0 },
  uCloudLit: { value: new THREE.Color(0xffffff) },
  uCloudShade: { value: new THREE.Color(0xb9c6d6) },
  uCloudCover: { value: 0.55 },
  uCloudOpacity: { value: 0.9 },
  uCloudQ: { value: 2.0 }
};

const vertexShader = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vDir;
  uniform vec3 uTop;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunSize;
  uniform float uSunDisc;
  uniform float uSunGlow;
  uniform float uStars;
  uniform float uTime;
  uniform vec3 uCloudLit;
  uniform vec3 uCloudShade;
  uniform float uCloudCover;
  uniform float uCloudOpacity;
  uniform float uCloudQ;

  float hash13(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
               mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p, int oct) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { if (i >= oct) break; v += a * vnoise(p); p = p * 2.03 + 11.7; a *= 0.5; }
    return v;
  }

  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    float uStarsDim = 1.0;

    // 3-stop vertical gradient: horizon -> mid -> top
    float t = pow(clamp(h, 0.0, 1.0), 0.6);
    vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.38, t));
    col = mix(col, uTop, smoothstep(0.30, 1.0, t));
    // below the horizon fades to the horizon colour so fog and sky meet cleanly
    col = mix(col, uHorizon, smoothstep(0.0, -0.12, h));

    // sun / moon: soft halo + bright disc (values above 1.0 feed the bloom pass)
    float sd = max(dot(d, uSunDir), 0.0);
    float halo = pow(sd, 10.0) * uSunGlow + pow(sd, 64.0) * uSunGlow * 1.4;
    // warm band hugging the horizon on the sun side
    float band = exp(-abs(h) * 9.0) * pow(sd, 2.0) * uSunGlow * 0.55;
    col += uSunColor * (halo + band);
    float disc = smoothstep(uSunSize, uSunSize + 0.00035, sd) * uSunDisc;
    col = mix(col, uSunColor * 1.9, disc);

    // drifting clouds on a flat layer overhead (lit from the sun's side)
    if (h > 0.0 && uCloudQ > 0.5) {
      vec2 uv = d.xz / (h + 0.2) * 0.62 + vec2(uTime * 0.010, uTime * 0.004);
      float n = fbm(uv, uCloudQ > 1.5 ? 4 : 3) * (uCloudQ > 1.5 ? 1.0 : 1.12);
      float c = smoothstep(1.0 - uCloudCover, 1.0 - uCloudCover + 0.26, n);
      c *= smoothstep(0.0, 0.2, h);
      float lit = 0.6;
      if (uCloudQ > 1.5) {
        float n2 = fbm(uv + normalize(uSunDir.xz + 0.0001) * 0.09, 3);
        lit = clamp((n - n2) * 3.4 + 0.55, 0.0, 1.0);
      }
      vec3 cloudCol = mix(uCloudShade, uCloudLit, lit);
      cloudCol += uSunColor * pow(sd, 5.0) * 0.55 * uSunGlow;
      col = mix(col, cloudCol, c * uCloudOpacity);
      // stars shouldn't show through thick cloud
      uStarsDim = 1.0 - c * uCloudOpacity;
    }

    // stars
    if (uStars > 0.0 && h > 0.03) {
      vec3 g = d * 240.0;
      vec3 cell = floor(g);
      float r = hash13(cell);
      float dist = length(fract(g) - 0.5);
      float star = step(0.9965, r) * smoothstep(0.30, 0.0, dist);
      float twinkle = 0.65 + 0.35 * hash13(cell + 7.0);
      col += vec3(0.85, 0.9, 1.0) * star * twinkle * uStars * uStarsDim * smoothstep(0.03, 0.35, h);
    }

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

let skyMesh = null;

function initSky() {
  if (skyMesh) return;
  const geo = new THREE.SphereGeometry(400, 32, 20);
  const mat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader,
    fragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false
  });
  skyMesh = new THREE.Mesh(geo, mat);
  skyMesh.renderOrder = -1000;
  skyMesh.frustumCulled = false;
  scene.add(skyMesh);
}

/** Applies a TIME_OF_DAY_PRESETS entry's `sky` block to the dome. */
function applySkyPreset(preset) {
  if (!preset || !preset.sky) return;
  const s = preset.sky;
  skyUniforms.uTop.value.setHex(s.top);
  skyUniforms.uMid.value.setHex(s.mid);
  skyUniforms.uHorizon.value.setHex(preset.skyHex);
  skyUniforms.uSunColor.value.setHex(s.sunColor);
  skyUniforms.uSunSize.value = s.sunSize;
  skyUniforms.uSunDisc.value = s.sunDisc;
  skyUniforms.uSunGlow.value = s.sunGlow;
  skyUniforms.uStars.value = s.stars;
  const cl = preset.cloud || { lit: 0xffffff, shade: 0xb9c6d6, cover: 0.5, opacity: 0.85 };
  skyUniforms.uCloudLit.value.setHex(cl.lit);
  skyUniforms.uCloudShade.value.setHex(cl.shade);
  skyUniforms.uCloudCover.value = cl.cover;
  skyUniforms.uCloudOpacity.value = cl.opacity;
  skyUniforms.uSunDir.value
    .set(preset.sunOffset[0], preset.sunOffset[1], preset.sunOffset[2])
    .normalize();
}

/** Keeps the dome centred on the camera so the sky never gets closer or farther. */
/** 0 = no clouds, 1 = cheap clouds, 2 = full clouds */
function setSkyQuality(q) {
  skyUniforms.uCloudQ.value = q;
}

function updateSky(dt = 0) {
  skyUniforms.uTime.value += dt;
  if (skyMesh) skyMesh.position.copy(camera.position);
}

export { initSky, applySkyPreset, updateSky, setSkyQuality };
