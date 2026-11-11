// Shared materials, procedural textures, text labels and small math helpers.
import * as THREE from 'three';

export const COLORS = {
  void: new THREE.Color(0x05060b),
  mint: new THREE.Color(0x5cf2c4),
  violet: new THREE.Color(0x9d7bff),
  amber: new THREE.Color(0xffb547),
  ice: new THREE.Color(0xcfe8ff),
  white: new THREE.Color(0xeef2ff),
};
export const ROLE_COLOR = { edge: COLORS.ice, svc: COLORS.mint, ai: COLORS.violet, data: COLORS.amber, obs: COLORS.amber };

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const smooth = (t) => t * t * (3 - 2 * t);
export const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Deterministic PRNG so the world looks identical on every load.
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---- procedural hull texture: panel seams, greebles, tiny running lights ----
function hullCanvas(seed, { lights = true } = {}) {
  const r = rng(seed);
  const s = 512;
  const c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  g.fillStyle = '#8c93a8'; g.fillRect(0, 0, s, s);
  // panel plates with slight value variation
  for (let i = 0; i < 70; i++) {
    const w = 32 + r() * 160, h = 24 + r() * 120, x = r() * s, y = r() * s;
    const v = 120 + r() * 45 | 0;
    g.fillStyle = `rgb(${v},${v + 4},${v + 16})`;
    g.fillRect(x, y, w, h);
  }
  g.strokeStyle = 'rgba(20,24,36,.85)'; g.lineWidth = 2;
  for (let y = 0; y < s; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke(); }
  for (let i = 0; i < 40; i++) { const x = r() * s, y = (r() * 8 | 0) * 64; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 64); g.stroke(); }
  // greeble vents
  g.fillStyle = 'rgba(25,28,40,.9)';
  for (let i = 0; i < 26; i++) { const x = r() * s, y = r() * s; for (let k = 0; k < 5; k++) g.fillRect(x + k * 6, y, 3, 14); }
  const emis = document.createElement('canvas'); emis.width = emis.height = s;
  const e = emis.getContext('2d'); e.fillStyle = '#000'; e.fillRect(0, 0, s, s);
  if (lights) {
    for (let i = 0; i < 90; i++) {
      const x = r() * s, y = (r() * 8 | 0) * 64 + 30;
      e.fillStyle = r() < 0.7 ? '#9fffe2' : (r() < 0.5 ? '#c4b2ff' : '#ffd08a');
      e.fillRect(x, y, 2 + r() * 10, 2);
    }
  }
  return { color: c, emissive: emis };
}

const texCache = new Map();
export function hullMaterial({ seed = 3, tint = 0xffffff, emissiveIntensity = 1.6, metalness = 0.75, roughness = 0.42, repeat = [2, 1] } = {}) {
  const key = seed;
  if (!texCache.has(key)) {
    const { color, emissive } = hullCanvas(seed);
    const map = new THREE.CanvasTexture(color); map.colorSpace = THREE.SRGBColorSpace;
    const emap = new THREE.CanvasTexture(emissive); emap.colorSpace = THREE.SRGBColorSpace;
    for (const t of [map, emap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }
    texCache.set(key, { map, emap });
  }
  const { map, emap } = texCache.get(key);
  const m = new THREE.MeshStandardMaterial({
    color: tint, map: map.clone(), emissiveMap: emap.clone(), emissive: 0xffffff, emissiveIntensity,
    metalness, roughness,
  });
  for (const t of [m.map, m.emissiveMap]) { t.repeat.set(repeat[0], repeat[1]); t.needsUpdate = true; }
  return m;
}

export function glowMaterial(color, opacity = 1) {
  return new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false });
}
export function additive(color, opacity = 1) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
}

// Solar panel texture: violet-blue cells.
let panelTex = null;
export function panelMaterial() {
  if (!panelTex) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#0d0f22'; g.fillRect(0, 0, 256, 128);
    for (let x = 0; x < 16; x++) for (let y = 0; y < 8; y++) {
      const v = 30 + ((x * 7 + y * 13) % 9) * 4;
      g.fillStyle = `rgb(${v * .55 | 0},${v * .6 | 0},${v * 1.6 | 0})`; g.fillRect(x * 16 + 1, y * 16 + 1, 14, 14);
    }
    panelTex = new THREE.CanvasTexture(c); panelTex.colorSpace = THREE.SRGBColorSpace;
  }
  return new THREE.MeshStandardMaterial({ map: panelTex, metalness: 0.9, roughness: 0.22, color: 0xb9b2ff, emissive: 0x241a55, emissiveIntensity: 0.6 });
}

// ---- holographic text label (camera-facing sprite) ----
export function makeLabel(text, { size = 1, color = '#e8ecf5', accent = '#5cf2c4', font = 'JetBrains Mono', weight = 500, box = true, sub = '' } = {}) {
  const pad = 22, fs = 44;
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = `${weight} ${fs}px "${font}"`;
  const subFs = 26;
  const w1 = g.measureText(text).width;
  g.font = `400 ${subFs}px "JetBrains Mono"`;
  const w2 = sub ? g.measureText(sub).width : 0;
  const W = Math.ceil(Math.max(w1, w2) + pad * 2 + (box ? 18 : 0));
  const H = sub ? 120 : 80;
  c.width = W; c.height = H;
  if (box) {
    g.fillStyle = 'rgba(6,8,18,0.62)'; g.fillRect(0, 0, W, H);
    g.strokeStyle = accent; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, 18); g.lineTo(0, 0); g.lineTo(18, 0); g.stroke();
    g.beginPath(); g.moveTo(W, H - 18); g.lineTo(W, H); g.lineTo(W - 18, H); g.stroke();
    g.fillStyle = accent; g.fillRect(pad - 4, sub ? 30 : 32, 6, 16);
  }
  g.fillStyle = color; g.textBaseline = 'middle';
  g.font = `${weight} ${fs}px "${font}"`;
  g.fillText(text, pad + (box ? 14 : 0), sub ? 40 : H / 2 + 2);
  if (sub) { g.font = `400 ${subFs}px "JetBrains Mono"`; g.fillStyle = accent; g.fillText(sub, pad + (box ? 14 : 0), 88); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, fog: false });
  const sp = new THREE.Sprite(mat);
  const scale = size / 80;
  sp.scale.set(W * scale, H * scale, 1);
  sp.renderOrder = 10;
  return sp;
}

// Soft round glow sprite texture used by points and flares.
let dotTex = null;
export function dotTexture() {
  if (dotTex) return dotTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,.7)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  dotTex = new THREE.CanvasTexture(c);
  return dotTex;
}
export function flare(color, size = 1, opacity = 1) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  sp.scale.setScalar(size);
  return sp;
}

// Flowing-light tube shader for pipelines (uv.x runs along the curve).
export function flowMaterial(color, { speed = 0.35, density = 18, base = 0.18 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uSpeed: { value: speed }, uDensity: { value: density }, uBase: { value: base }, uBoost: { value: 1 } },
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uSpeed, uDensity, uBase, uBoost; uniform vec3 uColor; varying vec2 vUv;
      void main(){
        float p = fract(vUv.x * uDensity - uTime * uSpeed);
        float pulse = smoothstep(0.0, 0.08, p) * (1.0 - smoothstep(0.08, 0.32, p));
        float edge = 1.0 - abs(vUv.y - 0.5) * 2.0;
        float a = (uBase + pulse * 1.6) * (0.35 + edge * 0.65) * uBoost;
        gl_FragColor = vec4(uColor * a * 1.6, a);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
}
