// World coordinates + per-chapter camera ledger. One unit ≈ one metre.
// The world is a chain of places strung along -Z: core → stations → sky → planet → dish.

export const SITES = {
  core: [0, 0, 0],
  testscope: [-17, 3, -28],
  polyai: [19, -2, -50],
  issueflow: [-13, 2, -76],
  resume: [12, 4.5, -82],
  satellites: [0, -4.5, -86],
  skills: [0, 11, -118],
  planet: [0, -16, -162],
  dish: [0, -5, -200],
};

// shift: NDC lens shift (+x moves the subject right). mobile overrides apply < 820px.
export const CHAPTERS = [
  { id: 'core', pos: [0, 0.9, 11.5], target: [0, 0, 0], fov: 44, shift: [0.42, 0.02], mobile: { pos: [0, 2.2, 21], shift: [0, 0.5] }, exposure: 1.05, bloom: 0.7, side: 1 },
  { id: 'signal', pos: [-7.2, 2.6, 5.2], target: [0, 0.2, 0], fov: 42, shift: [-0.42, 0], mobile: { pos: [-9, 3.4, 8], shift: [0, 0.48] }, exposure: 1.0, bloom: 0.63, side: -1 },
  { id: 'testscope', pos: [-2.5, 8.5, -11], target: [-17, 3.5, -28], fov: 42, shift: [0.38, 0], mobile: { pos: [1, 11, -6], shift: [0, 0.45] }, exposure: 1.05, bloom: 0.66, side: 1 },
  { id: 'polyai', pos: [4.5, 4.5, -33], target: [19, -1.5, -50], fov: 42, shift: [-0.38, 0], mobile: { pos: [1, 7, -29], shift: [0, 0.45] }, exposure: 1.05, bloom: 0.66, side: -1 },
  { id: 'build', pos: [-1, 13, -56], target: [-0.5, 1, -82], fov: 48, shift: [0, -0.05], mobile: { pos: [-1, 16, -50], shift: [0, 0.4] }, exposure: 0.95, bloom: 0.59, side: 1 },
  { id: 'skills', pos: [15, 13, -97], target: [0, 11, -118], fov: 46, shift: [0.34, 0], mobile: { pos: [18, 14, -92], shift: [0, 0.45] }, exposure: 1.0, bloom: 0.77, side: 1 },
  { id: 'trajectory', pos: [-42, 4, -128], target: [0, -12, -162], fov: 44, shift: [-0.34, 0], mobile: { pos: [-48, 6, -122], shift: [0, 0.45] }, exposure: 1.0, bloom: 0.7, side: -1 },
  { id: 'transmit', pos: [0, 3, -172], target: [0, 6, -204], fov: 50, shift: [0, -0.12], mobile: { pos: [0, 4, -168], shift: [0, 0.1] }, exposure: 1.05, bloom: 0.8, side: 1 },
];

// Lines spoken by ORBIT-1 when a chapter becomes active.
export const GUIDE_LINES = [
  'Welcome aboard. I\'m ORBIT-1 — I keep this cluster running.',
  'Operator profile loaded. Sleeman built most of what you\'ll see.',
  'Docking at TestScope. My crew is deploying it for you.',
  'PolyAI: four services, one agent. Watch the YOLO module.',
  'Build sector. Backend services, all hand-written.',
  'Hover a constellation. Every star is a tool Sleeman has shipped with.',
  'Flight log. The orbit goes back to 2020.',
  'Uplink dish is hot. One click and I\'ll beam your message.',
];
