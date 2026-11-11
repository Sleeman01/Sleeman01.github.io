// Renders small animated architecture diagrams from project data into <figure data-arch>.
const LAYOUT = {
  testscope: { cols: 3, rows: 3, at: { ui: [0, 0], api: [1, 0], sqs: [2, 0], worker: [2, 1], mcp: [1, 1], gh: [1, 2], obs: [0, 1, 2] } },
  polyai: { cols: 3, rows: 2, at: { fe: [0, 0], agent: [1, 0], yolo: [2, 0], img: [1, 1], s3: [2, 1], obs: [0, 1] } },
  issueflow: { cols: 3, rows: 2, at: { client: [0, 0], sec: [1, 0], api: [2, 0], db: [2, 1], jobs: [1, 1] } },
  resume: { cols: 3, rows: 2, at: { ui: [0, 0], api: [1, 0], llm: [2, 0], pdf: [1, 1] } },
};
const LABEL = { obs: { testscope: ['Prometheus', 'Grafana · Loki'], polyai: ['Prometheus', 'Grafana'] } };

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent && parent.appendChild(e); return e; };

export function renderArchDiagrams(projects) {
  document.querySelectorAll('figure[data-arch]').forEach((fig) => {
    const id = fig.dataset.arch;
    const p = projects.find((x) => x.id === id);
    const L = LAYOUT[id];
    if (!p || !p.arch || !L) return;
    const W = 440, colW = W / L.cols, nw = colW - 18, nh = 30, rowH = 50;
    const H = L.rows * rowH - (rowH - nh);
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${p.name} architecture: ` + p.arch.edges.map(([a, b]) => `${a} to ${b}`).join(', ') });
    const box = {};
    for (const n of p.arch.nodes) {
      const [c, r, span = 1] = L.at[n.id] || [0, 0];
      const x = c * colW + 9, y = r * rowH, h = nh + (span - 1) * rowH;
      box[n.id] = { x, y, w: nw, h, cx: x + nw / 2, cy: y + h / 2 };
    }
    const edges = el('g', {}, svg);
    for (const [a, b] of p.arch.edges) {
      const A = box[a], B = box[b]; if (!A || !B) continue;
      let d;
      if (Math.abs(A.cy - B.cy) < 2) { const s = A.cx < B.cx ? 1 : -1; const x1 = A.cx + s * A.w / 2, x2 = B.cx - s * B.w / 2; d = `M${x1},${A.cy} L${x2},${B.cy}`; }
      else if (Math.abs(A.cx - B.cx) < 2) { const s = A.cy < B.cy ? 1 : -1; d = `M${A.cx},${A.cy + s * A.h / 2} L${B.cx},${B.cy - s * B.h / 2}`; }
      else { // elbow: leave vertically, arrive horizontally
        const s = A.cy < B.cy ? 1 : -1, sx = A.cx < B.cx ? 1 : -1;
        const x1 = A.cx + sx * A.w * 0.25, y1 = A.cy + s * A.h / 2, x2 = B.cx - sx * B.w / 2, y2 = B.cy;
        d = `M${x1},${y1} C${x1},${y2} ${x1},${y2} ${x2},${y2}`;
      }
      el('path', { d, class: 'e' }, edges);
      el('path', { d, class: 'e e--flow' }, edges);
    }
    for (const n of p.arch.nodes) {
      const b = box[n.id];
      const g = el('g', { class: `n n--${n.role}` }, svg);
      el('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: 3 }, g);
      const lines = (LABEL[n.id] && LABEL[n.id][id]) || [n.label];
      lines.forEach((ln, k) => {
        const t = el('text', { x: b.cx, y: b.cy + (k - (lines.length - 1) / 2) * 13 + 3.5, 'text-anchor': 'middle' }, g);
        t.textContent = ln;
      });
    }
    fig.prepend(svg);
  });
}
