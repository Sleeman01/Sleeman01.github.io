// Worker drones + sentinels + spark particles. Every agent runs a small FSM:
//   pick job → travel → work (haul / weld / scan) → pick next job
import * as THREE from 'three';
import { COLORS, dotTexture, rng, clamp, damp } from '../world/kit.js';
import { SITES } from '../world/layout.js';

const V = () => new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const FWD = new THREE.Vector3(0, 0, 1);

// ---------------- sparks ----------------
function createSparks(scene, max = 700) {
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 3), life = new Float32Array(max);
  const vel = new Float32Array(max * 3), maxLife = new Float32Array(max);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aLife', new THREE.BufferAttribute(life, 1).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: dotTexture() }, uPx: { value: Math.min(devicePixelRatio, 2) } },
    vertexShader: /* glsl */`attribute float aLife; uniform float uPx; varying vec3 vC; varying float vL;
      void main(){ vC = color; vL = aLife; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = (aLife > 0.0 ? (2.0 + aLife * 7.0) : 0.0) * uPx * (10.0 / -mv.z); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: /* glsl */`uniform sampler2D uMap; varying vec3 vC; varying float vL; void main(){ float a = texture2D(uMap, gl_PointCoord).a * clamp(vL,0.0,1.0); gl_FragColor = vec4(vC * 2.4 * a, a); }`,
    vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts);
  let head = 0;
  return {
    emit(p, color, n = 6, speed = 2.5, lifeS = 0.7) {
      for (let k = 0; k < n; k++) {
        const i = head; head = (head + 1) % max;
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
        const th = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u), sp = speed * (0.3 + Math.random());
        vel[i * 3] = Math.cos(th) * s * sp; vel[i * 3 + 1] = u * sp; vel[i * 3 + 2] = Math.sin(th) * s * sp;
        col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
        life[i] = 1; maxLife[i] = lifeS * (0.5 + Math.random());
      }
    },
    update(dt) {
      for (let i = 0; i < max; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt / maxLife[i];
        vel[i * 3 + 1] -= dt * 1.2;
        const drag = 1 - dt * 1.8;
        vel[i * 3] *= drag; vel[i * 3 + 1] *= drag; vel[i * 3 + 2] *= drag;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      }
      g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.attributes.aLife.needsUpdate = true;
    },
  };
}

// ---------------- drones ----------------
function droneGeometries() {
  const body = new THREE.SphereGeometry(0.22, 18, 12); body.scale(1, 0.62, 1.2);
  const shell = new THREE.SphereGeometry(0.23, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.42); shell.scale(1, 0.7, 1.2); shell.translate(0, 0.02, 0);
  const eye = new THREE.TorusGeometry(0.075, 0.022, 8, 20); eye.translate(0, 0, 0.255);
  const ring = new THREE.TorusGeometry(0.36, 0.014, 6, 36); ring.rotateX(Math.PI / 2);
  const pods = new THREE.CylinderGeometry(0.07, 0.05, 0.08, 12); // rotor pod (instanced ×4 positions merged below)
  const parts = [];
  for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + Math.PI / 4; const p = pods.clone(); p.translate(Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36); parts.push(p); }
  const merged = mergeGeos(parts);
  const beam = new THREE.ConeGeometry(0.9, 1, 20, 1, true); beam.translate(0, -0.5, 0); beam.rotateX(-Math.PI / 2); // tip at origin, opens along +z
  const packet = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  return { body, shell, eye, ring, rotors: merged, beam, packet };
}
function mergeGeos(geos) {
  // tiny merge for non-indexed copies (all same attributes)
  const g0 = geos[0].toNonIndexed();
  const arrays = { position: [], normal: [], uv: [] };
  for (const g of geos) { const n = g.toNonIndexed(); for (const k in arrays) arrays[k].push(...n.attributes[k].array); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(arrays.position, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(arrays.normal, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(arrays.uv, 2));
  g0.dispose();
  return out;
}

export function createCrew(engine, world) {
  const { scene, camera, tier } = engine;
  const N = tier.drones;
  const r = rng(99);
  const geo = droneGeometries();
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0xe9edf8, metalness: 0.35, roughness: 0.3, clearcoat: 1 });
  const shellMat = new THREE.MeshStandardMaterial({ color: 0x1b1f30, metalness: 0.8, roughness: 0.3 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, toneMapped: false });
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const packetMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });

  const mk = (g, m) => { const im = new THREE.InstancedMesh(g, m, N); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; scene.add(im); return im; };
  const iBody = mk(geo.body, bodyMat), iShell = mk(geo.shell, shellMat), iEye = mk(geo.eye, glowMat), iRing = mk(geo.ring, ringMat), iRot = mk(geo.rotors, shellMat), iBeam = mk(geo.beam, beamMat), iPacket = mk(geo.packet, packetMat);
  for (const im of [iEye, iRing, iBeam, iPacket]) im.setColorAt(0, COLORS.mint);

  const sparks = createSparks(scene);
  const stations = [...world.stations.values()];
  const backbone = world.backbone;

  // site of interest along the journey (set by the director)
  const focus = { pos: V(), u: 0 };
  const pointerRay = new THREE.Ray();
  let pointerActive = false;
  const stats = { packets: 0, working: 0 };

  const drones = [];
  for (let i = 0; i < N; i++) {
    const u = r();
    const p = backbone.getPoint(u, V()).add(new THREE.Vector3((r() - 0.5) * 8, (r() - 0.5) * 6, (r() - 0.5) * 8));
    drones.push({
      i, pos: p, vel: V(), q: new THREE.Quaternion(), state: 'pick', job: null, t: 0, timer: 0,
      target: V(), u0: 0, u1: 0, station: null, anchor: 0, eye: COLORS.mint.clone(), eyeWant: COLORS.mint, carry: false,
      speed: 5 + r() * 3, phase: r() * 10, look: 0, beam: 0, ringCol: COLORS.violet,
    });
  }

  function nearestStation() {
    let best = stations[0], bd = Infinity;
    for (const s of stations) { const d = s.root.position.distanceToSquared(focus.pos); if (d < bd) { bd = d; best = s; } }
    return best;
  }
  function pickStation() {
    return r() < 0.7 ? nearestStation() : stations[(r() * stations.length) | 0];
  }

  function assign(d) {
    const roll = r();
    d.carry = false; d.beam = 0;
    if (roll < 0.42) {
      // haul a packet along the backbone near the focus
      const u0 = clamp(focus.u + (r() - 0.5) * 0.12, 0.002, 0.995);
      const dir = r() < 0.5 ? 1 : -1;
      d.job = 'haul'; d.u0 = u0; d.u1 = clamp(u0 + dir * (0.03 + r() * 0.05), 0, 1);
      backbone.getPoint(u0, d.target); d.state = 'travel'; d.eyeWant = COLORS.mint; d.ringCol = COLORS.mint;
    } else if (roll < 0.78) {
      d.job = 'weld'; d.station = pickStation(); d.anchor = (r() * d.station.anchors.length) | 0;
      d.state = 'travel'; d.eyeWant = COLORS.amber; d.ringCol = COLORS.amber; d.timer = 3 + r() * 4;
    } else {
      d.job = 'scan'; d.station = pickStation(); d.state = 'travel'; d.eyeWant = COLORS.violet; d.ringCol = COLORS.violet;
      d.timer = 4 + r() * 4; d.t = r() * Math.PI * 2;
    }
  }
  // deploy rally: pull nearby drones to weld a station that is materialising
  function rally(station, count = 8) {
    const sorted = [...drones].sort((a, b) => a.pos.distanceToSquared(station.root.position) - b.pos.distanceToSquared(station.root.position));
    sorted.slice(0, count).forEach((d, k) => { d.job = 'weld'; d.station = station; d.anchor = k; d.state = 'travel'; d.eyeWant = COLORS.amber; d.ringCol = COLORS.amber; d.timer = 4 + r() * 3; d.carry = false; d.beam = 0; });
  }

  const o = new THREE.Object3D(), tq = new THREE.Quaternion(), tv = V(), tv2 = V(), lookM = new THREE.Matrix4(), col = new THREE.Color();

  function steer(d, target, dt, maxSpeed, arrive = 3) {
    tv.copy(target).sub(d.pos);
    const dist = tv.length();
    const speed = dist < arrive ? maxSpeed * (dist / arrive) : maxSpeed;
    tv.setLength(speed).sub(d.vel).clampLength(0, 14 * dt * 4);
    d.vel.add(tv);
    d.pos.addScaledVector(d.vel, dt);
    return dist;
  }

  function update(clock) {
    const { time: t } = clock;
    const dt = Math.min(clock.dt || 0, 0.05);
    let working = 0;
    for (const d of drones) {
      if (d.state === 'pick') assign(d);
      const wob = Math.sin(t * 2 + d.phase) * 0.12;
      if (d.job === 'haul') {
        if (d.state === 'travel') {
          if (steer(d, d.target, dt, d.speed * 1.4) < 0.6) { d.state = 'work'; d.t = 0; d.carry = true; }
        } else {
          d.t += dt * 0.6 / Math.max(0.01, Math.abs(d.u1 - d.u0)) * 0.02;
          const u = d.u0 + (d.u1 - d.u0) * Math.min(1, d.t);
          backbone.getPoint(u, d.target); d.target.y += 0.42;
          d.vel.copy(d.target).sub(d.pos).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 12);
          d.pos.copy(d.target);
          working++;
          if (d.t >= 1) { stats.packets++; sparks.emit(d.pos, COLORS.mint, 10, 2.2, 0.5); d.state = 'pick'; }
        }
      } else if (d.job === 'weld') {
        d.station.worldAnchor(d.anchor, tv2);
        const hover = tv2.clone().add(tv.set(Math.sin(d.phase) * 0.6, 0.55 + wob * 0.5, Math.cos(d.phase) * 0.6));
        if (d.state === 'travel') { if (steer(d, hover, dt, d.speed * 1.6) < 0.8) d.state = 'work'; }
        else {
          steer(d, hover, dt, 3, 1);
          d.timer -= dt; working++;
          if (Math.random() < dt * 22) sparks.emit(tv2, Math.random() < 0.7 ? COLORS.amber : COLORS.white, 2, 2.4, 0.55);
          if (d.timer <= 0) d.state = 'pick';
        }
      } else if (d.job === 'scan') {
        const c = d.station.root.position;
        d.t += dt * 0.35;
        const R = 7 + Math.sin(d.phase) * 1.5;
        tv2.set(c.x + Math.cos(d.t) * R, c.y + 2.2 + Math.sin(d.t * 1.7 + d.phase) * 1.5, c.z + Math.sin(d.t) * R);
        if (d.state === 'travel') { if (steer(d, tv2, dt, d.speed * 1.6) < 1.2) d.state = 'work'; }
        else { steer(d, tv2, dt, 6, 1); d.timer -= dt; working++; if (d.timer <= 0) d.state = 'pick'; }
      }

      // orientation: face velocity, or face the work target, or face the viewer when pointed at
      let lookTarget = null;
      if (d.state === 'work' && d.job === 'weld') lookTarget = tv2;
      if (d.state === 'work' && d.job === 'scan') lookTarget = d.station.root.position;
      const near = pointerActive && pointerRay.distanceSqToPoint(d.pos) < 1.6 && d.pos.distanceToSquared(camera.position) < 900;
      d.look = damp(d.look, near ? 1 : 0, 6, dt);
      if (d.look > 0.5) lookTarget = camera.position;
      if (lookTarget) lookM.lookAt(lookTarget, d.pos, UP);
      else if (d.vel.lengthSq() > 0.01) lookM.lookAt(tv.copy(d.pos).add(d.vel), d.pos, UP);
      tq.setFromRotationMatrix(lookM);
      d.q.slerp(tq, 1 - Math.exp(-6 * dt));
      // bank with lateral speed
      d.beam = damp(d.beam, d.state === 'work' && d.job === 'scan' ? 1 : 0, 4, dt);
      d.eye.lerp(d.look > 0.5 ? COLORS.white : d.eyeWant, 1 - Math.exp(-5 * dt));
    }
    stats.working = working;

    // write instances
    for (const d of drones) {
      o.position.copy(d.pos); o.position.y += Math.sin(t * 2 + d.phase) * 0.06;
      o.quaternion.copy(d.q); o.scale.setScalar(1); o.updateMatrix();
      iBody.setMatrixAt(d.i, o.matrix); iShell.setMatrixAt(d.i, o.matrix); iEye.setMatrixAt(d.i, o.matrix); iRot.setMatrixAt(d.i, o.matrix);
      o.rotateY(t * 2 + d.phase); o.updateMatrix(); iRing.setMatrixAt(d.i, o.matrix);
      // scan beam: from the drone toward its station
      if (d.beam > 0.02 && d.station) {
        o.position.copy(d.pos); o.lookAt(d.station.root.position);
        const len = d.pos.distanceTo(d.station.root.position) * 0.9;
        o.scale.set(1, 1, len); o.updateMatrix(); iBeam.setMatrixAt(d.i, o.matrix);
        iBeam.setColorAt(d.i, col.copy(COLORS.violet).multiplyScalar(d.beam));
      } else { o.scale.setScalar(0); o.updateMatrix(); iBeam.setMatrixAt(d.i, o.matrix); }
      // packet
      if (d.carry) { o.position.copy(d.pos); o.position.y -= 0.28; o.quaternion.setFromAxisAngle(UP, t * 3); o.scale.setScalar(1); }
      else o.scale.setScalar(0);
      o.updateMatrix(); iPacket.setMatrixAt(d.i, o.matrix);
      iEye.setColorAt(d.i, col.copy(d.eye).multiplyScalar(1.6 + d.look * 1.4));
      iRing.setColorAt(d.i, col.copy(d.ringCol));
      iPacket.setColorAt(d.i, COLORS.mint);
    }
    for (const im of [iBody, iShell, iEye, iRing, iRot, iBeam, iPacket]) im.instanceMatrix.needsUpdate = true;
    for (const im of [iEye, iRing, iBeam, iPacket]) if (im.instanceColor) im.instanceColor.needsUpdate = true;

    sentinels.update(t, dt);
    sparks.update(dt);
  }

  // ---------------- sentinels: observability bots with radar sweeps ----------------
  const sentinels = (() => {
    const list = [];
    const homes = ['core', 'testscope', 'polyai', 'skills', 'planet'];
    const metal = new THREE.MeshStandardMaterial({ color: 0x2a2f45, metalness: 0.9, roughness: 0.3 });
    const plate = new THREE.MeshPhysicalMaterial({ color: 0xdfe4f2, metalness: 0.5, roughness: 0.25, clearcoat: 1 });
    const radarMat = () => new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uA: { value: 1 } },
      vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: /* glsl */`varying vec2 vUv; uniform float uTime; uniform float uA;
        void main(){ float sweep = fract(vUv.x - uTime * 0.25); float a = pow(sweep, 6.0) * (1.0 - vUv.y) * 0.55 * uA;
          a += smoothstep(0.98, 1.0, fract(vUv.y * 5.0 - uTime)) * 0.08 * (1.0 - vUv.y) * uA;
          gl_FragColor = vec4(vec3(1.0, 0.71, 0.28) * a * 2.0, a); }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    homes.forEach((h, i) => {
      const g = new THREE.Group();
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), plate); core.scale.set(1, 1.4, 1); g.add(core);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 6, 24), metal); band.rotation.x = Math.PI / 2; g.add(band);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), new THREE.MeshBasicMaterial({ color: COLORS.amber, toneMapped: false })); eye.position.z = 0.42; g.add(eye);
      for (const s of [-1, 1]) { const fin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.3), metal); fin.position.x = s * 0.7; fin.rotation.z = s * 0.3; g.add(fin); }
      const rm = radarMat();
      const radar = new THREE.Mesh(new THREE.ConeGeometry(4.5, 7, 48, 1, true), rm);
      radar.geometry.translate(0, -3.5, 0);
      g.add(radar);
      scene.add(g);
      const home = new THREE.Vector3(...SITES[h]);
      list.push({ g, radar, rm, home, a: i * 1.3, R: h === 'planet' ? 18 : (h === 'skills' ? 15 : 8.5), y: h === 'planet' ? 6 : 4.5, pos: home.clone().add(new THREE.Vector3(8, 4, 0)), vel: V() });
    });
    let transmit = 0;
    const dish = new THREE.Vector3(...SITES.dish);
    return {
      list,
      setTransmit(v) { transmit = v; },
      update(t, dt) {
        list.forEach((s, i) => {
          s.a += dt * 0.18;
          let target;
          if (transmit > 0.5) { // formation ring around the uplink beam
            const a = i / list.length * Math.PI * 2 + t * 0.3;
            target = tv2.set(dish.x + Math.cos(a) * 7, dish.y + 9 + Math.sin(t + i) * 0.5, dish.z + Math.sin(a) * 7);
          } else target = tv2.set(s.home.x + Math.cos(s.a) * s.R, s.home.y + s.y + Math.sin(s.a * 1.3) * 1.2, s.home.z + Math.sin(s.a) * s.R);
          tv.copy(target).sub(s.pos).multiplyScalar(1.5).sub(s.vel).multiplyScalar(dt * 2);
          s.vel.add(tv); s.pos.addScaledVector(s.vel, dt);
          if (s.pos.distanceTo(target) > 120) s.pos.copy(target);
          s.g.position.copy(s.pos);
          const lookAtP = transmit > 0.5 ? tv.set(dish.x, dish.y + 40, dish.z) : s.home;
          s.g.lookAt(lookAtP);
          s.radar.rotation.set(-Math.PI / 2, 0, 0);
          s.rm.uniforms.uTime.value = t + i;
          const camD = s.pos.distanceTo(camera.position);
          const near = Math.min(1, Math.max(0, (camD - 9) / 12)); // fade cones that sweep past the lens
          s.rm.uniforms.uA.value = (transmit > 0.5 ? 0.25 : 1) * near;
        });
      },
    };
  })();

  return {
    drones, stats, sparks, sentinels, rally, focus,
    count: N + sentinels.list.length + 1,
    setPointer(ray, active) { if (ray) pointerRay.copy(ray); pointerActive = active; },
    celebrate(center) {
      for (let k = 0; k < 8; k++) setTimeout(() => sparks.emit(center.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, Math.random() * 3, (Math.random() - 0.5) * 3)), [COLORS.mint, COLORS.violet, COLORS.amber][k % 3], 40, 6, 1.2), k * 140);
    },
    update,
  };
}
