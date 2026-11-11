// Director: native scroll → camera rail, world state, guide behaviour, interactions.
import * as THREE from 'three';
import { CHAPTERS, GUIDE_LINES, SITES } from './layout.js';
import { lerp, ease, damp } from './kit.js';
import './conductor.js';

const isMobile = () => innerWidth < 820;

export function createDirector(engine, world, { onChapter } = {}) {
  const { camera, shift, bloom, renderer } = engine;
  const chapters = CHAPTERS;

  // camera rail through every chapter endpoint (index-parameterised Catmull-Rom)
  let posCurve, targets, fovs, shifts;
  function buildRail() {
    const m = isMobile();
    const pick = (c, k) => (m && c.mobile && c.mobile[k]) || c[k];
    posCurve = new THREE.CatmullRomCurve3(chapters.map((c) => new THREE.Vector3(...pick(c, 'pos'))), false, 'centripetal', 0.5);
    targets = chapters.map((c) => new THREE.Vector3(...pick(c, 'target')));
    fovs = chapters.map((c) => pick(c, 'fov') + (m ? 8 : 0));
    shifts = chapters.map((c) => new THREE.Vector2(...pick(c, 'shift')));
  }
  buildRail();
  addEventListener('resize', buildRail);

  // pointer
  const pointer = new THREE.Vector2(), pointerSm = new THREE.Vector2();
  let pointerIn = false;
  const raycaster = new THREE.Raycaster();
  addEventListener('pointermove', (e) => {
    pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    pointerIn = e.pointerType === 'mouse';
  }, { passive: true });
  document.addEventListener('pointerleave', () => { pointerIn = false; });

  const tmpT = new THREE.Vector3(), tmpP = new THREE.Vector3(), lookT = new THREE.Vector3();
  const focusPts = [SITES.core, SITES.core, SITES.testscope, SITES.polyai, SITES.satellites, SITES.skills, SITES.planet, SITES.dish].map((p) => new THREE.Vector3(...p));
  // approximate backbone parameter for each chapter (for drone job selection)
  const focusU = [0.0, 0.02, 0.15, 0.32, 0.5, 0.66, 0.84, 0.98];

  let state = { exact: 0, smooth: 0, index: 0 };
  let active = -1;
  const say = document.getElementById('agent-say');
  let sayTimer = 0;
  const revealOrder = ['testscope', 'polyai', 'issueflow', 'resume'];

  function chapterChanged(i) {
    active = i;
    onChapter && onChapter(i);
    const g = world.guide;
    g.side = chapters[i].side;
    if (i === 0) g.setMode('wave', 2.6);
    else if (i === 2 || i === 3 || i === 5 || i === 6) g.setMode('point', 99);
    else if (i === 7) g.setMode('celebrate', 2.2);
    else g.setMode('idle');
    // speech bubble
    if (say && !isMobile()) {
      say.textContent = GUIDE_LINES[i];
      say.classList.add('is-on');
      clearTimeout(sayTimer);
      sayTimer = setTimeout(() => say.classList.remove('is-on'), 4800);
    }
    // deploy reveal for stations as we approach them
    const reveal = (id) => { const s = world.stations.get(id); if (s && !s.revealed) { s.revealed = true; s.revealTarget = 1; world.crew.rally(s, id === 'testscope' || id === 'polyai' ? 9 : 6); } };
    if (i >= 1) reveal('testscope');
    if (i >= 2) reveal('polyai');
    if (i >= 3) { reveal('issueflow'); reveal('resume'); }
    world.crew.sentinels.setTransmit(i === 7 ? 1 : 0);
    world.dish.target = i === 7 ? 1 : 0.15;
    engine.needsRender = true;
  }

  const conductor = globalThis.createScrollConductor({
    sections: document.querySelectorAll('[data-chapter]'),
    damping: 3.2,
    reducedMotion: engine.reducedMotion,
    onUpdate(s) { state = s; engine.needsRender = true; },
    onChapterChange(i) { chapterChanged(i); },
  });

  // stations: hover lights them up, click flies there
  let hoverStation = null, hoverSkill = null;
  addEventListener('click', (e) => {
    if (e.target.closest('a, button, input, .panel, .terminal, .hud')) return;
    if (hoverStation) {
      const idx = chapters.findIndex((c) => c.id === hoverStation) ;
      const el = document.getElementById(idx >= 0 ? chapters[idx].id : 'build');
      el && el.scrollIntoView({ behavior: engine.reducedMotion ? 'auto' : 'smooth' });
    }
  });

  function update(clock) {
    const dt = clock.dt || 0.016;
    const p = state.smooth;
    const i = Math.min(chapters.length - 1, Math.floor(p));
    const j = Math.min(chapters.length - 1, i + 1);
    const local = ease(Math.min(1, Math.max(0, p - i)));
    const u = (i + local) / (chapters.length - 1);

    posCurve.getPoint(u, tmpP);
    tmpT.lerpVectors(targets[i], targets[j], local);
    // pointer parallax (clamped, blended out on touch)
    pointerSm.x = damp(pointerSm.x, pointerIn ? pointer.x : 0, 2.5, dt);
    pointerSm.y = damp(pointerSm.y, pointerIn ? pointer.y : 0, 2.5, dt);
    const par = engine.reducedMotion ? 0 : 1;
    camera.position.copy(tmpP);
    camera.up.set(0, 1, 0);
    lookT.copy(tmpT);
    camera.lookAt(lookT);
    camera.translateX(pointerSm.x * 0.45 * par);
    camera.translateY(pointerSm.y * 0.3 * par);
    camera.lookAt(lookT);
    camera.rotateZ(Math.sin(clock.time * 0.2) * 0.006 * par);

    camera.fov = lerp(fovs[i], fovs[j], local);
    shift.lerpVectors(shifts[i], shifts[j], local);
    camera.updateProjectionMatrix();

    const ci = chapters[i], cj = chapters[j];
    renderer.toneMappingExposure = lerp(ci.exposure, cj.exposure, local);
    bloom.strength = lerp(ci.bloom, cj.bloom, local) * (isMobile() ? 0.85 : 1);

    // guide & crew focus
    const exactI = Math.round(p);
    world.guide.focus.copy(focusPts[Math.min(exactI, focusPts.length - 1)]);
    if (isMobile()) world.guide.ndc.set(exactI === 7 ? 0.62 : 0.58, exactI === 7 ? -0.82 : 0.66);
    else world.guide.ndc.set(0.72, -0.56);
    world.guide.depth = isMobile() ? 6.5 : 5.4;
    world.crew.focus.pos.copy(focusPts[exactI] || focusPts[0]);
    world.crew.focus.u = focusU[exactI] || 0;

    // raycast hover (mouse only)
    if (pointerIn && !engine.reducedMotion) {
      raycaster.setFromCamera(pointer, camera);
      world.crew.setPointer(raycaster.ray, true);
      const hitS = raycaster.intersectObjects(world.stationProxies, false)[0];
      hoverStation = hitS ? hitS.object.userData.projectId : null;
      const hitK = active === 5 ? raycaster.intersectObjects(world.constellations.proxies, false)[0] : null;
      const sk = hitK ? hitK.object.userData.skill : null;
      if (sk !== hoverSkill) { hoverSkill = sk; world.setSkillHot(sk, 'world'); }
    } else { world.crew.setPointer(null, false); hoverStation = null; }
    for (const s of world.stations.values()) s.hot = damp(s.hot, s.id === hoverStation ? 1 : 0, 6, dt);
    document.body.style.cursor = hoverStation || hoverSkill ? 'pointer' : '';

    // speech bubble follows the guide's head
    if (say && say.classList.contains('is-on')) {
      const hp = world.guide.headWorld(tmpP).project(camera);
      const x = (hp.x * 0.5 + 0.5) * innerWidth, y = (-hp.y * 0.5 + 0.5) * innerHeight;
      say.style.transform = `translate3d(${Math.round(x + 34)}px, ${Math.round(y - 70)}px, 0)`;
    }
  }

  return {
    conductor, update,
    get chapter() { return active; },
    get progress() { return state.exact / (chapters.length - 1); },
    start() { conductor.start(); },
  };
}
