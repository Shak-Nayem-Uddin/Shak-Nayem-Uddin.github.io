// Operations story: a real-time Three.js stage that runs the whole scroll story in one continuous world.
// This file only assembles it. The shared engine (renderer, camera path, scroll, pointer, post-processing,
// quality tiers, warm-up) lives in engine/, and each part of the story lives in stages/:
//   world.js      floor, sky, light shaft and dust, shared by every stage
//   archive.js    stage 01, Information: the paper city
//   flow.js       the transformation from 01 to 02: burning sheets, particles, six conduits
//   core.js       stage 02, Intelligence: the glass data core and its six system rings
//   people.js     stage 03, People: a plaza of columns, hubs and bridges of light (no human figures)
//   execution.js  stage 04, Execution: four lanes of work with moving modules
//   impact.js     stage 05, Impact: terraces, an open pavilion, a pool and a rising light
//
// Drop-in shape: the same mount pattern as js/system3d.js — window.STORY3D.mount(sectionElement).
// The section's data-src points at the site's data.json, which holds the Trust's programme totals.
// Lab switches: ?tier=A|B|C|D forces a device tier, ?debug shows frame time and draw calls,
// ?at=0.5 holds the story at one point, ?nowarm skips the warm-up. A plain hash works too (#tier-a-debug).
import { Engine } from './engine/engine.js';
import { materialStep, MATERIAL_STEPS } from './engine/textures.js';
import { world } from './stages/world.js';
import { archive } from './stages/archive.js';
import { flow } from './stages/flow.js';
import { core } from './stages/core.js?v=2';
import { people } from './stages/people.js';
import { execution } from './stages/execution.js';
import { impact } from './stages/impact.js?v=2';

const fmt = (n) => Number(n).toLocaleString('en-US');
const month = (ym) => { const [y, m] = String(ym || '').split('-'); const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m - 1]; return M ? M + ' ' + y : ''; };

// the Trust's programme totals: read once, written into the stage 05 text, and handed to its scene
function loadTotals(E, root){
  const src = root.dataset.src || '../data.json';
  return fetch(src, { cache: 'no-cache' }).then(r => r.json()).then(d => {
    const P = d && d.programmes; if (!P || !P.count) return;
    E.prog = P;
    root.querySelectorAll('[data-prog]').forEach(el => { const k = el.dataset.prog; el.textContent = k === 'through' ? month(P.through) : fmt(P[k]); });
  }).catch(() => {});
}

// build order matters: the archive's random layout and the scene's draw order depend on it
const plan = [
  [null, E => loadTotals(E, E.root)],
  [world, E => world.buildFloor(E)],
  [world, E => world.buildSky(E)],
  [archive, E => archive.build(E)],
  [core, E => core.build(E)],
  [null, E => E.flushContacts()],
  [flow, E => flow.buildConduits(E)],
  [flow, E => flow.buildParticles(E)],
  [world, E => world.buildDust(E)],
  [world, E => world.buildShaft(E)],
  [core, E => core.buildCaustics(E)],
  // the surface detail for stages 03-05 (stone, brushed bronze, concrete, water), one canvas per idle slice
  ...Array.from({ length: MATERIAL_STEPS }, () => [null, E => materialStep(E.T.scale < .5)]),
  [people, E => people.build(E)],
  [execution, E => execution.build(E)],
  [impact, E => impact.build(E)],
  [null, E => E.flushContacts2()]
];

let current = null;
window.STORY3D = { mount(root){
  if (root.__story) return root.__story;
  // one story at a time: if the site replaced the section, the old one is stopped and freed first
  if (current && current.root !== root){ current.destroy(); current = null; }
  current = root.__story = new Engine(root, { plan, stages: [archive, core, people, execution, impact], parts: [world, flow, core, archive, people, execution, impact] });
  return current;
} };
if (window._story){ const r = window._story; window._story = null; window.STORY3D.mount(r); }
