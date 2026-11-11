import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Device tier: decides DPR, agent counts and post-fx resolution.
export function detectTier() {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const small = Math.min(innerWidth, innerHeight) < 600 || innerWidth < 820;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 8;
  if (small || coarse) return 'low';
  if (cores >= 8 && mem >= 8) return 'high';
  return 'mid';
}

const TIER = {
  high: { dpr: 1.75, drones: 42, stars: 5200, bloomScale: 0.5 },
  mid: { dpr: 1.35, drones: 28, stars: 3600, bloomScale: 0.5 },
  low: { dpr: 1.25, drones: 16, stars: 2200, bloomScale: 0.4 },
};

// Vignette + grain + subtle chromatic edge — the "instrument glass" look.
const FinishShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVignette: { value: 0.9 } },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uVignette; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5;
      float d = dot(c,c);
      vec2 off = c * d * 0.012;
      vec4 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;
      col.a = 1.0;
      col.rgb *= mix(1.0, smoothstep(0.85, 0.15, d * 1.6), uVignette);
      col.rgb += (hash(vUv * 900.0 + uTime) - 0.5) * 0.028;
      gl_FragColor = col;
    }`,
};

export function createEngine(canvas, { reducedMotion = false } = {}) {
  const tierName = detectTier();
  const tier = TIER[tierName];

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: tierName !== 'low', powerPreference: 'high-performance', alpha: false });
  renderer.setClearColor(0x05060b, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  let dpr = Math.min(devicePixelRatio || 1, tier.dpr);
  renderer.setPixelRatio(dpr);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x05060b, 0.0065);
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 2000);
  camera.position.set(0, 1, 12);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth * tier.bloomScale, innerHeight * tier.bloomScale), 0.7, 0.5, 0.78);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const finish = new ShaderPass(FinishShader);
  composer.addPass(finish);

  // Lens shift (NDC) applied after every projection update — lets the director
  // frame subjects left/right of the reading panel without bending the path.
  const shift = new THREE.Vector2();
  const baseUpdate = camera.updateProjectionMatrix.bind(camera);
  camera.updateProjectionMatrix = () => {
    baseUpdate();
    camera.projectionMatrix.elements[8] = -shift.x;
    camera.projectionMatrix.elements[9] = -shift.y;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  };

  const size = { w: innerWidth, h: innerHeight };
  function resize() {
    size.w = innerWidth; size.h = innerHeight;
    camera.aspect = size.w / size.h;
    camera.updateProjectionMatrix();
    renderer.setSize(size.w, size.h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(size.w, size.h);
    bloom.setSize(size.w * tier.bloomScale, size.h * tier.bloomScale);
    engine.needsRender = true;
  }

  const subs = [];
  const clock = { time: 0, dt: 0 };
  let last = 0, raf = 0, running = false;
  // FPS governor: drops DPR if the GPU can't keep up.
  let fpsAcc = 0, fpsFrames = 0, slowStreak = 0;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const realDt = last ? (now - last) / 1000 : 1 / 60;
    const rawDt = Math.min(realDt, 1 / 20);
    last = now;
    const dt = engine.timeScale * rawDt;
    clock.dt = dt; clock.time += dt;

    fpsAcc += realDt; fpsFrames++;
    if (fpsAcc >= 1) {
      engine.fps = Math.round(fpsFrames / fpsAcc);
      if (engine.fps < 38 && dpr > 0.85) { slowStreak++; if (slowStreak >= 2) { dpr = Math.max(0.85, dpr - 0.2); renderer.setPixelRatio(dpr); resize(); slowStreak = 0; } }
      else slowStreak = 0;
      fpsAcc = 0; fpsFrames = 0;
    }

    for (const fn of subs) fn(clock);
    if (engine.timeScale > 0 || engine.needsRender) {
      finish.uniforms.uTime.value = clock.time;
      composer.render(rawDt);
      engine.needsRender = false;
    }
  }

  function start() {
    if (running) return; running = true; last = 0; raf = requestAnimationFrame(frame);
  }
  function stop() { running = false; cancelAnimationFrame(raf); }

  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  addEventListener('resize', resize);

  const engine = {
    THREE, renderer, scene, camera, composer, bloom, shift, size, clock,
    tierName, tier, reducedMotion,
    timeScale: reducedMotion ? 0.2 : 1,
    needsRender: true,
    fps: 0,
    onFrame(fn) { subs.push(fn); },
    start, stop, resize,
  };
  resize();
  return engine;
}
