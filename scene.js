// The "system stack": three layers — agents, services, infrastructure — with
// requests (violet) flowing down through the stack and responses (amber)
// flowing back up. Plain Three.js from a CDN; no build step.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

const VIOLET_HI = [0.86, 0.79, 1.0];
const VIOLET = [0.66, 0.53, 1.0];
const VIOLET_LO = [0.46, 0.34, 0.9];
const AMBER = [1.0, 0.71, 0.28];

const LAYERS = [
  { name: 'agents', y: 1.6, count: 6, half: 1.25, size: 30, color: VIOLET_HI, tags: ['LangGraph', 'MCP'] },
  { name: 'services', y: 0, count: 12, half: 1.95, size: 24, color: VIOLET, tags: ['FastAPI', 'Spring Boot'] },
  { name: 'infra', y: -1.6, count: 22, half: 2.6, size: 19, color: VIOLET_LO, tags: ['Kubernetes', 'Terraform'] },
];

// Deterministic RNG so the composition is identical on every load.
function rng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const POINT_VERT = /* glsl */`
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aFlash;
  attribute float aPhase;
  uniform float uTime;
  uniform float uScale;
  varying vec3 vColor;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float breathe = 0.9 + 0.1 * sin(uTime * 1.4 + aPhase);
    gl_PointSize = aSize * (1.0 + aFlash * 0.8) * breathe * uScale / -mv.z;
    gl_Position = projectionMatrix * mv;
    vColor = mix(aColor, vec3(1.0, 0.86, 0.6), aFlash * 0.7);
  }
`;
const POINT_FRAG = /* glsl */`
  uniform float uOpacity;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float halo = smoothstep(0.5, 0.0, d);
    halo = pow(halo, 0.8);
    float core = smoothstep(0.16, 0.0, d);
    vec3 col = vColor * (halo * halo * 0.9) + vec3(1.0) * core * 0.85;
    gl_FragColor = vec4(col, (halo * halo * 0.75 + core) * uOpacity);
  }
`;

export function mountScene(host, options = {}) {
  const ambient = options.variant === 'ambient';
  const small = window.matchMedia('(max-width: 760px)').matches;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75));
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.className = 'scene-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const stack = new THREE.Group();
  stack.rotation.y = -0.55;
  scene.add(stack);

  const rand = rng(20260);
  const nodes = []; // { pos: Vector3, layer, color, size }
  const layerStart = [];

  // --- Nodes -------------------------------------------------------------
  LAYERS.forEach((L, li) => {
    layerStart.push(nodes.length);
    const placed = [];
    const minD = (L.half * 2) / Math.sqrt(L.count) * 0.62;
    let guard = 0;
    while (placed.length < L.count && guard++ < 4000) {
      const x = (rand() * 2 - 1) * L.half * 0.86;
      const z = (rand() * 2 - 1) * L.half * 0.86;
      if (placed.every(p => Math.hypot(p.x - x, p.z - z) > minD)) placed.push({ x, z });
    }
    placed.forEach(p => nodes.push({ pos: new THREE.Vector3(p.x, L.y, p.z), layer: li, color: L.color, size: L.size }));
  });

  // --- Edges -------------------------------------------------------------
  const edges = []; // { a, b } node indices, a above b (or same layer)
  const down = nodes.map(() => []);
  const up = nodes.map(() => []);
  const key = new Set();
  function addEdge(a, b) {
    const k = a < b ? a + ':' + b : b + ':' + a;
    if (key.has(k) || a === b) return;
    key.add(k);
    const e = { a, b, i: edges.length };
    edges.push(e);
    if (nodes[a].layer < nodes[b].layer) { down[a].push(e); up[b].push(e); }
  }
  for (let li = 0; li < LAYERS.length - 1; li++) {
    const lower = nodes.filter(n => n.layer === li + 1);
    nodes.forEach((n, ni) => {
      if (n.layer !== li) return;
      lower
        .map(m => ({ m, d: Math.hypot(m.pos.x - n.pos.x, m.pos.z - n.pos.z) }))
        .sort((p, q) => p.d - q.d)
        .slice(0, li === 0 ? 3 : 2)
        .forEach(({ m }) => addEdge(ni, nodes.indexOf(m)));
    });
    // every lower node needs a parent so responses can always climb back up
    lower.forEach(m => {
      const mi = nodes.indexOf(m);
      if (up[mi].length) return;
      let best = -1, bd = Infinity;
      nodes.forEach((n, ni) => {
        if (n.layer !== li) return;
        const d = Math.hypot(m.pos.x - n.pos.x, m.pos.z - n.pos.z);
        if (d < bd) { bd = d; best = ni; }
      });
      addEdge(best, mi);
    });
  }
  // a light mesh inside the infra layer
  const infra = nodes.map((n, i) => i).filter(i => nodes[i].layer === 2);
  infra.forEach(i => {
    let best = -1, bd = Infinity;
    infra.forEach(j => {
      if (j === i) return;
      const d = nodes[i].pos.distanceTo(nodes[j].pos);
      if (d < bd) { bd = d; best = j; }
    });
    addEdge(i, best);
  });

  const disposables = [];

  // Edge lines
  {
    const pos = new Float32Array(edges.length * 6);
    const col = new Float32Array(edges.length * 6);
    edges.forEach((e, i) => {
      const A = nodes[e.a], B = nodes[e.b];
      pos.set([A.pos.x, A.pos.y, A.pos.z, B.pos.x, B.pos.y, B.pos.z], i * 6);
      const ka = A.layer === B.layer ? 0.28 : 0.42, kb = A.layer === B.layer ? 0.28 : 0.2;
      col.set([A.color[0] * ka, A.color[1] * ka, A.color[2] * ka, B.color[0] * kb, B.color[1] * kb, B.color[2] * kb], i * 6);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    stack.add(new THREE.LineSegments(g, m));
    disposables.push(g, m);
  }

  // Layer plates: an outline plus a faint grid, like a rack seen from above
  LAYERS.forEach((L, li) => {
    const h = L.half, verts = [], cols = [];
    const push = (x1, z1, x2, z2, k) => {
      verts.push(x1, L.y, z1, x2, L.y, z2);
      cols.push(...L.color.map(c => c * k), ...L.color.map(c => c * k));
    };
    push(-h, -h, h, -h, 0.5); push(h, -h, h, h, 0.5); push(h, h, -h, h, 0.5); push(-h, h, -h, -h, 0.5);
    const steps = li === 2 ? 8 : li === 1 ? 6 : 4;
    for (let s = 1; s < steps; s++) {
      const t = -h + (2 * h * s) / steps;
      push(t, -h, t, h, 0.09); push(-h, t, h, t, 0.09);
    }
    // corner ticks
    const c = h * 0.12;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => {
      push(sx * h, sz * h, sx * (h + c), sz * h, 0.8);
      push(sx * h, sz * h, sx * h, sz * (h + c), 0.8);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const m = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    stack.add(new THREE.LineSegments(g, m));
    disposables.push(g, m);
  });

  // Node points
  const uniforms = { uTime: { value: 0 }, uScale: { value: 1 }, uOpacity: { value: 1 } };
  const flash = new Float32Array(nodes.length);
  const nodeGeo = new THREE.BufferGeometry();
  {
    const pos = new Float32Array(nodes.length * 3);
    const col = new Float32Array(nodes.length * 3);
    const size = new Float32Array(nodes.length);
    const phase = new Float32Array(nodes.length);
    nodes.forEach((n, i) => {
      pos.set([n.pos.x, n.pos.y, n.pos.z], i * 3);
      col.set(n.color, i * 3);
      size[i] = n.size;
      phase[i] = rand() * Math.PI * 2;
    });
    nodeGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    nodeGeo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    nodeGeo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    nodeGeo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    nodeGeo.setAttribute('aFlash', new THREE.BufferAttribute(flash, 1).setUsage(THREE.DynamicDrawUsage));
  }
  const pointMat = new THREE.ShaderMaterial({
    uniforms, vertexShader: POINT_VERT, fragmentShader: POINT_FRAG,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  stack.add(new THREE.Points(nodeGeo, pointMat));
  disposables.push(nodeGeo, pointMat);

  // Pulses — requests travel down, responses travel back up
  const PULSES = ambient ? 18 : small ? 26 : 40;
  const pulses = [];
  const pPos = new Float32Array(PULSES * 3);
  const pCol = new Float32Array(PULSES * 3);
  const pSize = new Float32Array(PULSES).fill(15);
  const pulseGeo = new THREE.BufferGeometry();
  pulseGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
  pulseGeo.setAttribute('aColor', new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
  pulseGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
  pulseGeo.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(PULSES), 1));
  pulseGeo.setAttribute('aFlash', new THREE.BufferAttribute(new Float32Array(PULSES), 1));
  const pulseMat = pointMat.clone();
  pulseMat.uniforms = uniforms;
  stack.add(new THREE.Points(pulseGeo, pulseMat));
  disposables.push(pulseGeo, pulseMat);

  const agentIdx = nodes.map((n, i) => i).filter(i => nodes[i].layer === 0);
  const pick = arr => arr[Math.floor(rand() * arr.length)];
  function spawn(p, stagger) {
    const start = pick(agentIdx);
    p.edge = pick(down[start]);
    p.from = start; p.dir = 1;
    p.t = stagger ? -rand() * 3 : -rand() * 0.6;
    p.speed = 0.55 + rand() * 0.5;
  }
  for (let i = 0; i < PULSES; i++) { const p = {}; spawn(p, true); pulses.push(p); }

  function stepPulse(p, dt) {
    p.t += dt * p.speed;
    if (p.t < 1) return;
    const e = p.edge;
    const to = p.from === e.a ? e.b : e.a;
    flash[to] = 1;
    p.from = to; p.t = 0;
    if (p.dir === 1) {
      if (down[to].length && rand() > 0.15) { p.edge = pick(down[to]); return; }
      p.dir = -1; // reached the bottom: answer goes back up
    }
    if (up[to].length) { p.edge = pick(up[to]); return; }
    spawn(p, false);
  }

  // --- DOM labels projected from 3D -------------------------------------
  const labels = [];
  if (!ambient) {
    LAYERS.forEach((L, li) => {
      const el = document.createElement('span');
      el.className = 'scene-label scene-label--layer';
      el.textContent = L.name;
      host.appendChild(el);
      labels.push({ el, layer: true, corners: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => new THREE.Vector3(sx * (L.half + 0.1), L.y, sz * (L.half + 0.1))) });
      L.tags.forEach((tag, ti) => {
        const ids = nodes.map((n, i) => i).filter(i => nodes[i].layer === li);
        const idx = ids[Math.floor((ti + 0.5) * ids.length / L.tags.length)];
        const t = document.createElement('span');
        t.className = 'scene-label scene-label--tag';
        t.textContent = tag;
        host.appendChild(t);
        labels.push({ el: t, pos: nodes[idx].pos });
      });
    });
  }
  const tmp = new THREE.Vector3();

  // --- Sizing --------------------------------------------------------------
  let W = 1, H = 1;
  const shift = parseFloat(options.shift || 0);
  function resize() {
    const r = host.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    const wide = W > 900;
    const s = wide ? shift : 0;
    if (s) camera.setViewOffset(W, H, -W * s, 0, W, H); else camera.clearViewOffset();
    // keep the whole stack in frame regardless of aspect ratio
    const base = ambient ? 15 : 14.5;
    camera.userData.dist = wide ? base : Math.max(base * 0.8, 10.5 / camera.aspect);
    labels.forEach(l => { l.w = 0; l.el.hidden = !wide && !l.layer; }); // tags only when there's room
    uniforms.uScale.value = H * renderer.getPixelRatio() * (ambient ? 0.9 : 1) / 32;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  // --- Input ----------------------------------------------------------------
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const onPointer = e => {
    if (e.pointerType !== 'mouse') return;
    pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
  };
  window.addEventListener('pointermove', onPointer, { passive: true });

  // --- Loop -------------------------------------------------------------------
  const clock = new THREE.Clock(false);
  let raf = 0, inView = true, pageVisible = !document.hidden, alive = true;
  let scroll = 0;

  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 1 / 20); // cap after pauses
    const t = (uniforms.uTime.value += dt);

    const r = host.getBoundingClientRect();
    const target = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height)));
    scroll += (target - scroll) * Math.min(1, dt * 6);

    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 3);
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 3);

    stack.rotation.y = -0.55 + t * (ambient ? 0.03 : 0.045) + pointer.x * 0.22 + scroll * 0.9;
    stack.scale.y = 1 + scroll * 0.7; // the stack "unpacks" as you scroll past
    const d = camera.userData.dist;
    const elev = 0.42 + pointer.y * 0.08 - scroll * 0.18;
    camera.position.set(0, Math.sin(elev) * d, Math.cos(elev) * d);
    camera.lookAt(0, scroll * 0.4, 0);

    for (let i = 0; i < flash.length; i++) flash[i] = Math.max(0, flash[i] - dt * 2.2);
    nodeGeo.attributes.aFlash.needsUpdate = true;

    for (let i = 0; i < PULSES; i++) {
      const p = pulses[i];
      stepPulse(p, dt);
      const e = p.edge;
      const from = nodes[p.from].pos, to = nodes[p.from === e.a ? e.b : e.a].pos;
      const k = Math.max(0, p.t);
      const ease = k * k * (3 - 2 * k);
      pPos[i * 3] = from.x + (to.x - from.x) * ease;
      pPos[i * 3 + 1] = from.y + (to.y - from.y) * ease;
      pPos[i * 3 + 2] = from.z + (to.z - from.z) * ease;
      const c = p.dir === 1 ? VIOLET_HI : AMBER;
      const vis = p.t < 0 ? 0 : 1;
      pCol[i * 3] = c[0] * vis; pCol[i * 3 + 1] = c[1] * vis; pCol[i * 3 + 2] = c[2] * vis;
    }
    pulseGeo.attributes.position.needsUpdate = true;
    pulseGeo.attributes.aColor.needsUpdate = true;

    renderer.render(scene, camera);

    if (labels.length) {
      stack.updateMatrixWorld();
      for (const L of labels) {
        if (L.layer) {
          let bx = -Infinity, by = 0;
          for (const c of L.corners) {
            tmp.copy(c).applyMatrix4(stack.matrixWorld).project(camera);
            if (tmp.x > bx) { bx = tmp.x; by = tmp.y; }
          }
          tmp.set(bx, by, 0);
        } else tmp.copy(L.pos).applyMatrix4(stack.matrixWorld).project(camera);
        if (L.el.hidden) continue;
        if (!L.w) L.w = L.el.offsetWidth + (L.layer ? 12 : 14) + 8; // measured once per resize
        const x = Math.min((tmp.x * 0.5 + 0.5) * W, W - L.w), y = (-tmp.y * 0.5 + 0.5) * H;
        L.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      }
    }
  }

  function sync() {
    const run = alive && inView && pageVisible;
    if (run && !raf) { clock.start(); raf = requestAnimationFrame(frame); }
    if (!run && raf) { cancelAnimationFrame(raf); raf = 0; clock.stop(); }
    host.dataset.animationActive = run ? 'true' : 'false';
  }
  const io = new IntersectionObserver(([en]) => { inView = en.isIntersecting; sync(); }, { threshold: 0.01 });
  io.observe(host);
  const onVis = () => { pageVisible = !document.hidden; sync(); };
  document.addEventListener('visibilitychange', onVis);

  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    destroy();
    host.classList.remove('is-live');
  });

  function destroy() {
    alive = false; sync();
    io.disconnect(); ro.disconnect();
    window.removeEventListener('pointermove', onPointer);
    document.removeEventListener('visibilitychange', onVis);
    disposables.forEach(d => d.dispose());
    renderer.dispose();
    canvas.remove();
    labels.forEach(l => l.el.remove());
  }

  sync();
  return { destroy };
}
