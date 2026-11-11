import * as THREE from 'three';
import { COLORS, rng, additive, flare, makeLabel } from './kit.js';
import { SITES } from './layout.js';

// Custom PMREM environment: a dark room with mint/violet/amber light panels,
// so every metal surface reflects the brand palette instead of a stock studio.
function buildEnvMap(renderer) {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x05060b);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const add = (color, intensity, pos, scale) => {
    const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) }));
    m.position.set(...pos); m.scale.set(...scale); envScene.add(m);
  };
  add(0x5cf2c4, 2.2, [-6, 3, -4], [3, 6, 0.2]);
  add(0x9d7bff, 2.6, [6, 2, -3], [4, 4, 0.2]);
  add(0xffb547, 1.6, [0, -6, 4], [8, 0.2, 3]);
  add(0xdfe8ff, 3.2, [2, 7, 2], [6, 0.2, 6]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

function buildStars(count, scene) {
  const r = rng(7);
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), size = new Float32Array(count), seed = new Float32Array(count);
  const palette = [COLORS.white, COLORS.ice, COLORS.mint, COLORS.violet, COLORS.amber];
  for (let i = 0; i < count; i++) {
    // shell distribution around the whole journey
    const u = r() * 2 - 1, th = r() * Math.PI * 2, rad = 260 + r() * 420;
    const s = Math.sqrt(1 - u * u);
    pos[i * 3] = Math.cos(th) * s * rad;
    pos[i * 3 + 1] = u * rad * 0.7;
    pos[i * 3 + 2] = Math.sin(th) * s * rad - 100;
    const c = palette[r() < 0.78 ? (r() < 0.6 ? 0 : 1) : 2 + (r() * 3 | 0)];
    col.set([c.r, c.g, c.b], i * 3);
    size[i] = r() < 0.03 ? 3.4 + r() * 2.5 : 0.8 + r() * 1.6;
    seed[i] = r() * 100;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPx: { value: Math.min(devicePixelRatio, 2) } },
    vertexShader: /* glsl */`
      attribute float aSize; attribute float aSeed; uniform float uTime; uniform float uPx;
      varying vec3 vColor; varying float vTw;
      void main(){
        vColor = color;
        vTw = 0.65 + 0.35 * sin(uTime * (0.6 + fract(aSeed) * 1.8) + aSeed);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPx * (1.0 + 0.4 * vTw);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vColor; varying float vTw;
      void main(){
        vec2 c = gl_PointCoord - 0.5; float d = length(c);
        float a = smoothstep(0.5, 0.0, d);
        a += smoothstep(0.03, 0.0, abs(c.x)) * smoothstep(0.5, 0.0, d) * 0.5;
        a += smoothstep(0.03, 0.0, abs(c.y)) * smoothstep(0.5, 0.0, d) * 0.5;
        gl_FragColor = vec4(vColor * vTw * 1.4, a);
      }`,
    vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  scene.add(pts);
  return m;
}

// Aurora nebula on a huge inverted sphere (fbm bands, slow drift).
function buildSky(scene) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uTint: { value: 0 } },
    vertexShader: /* glsl */`varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`
      varying vec3 vDir; uniform float uTime; uniform float uTint;
      float h(vec3 p){ p = fract(p*0.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float n(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fbm(vec3 p){ float v=0., a=.5; for(int i=0;i<5;i++){ v+=a*n(p); p*=2.03; a*=.5; } return v; }
      void main(){
        vec3 d = normalize(vDir);
        float t = uTime * 0.012;
        float band = fbm(d * 2.2 + vec3(t, t*0.5, -t));
        float wisps = fbm(d * 5.5 + vec3(-t*2.0, 0., t) + band);
        vec3 mint = vec3(0.36, 0.95, 0.77), violet = vec3(0.62, 0.48, 1.0), amber = vec3(1.0, 0.71, 0.28);
        float a1 = smoothstep(0.45, 0.85, band) * smoothstep(-0.6, 0.4, d.y);
        float a2 = smoothstep(0.5, 0.9, wisps);
        vec3 col = vec3(0.012, 0.014, 0.03);
        col += violet * a1 * 0.11;
        col += mix(mint, violet, d.x * 0.5 + 0.5) * a2 * a1 * 0.12;
        col += amber * smoothstep(0.7, 1.0, wisps) * smoothstep(0.0, -0.8, d.y) * 0.035 * (1.0 + uTint);
        col += mint * pow(max(0.0, 1.0 - abs(d.y + 0.1) * 3.0), 6.0) * 0.03;
        gl_FragColor = vec4(col, 1.0);
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), m);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);
  return { sky, mat: m };
}

// The control plane: plasma heart, faceted shell, gyroscope rings and orbiting pods.
function buildCore(scene, envMap) {
  const root = new THREE.Group();
  root.position.set(...SITES.core);
  scene.add(root);

  const heartMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */`
      uniform float uTime; varying vec3 vN; varying vec3 vP; varying float vD;
      float w(vec3 p){ return sin(p.x*3.1+uTime*1.3)*sin(p.y*2.7-uTime*1.1)*sin(p.z*3.3+uTime*0.9); }
      void main(){ vN = normalize(normalMatrix*normal); vD = w(position); vec3 p = position + normal * vD * 0.08;
        vec4 mv = modelViewMatrix*vec4(p,1.0); vP = mv.xyz; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: /* glsl */`
      varying vec3 vN; varying vec3 vP; varying float vD; uniform float uTime;
      void main(){
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(-vP))), 2.2);
        vec3 core = mix(vec3(0.6,1.0,0.9), vec3(0.62,0.48,1.0), f);
        float bands = 0.5 + 0.5 * sin(vD * 30.0 + uTime * 2.0);
        vec3 col = core * (0.45 + f * 1.5) + vec3(1.0) * bands * 0.06;
        gl_FragColor = vec4(col, 1.0);
      }`,
    toneMapped: false,
  });
  const heart = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 24), heartMat);
  root.add(heart);
  root.add(flare(COLORS.mint, 5.5, 0.16));

  const shellGeo = new THREE.IcosahedronGeometry(2.1, 1);
  const shell = new THREE.Mesh(shellGeo, new THREE.MeshPhysicalMaterial({
    color: 0x9aa6c8, metalness: 0.2, roughness: 0.05, transmission: 0.0, transparent: true, opacity: 0.08,
    envMap, envMapIntensity: 2, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false,
  }));
  root.add(shell);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(shellGeo), new THREE.LineBasicMaterial({ color: COLORS.mint, transparent: true, opacity: 0.55, toneMapped: false }));
  shell.add(edges);
  // vertex nodes
  const vtx = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.06), new THREE.MeshBasicMaterial({ color: 0xbffff0, toneMapped: false }), shellGeo.attributes.position.count);
  const tmp = new THREE.Object3D();
  for (let i = 0; i < shellGeo.attributes.position.count; i++) { tmp.position.fromBufferAttribute(shellGeo.attributes.position, i); tmp.updateMatrix(); vtx.setMatrixAt(i, tmp.matrix); }
  shell.add(vtx);

  // gyroscope rings with tick marks
  const metal = new THREE.MeshStandardMaterial({ color: 0xc8cfe6, metalness: 0.95, roughness: 0.25, envMap, envMapIntensity: 1.4 });
  const rings = [];
  [[3.0, 0.035, COLORS.mint, [1.2, 0, 0.2]], [3.55, 0.025, COLORS.violet, [0.3, 0.6, 1.1]], [4.2, 0.05, COLORS.ice, [1.57, 0.2, 0]]].forEach(([R, tube, col, rot], i) => {
    const g = new THREE.Group(); g.rotation.set(...rot);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, tube, 8, 160), metal);
    g.add(ring);
    const glow = new THREE.Mesh(new THREE.TorusGeometry(R, tube * 0.45, 6, 160), new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
    glow.scale.setScalar(1.004); g.add(glow);
    const ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.18, 0.03), new THREE.MeshBasicMaterial({ color: col, toneMapped: false }), 48);
    for (let k = 0; k < 48; k++) { const a = k / 48 * Math.PI * 2; tmp.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); tmp.rotation.set(0, 0, a); tmp.scale.set(1, k % 4 === 0 ? 2 : 1, 1); tmp.updateMatrix(); ticks.setMatrixAt(k, tmp.matrix); }
    g.add(ticks);
    root.add(g); rings.push({ g, speed: (i % 2 ? -1 : 1) * (0.12 + i * 0.05) });
  });

  // orbiting pods (hex prisms) — k8s workloads around the control plane
  const podGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.28, 6);
  const podMat = new THREE.MeshStandardMaterial({ color: 0xdfe6ff, metalness: 0.6, roughness: 0.3, envMap, emissive: 0x5cf2c4, emissiveIntensity: 0.15 });
  const pods = new THREE.InstancedMesh(podGeo, podMat, 14);
  root.add(pods);

  const label = makeLabel('control-plane', { size: 0.9, sub: 'k8s · healthy' });
  label.position.set(0, 4.9, 0);
  root.add(label);

  const light = new THREE.PointLight(0x7ff6d6, 12, 30, 1.6);
  root.add(light);

  return {
    root,
    update(t) {
      heartMat.uniforms.uTime.value = t;
      shell.rotation.y = t * 0.08; shell.rotation.x = Math.sin(t * 0.1) * 0.2;
      for (const r of rings) r.g.rotation.z = t * r.speed;
      for (let i = 0; i < 14; i++) {
        const a = t * (0.25 + (i % 3) * 0.05) + i / 14 * Math.PI * 2;
        const R = 5.4 + (i % 3) * 0.6;
        tmp.position.set(Math.cos(a) * R, Math.sin(a * 2 + i) * 0.6 + (i % 2 ? 0.4 : -0.4), Math.sin(a) * R);
        tmp.rotation.set(t * 0.5 + i, t * 0.7, 0); tmp.scale.setScalar(1); tmp.updateMatrix(); pods.setMatrixAt(i, tmp.matrix);
      }
      pods.instanceMatrix.needsUpdate = true;
      light.intensity = 11 + Math.sin(t * 2.2) * 3;
    },
  };
}

export function buildEnvironment(engine) {
  const { scene, renderer, tier } = engine;
  const envMap = buildEnvMap(renderer);
  scene.environment = envMap;

  scene.add(new THREE.AmbientLight(0x30364f, 0.6));
  scene.add(new THREE.HemisphereLight(0x8a7bff, 0x0a3a30, 0.55));
  const key = new THREE.DirectionalLight(0xfff1df, 2.2);
  key.position.set(30, 40, 20);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x8f7bff, 1.4);
  rim.position.set(-40, -10, -60);
  scene.add(rim);

  const starMat = buildStars(tier.stars, scene);
  const { sky, mat: skyMat } = buildSky(scene);
  const core = buildCore(scene, envMap);

  // dust motes drifting near the camera path add parallax depth
  const r = rng(11), N = 900;
  const dp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { dp[i * 3] = (r() - 0.5) * 90; dp[i * 3 + 1] = (r() - 0.5) * 50; dp[i * 3 + 2] = 20 - r() * 240; }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ size: 0.09, color: 0x9fb4ff, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, map: null }));
  scene.add(dust);

  return {
    envMap, core, sky,
    update(clock, camera) {
      starMat.uniforms.uTime.value = clock.time;
      skyMat.uniforms.uTime.value = clock.time;
      sky.position.copy(camera.position);
      core.update(clock.time);
      dust.rotation.z = clock.time * 0.004;
    },
  };
}

export { additive };
