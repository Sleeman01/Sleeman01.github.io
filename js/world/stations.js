import * as THREE from 'three';
import { COLORS, ROLE_COLOR, hullMaterial, panelMaterial, makeLabel, flare, flowMaterial, additive, rng, clamp, smooth } from './kit.js';
import { SITES } from './layout.js';

const tmpV = new THREE.Vector3();

// One station per project. Modules = architecture nodes, struts = edges.
function buildStation(project, site, { scale = 1, seed = 1, panels = true } = {}) {
  const r = rng(seed);
  const root = new THREE.Group();
  root.position.set(...site);
  root.scale.setScalar(scale);
  const spin = new THREE.Group();
  root.add(spin);

  const hull = hullMaterial({ seed, repeat: [3, 1] });
  const hullDark = hullMaterial({ seed: seed + 9, tint: 0x6d7390, repeat: [2, 1] });

  // central spine: stacked hull drums + caps
  const spine = new THREE.Group();
  const drums = [[1.25, 2.2, 0], [0.9, 0.8, 1.6], [0.9, 0.8, -1.6], [0.55, 1.2, 2.5], [0.55, 1.2, -2.5]];
  for (const [rad, h, y] of drums) {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, h, 28, 1), y === 0 ? hull : hullDark);
    d.position.y = y; spine.add(d);
    const band = new THREE.Mesh(new THREE.TorusGeometry(rad * 1.01, 0.03, 6, 48), new THREE.MeshBasicMaterial({ color: COLORS.mint, toneMapped: false }));
    band.rotation.x = Math.PI / 2; band.position.y = y + h * 0.5 - 0.06; spine.add(band);
  }
  const capGeo = new THREE.ConeGeometry(0.55, 1.1, 20);
  const capTop = new THREE.Mesh(capGeo, hullDark); capTop.position.y = 3.65; spine.add(capTop);
  const capBot = capTop.clone(); capBot.rotation.x = Math.PI; capBot.position.y = -3.65; spine.add(capBot);
  const beacon = flare(COLORS.amber, 1.2, 0.9); beacon.position.y = 4.3; spine.add(beacon);
  spin.add(spine);

  // habitat ring with spokes
  const ringR = 4.4;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.22, 12, 96), hull);
  ring.rotation.x = Math.PI / 2;
  spin.add(ring);
  const ringGlow = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.05, 6, 96), new THREE.MeshBasicMaterial({ color: COLORS.violet, toneMapped: false }));
  ringGlow.rotation.x = Math.PI / 2; ringGlow.position.y = 0.2; spin.add(ringGlow);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, ringR - 1.2, 8), hullDark);
    spoke.rotation.z = Math.PI / 2; spoke.rotation.y = -a;
    spoke.position.set(Math.cos(a) * (ringR + 1.2) / 2, 0, Math.sin(a) * (ringR + 1.2) / 2);
    spin.add(spoke);
  }

  // solar wings
  if (panels) {
    const pm = panelMaterial();
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 8), hullDark);
      arm.rotation.z = Math.PI / 2; arm.position.set(side * 2.2, 2.5, 0); spine.add(arm);
      for (const k of [0, 1]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.05, 1.5), pm);
        p.position.set(side * (3.9 + k * 2.8), 2.5, 0); p.rotation.x = 0.35;
        spine.add(p);
      }
    }
  }

  // architecture modules mounted on the ring
  const modules = [];
  const nodes = project.arch ? project.arch.nodes : [];
  const n = nodes.length;
  nodes.forEach((node, i) => {
    const a = (i / n) * Math.PI * 2 + 0.3;
    const col = ROLE_COLOR[node.role] || COLORS.mint;
    const m = new THREE.Group();
    const kind = node.role;
    let body;
    if (kind === 'ai') body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), hull);
    else if (kind === 'data') body = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.1, 6), hull);
    else if (kind === 'obs') body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), hull);
    else body = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.75, 1.0), hull);
    m.add(body);
    const glowCore = new THREE.Mesh(kind === 'ai' ? new THREE.IcosahedronGeometry(0.4, 1) : new THREE.BoxGeometry(1.02, 0.12, 1.02), new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
    if (kind === 'ai') { glowCore.scale.setScalar(1.12); glowCore.material = new THREE.MeshBasicMaterial({ color: col, wireframe: true, toneMapped: false }); }
    else if (kind === 'data') { glowCore.geometry = new THREE.CylinderGeometry(0.51, 0.51, 0.1, 6); }
    else if (kind === 'obs') { glowCore.geometry = new THREE.TorusGeometry(0.56, 0.03, 6, 32); glowCore.rotation.x = Math.PI / 2; }
    m.add(glowCore);
    if (kind === 'obs') { // radar dish on observability module
      const dish = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.25, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0xdfe5f5, metalness: 0.8, roughness: 0.3, side: THREE.DoubleSide }));
      dish.position.y = 0.7; dish.rotation.x = Math.PI; m.add(dish); m.userData.dish = dish;
    }
    const lf = flare(col, 0.9, 0.85); lf.position.y = 0.65; m.add(lf);
    m.position.set(Math.cos(a) * ringR, kind === 'obs' ? 0.15 : 0.55, Math.sin(a) * ringR);
    const label = makeLabel(node.label.replace(/\n/g, ' '), { size: 0.34, accent: '#' + col.getHexString() });
    label.position.set(0, 1.35, 0);
    m.add(label);
    m.userData = { ...m.userData, node, glowCore, label, angle: a, baseScale: 1 };
    spin.add(m);
    modules.push(m);
  });

  // data links between modules (flow tubes along chord arcs)
  const links = [];
  if (project.arch) {
    for (const [from, to] of project.arch.edges) {
      const A = modules.find((m) => m.userData.node.id === from), B = modules.find((m) => m.userData.node.id === to);
      if (!A || !B) continue;
      const mid = A.position.clone().add(B.position).multiplyScalar(0.5); mid.y += 1.4;
      const curve = new THREE.QuadraticBezierCurve3(A.position.clone().setY(1.0), mid, B.position.clone().setY(1.0));
      const mat = flowMaterial(COLORS.mint, { density: 4, speed: 0.6, base: 0.12 });
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.035, 5), mat);
      spin.add(tube);
      links.push({ curve, mat, tube });
    }
  }

  // name plate
  const plate = makeLabel(project.name.toUpperCase(), { size: 0.9, weight: 700, font: 'Unbounded', sub: project.kind.toLowerCase() });
  plate.position.set(0, 5.2, 0);
  root.add(plate);

  // scan shell used by the deploy reveal
  const scan = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), new THREE.MeshBasicMaterial({ color: COLORS.mint, wireframe: true, transparent: true, opacity: 0, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  root.add(scan);

  // proxy for raycasting (cheap sphere)
  const proxy = new THREE.Mesh(new THREE.SphereGeometry(5.2, 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
  proxy.userData.projectId = project.id;
  root.add(proxy);

  // work anchors for drones (module surfaces, in local spin space)
  const anchors = modules.map((m) => m.position.clone().add(new THREE.Vector3(0, 0.9, 0)));
  for (let i = 0; i < 4; i++) { const a = r() * Math.PI * 2; anchors.push(new THREE.Vector3(Math.cos(a) * 1.4, (r() - 0.5) * 4, Math.sin(a) * 1.4)); }

  const station = {
    id: project.id, project, root, spin, modules, links, plate, scan, proxy, anchors,
    reveal: 0, revealTarget: 0, revealed: false, hot: 0,
    spinSpeed: 0.05 + r() * 0.04,
    worldAnchor(i, out = new THREE.Vector3()) { out.copy(anchors[i % anchors.length]); return spin.localToWorld(out); },
    update(t, dt) {
      spin.rotation.y += this.spinSpeed * dt;
      // deploy reveal: wire scan grows outward, modules materialise as it passes
      if (this.revealTarget > this.reveal) this.reveal = Math.min(this.revealTarget, this.reveal + dt * 0.55);
      const rv = this.reveal;
      const radius = rv * 9;
      scan.scale.setScalar(Math.max(0.001, radius));
      scan.material.opacity = rv > 0 && rv < 1 ? Math.sin(rv * Math.PI) * 0.3 : 0;
      scan.rotation.y = t * 0.3;
      for (const m of modules) {
        const d = m.position.length();
        const k = smooth(clamp((radius - d) / 1.6, 0, 1));
        m.scale.setScalar(Math.max(0.0001, k));
        m.userData.glowCore.material.opacity = 1;
        if (m.userData.dish) m.userData.dish.rotation.z = t * 1.5;
        m.rotation.y = -spin.rotation.y; // keep labels/facades oriented
      }
      for (const l of links) { l.mat.uniforms.uTime.value = t; l.mat.uniforms.uBoost.value = smooth(clamp(rv * 1.4 - 0.4, 0, 1)) * (1 + this.hot * 0.8); }
      plate.material.opacity = 0.35 + 0.65 * smooth(clamp(rv * 1.5, 0, 1));
    },
  };
  return station;
}

// Small satellite for minor projects.
function buildSatellite(project, i, envMap) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 1.3), hullMaterial({ seed: 30 + i, repeat: [1, 1] }));
  g.add(body);
  const pm = panelMaterial();
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.04, 0.8), pm); p.position.x = s * 1.5; g.add(p); }
  const dish = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.3, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0xe6eaf5, metalness: 0.7, roughness: 0.3, side: THREE.DoubleSide, envMap }));
  dish.position.set(0, 0, 0.85); dish.rotation.x = -Math.PI / 2; g.add(dish);
  const col = [COLORS.violet, COLORS.mint, COLORS.amber][i % 3];
  const f = flare(col, 1.1, 0.9); f.position.set(0, 0.55, 0); g.add(f);
  const label = makeLabel(project.name, { size: 0.55, accent: '#' + col.getHexString(), sub: project.kind.toLowerCase() });
  label.position.set(0, 1.4, 0); g.add(label);
  return g;
}

export function buildStations(engine, projects, envMap) {
  const { scene } = engine;
  const stations = new Map();
  const cfg = {
    testscope: { scale: 1.15, seed: 4 },
    polyai: { scale: 1.15, seed: 8 },
    issueflow: { scale: 0.85, seed: 12, panels: false },
    resume: { scale: 0.8, seed: 16, panels: false },
  };
  for (const p of projects) {
    if (!cfg[p.id]) continue;
    const st = buildStation(p, SITES[p.id], cfg[p.id]);
    scene.add(st.root);
    stations.set(p.id, st);
  }

  // satellites orbiting a beacon between the build stations
  const satRoot = new THREE.Group(); satRoot.position.set(...SITES.satellites); scene.add(satRoot);
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), new THREE.MeshStandardMaterial({ color: 0xdde3f5, metalness: 0.9, roughness: 0.2, emissive: 0x3a2a88, emissiveIntensity: 0.8 }));
  satRoot.add(beacon);
  satRoot.add(flare(COLORS.violet, 4, 0.4));
  const orbit = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.015, 4, 128), additive(COLORS.violet, 0.45));
  orbit.rotation.x = Math.PI / 2 - 0.25; satRoot.add(orbit);
  const sats = projects.filter((p) => p.tier === 'satellite').map((p, i) => { const s = buildSatellite(p, i, envMap); satRoot.add(s); return s; });

  // backbone: one continuous data pipeline threading every site
  const way = [
    [0, -1.5, -3], [-6, 0, -14], SITES.testscope.map((v, i) => v + [5, -3, 3][i]), [2, 1, -38], SITES.polyai.map((v, i) => v + [-4, 3, 4][i]),
    [8, 0, -62], SITES.issueflow.map((v, i) => v + [5, -2, 2][i]), [0, -3, -82], SITES.resume.map((v, i) => v + [-4, -3, 2][i]),
    [6, 6, -104], [0, 7, -122], [-10, 0, -142], [-17, -10, -160], [-8, -6, -186], [0, -3, -197],
  ].map((p) => new THREE.Vector3(...p));
  const backbone = new THREE.CatmullRomCurve3(way, false, 'centripetal');
  const bbMat = flowMaterial(COLORS.mint, { density: 60, speed: 0.12, base: 0.09 });
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(backbone, 600, 0.06, 6), bbMat));
  const bbMat2 = flowMaterial(COLORS.violet, { density: 26, speed: -0.05, base: 0.05 });
  const offsetPts = way.map((p, i) => p.clone().add(new THREE.Vector3(Math.sin(i * 1.7) * 1.2, 0.9, Math.cos(i * 1.3) * 1.2)));
  const backbone2 = new THREE.CatmullRomCurve3(offsetPts, false, 'centripetal');
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(backbone2, 500, 0.03, 5), bbMat2));

  // relay nodes along the backbone
  const relayGeo = new THREE.OctahedronGeometry(0.22);
  const relays = new THREE.InstancedMesh(relayGeo, new THREE.MeshBasicMaterial({ color: 0x3f9e84, toneMapped: false }), 40);
  const o = new THREE.Object3D();
  for (let i = 0; i < 40; i++) { backbone.getPoint(i / 39, o.position); o.updateMatrix(); relays.setMatrixAt(i, o.matrix); }
  scene.add(relays);

  return {
    stations, backbone, backbone2, satRoot, sats,
    proxies: [...stations.values()].map((s) => s.proxy),
    update(clock) {
      const { time: t, dt } = clock;
      for (const s of stations.values()) s.update(t, dt);
      bbMat.uniforms.uTime.value = t; bbMat2.uniforms.uTime.value = t;
      beacon.rotation.y = t * 0.6;
      sats.forEach((s, i) => {
        const a = t * 0.18 + (i / sats.length) * Math.PI * 2;
        s.position.set(Math.cos(a) * 5.2, Math.sin(a) * 1.3, Math.sin(a) * 5.2 * Math.cos(0.25));
        s.rotation.y = -a + Math.PI / 2;
      });
    },
  };
}
