// Stage 04, Execution: decisions turn into work that moves, step by step. Four raised decks, one per stream of
// work, fed by four streams of light from the plaza (03). Packages travel each deck in its own rhythm; on the
// procurement deck each one stops at the four checkpoints of the SOP (RFQ, comparative statement, purchase
// order, delivery) and the gate lifts to let it through. Each deck ends in its result: delivered goods, the
// structural floors of the seven- and eleven-storey buildings, the residential blocks (90 units, 70 lit as
// sold), and the 32 campaign markers. Every arrival sends a pulse on along that deck's channel to the terraces
// (05). The numbers come from the experience page (data.json); nothing here is invented.
import { THREE, ss, clamp } from '../engine/util.js';
import { setSeed } from '../engine/util.js';
import { makeThread, smoother } from '../engine/thread.js';
import { PC } from './people.js';
import { materialTextures, rep } from '../engine/textures.js';
import { mergeGeometries as mergeRaw } from '../vendor/BufferGeometryUtils.js';
const mergeGeometries = (list) => mergeRaw(list.some(g => !g.index) ? list.map(g => g.index ? g.toNonIndexed() : g) : list);
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';

export const XC = 30;                 // the decks' centre
const X0 = 23.2, X1 = 36.4, L = X1 - X0;
const LANES = [
  { name: 'Procurement', text: 'RFQ, comparative statement, purchase order and delivery, written down in one SOP. Each package stops at the four checkpoints.', z: 2.5, y: .42, end: X1 - 1.25, cyc: 6.2, n: 2 },
  { name: 'Building works', text: 'The operations side of a seven-storey mosque and an eleven-storey academic building. Engineers and contractors lead the technical work.', z: .85, y: .95, end: X1 - 3.1, cyc: 7.0, n: 3 },
  { name: 'Residential project', text: 'Sales managed for the Trust\'s 90-unit residential project: 70 units recorded as sold.', z: -.85, y: 1.48, end: X1 - 2.45, cyc: 6.4, n: 2 },
  { name: 'Fundraising', text: 'Fundraising coordinated across 32 campaigns, one marker for each.', z: -2.5, y: 2.0, end: X1 - .45, cyc: 5.6, n: 3 }
];
const GATES = [.2, .42, .64, .86];   // RFQ, comparative statement, purchase order, delivery (share of the deck)
const gateX = (g) => X0 + L * g;

// the procurement journey: stops at each gate, then the dock. Returns [x, gate index it waits at or -1]
function procurement(f){
  const xs = [X0 + .35, ...GATES.map(gateX).map(x => x - .32), LANES[0].end];
  const seg = xs.length - 1, move = .62, wait = .38;   // shares of each step: moving, then waiting
  const p = f * seg, i = Math.min(seg - 1, Math.floor(p)), u = p - i;
  if (u < move) return [xs[i] + (xs[i + 1] - xs[i]) * smoother(u / move), -1];
  return [xs[i + 1], i < 4 ? i : -1];
}

export const execution = {
  id: '04', name: 'Execution',
  build(E){
    const S = E.scene, T = E.T, lite = T.scale < .5;
    setSeed(61);
    E.lanes = LANES;
    const MT = materialTextures(lite);
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x5e3a4b, metalness: .6, roughness: .75, envMapIntensity: 1.6, map: rep(MT.metal.map, 6, 1), roughnessMap: rep(MT.metal.rough, 1, 8) });
    const bronze = new THREE.MeshStandardMaterial({ color: 0xd99a7e, metalness: .9, roughness: .55, envMapIntensity: 1.8, map: rep(MT.metal.map, 1, 2), roughnessMap: rep(MT.metal.rough, 1, 1) });
    const bronzeDark = new THREE.MeshStandardMaterial({ color: 0x9a6552, metalness: .9, roughness: .62, envMapIntensity: 1.6, roughnessMap: rep(MT.metal.rough, 1, 1) });
    const concrete = new THREE.MeshStandardMaterial({ color: 0xb4a6a8, metalness: .02, roughness: .92, bumpScale: 1.6, envMapIntensity: 1, map: rep(MT.concrete.map, 1), bumpMap: rep(MT.concrete.bump, 1) });
    const decks = [], metal = [], posts = [], footings = [];
    LANES.forEach(l => {
      decks.push(new RoundedBoxGeometry(L, .12, .8, 3, .04).translate(X0 + L / 2, l.y - .03, l.z));
      [-1, 1].forEach(sd => metal.push(new THREE.BoxGeometry(L, .035, .03).translate(X0 + L / 2, l.y + .045, l.z + sd * .385)));
      for (let x = X0 + .6; x < X1; x += 2.1) [-.3, .3].forEach(dz => { posts.push(new THREE.CylinderGeometry(.03, .04, l.y - .09, 8).translate(x, (l.y - .09) / 2, l.z + dz)); footings.push(new THREE.BoxGeometry(.15, .06, .15).translate(x, .03, l.z + dz)); });
      E.contact(X0 + L / 2, l.z, L + .6, 1.3);
    });
    // the four checkpoints on the procurement deck: a bronze frame each, with a lifting gate
    GATES.forEach(g => {
      const x = gateX(g), l = LANES[0];
      metal.push(new THREE.BoxGeometry(.05, .62, .05).translate(x, l.y + .34, l.z - .37), new THREE.BoxGeometry(.05, .62, .05).translate(x, l.y + .34, l.z + .37), new THREE.BoxGeometry(.06, .05, .8).translate(x, l.y + .66, l.z));
    });
    E.gates = new THREE.InstancedMesh(new THREE.BoxGeometry(.025, .3, .68), bronzeDark, 4);
    E.gateOpen = [0, 0, 0, 0];
    E.gates.castShadow = !!T.shadow; S.add(E.gates);

    // results at the end of each deck. Procurement: delivered goods on a dock.
    const dock = [], l0 = LANES[0];
    [[0, 0, 0], [.42, 0, .12], [.2, .17, .05]].forEach(([dx, dy, dz]) => dock.push(new RoundedBoxGeometry(.38, .16, .3, 2, .03).translate(X1 - .7 + dx, l0.y + .11 + dy, l0.z - .1 + dz)));
    // building works: two partial structural assemblies, seven and eleven floors (slabs, columns, the top one unfinished)
    const slabs = [], cols = [];
    const FL = .24;   // storey height
    E.asm = [[7, X1 - 2.55], [11, X1 - 1.3]];
    E.asm.forEach(([n, x]) => {
      const l = LANES[1], z = l.z, y0 = l.y + .03, W = .66, D = .5;
      for (let f = 1; f <= n; f++){
        const part = f === n ? .5 : 1, w = W * part, cx = x - W / 2 * (1 - part);
        slabs.push(new THREE.BoxGeometry(w, .055, D).translate(cx, y0 + f * FL, z));
        // bronze edge on the slab's front and back, and the perimeter beams below it
        metal.push(new THREE.BoxGeometry(w, .022, .012).translate(cx, y0 + f * FL, z + D / 2 + .004), new THREE.BoxGeometry(w, .022, .012).translate(cx, y0 + f * FL, z - D / 2 - .004));
        metal.push(new THREE.BoxGeometry(w, .03, .03).translate(cx, y0 + f * FL - .045, z + D / 2 - .03), new THREE.BoxGeometry(w, .03, .03).translate(cx, y0 + f * FL - .045, z - D / 2 + .03));
        if (part === 1) [-1, 1].forEach(sd => metal.push(new THREE.BoxGeometry(.03, .03, D - .06).translate(x + sd * (W / 2 - .03), y0 + f * FL - .045, z)));
      }
      [[-W / 2 + .03, -D / 2 + .03], [W / 2 - .03, -D / 2 + .03], [-W / 2 + .03, D / 2 - .03], [W / 2 - .03, D / 2 - .03], [0, -D / 2 + .03], [0, D / 2 - .03]].forEach(([a, c], j) => {
        const top = (j === 1 || j === 3 ? n - 1 : n) * FL;
        cols.push(new THREE.BoxGeometry(.045, top, .045).translate(x + a, y0 + top / 2, z + c));
      });
    });
    S.add(Object.assign(new THREE.Mesh(mergeGeometries([...slabs, ...footings]), concrete), { castShadow: !!T.shadow, receiveShadow: !!T.shadow }));
    metal.push(...cols);
    // the edge of the unfinished floor glows when work arrives
    { const [n, x] = E.asm[1], W = .66; E.workEdge = new THREE.Mesh(new THREE.BoxGeometry(.02, .02, .5).translate(x - W / 2 + W * .5, LANES[1].y + .03 + n * FL + .04, LANES[1].z), new THREE.MeshBasicMaterial({ color: 0xffc8b0 })); }
    S.add(E.workEdge);

    const deckM = new THREE.Mesh(mergeGeometries([...decks, ...posts]), deckMat);
    deckM.castShadow = deckM.receiveShadow = !!T.shadow; S.add(deckM);
    const metM = new THREE.Mesh(mergeGeometries([...metal, ...dock]), bronze);
    metM.castShadow = !!T.shadow; S.add(metM);

    // residential project: three blocks of 30 units, 70 lit (sold)
    const l2 = LANES[2];
    E.units = new THREE.InstancedMesh(new THREE.BoxGeometry(.17, .15, .17), new THREE.MeshStandardMaterial({ color: 0x6e4e5c, metalness: .25, roughness: .5, emissive: 0xffffff, emissiveIntensity: 0 }), 90);
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    for (let i = 0; i < 90; i++){
      const blk = Math.floor(i / 30), j = i % 30, fl = Math.floor(j / 6), u = j % 6;
      m4.makeTranslation(X1 - 2.0 + blk * .66 + (u % 3) * .185, l2.y + .03 + .085 + fl * .165, l2.z - .095 + Math.floor(u / 3) * .19);
      E.units.setMatrixAt(i, m4);
      E.units.setColorAt(i, col.set(i < 70 ? 0xf3c9a8 : 0x3a2430));
    }
    E.units.castShadow = E.units.receiveShadow = !!T.shadow; S.add(E.units);
    E.units.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_COLOR\ntotalEmissiveRadiance = vColor * step(.5, vColor.r) * .3 * length(emissive) * .577;\n#endif'); };

    // fundraising: 32 bronze markers on small bases along the top deck, each with a light
    const l3 = LANES[3], mk = [];
    E.mkX = [];
    for (let i = 0; i < 32; i++){
      const x = X0 + .5 + i * (L - 1) / 31, z = l3.z + (i % 2 ? .27 : -.27);
      mk.push(new THREE.CylinderGeometry(.045, .05, .02, 10).translate(x, l3.y + .04, z), new THREE.CylinderGeometry(.018, .022, .26, 8).translate(x, l3.y + .17, z));
      E.mkX.push([x, z]);
    }
    S.add(Object.assign(new THREE.Mesh(mergeGeometries(mk), bronze), { castShadow: !!T.shadow }));
    E.mkTips = new THREE.InstancedMesh(new THREE.SphereGeometry(.032, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), 32);
    E.mkX.forEach(([x, z], i) => { m4.makeTranslation(x, l3.y + .33, z); E.mkTips.setMatrixAt(i, m4); E.mkTips.setColorAt(i, col.set(0)); });
    S.add(E.mkTips);

    // the packages: plum boxes with a lit band, travelling each deck in its own rhythm
    E.pk = [];
    LANES.forEach((l, li) => { const n = Math.max(1, lite ? l.n - 1 : l.n); for (let i = 0; i < n; i++) E.pk.push({ li, ph: i / n + li * .17 }); });
    E.pkBody = new THREE.InstancedMesh(new RoundedBoxGeometry(.38, .16, .22, 3, .04), new THREE.MeshStandardMaterial({ color: 0x5a2f44, metalness: .35, roughness: .4, envMapIntensity: 1.5 }), E.pk.length);
    E.pkBand = new THREE.InstancedMesh(new THREE.BoxGeometry(.39, .026, .23), new THREE.MeshBasicMaterial({ color: 0xffffff }), E.pk.length);
    E.pkBody.castShadow = !!T.shadow;
    [E.pkBody, E.pkBand].forEach(m => { m.frustumCulled = false; S.add(m); });
    E.pkBand.setColorAt(0, col.set(0));

    // the thread: four streams from the plaza (slots 4-7) and the route along each deck (0-3); the channels on
    // from each deck's end to the terraces belong to stage 05 (they stay on screen after these decks are gone)
    const curves = [];
    LANES.forEach((l, li) => {
      curves.push({ k: li, curve: new THREE.LineCurve3(new THREE.Vector3(X0 + .05, l.y + .036, l.z), new THREE.Vector3(l.end + .25, l.y + .036, l.z)), r: .012 });
      curves.push({ k: 4 + li, curve: new THREE.CatmullRomCurve3([
        new THREE.Vector3(PC.x + .7, .014, (li - 1.5) * .07), new THREE.Vector3(PC.x + 3.4, .014, (li - 1.5) * .12), new THREE.Vector3(PC.x + 6.0, .014, l.z * .45),
        new THREE.Vector3(X0 - 1.4, .014, l.z * .95), new THREE.Vector3(X0 - .35, l.y * .6, l.z), new THREE.Vector3(X0 + .05, l.y + .036, l.z)], false, 'centripetal') });
    });
    const th = makeThread(E, curves, { radius: .016, base: .11, width: .04, color: 0xf2bcd6, segments: 160 });
    E.netU = th.U;
    E.net = new THREE.Mesh(mergeGeometries(th.geos), th.mat); E.net.renderOrder = 6; S.add(E.net);
    E.laneHi = -1; E.hov4 = [0, 0, 0, 0];
  },

  update(E, k, dt){
    const S = k.S, t = E.U.time.value, U = E.netU, B = E.T.bloom ? 1.5 : 1.1;
    U.uOn.value = ss(.575, .62, S);
    const streams = ss(.58, .655, S), grow = ss(.62, .69, S), CU = E.chanU;
    const m4 = E.m4e || (E.m4e = new THREE.Matrix4()), col = E.cole || (E.cole = new THREE.Color());
    for (let li = 0; li < 4; li++){
      E.hov4[li] += ((E.laneHi === li ? 1 : 0) - E.hov4[li]) * (1 - Math.exp(-(dt || .016) * 6));
      U.uRev.value[4 + li] = streams > 0 ? Math.max(.002, streams) : 0;
      U.uRev.value[li] = grow > 0 ? Math.max(.002, grow) : 0;
      U.uHi.value[li] = E.hov4[li]; U.uHi.value[4 + li] = E.hov4[li] * .6; if (S < .875) CU.uHi.value[4 + li] = E.hov4[li] * .6;
      U.uPul.value[4 + li] = streams > 0 && streams < 1 ? streams : -1;
      CU.uPul.value[4 + li] = -1; U.uPul.value[li] = -1;
    }
    // the packages
    const gateOpen = [0, 0, 0, 0];
    let edgeFlash = 0, unitsFlash = 0;
    E.pk.forEach((p, i) => {
      const l = LANES[p.li], f = ((t / l.cyc + p.ph) % 1 + 1) % 1;
      let x, wait = -1;
      if (p.li === 0) [x, wait] = procurement(Math.min(1, f / .86));
      else x = X0 + .35 + (l.end - X0 - .35) * smoother(Math.min(1, f / .82));
      // arrive, rest, then fade out at the end; fade in at the start
      const sIn = ss(0, .04, f), sOut = 1 - ss(.93, .99, f), sc = Math.min(sIn, sOut) * (grow > .02 ? 1 : 0) * (x < X0 + L * grow + .3 ? 1 : 0);
      m4.makeScale(sc, sc, sc).setPosition(x, l.y + .036 + .08, l.z);
      E.pkBody.setMatrixAt(i, m4); E.pkBand.setMatrixAt(i, m4);
      E.pkBand.setColorAt(i, col.set(0xffc4b4).multiplyScalar(B * (1 + E.hov4[p.li] * .8)));
      if (wait >= 0){ const g = wait; gateOpen[g] = Math.max(gateOpen[g], 1); }
      if (p.li === 0){ for (let g = 0; g < 4; g++){ const gx = gateX(GATES[g]); if (Math.abs(x - gx) < .45) gateOpen[g] = Math.max(gateOpen[g], 1); } }
      // on arrival a pulse leaves along this deck's channel towards the terraces
      const after = (f - .9) / .1;
      if (after > 0 && CU.uRev.value[4 + p.li] > .99) CU.uPul.value[4 + p.li] = Math.max(CU.uPul.value[4 + p.li], after);
      // and its route lights behind it
      U.uPul.value[p.li] = Math.max(U.uPul.value[p.li], sc > .5 ? (x - X0) / (l.end + .25 - X0) : -1);
      if (p.li === 1) edgeFlash = Math.max(edgeFlash, ss(.82, .86, f) * (1 - ss(.9, 1, f)));
      if (p.li === 2) unitsFlash = Math.max(unitsFlash, ss(.82, .86, f) * (1 - ss(.9, 1, f)));
    });
    E.pkBody.instanceMatrix.needsUpdate = E.pkBand.instanceMatrix.needsUpdate = true; E.pkBand.instanceColor.needsUpdate = true;
    // gates lift while a package waits at them
    const l0 = LANES[0];
    for (let g = 0; g < 4; g++){
      E.gateOpen[g] += (gateOpen[g] - E.gateOpen[g]) * (1 - Math.exp(-(dt || .016) * 9));
      m4.makeTranslation(gateX(GATES[g]), l0.y + .036 + .16 + E.gateOpen[g] * .38, l0.z); E.gates.setMatrixAt(g, m4);
    }
    E.gates.instanceMatrix.needsUpdate = true;
    E.workEdge.material.color.setHex(0xffc8b0).multiplyScalar(.25 + edgeFlash * B * 1.2);
    E.units.material.emissiveIntensity = ss(.66, .74, S) * (1 + unitsFlash * .35 + E.hov4[2] * .3);
    // campaign markers light with the scroll, and glint as fundraising work passes them
    const lit = ss(.66, .76, S);
    E.mkX.forEach(([x], i) => {
      let near = 0; E.pk.forEach((p, j) => { if (p.li === 3){ E.pkBody.getMatrixAt(j, m4); const px = m4.elements[12]; near = Math.max(near, Math.exp(-Math.pow((px - x) / .35, 2))); } });
      E.mkTips.setColorAt(i, col.set(0xffc4b4).multiplyScalar((.15 + lit * .6 + near * .9 + E.hov4[3] * .4) * B));
    });
    E.mkTips.instanceColor.needsUpdate = true;
  },

  active: (k) => k.S > .66 && k.S < .82,
  // the deck under the pointer: the ray's nearest approach to each deck's centre line
  probe(E){
    const r = E.ray.ray, a = E.va || (E.va = new THREE.Vector3()), b = E.vb || (E.vb = new THREE.Vector3());
    let best = -1, bd = .2;
    LANES.forEach((l, i) => { a.set(X0, l.y, l.z); b.set(X1, l.y, l.z);
      const d = r.distanceSqToSegment(a, b); if (d < bd){ bd = d; best = i; } });
    return best;
  },
  respond(E, on, hit){
    E.laneHi = on && hit !== null ? hit : -1;
    if (E.laneHi >= 0){ const l = LANES[E.laneHi]; E.wantTip(l.name, l.text, null, true); }
    return E.laneHi >= 0;
  },

  text: (k) => ss(.625, .655, k.S) * (1 - ss(.8, .83, k.S)),
  railFrom: .62,
  range: [.56, .875],
  warmAt: [.66, .74]
};
