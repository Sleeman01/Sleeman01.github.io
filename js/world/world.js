// Assembles the persistent world: engine → environment → stations → landmarks → agents → director.
import * as THREE from 'three';
import { createEngine } from './engine.js';
import { buildEnvironment } from './environment.js';
import { buildStations } from './stations.js';
import { buildConstellations, buildPlanet, buildDish } from './landmarks.js';
import { createGuide } from '../agents/guide.js';
import { createCrew } from '../agents/crew.js';
import { createDirector } from './director.js';
import { SITES } from './layout.js';

export function createWorld(canvas, { projects, skills, timeline, reducedMotion, onChapter }) {
  const engine = createEngine(canvas, { reducedMotion });
  const env = buildEnvironment(engine);
  const st = buildStations(engine, projects, env.envMap);
  const constellations = buildConstellations(engine, skills);
  const planet = buildPlanet(engine, timeline);
  const dish = buildDish(engine, env.envMap);

  const world = {
    engine, env, constellations, planet, dish,
    stations: st.stations, backbone: st.backbone,
    stationProxies: st.proxies,
    onSkillHot: null,
  };
  world.guide = createGuide(engine);
  world.crew = createCrew(engine, world);

  let hotSource = null;
  world.setSkillHot = (id, source) => {
    if (id === null && source !== hotSource) return;
    hotSource = id ? source : null;
    constellations.setHot(id);
    world.onSkillHot && world.onSkillHot(id);
  };
  world.celebrate = () => {
    world.guide.setMode('celebrate', 2.5);
    world.crew.celebrate(world.guide.root.position.clone().add(new THREE.Vector3(0, 0, -4)));
    dish.burst = 1.2;
  };
  world.agentList = () => [
    { name: 'orbit-1', role: 'guide', state: 'work', job: world.guide.typing ? 'typing in your terminal' : 'giving the tour' },
    ...world.crew.sentinels.list.map((s, i) => ({ name: `sentinel-${i}`, role: 'observe', state: 'work', job: 'radar sweep · prometheus scrape' })),
    ...world.crew.drones.map((d) => ({ name: `drone-${String(d.i).padStart(2, '0')}`, role: 'worker', state: d.state === 'work' ? 'work' : 'travel', job: d.job === 'haul' ? 'hauling packet on backbone' : d.job === 'weld' ? `welding ${d.station?.id || ''}` : `scanning ${d.station?.id || ''}` })),
  ];

  const director = createDirector(engine, world, { onChapter });
  world.director = director;

  // distance culling: far landmarks are deep in fog anyway, skip their draw calls
  const cullables = [...st.stations.values()].map((s) => s.root).concat([st.satRoot, constellations.root, planet.root, dish.root, env.core.root]);
  const CULL = 150 * 150;
  engine.onFrame((clock) => {
    director.update(clock);
    for (const o of cullables) o.visible = o.position.distanceToSquared(engine.camera.position) < CULL;
    env.update(clock, engine.camera);
    st.update(clock);
    constellations.update(clock);
    planet.update(clock);
    dish.update(clock);
    world.crew.update(clock);
    world.guide.update(clock);
  });

  // reduced motion: snap stations fully deployed, render on demand
  if (reducedMotion) for (const s of st.stations.values()) { s.revealed = true; s.reveal = s.revealTarget = 1; }

  director.start();
  // compile every shader up-front (behind the boot screen) so the first flight never stutters
  director.update({ time: 0, dt: 0.016 });
  // (compile against the composer's render target: that's the program variant actually used)
  engine.renderer.setRenderTarget(engine.composer.readBuffer);
  world.ready = engine.renderer.compileAsync(engine.scene, engine.camera)
    .catch(() => {})
    .then(() => { engine.renderer.setRenderTarget(null); engine.start(); });
  return world;
}

export { SITES };
