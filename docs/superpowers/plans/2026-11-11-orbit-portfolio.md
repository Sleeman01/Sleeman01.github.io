# SLEEMAN // ORBIT Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the portfolio with a scroll-driven 3D orbital world populated by animated AI agents, plus a hidden terminal, built from the CV and GitHub repos.

**Architecture:** Semantic HTML holds all content; a fixed WebGL canvas behind it renders one persistent Three.js scene. Scroll progress per chapter (`data-chapter` sections) drives a camera rail and world state. Agents run small state machines updated each frame. Terminal and HUD are DOM modules reading `js/data/portfolio.js`.

**Tech Stack:** Three.js 0.160.0 (jsdelivr ESM + import map, addons for EffectComposer/UnrealBloomPass), native-scroll conductor (no GSAP/Lenis). No build step. Verification with Playwright (Chromium, local libs per memory note).

## Global Constraints
- Static GitHub Pages, no build step; CDN versions pinned exactly as above.
- No phone number anywhere in the site or published CV copy.
- English only. No photo. Projects link to GitHub only.
- Palette: void `#05060b`, mint `#5cf2c4`, violet `#9d7bff`, amber `#ffb547`, text `#e8ecf5`.
- Fonts: Unbounded, Inter Tight, JetBrains Mono (Google Fonts).
- All facts must come from the CV or the repos.
- `prefers-reduced-motion` and WebGL failure must leave a fully readable page.

---

### Task 1: Wipe + skeleton + content
**Files:** delete old site files; create `index.html`, `404.html`, `css/main.css`, `js/data/portfolio.js`, `assets/favicon.svg`, `assets/Sleeman_Eketeh_CV.pdf` (phone removed).
- [ ] Remove old files (`git rm`), keep `docs/`.
- [ ] Write `portfolio.js` exporting `profile`, `projects[]` (id, name, tagline, description, stack[], repo, tier: 'flagship'|'build'|'satellite', architecture nodes/edges), `skills{}`, `timeline[]`, `certs[]`.
- [ ] Write semantic `index.html` with 8 `<section data-chapter>` blocks, HUD, terminal shell, canvas.
- [ ] Strip phone from CV copy (pdf edit); verify with `pdftotext | grep 51-201` → no match.
- [ ] Verify page readable with JS disabled (Playwright screenshot). Commit.

### Task 2: World core (renderer, camera rail, scroll)
**Files:** `js/main.js`, `js/world/engine.js`, `js/world/journey.js`, `js/world/environment.js`.
- Produces: `engine = {scene, camera, renderer, composer, onFrame(fn), quality}`; `journey.progress` (0..1 global) and `journey.chapter` (index + local t).
- [ ] Renderer w/ adaptive quality tier, bloom, starfield, aurora nebula shader, core reactor.
- [ ] Lenis + ScrollTrigger mapping section scroll to Catmull-Rom camera rail with per-chapter look targets.
- [ ] Pause on hidden tab; WebGL failure adds `html.no-webgl`.
- [ ] Screenshot every chapter; zero console errors. Commit.

### Task 3: Stations + constellations + timeline orbit
**Files:** `js/world/stations.js`, `js/world/constellations.js`, `js/world/trajectory.js`, `js/fx/scanReveal.js`.
- Consumes: `engine`, `journey`, `projects`, `skills`, `timeline`.
- Produces: `stations.get(id) -> {group, anchors[], dockPoint}`; `stations.pipelines` (curves for drones).
- [ ] Per-project station geometry from architecture data; scan-reveal on first dock.
- [ ] Skill star clusters with hover highlight (raycast) synced to DOM chips.
- Commit after screenshot check.

### Task 4: Agent crew
**Files:** `js/agents/guide.js`, `js/agents/drones.js`, `js/agents/sentinels.js`, `js/agents/fsm.js`.
- Consumes: `stations.pipelines`, `stations.get(id).anchors`, pointer position.
- [ ] ORBIT-1 procedural robot (visor eye, arms) following camera, look-at focus, wave/point/type poses.
- [ ] Drone pool (adaptive count) with FSM idle→travel→work→return; packet carrying, welding sparks, scan beams; pointer awareness.
- [ ] Sentinels with radar sweeps; Transmit-chapter beam.
- Commit after screenshot check.

### Task 5: UI layer — boot, HUD, terminal, panels
**Files:** `js/ui/boot.js`, `js/ui/hud.js`, `js/ui/terminal.js`, `css/main.css`.
- [ ] Boot sequence (skippable, ≤1.6s, skipped on reduced motion).
- [ ] HUD: chapter index, telemetry, Haifa clock, scroll progress.
- [ ] Terminal: commands per spec; `~` toggle; history; guide "types" while open.
- [ ] Playwright: run each terminal command, assert output. Commit.

### Task 6: Mobile, a11y, perf, final verification
- [ ] Mobile layout at 390px, simplified scene tier.
- [ ] Reduced-motion + no-WebGL fallbacks verified.
- [ ] Full desktop + mobile screenshot pass; fix issues; commit.
