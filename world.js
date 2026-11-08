// ============================================================================
// "The Cluster" — one persistent Three.js world for the whole portfolio.
// A crystalline AI core hovers over a field of server racks that fades into
// fog. Violet requests stream up from the racks into the core; amber
// responses flow back down. Native scroll conducts the camera through
// authored chapters. Plain ES modules from a CDN — no build step.
// ============================================================================
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// ---------------------------------------------------------------- world bible
const INK = 0x07060c;
const CORE_POS = new THREE.Vector3(0, 5.6, -6);
const VIOLET = new THREE.Color(0.62, 0.45, 1.0);
const AMBER = new THREE.Color(1.0, 0.62, 0.22);

// Chapter ledger: camera endpoints + world state, one per [data-cam] section.
//   p = camera position, t = look target, fov, and world-state values.
const CHAPTERS = [
  { id: 'intro',      p: [0.0, 2.6, 13.5],  t: [-3.6, 4.4, -6],  fov: 46, glow: 1.0, speed: 1.0, bloom: 1.05, fog: 0.030, amber: 0.0 },
  { id: 'work',       p: [-9.5, 3.4, 2.5],  t: [-1.5, 3.4, -9],  fov: 50, glow: 0.9, speed: 1.4, bloom: 0.95, fog: 0.034, amber: 0.1 },
  { id: 'about',      p: [7.5, 7.4, 3.5],   t: [-2.6, 5.0, -6],  fov: 40, glow: 1.25, speed: 0.8, bloom: 1.15, fog: 0.026, amber: 0.2 },
  { id: 'background', p: [2.0, 24.0, 6.0],  t: [-5.0, 0.0, -9],  fov: 44, glow: 0.9, speed: 1.2, bloom: 0.9, fog: 0.020, amber: 0.35 },
  { id: 'contact',    p: [0.0, 3.0, 17.0],  t: [-3.0, 5.2, -6],  fov: 36, glow: 1.4, speed: 1.0, bloom: 1.2, fog: 0.028, amber: 0.75 },
];
// Single-shot presets for pages without a journey.
const PRESETS = {
  projects: { p: [10, 15, 12], t: [-3, 1.5, -8], fov: 42, glow: 0.95, speed: 1.0, bloom: 0.95, fog: 0.024, amber: 0.25, orbit: true },
  contact:  { p: [9.5, 6.8, 7.5], t: [-3.2, 4.6, -6], fov: 40, glow: 1.3, speed: 1.0, bloom: 1.15, fog: 0.028, amber: 0.6, orbit: true },
};

function rng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));

// ----------------------------------------------------------- texture helpers
function rackTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#17131f'; g.fillRect(0, 0, 64, 256);
  for (let y = 0; y < 256; y += 10) {          // 1U server slots
    g.fillStyle = '#221c2e'; g.fillRect(3, y + 1, 58, 8);
    g.fillStyle = '#0c0a12'; g.fillRect(3, y + 9, 58, 1);
    g.fillStyle = '#2e2640';
    for (let x = 8; x < 40; x += 4) g.fillRect(x, y + 4, 2, 2); // vents
  }
  g.fillStyle = '#0a0810'; g.fillRect(0, 0, 3, 256); g.fillRect(61, 0, 3, 256); // rails
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function floorTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(150,120,255,0.55)'; g.lineWidth = 2;
  g.strokeRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(150,120,255,0.16)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 256); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(60, 60);
  t.anisotropy = 8;
  return t;
}

// ----------------------------------------------------------------- shaders
const STREAM_VERT = /* glsl */`
  attribute vec3 aStart; attribute vec3 aCtrl; attribute vec3 aEnd;
  attribute float aPhase; attribute float aDir;
  uniform float uTime; uniform float uScale; uniform float uSpeed;
  varying float vFade; varying float vDir;
  void main() {
    float t = fract(aPhase + uTime * 0.16 * uSpeed);
    if (aDir < 0.0) t = 1.0 - t;
    float u = 1.0 - t;
    vec3 p = u * u * aStart + 2.0 * u * t * aCtrl + t * t * aEnd;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vFade = smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.85, t);
    vFade *= clamp(1.0 - (-mv.z - 10.0) / 60.0, 0.15, 1.0);
    vDir = aDir;
    gl_PointSize = uScale * (0.6 + 0.4 * fract(aPhase * 13.7)) / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const STREAM_FRAG = /* glsl */`
  uniform vec3 uViolet; uniform vec3 uAmber;
  varying float vFade; varying float vDir;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    vec3 col = vDir > 0.0 ? uViolet : uAmber;
    gl_FragColor = vec4(col * 2.4 * a * vFade, a * vFade);
  }
`;
const DUST_VERT = /* glsl */`
  uniform float uTime; uniform float uScale;
  attribute float aSeed;
  varying float vA;
  void main() {
    vec3 p = position;
    p.y += sin(uTime * 0.3 + aSeed * 6.28) * 0.6;
    p.x += cos(uTime * 0.2 + aSeed * 12.0) * 0.5;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vA = 0.35 + 0.65 * fract(aSeed * 7.3);
    gl_PointSize = uScale * 0.35 / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const DUST_FRAG = /* glsl */`
  varying float vA;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.1, d) * vA * 0.5;
    gl_FragColor = vec4(vec3(0.8, 0.72, 1.0) * a, a);
  }
`;

// =========================================================================
export function mountWorld(host, opts = {}) {
  const sections = opts.sections || [];
  const journey = sections.length > 1;
  const preset = PRESETS[opts.preset] || PRESETS.projects;
  const still = !!opts.reducedMotion;           // snap to chapters, no ambient loop
  const onChapter = opts.onChapter || function () {};
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;

  // ---------------------------------------------------------- renderer
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  let dprCap = small ? 1.25 : 1.6;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
  renderer.setClearColor(INK, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.className = 'world-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(INK);
  scene.fog = new THREE.FogExp2(INK, 0.03);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.22;

  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 200);
  const rand = rng(424242);
  const disposables = [envTex];
  const track = (...items) => { disposables.push(...items); return items[0]; };

  // ---------------------------------------------------------- lights
  scene.add(new THREE.HemisphereLight(0x6a5aa8, 0x050408, 0.35));
  const moon = new THREE.DirectionalLight(0xb9a8ff, 0.9);
  moon.position.set(-12, 20, 8);
  scene.add(moon);
  const coreLight = new THREE.PointLight(0xffa64a, 30, 22, 1.8);
  coreLight.position.copy(CORE_POS);
  scene.add(coreLight);

  // ---------------------------------------------------------- floor
  const floorTex = track(floorTexture());
  const floor = new THREE.Mesh(
    track(new THREE.PlaneGeometry(220, 220)),
    track(new THREE.MeshStandardMaterial({ color: 0x0a0812, roughness: 0.32, metalness: 0.7, emissive: 0xffffff, emissiveMap: floorTex, emissiveIntensity: 0.22 }))
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  // plaza ring under the core
  const plazaMat = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.6, 2.2), transparent: true, opacity: 0.9, fog: true }));
  const plaza = new THREE.Mesh(track(new THREE.RingGeometry(6.2, 6.32, 128)), plazaMat);
  plaza.rotation.x = -Math.PI / 2; plaza.position.set(CORE_POS.x, 0.02, CORE_POS.z);
  scene.add(plaza);
  const plaza2 = new THREE.Mesh(track(new THREE.RingGeometry(3.0, 3.05, 96)), plazaMat);
  plaza2.rotation.x = -Math.PI / 2; plaza2.position.set(CORE_POS.x, 0.02, CORE_POS.z);
  scene.add(plaza2);

  // ---------------------------------------------------------- racks
  const rackSpots = [];
  for (let z = -40; z < 12; z += 2.7) {
    const row = Math.round((z + 40) / 2.7);
    for (let x = -34; x <= 34; x += 0.7) {
      const dx = x - CORE_POS.x, dz = z - CORE_POS.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 7.4) continue;                              // the plaza
      if (Math.abs(x) < 1.6 && z > CORE_POS.z) continue;     // the approach aisle
      if (rand() < 0.04) continue;                           // missing units break repetition
      const h = 1.3 + Math.min(1, (dist - 7) / 24) * 1.9 + rand() * 0.45;
      rackSpots.push({ x, z, h, face: row % 2 ? -1 : 1, dist });
    }
  }
  const rackGeo = track(new THREE.BoxGeometry(0.62, 1, 0.95));
  rackGeo.translate(0, 0.5, 0);
  const rackTex = track(rackTexture());
  const rackMat = track(new THREE.MeshStandardMaterial({ map: rackTex, color: 0xffffff, metalness: 0.75, roughness: 0.42 }));
  const racks = new THREE.InstancedMesh(rackGeo, rackMat, rackSpots.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
  rackSpots.forEach((r, i) => {
    m4.compose(v.set(r.x, 0, r.z), q.identity(), s.set(1, r.h, 1));
    racks.setMatrixAt(i, m4);
  });
  scene.add(racks);

  // status LEDs on the rack faces (HDR colours feed the bloom)
  const LEDS_PER = 3;
  const ledGeo = track(new THREE.BoxGeometry(0.06, 0.035, 0.02));
  const ledMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const leds = new THREE.InstancedMesh(ledGeo, ledMat, rackSpots.length * LEDS_PER);
  const ledState = new Float32Array(rackSpots.length * LEDS_PER);
  const ledBase = [];
  const col = new THREE.Color();
  rackSpots.forEach((r, i) => {
    for (let k = 0; k < LEDS_PER; k++) {
      const idx = i * LEDS_PER + k;
      const y = 0.25 + rand() * (r.h - 0.45);
      m4.compose(v.set(r.x - 0.2 + k * 0.08, y, r.z + r.face * 0.48), q.identity(), s.set(1, 1, 1));
      leds.setMatrixAt(idx, m4);
      const amber = rand() < 0.18;
      ledBase.push(amber ? AMBER : VIOLET);
      ledState[idx] = rand() < 0.75 ? 1 : 0.15;
      leds.setColorAt(idx, col.copy(ledBase[idx]).multiplyScalar(ledState[idx] * 3));
    }
  });
  scene.add(leds);

  // ---------------------------------------------------------- the core
  const core = new THREE.Group();
  core.position.copy(CORE_POS);
  scene.add(core);
  const shellMat = track(new THREE.MeshPhysicalMaterial({
    color: 0xd9ccff, metalness: 0.0, roughness: 0.06, transmission: 1, thickness: 1.4, ior: 1.5,
    iridescence: 1, iridescenceIOR: 1.35, clearcoat: 1, clearcoatRoughness: 0.05,
    flatShading: true, envMapIntensity: 1.3, attenuationColor: new THREE.Color(0.7, 0.55, 1.0), attenuationDistance: 3,
  }));
  const shell = new THREE.Mesh(track(new THREE.IcosahedronGeometry(1.55, 0)), shellMat);
  core.add(shell);
  const latticeMat = track(new THREE.LineBasicMaterial({ color: new THREE.Color(1.4, 1.0, 3.2), transparent: true, opacity: 0.9 }));
  const lattice = new THREE.LineSegments(track(new THREE.EdgesGeometry(track(new THREE.IcosahedronGeometry(1.0, 1)))), latticeMat);
  core.add(lattice);
  const nucleusMat = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.9, 0.7) }));
  const nucleus = new THREE.Mesh(track(new THREE.IcosahedronGeometry(0.3, 3)), nucleusMat);
  core.add(nucleus);
  const ringMat = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 0.8, 2.6) }));
  const rings = [2.35, 2.75, 3.2].map((r, i) => {
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(r, 0.012 + i * 0.003, 6, 160)), ringMat);
    ring.rotation.set(Math.PI / 2 + (i - 1) * 0.5, i * 0.7, 0);
    core.add(ring);
    return ring;
  });
  // a beam from the plaza into the core
  const beamMat = track(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uGlow: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform float uGlow; varying vec2 vUv; void main(){ float e = pow(1.0 - abs(vUv.x - 0.5) * 2.0, 3.0); float a = e * smoothstep(1.0, 0.0, vUv.y) * 0.35 * uGlow; gl_FragColor = vec4(vec3(0.7,0.5,1.6) * a, a); }',
    side: THREE.DoubleSide,
  }));
  const beam = new THREE.Mesh(track(new THREE.CylinderGeometry(0.35, 1.2, CORE_POS.y, 32, 1, true)), beamMat);
  beam.position.set(CORE_POS.x, CORE_POS.y / 2, CORE_POS.z);
  scene.add(beam);

  // ping shockwave (click / tap the core)
  const pingMat = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.6, 0.6), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  const ping = new THREE.Mesh(track(new THREE.RingGeometry(0.96, 1, 128)), pingMat);
  ping.rotation.x = -Math.PI / 2; ping.position.set(CORE_POS.x, 0.05, CORE_POS.z);
  scene.add(ping);
  let pingT = -1;

  // ---------------------------------------------------------- data streams
  const STREAMS = small ? 36 : 56, PER = small ? 18 : 26;
  const N = STREAMS * PER;
  const aStart = new Float32Array(N * 3), aCtrl = new Float32Array(N * 3), aEnd = new Float32Array(N * 3);
  const aPhase = new Float32Array(N), aDir = new Float32Array(N);
  const near = rackSpots.filter(r => r.dist > 8 && r.dist < 26);
  for (let sI = 0; sI < STREAMS; sI++) {
    const r = near[Math.floor(rand() * near.length)];
    const start = new THREE.Vector3(r.x, r.h, r.z);
    const end = CORE_POS.clone().add(new THREE.Vector3((rand() - 0.5) * 0.6, (rand() - 0.5) * 0.6, (rand() - 0.5) * 0.6));
    const ctrl = start.clone().lerp(end, 0.5); ctrl.y += 3 + rand() * 4;
    const dir = rand() < 0.68 ? 1 : -1;
    const base = rand();
    for (let k = 0; k < PER; k++) {
      const i = sI * PER + k;
      aStart.set([start.x, start.y, start.z], i * 3);
      aCtrl.set([ctrl.x, ctrl.y, ctrl.z], i * 3);
      aEnd.set([end.x, end.y, end.z], i * 3);
      aPhase[i] = base + k * 0.006 + (k % 6 === 0 ? 0.08 : 0); // short packets with gaps
      aDir[i] = dir;
    }
  }
  const streamGeo = track(new THREE.BufferGeometry());
  streamGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  streamGeo.setAttribute('aStart', new THREE.BufferAttribute(aStart, 3));
  streamGeo.setAttribute('aCtrl', new THREE.BufferAttribute(aCtrl, 3));
  streamGeo.setAttribute('aEnd', new THREE.BufferAttribute(aEnd, 3));
  streamGeo.setAttribute('aPhase', new THREE.BufferAttribute(aPhase, 1));
  streamGeo.setAttribute('aDir', new THREE.BufferAttribute(aDir, 1));
  streamGeo.boundingSphere = new THREE.Sphere(CORE_POS.clone(), 60);
  const streamU = {
    uTime: { value: 0 }, uScale: { value: 300 }, uSpeed: { value: 1 },
    uViolet: { value: new THREE.Color(0.75, 0.6, 1.0) }, uAmber: { value: AMBER.clone() },
  };
  const streamMat = track(new THREE.ShaderMaterial({ uniforms: streamU, vertexShader: STREAM_VERT, fragmentShader: STREAM_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(new THREE.Points(streamGeo, streamMat));

  // ---------------------------------------------------------- dust
  const DUST = small ? 350 : 700;
  const dPos = new Float32Array(DUST * 3), dSeed = new Float32Array(DUST);
  for (let i = 0; i < DUST; i++) {
    dPos.set([(rand() - 0.5) * 50, rand() * 16, (rand() - 0.6) * 50], i * 3);
    dSeed[i] = rand();
  }
  const dustGeo = track(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dSeed, 1));
  const dustU = { uTime: { value: 0 }, uScale: { value: 300 } };
  const dustMat = track(new THREE.ShaderMaterial({ uniforms: dustU, vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(new THREE.Points(dustGeo, dustMat));

  // ---------------------------------------------------------- post
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.55, 0.32);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ---------------------------------------------------------- camera rig
  const shots = journey ? CHAPTERS : [preset];
  let curves = null;
  function buildCurves(mobile) {
    const adapt = c => {
      const p = new THREE.Vector3(...c.p), t = new THREE.Vector3(...c.t);
      if (mobile) {
        t.x *= 0.15;                      // center the subject on narrow screens
        t.y -= 2.4;                       // and lift it into the upper third
        p.sub(t).multiplyScalar(1.02).add(t);
      }
      return { p, t, fov: c.fov + (mobile ? 12 : 0) };
    };
    const a = shots.map(adapt);
    if (a.length === 1) return { pos: null, tgt: null, list: a };
    return {
      pos: new THREE.CatmullRomCurve3(a.map(x => x.p), false, 'centripetal'),
      tgt: new THREE.CatmullRomCurve3(a.map(x => x.t), false, 'centripetal'),
      list: a,
    };
  }

  // ---------------------------------------------------------- scroll conductor
  // Native scroll is the source of truth: exact progress for UI, damped for camera.
  let anchors = [0];
  function measure() {
    if (!journey) return;
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    anchors = sections.map((el, i) => {
      if (i === 0) return 0;
      if (i === sections.length - 1) return max;
      const r = el.getBoundingClientRect();
      return clamp(r.top + window.scrollY + r.height * 0.5 - window.innerHeight * 0.5, 0, max);
    });
    for (let i = 1; i < anchors.length; i++) anchors[i] = Math.max(anchors[i], anchors[i - 1] + 1);
  }
  function progressAt(y) {
    if (!journey) return 0;
    if (y <= anchors[0]) return 0;
    for (let i = 0; i < anchors.length - 1; i++) {
      if (y <= anchors[i + 1]) return i + clamp((y - anchors[i]) / (anchors[i + 1] - anchors[i]), 0, 1);
    }
    return anchors.length - 1;
  }
  const rig = { exact: 0, smooth: 0, chapter: -1 };

  // ---------------------------------------------------------- sizing
  let W = 1, H = 1, mobile = false;
  function resize() {
    W = Math.max(1, host.clientWidth); H = Math.max(1, host.clientHeight);
    mobile = W / H < 0.9;
    renderer.setSize(W, H, false);
    composer.setSize(W, H);
    composer.setPixelRatio(renderer.getPixelRatio());
    bloom.resolution.set(W / 2, H / 2);
    camera.aspect = W / H;
    curves = buildCurves(mobile);
    const scale = H * renderer.getPixelRatio() * 0.11;
    streamU.uScale.value = scale; dustU.uScale.value = scale;
    measure();
    rig.exact = progressAt(window.scrollY);
    if (still) rig.smooth = Math.round(rig.exact);
    requestRender();
  }

  // ---------------------------------------------------------- input
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hitProxy = new THREE.Mesh(track(new THREE.SphereGeometry(2.0, 12, 12)), track(new THREE.MeshBasicMaterial({ visible: false })));
  core.add(hitProxy);
  function overCore(cx, cy) {
    ndc.set((cx / W) * 2 - 1, -(cy / H) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObject(hitProxy, false).length > 0;
  }
  const isUI = el => el && el.closest && el.closest('a, button, input, textarea, select, label, [role="button"], .terminal, p, h1, h2, h3, h4, li');
  const onMove = e => {
    if (e.pointerType === 'mouse') {
      pointer.tx = (e.clientX / W) * 2 - 1;
      pointer.ty = (e.clientY / H) * 2 - 1;
      document.documentElement.classList.toggle('core-hover', !isUI(e.target) && overCore(e.clientX, e.clientY));
    }
  };
  const onDown = e => {
    if (isUI(e.target)) return;
    if (overCore(e.clientX, e.clientY)) firePing();
  };
  function firePing() {
    pingT = 0;
    if (opts.onPing) opts.onPing();
    requestRender();
  }
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onDown, { passive: true });
  const onScroll = () => { rig.exact = progressAt(window.scrollY); if (still) rig.smooth = Math.round(rig.exact); requestRender(); };
  window.addEventListener('scroll', onScroll, { passive: true });
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  ro.observe(document.body);

  // ---------------------------------------------------------- frame
  const tmpP = new THREE.Vector3(), tmpT = new THREE.Vector3(), orbitP = new THREE.Vector3();
  let time = 0, last = performance.now(), raf = 0, alive = true, ledClock = 0;
  let perfFrames = 0, perfSum = 0, tier = 0;

  function chapterState(prog) {
    const i = clamp(Math.floor(prog), 0, shots.length - 1);
    const j = Math.min(shots.length - 1, i + 1);
    const k = prog - i;
    const e = k * k * (3 - 2 * k);
    const A = shots[i], B = shots[j];
    return {
      glow: lerp(A.glow, B.glow, e), speed: lerp(A.speed, B.speed, e), bloom: lerp(A.bloom, B.bloom, e),
      fog: lerp(A.fog, B.fog, e), amber: lerp(A.amber, B.amber, e), fov: lerp(curves.list[i].fov, curves.list[j].fov, e),
    };
  }

  function render(now) {
    const dt = clamp((now - last) / 1000, 0, 0.1);
    last = now;
    if (!still) time += dt;

    // adaptive quality: drop DPR, then bloom, if the device struggles
    if (!still && perfFrames < 120) {
      perfFrames++; perfSum += dt;
      if (perfFrames === 120) {
        const avg = perfSum / 120;
        if (avg > 1 / 40 && tier === 0) { tier = 1; dprCap = 1; renderer.setPixelRatio(1); resize(); perfFrames = 0; perfSum = 0; }
        else if (avg > 1 / 30 && tier === 1) { tier = 2; bloom.strength = 0.6; bloom.resolution.set(W / 4, H / 4); }
      }
    }

    rig.smooth = still ? rig.smooth : damp(rig.smooth, rig.exact, 3.6, dt);
    const ch = Math.round(rig.exact);
    if (ch !== rig.chapter) { rig.chapter = ch; onChapter(ch); }

    const st = chapterState(rig.smooth);
    if (curves.pos) {
      const u = clamp(rig.smooth / (shots.length - 1), 0, 1);
      curves.pos.getPoint(u, tmpP);
      curves.tgt.getPoint(u, tmpT);
    } else {
      tmpP.copy(curves.list[0].p); tmpT.copy(curves.list[0].t);
      if (preset.orbit && !still) { // slow orbit around the core for single-shot pages
        orbitP.copy(tmpP).sub(CORE_POS);
        orbitP.applyAxisAngle(THREE.Object3D.DEFAULT_UP, Math.sin(time * 0.05) * 0.35);
        tmpP.copy(CORE_POS).add(orbitP);
      }
    }
    pointer.x = damp(pointer.x, pointer.tx, 2.5, dt);
    pointer.y = damp(pointer.y, pointer.ty, 2.5, dt);
    camera.position.set(tmpP.x + pointer.x * 0.6, tmpP.y - pointer.y * 0.35, tmpP.z);
    camera.lookAt(tmpT);
    camera.fov = st.fov;
    camera.updateProjectionMatrix();

    // world state
    scene.fog.density = st.fog;
    bloom.strength = (tier === 2 ? 0.45 : 0.62) * st.bloom;
    let pingGlow = 0;
    if (pingT >= 0) {
      pingT += dt;
      const k = pingT / 2.4;
      if (k >= 1) { pingT = -1; pingMat.opacity = 0; }
      else {
        const r = 1 + k * 46;
        ping.scale.setScalar(r);
        pingMat.opacity = (1 - k) * (1 - k);
        pingGlow = (1 - k) * 1.5;
      }
    }
    const glow = st.glow + pingGlow;
    streamU.uSpeed.value = st.speed * (1 + pingGlow * 1.5);
    streamU.uTime.value = time; dustU.uTime.value = time;
    nucleusMat.color.setRGB(3.2, 1.9, 0.7).multiplyScalar(0.7 + 0.3 * Math.sin(time * 2.2) + glow * 0.5);
    latticeMat.color.setRGB(1.4, 1.0, 3.2).lerp(new THREE.Color(3.0, 1.6, 0.6), st.amber * 0.6).multiplyScalar(0.6 + glow * 0.4);
    ringMat.color.copy(VIOLET).lerp(AMBER, st.amber).multiplyScalar(2.2 + pingGlow * 2);
    coreLight.intensity = 18 + glow * 14;
    beamMat.uniforms.uGlow.value = glow;
    plazaMat.color.copy(VIOLET).lerp(AMBER, st.amber).multiplyScalar(1.6 + pingGlow * 2);

    core.position.y = CORE_POS.y + Math.sin(time * 0.8) * 0.18;
    shell.rotation.set(time * 0.11, time * 0.17, 0);
    lattice.rotation.set(-time * 0.2, time * 0.13, time * 0.07);
    rings[0].rotation.z = time * 0.35;
    rings[1].rotation.x = Math.PI / 2 + Math.sin(time * 0.3) * 0.6;
    rings[1].rotation.z = -time * 0.25;
    rings[2].rotation.y = time * 0.18;

    // blink a handful of LEDs (pinged racks light up as the wave passes)
    ledClock += dt;
    if (ledClock > 0.09 || pingT >= 0) {
      ledClock = 0;
      const n = pingT >= 0 ? 0 : 40;
      for (let i = 0; i < n; i++) {
        const idx = Math.floor(Math.random() * ledState.length);
        ledState[idx] = ledState[idx] > 0.5 ? 0.12 : 1;
        leds.setColorAt(idx, col.copy(ledBase[idx]).multiplyScalar(ledState[idx] * 3));
      }
      if (pingT >= 0) {
        const radius = 1 + (pingT / 2.4) * 46;
        for (let i = 0; i < rackSpots.length; i++) {
          const near = Math.abs(rackSpots[i].dist - radius) < 1.6;
          for (let k = 0; k < LEDS_PER; k++) {
            const idx = i * LEDS_PER + k;
            leds.setColorAt(idx, near ? col.copy(AMBER).multiplyScalar(6) : col.copy(ledBase[idx]).multiplyScalar(ledState[idx] * 3));
          }
        }
      }
      leds.instanceColor.needsUpdate = true;
    }

    composer.render(dt);
  }

  function loop(now) {
    raf = 0;
    if (!alive || document.hidden) return;
    render(now);
    if (!still || pingT >= 0) raf = requestAnimationFrame(loop);
  }
  function requestRender() {
    if (!alive || document.hidden || raf) return;
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }
  const onVis = () => { if (!document.hidden) requestRender(); };
  document.addEventListener('visibilitychange', onVis);

  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); destroy(); host.classList.remove('is-live'); });

  function destroy() {
    alive = false;
    if (raf) cancelAnimationFrame(raf);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerdown', onDown);
    window.removeEventListener('scroll', onScroll);
    document.removeEventListener('visibilitychange', onVis);
    ro.disconnect();
    disposables.forEach(d => d.dispose && d.dispose());
    racks.dispose(); leds.dispose();
    composer.dispose(); pmrem.dispose(); renderer.dispose();
    canvas.remove();
  }

  resize();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); onScroll(); });
  window.addEventListener('load', () => { measure(); onScroll(); }, { once: true });
  requestRender();

  return {
    destroy, ping: firePing,
    goTo(i) { if (journey) window.scrollTo({ top: anchors[clamp(i, 0, anchors.length - 1)], behavior: still ? 'auto' : 'smooth' }); },
  };
}
