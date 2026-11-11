# SLEEMAN // ORBIT — Portfolio Design Spec

Date: 2026-11-11 · Status: approved

## Goal
Replace the existing portfolio entirely with a futuristic, scroll-driven 3D world that tells
Sleeman Eketeh's story. Primary message: **DevOps & Cloud Engineer + AI-Ops**. Secondary
message: **full-stack / backend builder**. Visitors are recruiters (5-second clarity) and
technical interviewers (depth, hidden terminal).

## Content source
- `~/Sleeman_Eketeh_CV.pdf` (all facts, no invention).
- GitHub `Sleeman01` repos (non-forks): testscope-ai, PolyAiFursa, issueflow-tdp2026,
  resume-ai-analyzer, MyTalkApp, flashcardQuizzy, fullstack-todo.
- Links: LinkedIn `https://www.linkedin.com/in/sleeman-eketeh/`, email
  `eketehsleeman1@gmail.com`, Credly badges for AWS re/Start and IBM Python for DS & AI.
- Phone number is NOT shown. CV download is a copy of the PDF with the phone removed.
- No photo. English only. No live demos — GitHub links + self-drawn architecture diagrams.

## Visual language
- Deep-space near-black background with faint aurora haze.
- Semantic accents: mint = healthy systems, violet = AI, amber = alerts/highlights.
- Type: Unbounded (display), Inter Tight (body), JetBrains Mono (HUD/telemetry).
- Holographic glass panels with corner brackets, instrument-readout feel.

## Chapters (one persistent scene, scroll moves the camera)
0. **Uplink** — ~1.5 s skippable boot sequence.
1. **Core** — control-plane core in orbit; name, title, live HUD (status, Haifa, open to roles).
2. **Signal** — summary + stats (GPA 87, 320 h bootcamp, 6+ yrs teaching, 3 languages).
3. **Flagship stations** — TestScope AI, PolyAI Vision Agent. Station geometry mirrors
   architecture; panel with description, architecture diagram, stack, GitHub link.
4. **Build sector** — IssueFlow, AI Resume Analyzer stations; MyTalk, Flashcard Quizzy,
   fullstack-todo as satellites.
5. **Skill constellations** — Cloud, DevOps & IaC, Observability, AI & LLMOps, Code, Data.
6. **Trajectory** — timeline: Infinity (2020–now), Haifa B.Sc. (2023–26), Fursa bootcamp
   (2026), certifications, teaching & mentoring.
7. **Transmit** — email, LinkedIn, GitHub, Download CV.

## AI agent crew (procedural, animated)
- **ORBIT-1 guide** — floating robot with visor eye and arms; accompanies the camera,
  looks at focus targets, waves, points, types when terminal opens.
- **Worker drones** (20–40, adaptive) — carry packets along pipelines, weld modules
  (sparks), scan stations; "deploy" a project via wireframe scan reveal on arrival.
- **Sentinels** — observability bots with radar sweeps; beam the message in Transmit.
- Each agent runs a state machine (idle → travel → work → return); drones near the
  pointer turn toward it.

## Hidden terminal
Toggle with `~` or an on-screen button. Commands: help, whoami, kubectl get projects,
kubectl describe <project>, open <project>, skills, cv, contact, clear, history,
plus easter eggs (e.g. `sudo hire sleeman`). Reads from the shared data module.

## Architecture
Static GitHub Pages site, no build step. Three.js 0.160.0 (pinned, CDN via import map).
Native scroll drives a damped scroll conductor; GSAP/Lenis were dropped as unnecessary.
- `index.html` — all content as semantic HTML (SEO, a11y, no-JS readable).
- `css/` — tokens + layout + components.
- `js/data/portfolio.js` — single content source (page enhancements + terminal).
- `js/world/` — renderer, scene, camera journey, stations, constellations, fx.
- `js/agents/` — guide, drones, sentinels.
- `js/ui/` — terminal, HUD, boot sequence.
- `assets/` — CV (no phone), favicon, OG image.

## Performance & accessibility
- Adaptive quality tier (pixel ratio, drone count, post-fx) from GPU/device heuristics.
- Pause rendering when tab hidden. Mobile: simplified scene, same story.
- `prefers-reduced-motion`: static calm scene, no smooth scroll.
- WebGL failure: styled 2D fallback; content always present in DOM.

## Verification
Playwright screenshots of every chapter on desktop + mobile, zero console errors,
terminal commands exercised.
