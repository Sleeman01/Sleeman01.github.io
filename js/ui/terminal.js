// The hidden terminal. Commands read from the shared portfolio data and can
// drive the world (fly to chapters, query live agents, celebrate).
import { profile, projects, skills, timeline, certs } from '../data/portfolio.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pad = (s, n) => (String(s) + ' '.repeat(n)).slice(0, n);
const CHAPTERS = ['core', 'signal', 'testscope', 'polyai', 'build', 'skills', 'trajectory', 'transmit'];
const ALIASES = { issueflow: 'build', resume: 'build', mytalk: 'build', quizzy: 'build', todo: 'build', contact: 'transmit', about: 'signal', home: 'core', path: 'trajectory', timeline: 'trajectory' };

export function createTerminal(hooks = {}) {
  const root = document.getElementById('terminal');
  const out = document.getElementById('term-out');
  const form = document.getElementById('term-form');
  const input = document.getElementById('term-input');
  const toggleBtn = document.getElementById('term-toggle');
  const history = [];
  let hIdx = 0, opened = false;

  const print = (html = '', cls = '') => { const d = document.createElement('div'); if (cls) d.className = cls; d.innerHTML = html; out.appendChild(d); out.scrollTop = out.scrollHeight; };
  const findProject = (q) => projects.find((p) => p.id === q || p.name.toLowerCase().replace(/\s+/g, '') === q || p.repo.toLowerCase().endsWith('/' + q));

  const COMMANDS = {
    help() {
      print([
        '<span class="ok">available commands</span>',
        '  whoami                 who runs this cluster',
        '  kubectl get projects   list deployed projects',
        '  kubectl describe &lt;id&gt;  project details',
        '  kubectl get pods       live agents in the scene',
        '  skills [group]         toolchain',
        '  experience · education · certs',
        '  open &lt;id|github|linkedin|cv&gt;',
        '  goto &lt;chapter&gt;          fly the camera (core, testscope, skills, …)',
        '  contact · cv · clear · history · exit',
        '<span class="dim">  …and a few things that are not documented.</span>',
      ].join('\n'));
    },
    whoami() {
      print(`<span class="ok">${esc(profile.name)}</span> — ${esc(profile.title)} · ${esc(profile.focus)}\n${esc(profile.location)}\n\n${esc(profile.summary)}\n\n<span class="dim">languages:</span> ${esc(profile.languages.join(' · '))}`);
    },
    kubectl(args) {
      const [verb, what, name] = args;
      if (verb === 'get' && (what === 'projects' || what === 'deployments' || what === 'deploy')) {
        print(`<span class="dim">${pad('NAME', 22)}${pad('TIER', 11)}${pad('STATUS', 10)}STACK</span>`);
        for (const p of projects) print(`${pad(p.id, 22)}${pad(p.tier, 11)}<span class="ok">${pad('Running', 10)}</span>${esc(p.stack.slice(0, 4).join(', '))}`);
        print('<span class="dim">\ntry: kubectl describe testscope</span>');
      } else if (verb === 'get' && (what === 'pods' || what === 'agents')) {
        const list = hooks.agents ? hooks.agents() : [];
        print(`<span class="dim">${pad('NAME', 16)}${pad('ROLE', 10)}${pad('STATE', 9)}JOB</span>`);
        for (const a of list.slice(0, 14)) print(`${pad(a.name, 16)}${pad(a.role, 10)}<span class="${a.state === 'work' ? 'ok' : 'warn'}">${pad(a.state, 9)}</span>${esc(a.job)}`);
        if (list.length > 14) print(`<span class="dim">… ${list.length - 14} more</span>`);
      } else if (verb === 'describe') {
        const p = findProject((name || what || '').toLowerCase());
        if (!p) return print(`<span class="warn">Error from server (NotFound): "${esc(name || what || '')}" not found</span>\n<span class="dim">ids: ${projects.map((x) => x.id).join(', ')}</span>`);
        print(`<span class="ok">Name:</span>        ${esc(p.name)}\n<span class="ok">Kind:</span>        ${esc(p.kind)}\n<span class="ok">Tier:</span>        ${esc(p.tier)}\n<span class="ok">Repo:</span>        <a href="${p.repo}" target="_blank" rel="noopener">${esc(p.repo.replace('https://', ''))}</a>\n<span class="ok">Stack:</span>       ${esc(p.stack.join(', '))}\n<span class="ok">Description:</span>\n  ${esc(p.description)}`);
        if (p.arch) print(`<span class="ok">Topology:</span>\n${p.arch.edges.map(([a, b]) => `  ${a} ──▶ ${b}`).join('\n')}`);
      } else if (verb === 'logs') {
        print(['<span class="dim">2026-11-11T09:00:00Z</span> orbit-1  boot sequence complete', '<span class="dim">2026-11-11T09:00:01Z</span> orbit-1  crew online, assigning jobs', '<span class="dim">2026-11-11T09:00:02Z</span> orbit-1  visitor detected — switching to tour mode', '<span class="dim">2026-11-11T09:00:03Z</span> orbit-1  <span class="ok">recommendation: hire the operator</span>'].join('\n'));
      } else print('<span class="dim">usage: kubectl get projects | get pods | describe &lt;id&gt; | logs orbit-1</span>');
    },
    ls() { COMMANDS.kubectl(['get', 'projects']); },
    projects() { COMMANDS.kubectl(['get', 'projects']); },
    skills([group]) {
      const list = group ? skills.filter((s) => s.id === group || s.label.toLowerCase().includes(group)) : skills;
      if (!list.length) return print(`<span class="warn">no skill group "${esc(group)}"</span> — try: ${skills.map((s) => s.id).join(', ')}`);
      for (const s of list) print(`<span class="${s.color === 'violet' ? 'ai' : s.color === 'amber' ? 'warn' : 'ok'}">${pad(s.label, 18)}</span>${esc(s.items.join(' · '))}`);
      hooks.goto && hooks.goto(5);
    },
    experience() { for (const t of timeline) print(`<span class="ok">${pad(t.when, 13)}</span>${esc(t.what)} <span class="dim">@ ${esc(t.where)}</span>`); },
    education() { const t = timeline.find((x) => x.where.includes('Haifa') && x.what.includes('B.Sc')); const b = timeline.find((x) => x.what.includes('Bootcamp')); print(`<span class="ok">${esc(t.what)}</span> — ${esc(t.where)} (${esc(t.when)})\n  ${esc(t.note)}\n<span class="ok">${esc(b.what)}</span> — ${esc(b.where)} (${esc(b.when)})`); },
    certs() { for (const c of certs) print(`<span class="warn">✦</span> ${esc(c.name)} — ${esc(c.issuer)}  <a href="${c.url}" target="_blank" rel="noopener">verify ↗</a>`); },
    contact() {
      print(`<span class="ok">email</span>     <a href="mailto:${profile.email}">${profile.email}</a>\n<span class="ok">linkedin</span>  <a href="${profile.linkedin}" target="_blank" rel="noopener">${profile.linkedin.replace('https://www.', '')}</a>\n<span class="ok">github</span>    <a href="${profile.github}" target="_blank" rel="noopener">${profile.github.replace('https://', '')}</a>`);
      hooks.goto && hooks.goto(7);
    },
    email() { COMMANDS.contact(); },
    cv() { print(`downloading <a href="${profile.cv}" download>Sleeman_Eketeh_CV.pdf</a> …`); const a = document.createElement('a'); a.href = profile.cv; a.download = ''; document.body.appendChild(a); a.click(); a.remove(); },
    open([what = '']) {
      what = what.toLowerCase();
      const map = { github: profile.github, linkedin: profile.linkedin, cv: profile.cv, email: 'mailto:' + profile.email };
      const p = findProject(what);
      const url = map[what] || (p && p.repo);
      if (!url) return print(`<span class="warn">open: unknown target "${esc(what)}"</span>`);
      print(`opening <a href="${url}" target="_blank" rel="noopener">${esc(url.replace(/^https?:\/\//, ''))}</a>`);
      window.open(url, '_blank', 'noopener');
    },
    goto([where = '']) {
      const key = ALIASES[where] || where;
      const i = CHAPTERS.indexOf(key);
      if (i < 0) return print(`<span class="dim">chapters: ${CHAPTERS.join(', ')}</span>`);
      print(`<span class="ok">✈</span> flying to ${key} …`);
      hooks.goto && hooks.goto(i);
    },
    cd(args) { COMMANDS.goto(args); },
    history() { history.forEach((h, i) => print(`<span class="dim">${pad(i + 1, 4)}</span>${esc(h)}`)); },
    clear() { out.innerHTML = ''; },
    date() { print(new Date().toString()); },
    uptime() { const y = new Date().getFullYear() - 2020; print(`up ${y} years teaching, ${new Date().getFullYear() - 2023} years engineering · load average: curious, focused, shipping`); },
    ping() { print('PONG — orbit-1 latency 0.42 ms'); },
    neofetch() {
      print(`<span class="ok">   ◉───────◉    </span>  <span class="ok">sleeman</span>@<span class="ai">orbit</span>
<span class="ok">  ╱  ◎   ◎  ╲   </span>  ─────────────
<span class="ok"> │    ‿‿     │  </span>  <span class="ok">Role</span>: ${esc(profile.title)}
<span class="ok">  ╲─────────╱   </span>  <span class="ok">Focus</span>: ${esc(profile.focus)}
<span class="ok">    ╱│   │╲     </span>  <span class="ok">Shell</span>: bash · python · java
<span class="ok">     ▔   ▔      </span>  <span class="ok">Infra</span>: AWS · Kubernetes · Terraform
                   <span class="ok">Obs</span>: Prometheus · Grafana · Loki
                   <span class="ok">AI</span>: LangGraph · MCP · RAG`);
    },
    sudo(args) {
      const s = args.join(' ').toLowerCase();
      if (s.includes('hire')) {
        print('<span class="ok">[sudo] permission granted.</span>\nscheduling interview … <span class="ok">done</span>\nnotifying crew … <span class="ok">🎉 they are very excited</span>');
        hooks.celebrate && hooks.celebrate();
        setTimeout(() => COMMANDS.contact(), 600);
      } else print('<span class="warn">sleeman is not in the sudoers file. This incident will be reported.</span>\n<span class="dim">(hint: sudo hire sleeman)</span>');
    },
    rm(args) { print(args.join(' ').includes('-rf') ? '<span class="warn">nice try. GitOps would just put it all back.</span>' : 'rm: missing operand'); },
    exit() { close(); },
    hire() { COMMANDS.sudo(['hire']); },
    hello() { print('hi there 👋 — type <span class="ok">help</span>.'); },
    vim() { print('<span class="dim">you are now trapped. just kidding — type</span> :q'); },
    ':q'() { print('see? easy.'); },
  };
  COMMANDS.hi = COMMANDS.hello;
  COMMANDS.k = COMMANDS.kubectl;

  function run(raw) {
    const line = raw.trim();
    print(esc(line), 'cmd');
    if (!line) return;
    history.push(line); hIdx = history.length;
    const [cmd, ...args] = line.split(/\s+/);
    const fn = COMMANDS[cmd.toLowerCase()];
    if (fn) fn(args.map((a) => a.toLowerCase()));
    else print(`<span class="warn">zsh: command not found: ${esc(cmd)}</span> <span class="dim">— try help</span>`);
  }

  function open() {
    if (!opened) {
      opened = true;
      print('<span class="ok">connected</span> to orbit-1 control plane. type <span class="ok">help</span> to begin.\n<span class="dim">tip: ↑/↓ history · tab completes</span>');
    }
    root.hidden = false;
    toggleBtn && toggleBtn.setAttribute('aria-expanded', 'true');
    hooks.typing && hooks.typing(true);
    setTimeout(() => input.focus({ preventScroll: true }), 30);
  }
  function close() {
    root.hidden = true;
    toggleBtn && toggleBtn.setAttribute('aria-expanded', 'false');
    hooks.typing && hooks.typing(false);
    toggleBtn && toggleBtn.focus({ preventScroll: true });
  }
  const toggle = () => (root.hidden ? open() : close());

  form.addEventListener('submit', (e) => { e.preventDefault(); run(input.value); input.value = ''; });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); hIdx = Math.max(0, hIdx - 1); input.value = history[hIdx] || ''; }
    else if (e.key === 'ArrowDown') { e.preventDefault(); hIdx = Math.min(history.length, hIdx + 1); input.value = history[hIdx] || ''; }
    else if (e.key === 'Tab') {
      e.preventDefault();
      const parts = input.value.split(' ');
      const last = parts[parts.length - 1].toLowerCase();
      const pool = parts.length === 1 ? Object.keys(COMMANDS) : [...projects.map((p) => p.id), ...CHAPTERS, 'projects', 'pods', 'github', 'linkedin', 'cv', 'get', 'describe', ...skills.map((s) => s.id)];
      const m = pool.filter((c) => c.startsWith(last));
      if (m.length === 1) { parts[parts.length - 1] = m[0]; input.value = parts.join(' ') + ' '; }
      else if (m.length > 1) print(`<span class="dim">${m.join('  ')}</span>`);
    } else if (e.key === 'Escape') close();
  });
  root.querySelector('.terminal__close').addEventListener('click', close);
  toggleBtn && toggleBtn.addEventListener('click', toggle);
  document.querySelectorAll('[data-open-terminal]').forEach((b) => b.addEventListener('click', open));
  addEventListener('keydown', (e) => {
    if ((e.key === '`' || e.key === '~') && document.activeElement !== input) { e.preventDefault(); toggle(); }
    else if (e.key === 'Escape' && !root.hidden) close();
  });

  return { open, close, run, print };
}
