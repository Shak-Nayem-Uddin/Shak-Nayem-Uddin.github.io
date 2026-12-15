// Operations story: a real-time Three.js stage that runs the whole scroll story in one continuous world.
// This file only assembles it. The shared engine (renderer, camera path, scroll, pointer, post-processing,
// quality tiers, warm-up) lives in engine/, and each part of the story lives in stages/:
//   world.js    floor, sky, light shaft and dust, shared by every stage
//   archive.js  stage 01, Information: the paper city
//   flow.js     the transformation from 01 to 02: burning sheets, particles, six conduits
//   core.js     stage 02, Intelligence: the glass data core and its six system rings
// Stages 03 to 05 will be added as further modules in the same shape.
//
// Drop-in shape: the same mount pattern as js/system3d.js — window.STORY3D.mount(sectionElement).
// Lab switches: ?tier=A|B|C|D forces a device tier, ?debug shows frame time and draw calls,
// ?at=0.5 holds the story at one point, ?nowarm skips the warm-up. A plain hash works too (#tier-a-debug).
import { Engine } from './engine/engine.js';
import { world } from './stages/world.js';
import { archive } from './stages/archive.js';
import { flow } from './stages/flow.js';
import { core } from './stages/core.js';

// build order matters: the archive's random layout and the scene's draw order depend on it
const plan = [
  E => world.buildFloor(E),
  E => world.buildSky(E),
  E => archive.build(E),
  E => core.build(E),
  E => E.flushContacts(),
  E => flow.buildConduits(E),
  E => flow.buildParticles(E),
  E => world.buildDust(E),
  E => world.buildShaft(E),
  E => core.buildCaustics(E)
];

window.STORY3D = { mount(root){
  if (!root.__story) root.__story = new Engine(root, { plan, stages: [archive, core], parts: [world, flow, core, archive] });
  return root.__story;
} };
if (window._story){ const r = window._story; window._story = null; window.STORY3D.mount(r); }
