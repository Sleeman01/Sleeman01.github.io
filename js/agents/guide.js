// ORBIT-1 — the guide robot that flies beside the camera.
import * as THREE from 'three';
import { COLORS, flare, damp, clamp } from '../world/kit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const DOWN = V(0, -1, 0);

function eyeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uBlink: { value: 0 }, uHappy: { value: 0 }, uColor: { value: COLORS.mint.clone() }, uTime: { value: 0 }, uLook: { value: new THREE.Vector2() } },
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; uniform float uBlink, uHappy, uTime; uniform vec3 uColor; uniform vec2 uLook;
      float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q,0.0)) + min(max(q.x,q.y),0.0) - r; }
      float eye(vec2 p){
        float h = mix(0.30, 0.03, uBlink);
        float d = box(p, vec2(0.15, h), 0.08);
        // happy: ^ shaped arc
        float arc = abs(length(p - vec2(0.0, -0.18)) - 0.24) - 0.05;
        arc = max(arc, -p.y + 0.0);
        return mix(d, arc, uHappy);
      }
      void main(){
        vec2 p = (vUv - 0.5) * vec2(2.0, 1.0);
        p -= uLook * vec2(0.12, 0.08);
        float d = min(eye(p - vec2(-0.42, 0.0)), eye(p - vec2(0.42, 0.0)));
        float core = smoothstep(0.02, -0.01, d);
        float glow = exp(-max(d, 0.0) * 18.0) * 0.55;
        float scan = 0.85 + 0.15 * sin(vUv.y * 140.0 - uTime * 6.0);
        float a = (core * scan + glow);
        gl_FragColor = vec4(uColor * a * 1.5, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
}

function makeArm(side, white, joint) {
  const shoulder = new THREE.Group();
  shoulder.position.set(side * 0.47, 0.12, 0);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), joint); shoulder.add(ball);
  const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.26, 6, 12), white); upper.position.y = -0.2; shoulder.add(upper);
  const elbow = new THREE.Group(); elbow.position.y = -0.4; shoulder.add(elbow);
  elbow.add(new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), joint));
  const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.22, 6, 12), white); fore.position.y = -0.17; elbow.add(fore);
  const hand = new THREE.Group(); hand.position.y = -0.36; elbow.add(hand);
  hand.add(new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), joint));
  const tip = flare(COLORS.mint, 0.25, 0.9); tip.position.y = -0.06; hand.add(tip);
  return { shoulder, elbow, hand, tip, side, q: new THREE.Quaternion(), dir: V(side * 0.3, -1, 0.15).normalize(), bend: 0.25 };
}

export function createGuide(engine) {
  const { scene, camera } = engine;
  const root = new THREE.Group();
  root.name = 'ORBIT-1';
  scene.add(root);
  const body = new THREE.Group(); root.add(body);

  const white = new THREE.MeshPhysicalMaterial({ color: 0xc9cfdf, metalness: 0.1, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.15 });
  const joint = new THREE.MeshStandardMaterial({ color: 0x23283a, metalness: 0.85, roughness: 0.35 });
  const visorMat = new THREE.MeshPhysicalMaterial({ color: 0x05060c, metalness: 0.4, roughness: 0.05, clearcoat: 1 });

  // torso
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 24), white);
  torso.scale.set(1, 1.05, 0.85); body.add(torso);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.025, 8, 48), new THREE.MeshBasicMaterial({ color: COLORS.mint, toneMapped: false }));
  belt.rotation.x = Math.PI / 2; belt.position.y = -0.05; belt.scale.set(1.04, 0.86, 1); body.add(belt);
  const chest = new THREE.Mesh(new THREE.CircleGeometry(0.08, 24), new THREE.MeshBasicMaterial({ color: COLORS.violet, toneMapped: false }));
  chest.position.set(0, 0.16, 0.36); body.add(chest);

  // head
  const neck = new THREE.Group(); neck.position.y = 0.52; body.add(neck);
  neck.add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.12, 12), joint));
  const head = new THREE.Group(); head.position.y = 0.36; neck.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.4, 40, 30), white); skull.scale.set(1.18, 0.92, 1); head.add(skull);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.405, 40, 24, -Math.PI * 0.36 + Math.PI / 2, Math.PI * 0.72, Math.PI * 0.3, Math.PI * 0.42), visorMat);
  visor.scale.set(1.18, 0.92, 1.0); head.add(visor);
  const eyeMat = eyeMaterial();
  const eye = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.22), eyeMat);
  eye.position.set(0, 0.0, 0.41); head.add(eye);
  for (const s of [-1, 1]) { // ear pods
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 20), joint);
    ear.rotation.z = Math.PI / 2; ear.position.set(s * 0.47, 0, 0); head.add(ear);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.012, 6, 24), new THREE.MeshBasicMaterial({ color: COLORS.mint, toneMapped: false }));
    ring.rotation.y = Math.PI / 2; ring.position.set(s * 0.515, 0, 0); head.add(ring);
  }
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 6), joint);
  antenna.position.set(0.2, 0.45, -0.05); antenna.rotation.z = -0.3; head.add(antenna);
  const antTip = flare(COLORS.amber, 0.22, 1); antTip.position.set(0.25, 0.6, -0.05); head.add(antTip);

  // arms
  const arms = [makeArm(-1, white, joint), makeArm(1, white, joint)];
  for (const a of arms) body.add(a.shoulder);

  // thruster + halo
  const thr = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.13, 0.14, 20), joint); thr.position.y = -0.48; body.add(thr);
  const flame = flare(COLORS.mint, 0.9, 0.9); flame.position.y = -0.6; body.add(flame);
  const flame2 = flare(COLORS.violet, 1.6, 0.35); flame2.position.y = -0.75; body.add(flame2);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.012, 6, 64), new THREE.MeshBasicMaterial({ color: COLORS.mint, transparent: true, opacity: 0.6, toneMapped: false }));
  halo.rotation.x = Math.PI / 2 - 0.2; halo.position.y = -0.3; body.add(halo);

  // own rim light so it reads against black space
  const rimLight = new THREE.PointLight(0x9d7bff, 1.4, 4, 2); rimLight.position.set(-0.8, 0.6, -0.6); root.add(rimLight);
  const fill = new THREE.PointLight(0xbfffee, 0.7, 4, 2); fill.position.set(0.8, 0.4, 1.2); root.add(fill);

  const pos = V(0, 0, 5), vel = V(), desired = V(), lookAt = V(), tmp = V(), tmp2 = V();
  const headQ = new THREE.Quaternion();
  const m4 = new THREE.Matrix4();
  let blinkT = 2, blink = 0, mode = 'idle', modeT = 0, happy = 0, scale = 0.5;
  const state = {
    root, head,
    side: 1,
    focus: V(), // world point the guide should be interested in
    pointer: new THREE.Vector2(),
    typing: false,
    ndc: new THREE.Vector2(0.1, -0.5), // where on screen it hovers (after lens shift)
    depth: 5.2,
    setMode(m, dur = 2.5) { mode = m; modeT = dur; },
    get mode() { return mode; },
    headWorld(out = V()) { return head.getWorldPosition(out); },

    update(clock) {
      const { time: t } = clock;
      const dt = clock.dt || 0;
      // desired position: camera-relative, on the side away from the reading panel
      const th = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const sh = engine.shift;
      tmp.set((this.ndc.x * this.side - sh.x) * this.depth * th * camera.aspect, (this.ndc.y - sh.y) * this.depth * th, -this.depth);
      desired.copy(tmp).applyQuaternion(camera.quaternion).add(camera.position);
      desired.y += Math.sin(t * 1.3) * 0.08;
      // critically damped spring follow → lags & swings on camera travel
      const k = 18, c = 2 * Math.sqrt(k);
      tmp2.copy(desired).sub(pos).multiplyScalar(k).addScaledVector(vel, -c);
      vel.addScaledVector(tmp2, dt);
      pos.addScaledVector(vel, dt);
      if (pos.distanceToSquared(desired) > 400) pos.copy(desired); // teleport after jumps
      root.position.copy(pos);
      root.scale.setScalar(scale);

      // body faces the camera, banking into its own velocity
      m4.lookAt(pos, camera.position, camera.up);
      const faceQ = new THREE.Quaternion().setFromRotationMatrix(m4);
      faceQ.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI)); // model faces +z
      const localVel = tmp.copy(vel).applyQuaternion(camera.quaternion.clone().invert());
      const bank = new THREE.Quaternion().setFromEuler(new THREE.Euler(clamp(localVel.z * 0.05, -0.4, 0.4), 0, clamp(-localVel.x * 0.08, -0.5, 0.5)));
      faceQ.multiply(bank);
      if (mode === 'celebrate') faceQ.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), (2.5 - modeT) * Math.PI * 1.6));
      root.quaternion.slerp(faceQ, 1 - Math.exp(-6 * dt));

      // head looks at focus (or toward the terminal while typing)
      const target = lookAt;
      if (this.typing) target.set(0.6 * this.side * -1, -0.9, -2).applyQuaternion(camera.quaternion).add(camera.position);
      else target.copy(this.focus);
      const local = tmp.copy(target);
      head.parent.worldToLocal(local);
      local.normalize();
      // clamp the turn so it never looks fully away from the viewer
      local.z = Math.max(local.z, 0.25); local.normalize();
      const hq = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), local);
      headQ.slerp(hq, 1 - Math.exp(-5 * dt));
      head.quaternion.copy(headQ);
      eyeMat.uniforms.uLook.value.set(clamp(local.x * 2, -1, 1), clamp(local.y * 2, -1, 1));

      // blink + mood
      blinkT -= dt;
      if (blinkT < 0) { blink = 1; blinkT = 2.5 + Math.random() * 3.5; }
      blink = Math.max(0, blink - dt * 7);
      const wantHappy = mode === 'wave' || mode === 'celebrate' ? 1 : 0;
      happy = damp(happy, wantHappy, 8, dt);
      eyeMat.uniforms.uBlink.value = Math.sin(blink * Math.PI);
      eyeMat.uniforms.uHappy.value = happy;
      eyeMat.uniforms.uTime.value = t;
      eyeMat.uniforms.uColor.value.copy(mode === 'celebrate' ? COLORS.amber : COLORS.mint);

      // arm poses
      modeT -= dt; if (modeT <= 0 && mode !== 'idle' && mode !== 'point') mode = 'idle';
      for (const a of arms) {
        let dir, bend = 0.3, wob = 0;
        const s = a.side;
        if (mode === 'wave' && s === 1) { dir = V(0.75, 0.85, 0.25); bend = -0.9; wob = Math.sin(t * 11) * 0.55; }
        else if (mode === 'celebrate') { dir = V(s * 0.4, 1, 0.1); bend = -0.3; wob = Math.sin(t * 14 + s) * 0.3; }
        else if (this.typing) { dir = V(s * 0.2, -0.45, 1); bend = 1.1; wob = Math.sin(t * 22 + s * 1.7) * 0.15; }
        else if (mode === 'point' && s === this.side) {
          // aim at the focus in body space
          const f = body.worldToLocal(tmp.copy(this.focus)).sub(a.shoulder.position).normalize();
          dir = f; bend = 0.05;
        } else { dir = V(s * 0.28, -1, 0.12 + Math.sin(t * 1.3 + s) * 0.06); bend = 0.35 + Math.sin(t * 1.1 + s) * 0.08; }
        a.q.setFromUnitVectors(DOWN, dir.normalize());
        a.shoulder.quaternion.slerp(a.q, 1 - Math.exp(-7 * dt));
        a.elbow.rotation.x = damp(a.elbow.rotation.x, -bend, 8, dt);
        a.elbow.rotation.z = damp(a.elbow.rotation.z, wob, 14, dt);
      }

      const f = 0.85 + Math.sin(t * 40) * 0.1 + Math.sin(t * 23) * 0.08;
      flame.scale.setScalar(0.9 * f); flame2.scale.setScalar(1.6 * f);
      halo.rotation.z = t * 0.8;
      chest.material.color.copy(COLORS.violet).multiplyScalar(0.7 + Math.sin(t * 3) * 0.3);
    },
  };
  return state;
}
