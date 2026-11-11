import * as THREE from 'three';
import { COLORS, makeLabel, flare, additive, rng, damp } from './kit.js';
import { SITES } from './layout.js';

// ---------- skill constellations ----------
export function buildConstellations(engine, skills) {
  const root = new THREE.Group();
  root.position.set(...SITES.skills);
  engine.scene.add(root);
  const r = rng(21);
  const clusters = [];
  skills.forEach((sk, ci) => {
    const a = (ci / skills.length) * Math.PI * 2 + 0.4;
    const center = new THREE.Vector3(Math.cos(a) * 11, Math.sin(ci * 2.1) * 4.5, Math.sin(a) * 11 * 0.55);
    const color = COLORS[sk.color];
    const g = new THREE.Group(); g.position.copy(center); root.add(g);
    const stars = [];
    const sp = new Float32Array(sk.items.length * 3);
    sk.items.forEach((item, i) => {
      const p = new THREE.Vector3((r() - 0.5) * 6.5, (r() - 0.5) * 4.2, (r() - 0.5) * 3);
      sp.set([p.x, p.y, p.z], i * 3);
      const lab = makeLabel(item, { size: 0.42, box: false, color: '#dfe6f7' });
      lab.position.copy(p).add(new THREE.Vector3(0, 0.38, 0)); lab.material.opacity = 0.35; g.add(lab);
      stars.push({ p, lab });
    });
    // one Points object per cluster: soft halo + white core drawn in the shader
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const starMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: color.clone() }, uHot: { value: 0 }, uTime: { value: 0 }, uPx: { value: Math.min(devicePixelRatio, 2) } },
      vertexShader: /* glsl */`uniform float uHot, uTime, uPx; varying float vTw;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vTw = 1.0 + 0.15 * sin(uTime * 2.0 + position.x * 3.0);
          gl_PointSize = (40.0 + uHot * 36.0) * vTw * uPx / -mv.z * 10.0; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */`uniform vec3 uColor; uniform float uHot; varying float vTw;
        void main(){ float d = length(gl_PointCoord - 0.5);
          float halo = smoothstep(0.5, 0.0, d); halo *= halo;
          float core = smoothstep(0.09, 0.0, d);
          vec3 c = uColor * halo * (1.2 + uHot) + vec3(1.0) * core * 1.5;
          gl_FragColor = vec4(c * vTw, max(halo, core)); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    g.add(new THREE.Points(sg, starMat));
    // connect stars in visiting order (nearest-neighbour chain)
    const order = [0]; const left = new Set(stars.map((_, i) => i)); left.delete(0);
    while (left.size) { const last = stars[order[order.length - 1]].p; let best = -1, bd = 1e9; for (const j of left) { const d = last.distanceTo(stars[j].p); if (d < bd) { bd = d; best = j; } } order.push(best); left.delete(best); }
    const pts = order.map((i) => stars[i].p);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.25, toneMapped: false, depthWrite: false }));
    g.add(line);
    const title = makeLabel(sk.label.toUpperCase(), { size: 0.75, weight: 700, font: 'Unbounded', accent: '#' + color.getHexString() });
    title.position.set(0, 3.1, 0); g.add(title);
    const proxy = new THREE.Mesh(new THREE.SphereGeometry(3.6, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.userData.skill = sk.id; g.add(proxy);
    clusters.push({ id: sk.id, g, stars, starMat, line, title, proxy, hot: 0, target: 0 });
  });
  // center nexus
  const nexus = flare(COLORS.ice, 6, 0.35); root.add(nexus);

  return {
    root, clusters,
    proxies: clusters.map((c) => c.proxy),
    setHot(id) { for (const c of clusters) c.target = c.id === id ? 1 : 0; },
    update(clock) {
      const { time: t, dt } = clock;
      root.rotation.y = Math.sin(t * 0.05) * 0.25;
      for (const c of clusters) {
        c.hot = damp(c.hot, c.target, 8, dt || 0.016);
        c.line.material.opacity = 0.22 + c.hot * 0.7;
        c.starMat.uniforms.uHot.value = c.hot; c.starMat.uniforms.uTime.value = t;
        for (const s of c.stars) s.lab.material.opacity = 0.28 + c.hot * 0.72;
        c.g.position.y += Math.sin(t * 0.6 + c.g.id) * 0.002;
      }
    },
  };
}

// ---------- trajectory planet + milestone orbit ----------
export function buildPlanet(engine, timeline) {
  const root = new THREE.Group();
  root.position.set(...SITES.planet);
  engine.scene.add(root);

  const planetMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0.6, 0.55, 0.6).normalize() } },
    vertexShader: /* glsl */`varying vec3 vN; varying vec3 vP; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix)*normal); vP = position; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */`
      varying vec3 vN; varying vec3 vP; varying vec3 vW; uniform float uTime; uniform vec3 uSun;
      float h(vec3 p){ p = fract(p*0.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float n(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fbm(vec3 p){ float v=0., a=.5; for(int i=0;i<6;i++){ v+=a*n(p); p*=2.1; a*=.5; } return v; }
      void main(){
        vec3 p = normalize(vP);
        float c = fbm(p * 2.4 + 3.0);
        float land = smoothstep(0.48, 0.52, c);
        vec3 ocean = vec3(0.02, 0.03, 0.08);
        vec3 ground = mix(vec3(0.07, 0.08, 0.13), vec3(0.16, 0.15, 0.22), fbm(p*9.0));
        vec3 col = mix(ocean, ground, land);
        float lit = max(dot(vN, uSun), 0.0);
        // city grids on the night side — the planet is inhabited
        float grid = step(0.82, n(p * 120.0)) * land * smoothstep(0.25, 0.0, lit);
        col *= 0.15 + lit * 1.1;
        col += vec3(1.0, 0.75, 0.4) * grid * 1.6;
        float rim = pow(1.0 - max(dot(vN, normalize(cameraPosition - vW)), 0.0), 3.0);
        col += mix(vec3(0.36,0.95,0.77), vec3(0.62,0.48,1.0), p.y*0.5+0.5) * rim * 1.4;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const planet = new THREE.Mesh(new THREE.SphereGeometry(9, 96, 64), planetMat);
  root.add(planet);
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(9.7, 64, 48), new THREE.ShaderMaterial({
    vertexShader: /* glsl */`varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: /* glsl */`varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 4.0); gl_FragColor = vec4(mix(vec3(0.36,0.95,0.77), vec3(0.62,0.48,1.0), 0.5) * f * 1.6, f); }`,
    transparent: true, blending: THREE.AdditiveBlending, side: THREE.BackSide, depthWrite: false,
  }));
  root.add(atmo);

  // milestone orbit (chronological, oldest first around the ring)
  const tilt = new THREE.Group(); tilt.rotation.set(0.32, 0, 0.12); root.add(tilt);
  const R = 15;
  const orbit = new THREE.Mesh(new THREE.TorusGeometry(R, 0.03, 6, 256), additive(COLORS.mint, 0.6));
  orbit.rotation.x = Math.PI / 2; tilt.add(orbit);
  const items = [...timeline].reverse();
  const nodes = items.map((it, i) => {
    const a = -0.4 + (i / items.length) * Math.PI * 1.55;
    const g = new THREE.Group(); g.position.set(Math.cos(a) * R, 0, Math.sin(a) * R);
    const col = i === items.length - 1 ? COLORS.mint : (i % 2 ? COLORS.violet : COLORS.amber);
    g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.42), new THREE.MeshBasicMaterial({ color: col, toneMapped: false })));
    g.add(flare(col, 2.6, 0.7));
    const lab = makeLabel(it.when.replace(/\s/g, ''), { size: 1.25, accent: '#' + col.getHexString(), sub: it.what.split('·')[0].trim().slice(0, 30) });
    lab.position.y = 2.1; g.add(lab);
    tilt.add(g);
    return g;
  });
  // probe travelling the orbit
  const probe = new THREE.Group();
  probe.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.7), new THREE.MeshStandardMaterial({ color: 0xdfe4f2, metalness: 0.8, roughness: 0.3 })));
  probe.add(flare(COLORS.mint, 1.6, 0.9));
  tilt.add(probe);

  return {
    root,
    update(clock) {
      const t = clock.time;
      planet.rotation.y = t * 0.02;
      const a = t * 0.12;
      probe.position.set(Math.cos(a) * R, 0, Math.sin(a) * R); probe.rotation.y = -a;
      nodes.forEach((n, i) => { n.children[0].rotation.y = t + i; });
    },
  };
}

// ---------- uplink dish (contact chapter) ----------
export function buildDish(engine, envMap) {
  const root = new THREE.Group();
  root.position.set(...SITES.dish);
  engine.scene.add(root);
  const metal = new THREE.MeshStandardMaterial({ color: 0xd9deec, metalness: 0.92, roughness: 0.2, envMap, envMapIntensity: 1.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3b4058, metalness: 0.8, roughness: 0.45 });
  // platform
  const plat = new THREE.Mesh(new THREE.CylinderGeometry(5, 5.6, 0.8, 6), dark); plat.position.y = -1.6; root.add(plat);
  const platRing = new THREE.Mesh(new THREE.TorusGeometry(5.3, 0.05, 6, 6), new THREE.MeshBasicMaterial({ color: COLORS.mint, toneMapped: false }));
  platRing.rotation.x = Math.PI / 2; platRing.rotation.z = Math.PI / 6; platRing.position.y = -1.18; root.add(platRing);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 3, 12), metal); tower.position.y = 0.2; root.add(tower);
  const yoke = new THREE.Group(); yoke.position.y = 1.9; root.add(yoke);
  // parabolic dish via lathe
  const prof = []; for (let i = 0; i <= 24; i++) { const x = (i / 24) * 4.2; prof.push(new THREE.Vector2(x, x * x * 0.11)); }
  const dish = new THREE.Mesh(new THREE.LatheGeometry(prof, 64), new THREE.MeshStandardMaterial({ color: 0xe8ecf7, metalness: 0.7, roughness: 0.28, side: THREE.DoubleSide, envMap }));
  dish.rotation.x = -0.35; yoke.add(dish);
  const rimGlow = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.05, 6, 96), new THREE.MeshBasicMaterial({ color: COLORS.mint, toneMapped: false }));
  rimGlow.rotation.x = Math.PI / 2; rimGlow.position.y = 4.2 * 4.2 * 0.11; dish.add(rimGlow);
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; const s = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.4, 6), metal); s.position.set(Math.cos(a) * 1.6, 2.2, Math.sin(a) * 1.6); s.lookAt(0, 3.6, 0); s.rotateX(Math.PI / 2); dish.add(s); }
  const feed = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshBasicMaterial({ color: 0xbffff0, toneMapped: false })); feed.position.y = 3.6; dish.add(feed);
  const feedGlow = flare(COLORS.mint, 3, 0.8); feedGlow.position.y = 3.6; dish.add(feedGlow);

  // transmission beam
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPower: { value: 0 } },
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: /* glsl */`varying vec2 vUv; uniform float uTime; uniform float uPower;
      void main(){ float pulse = smoothstep(0.0,0.1,fract(vUv.y*6.0 - uTime*1.2)) * (1.0-smoothstep(0.1,0.35,fract(vUv.y*6.0 - uTime*1.2)));
        float fade = (1.0 - vUv.y) * smoothstep(0.0, 0.05, vUv.y);
        float edge = pow(1.0 - abs(vUv.x - 0.5) * 2.0, 2.0);
        float a = (0.15 + pulse * 1.2) * fade * uPower * (0.4 + edge);
        gl_FragColor = vec4(vec3(0.36,0.95,0.77) * a * 2.0, a); }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.25, 90, 24, 1, true), beamMat);
  beam.geometry.translate(0, 45, 0);
  beam.position.y = 3.6; dish.add(beam);

  return {
    root, beamMat,
    power: 0, target: 0, burst: 0,
    update(clock) {
      const { time: t, dt } = clock;
      yoke.rotation.y = Math.sin(t * 0.15) * 0.25;
      this.power = damp(this.power, this.target + this.burst, 3, dt || 0.016);
      this.burst = Math.max(0, this.burst - (dt || 0.016) * 0.6);
      beamMat.uniforms.uTime.value = t; beamMat.uniforms.uPower.value = this.power;
      platRing.material.color.setScalar(1).lerp(COLORS.mint, 1).multiplyScalar(0.6 + this.power * 0.8);
    },
  };
}
