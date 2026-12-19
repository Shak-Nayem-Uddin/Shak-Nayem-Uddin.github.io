// Stage 04, Execution: decisions turn into work that moves. Seen from above: four raised lanes, one per stream
// of work, each carrying modules of light. The numbers built into the scene come from the experience page
// (data.json): the procurement SOP's four steps, the seven- and eleven-storey buildings, the 90-unit
// residential project with 70 units sold, and 32 fundraising campaigns.
import { THREE, ss, clamp } from '../engine/util.js';
import { rnd, jit, setSeed } from '../engine/util.js';
import { mergeGeometries as mergeRaw } from '../vendor/BufferGeometryUtils.js';
// merge shapes of mixed kinds (some indexed, some not) into one geometry
const mergeGeometries = (list) => mergeRaw(list.some(g => !g.index) ? list.map(g => g.index ? g.toNonIndexed() : g) : list);
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';

export const XC = 30;                 // the network's centre
const X0 = 23.2, X1 = 36.4, L = X1 - X0;

const LANES = [
  { name: 'Procurement', text: 'RFQ, comparative statement, purchase order and delivery, written down in one SOP.', z: 2.5, y: .42, n: 6, v: .55 },
  { name: 'Building works', text: 'The operations side of a seven-storey mosque and an eleven-storey academic building. Engineers and contractors lead the technical work.', z: .85, y: .95, n: 5, v: .4 },
  { name: 'Residential project', text: 'Sales managed for the Trust\'s 90-unit residential project: 70 units recorded as sold.', z: -.85, y: 1.48, n: 5, v: .48 },
  { name: 'Fundraising', text: 'Fundraising coordinated across 32 campaigns.', z: -2.5, y: 2.0, n: 6, v: .62 }
];
const GATES = [.2, .42, .64, .86];   // RFQ, comparative statement, purchase order, delivery

export const execution = {
  id: '04', name: 'Execution',
  build(E){
    const S = E.scene, T = E.T, U = E.U;
    setSeed(61);
    E.lanes = LANES;
    const steel = new THREE.MeshStandardMaterial({ color: 0x5a3446, metalness: .6, roughness: .34, envMapIntensity: 1.6 });
    const rose = new THREE.MeshStandardMaterial({ color: 0xd9a08a, metalness: 1, roughness: .24, envMapIntensity: 1.4 });
    const decks = [], edges = [], posts = [];
    LANES.forEach(l => {
      decks.push(new RoundedBoxGeometry(L, .05, .4, 2, .02).translate(X0 + L / 2, l.y, l.z));
      [-1, 1].forEach(sd => edges.push(new THREE.BoxGeometry(L, .012, .012).translate(X0 + L / 2, l.y + .03, l.z + sd * .2)));
      for (let x = X0 + .5; x < X1; x += 1.6){ posts.push(new THREE.CylinderGeometry(.022, .03, l.y, 6).translate(x, l.y / 2, l.z - .17)); posts.push(new THREE.CylinderGeometry(.022, .03, l.y, 6).translate(x, l.y / 2, l.z + .17)); }
    });
    // the procurement lane's four gates: RFQ, comparative statement, purchase order, delivery
    GATES.forEach(g => {
      const x = X0 + L * g, l = LANES[0];
      edges.push(new THREE.BoxGeometry(.022, .5, .022).translate(x, l.y + .27, l.z - .22), new THREE.BoxGeometry(.022, .5, .022).translate(x, l.y + .27, l.z + .22), new THREE.BoxGeometry(.022, .022, .46).translate(x, l.y + .52, l.z));
    });
    // building works: two stacks of floor plates, seven and eleven high, at the end of their lane
    const plates = [];
    [[7, .45], [11, 1.25]].forEach(([n, dz]) => {
      const x = X1 + .9, z = LANES[1].z + dz - .85;
      for (let f = 0; f < n; f++) plates.push(new THREE.BoxGeometry(.7, .025, .5).translate(x, .14 + f * .2, z));
      [[-.32, -.22], [.32, -.22], [-.32, .22], [.32, .22]].forEach(([a, c]) => posts.push(new THREE.CylinderGeometry(.012, .012, .14 + (n - 1) * .2, 5).translate(x + a, (.14 + (n - 1) * .2) / 2, z + c)));
      E.contact(x, z, 1, .8);
    });
    const deckM = new THREE.Mesh(mergeGeometries([...decks, ...posts, ...plates]), steel);
    deckM.castShadow = deckM.receiveShadow = !!T.shadow; S.add(deckM);
    E.laneEdges = new THREE.Mesh(mergeGeometries(edges), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xe7a9c2).multiplyScalar(T.bloom ? 1.15 : .95) })); S.add(E.laneEdges);
    E.contact(XC, 0, L + 1, 6.5);

    // residential project: 90 small units in three blocks, 70 of them lit (sold)
    const unitG = new THREE.BoxGeometry(.11, .1, .11);
    E.units = new THREE.InstancedMesh(unitG, new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: .3, roughness: .4, emissive: 0xffffff, emissiveIntensity: 0 }), 90);
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    for (let i = 0; i < 90; i++){
      const blk = Math.floor(i / 30), j = i % 30, fl = Math.floor(j / 6), u = j % 6;
      m4.makeTranslation(X1 + .35 + blk * .14 * 0 + (u % 3) * .13 + blk * .5, LANES[2].y + .09 + fl * .115, LANES[2].z - .12 + Math.floor(u / 3) * .14);
      E.units.setMatrixAt(i, m4);
      E.units.setColorAt(i, col.set(i < 70 ? 0xf2b7cf : 0x3a2430));
    }
    E.units.castShadow = !!T.shadow; S.add(E.units);
    // the units' light comes from their colour through the bloom, so the sold ones read as lit windows
    E.units.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_INSTANCING_COLOR\ntotalEmissiveRadiance = vColor * step(.5, vColor.r) * .7 * length(emissive) * .577;\n#endif'); };

    // fundraising: 32 markers along the top lane, one for each campaign
    const mk = [];
    for (let i = 0; i < 32; i++) mk.push(new THREE.CylinderGeometry(.008, .008, .26, 4).translate(X0 + .4 + i * (L - .8) / 31, LANES[3].y + .15, LANES[3].z + (i % 2 ? .15 : -.15)));
    S.add(new THREE.Mesh(mergeGeometries(mk), rose));
    const tips = [];
    for (let i = 0; i < 32; i++) tips.push(new THREE.SphereGeometry(.022, 8, 6).translate(X0 + .4 + i * (L - .8) / 31, LANES[3].y + .3, LANES[3].z + (i % 2 ? .15 : -.15)));
    E.campaignTips = new THREE.Mesh(mergeGeometries(tips), new THREE.MeshBasicMaterial({ color: 0xf2bcd6 }));
    S.add(E.campaignTips);

    // the modules: small blocks of light that travel each lane; the procurement ones pause at every gate
    const count = LANES.reduce((a, l) => a + Math.max(2, Math.round(l.n * (T.scale < .5 ? .6 : 1))), 0);
    E.mods = new THREE.InstancedMesh(new RoundedBoxGeometry(.24, .1, .17, 2, .03), new THREE.MeshBasicMaterial({ color: 0xffffff }), count);
    E.modList = []; let n = 0;
    LANES.forEach((l, li) => { const c = Math.max(2, Math.round(l.n * (T.scale < .5 ? .6 : 1))); for (let i = 0; i < c; i++) E.modList.push({ li, off: i / c + jit(.03), i: n++ }); });
    E.mods.frustumCulled = false; S.add(E.mods);
    E.laneHi = -1; E.laneSlow = [1, 1, 1, 1]; E.laneT = [0, 0, 0, 0];
  },

  update(E, k, dt){
    const S = k.S;
    // the lanes draw out from the left as the camera rises over them
    const grow = ss(.6, .68, S);
    const m4 = E.m4e || (E.m4e = new THREE.Matrix4()), col = E.cole || (E.cole = new THREE.Color());
    for (let li = 0; li < 4; li++){ E.laneSlow[li] += ((E.laneHi === li ? .15 : 1) - E.laneSlow[li]) * (1 - Math.exp(-dt * 5)); E.laneT[li] += dt * E.laneSlow[li]; }
    E.modList.forEach(m => {
      const l = LANES[m.li];
      let u = (m.off + E.laneT[m.li] * l.v / L * 1.6) % 1;
      if (m.li === 0){   // pause at each gate: the motion eases to a stop and starts again
        const seg = 5, p = u * seg, f = p - Math.floor(p); u = (Math.floor(p) + ss(.25, .85, f)) / seg;
      }
      const x = X0 + .2 + u * (L - .4);
      const vis = x < X0 + L * grow ? 1 : 0;
      m4.makeScale(vis, vis, vis).setPosition(x, l.y + .085, l.z);
      E.mods.setMatrixAt(m.i, m4);
      E.mods.setColorAt(m.i, col.set(0xf6c7da).multiplyScalar((E.laneHi === m.li ? 2.2 : 1) * (E.T.bloom ? 1.5 : 1)));
    });
    E.mods.instanceMatrix.needsUpdate = true; if (E.mods.instanceColor) E.mods.instanceColor.needsUpdate = true;
    E.units.material.emissiveIntensity = ss(.66, .74, S);
    E.campaignTips.material.color.set(0xf2bcd6).multiplyScalar(.2 + ss(.66, .76, S) * (E.T.bloom ? 1.6 : 1) * (E.laneHi === 3 ? 1.6 : 1));
  },

  active: (k) => k.S > .67 && k.S < .82,
  // the lane under the pointer: the ray's nearest approach to each deck's centre line
  probe(E){
    const r = E.ray.ray, a = E.va || (E.va = new THREE.Vector3()), b = E.vb || (E.vb = new THREE.Vector3());
    let best = -1, bd = .12;
    LANES.forEach((l, i) => { a.set(X0, l.y, l.z); b.set(X1, l.y, l.z);
      const d = r.distanceSqToSegment(a, b); if (d < bd){ bd = d; best = i; } });
    return best;
  },
  respond(E, on, hit){
    E.laneHi = on && hit !== null ? hit : -1;
    if (E.laneHi >= 0){ const l = LANES[E.laneHi]; E.wantTip(l.name, l.text, (E.tipAt4 || (E.tipAt4 = new THREE.Vector3())).set(XC + 3.2, l.y + .3, l.z)); }
    return E.laneHi >= 0;
  },

  text: (k) => ss(.67, .71, k.S) * (1 - ss(.8, .83, k.S)),
  railFrom: .62,
  range: [.56, .875],
  warmAt: [.66, .74]
};
