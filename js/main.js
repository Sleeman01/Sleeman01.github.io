import { profile, projects, skills, timeline } from './data/portfolio.js';
import { renderArchDiagrams } from './ui/arch.js';
import { runBoot } from './ui/boot.js';
import { createTerminal } from './ui/terminal.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// ---------- DOM layer (works with or without WebGL) ----------
renderArchDiagrams(projects);

// reveal-on-view for panel content
const revealTargets = $$('.chapter__body > *, .build-grid > *, .satellites li, .log li, .skill, .stats > div');
revealTargets.forEach((el, i) => { el.classList.add('reveal'); el.style.transitionDelay = `${(i % 6) * 60}ms`; });
const io = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); countUp(e.target); }
}, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
revealTargets.forEach((el) => io.observe(el));

function countUp(el) {
  $$('[data-count]', el).forEach((n) => {
    if (reduced) return;
    const end = +n.dataset.count, t0 = performance.now(), dur = 1100;
    const tick = (now) => { const k = Math.min(1, (now - t0) / dur); n.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
}

// HUD: nav state, rail, clock
const navLinks = $$('.hud__nav a');
const rail = $('#rail-fill');
function setActiveNav(i) { navLinks.forEach((a) => a.classList.toggle('is-active', +a.dataset.nav === i)); }
const clockEl = $('#t-clock');
const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: profile.timezone, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
setInterval(() => { clockEl.textContent = fmt.format(new Date()); }, 1000);
clockEl.textContent = fmt.format(new Date());

function scrollProgress() {
  const max = document.documentElement.scrollHeight - innerHeight;
  return max > 0 ? scrollY / max : 0;
}
addEventListener('scroll', () => { rail.style.height = `${scrollProgress() * 100}%`; }, { passive: true });

// fallback chapter tracking (used when WebGL is unavailable)
const sections = $$('[data-chapter]');
const secIO = new IntersectionObserver((entries) => {
  if (world) return;
  for (const e of entries) if (e.isIntersecting) setActiveNav(+e.target.dataset.chapter);
}, { rootMargin: '-45% 0px -45% 0px' });
sections.forEach((s) => secIO.observe(s));

// ---------- world ----------
let world = null;
// Fly to a chapter's composed camera shot (conductor anchor) instead of the section top.
function flyTo(i) {
  if (world) world.director.conductor.goTo(i);
  else if (sections[i]) sections[i].scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || !world || a.classList.contains('skip')) return;
  const target = document.getElementById(a.getAttribute('href').slice(1));
  const idx = sections.indexOf(target);
  if (idx < 0) return;
  e.preventDefault();
  flyTo(idx);
  history.replaceState(null, '', a.getAttribute('href'));
});
const terminal = createTerminal({
  goto: (i) => flyTo(i),
  typing: (on) => { if (world) world.guide.typing = on; },
  celebrate: () => { if (world) world.celebrate(); },
  agents: () => (world ? world.agentList() : []),
});

function webglAvailable() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

async function boot() {
  const bootDone = runBoot({ skip: reduced });
  if (!webglAvailable()) {
    document.documentElement.classList.add('no-webgl');
    await bootDone; return;
  }
  try {
    await document.fonts.ready; // canvas labels need the web fonts
    const { createWorld } = await import('./world/world.js');
    world = createWorld($('#world'), { projects, skills, timeline, reducedMotion: reduced, onChapter: setActiveNav });
    // skills: DOM ↔ constellation hover sync
    $$('.skill').forEach((el) => {
      el.addEventListener('pointerenter', () => world.setSkillHot(el.dataset.skill, 'dom'));
      el.addEventListener('pointerleave', () => world.setSkillHot(null, 'dom'));
    });
    world.onSkillHot = (id) => $$('.skill').forEach((el) => el.classList.toggle('is-hot', el.dataset.skill === id));
    // telemetry
    const tA = $('#t-agents'), tP = $('#t-packets'), tF = $('#t-fps');
    setInterval(() => { tA.textContent = `${world.crew.stats.working}/${world.crew.count}`; tP.textContent = world.crew.stats.packets.toLocaleString(); tF.textContent = world.engine.fps || '--'; }, 500);
    await Promise.race([world.ready, new Promise((r) => setTimeout(r, 6000))]);
    world.engine.start();
  } catch (err) {
    console.error('[orbit] world failed, falling back to 2D', err);
    document.documentElement.classList.add('no-webgl');
  }
  await bootDone;
  if (world) world.guide.setMode('wave', 2.6);
}
boot();

// expose a tiny debug handle for curious engineers
window.orbit = { get world() { return world; }, terminal };
