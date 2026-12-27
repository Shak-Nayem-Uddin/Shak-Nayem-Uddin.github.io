// Stage 01, Information: the archive laid out like a small city. 20 blocks, 27 paper stacks, the ledgers,
// the receipt box and six streets. Pointing lifts the nearest sheets; a click fans out the top of a stack.
import { THREE, C, ss } from '../engine/util.js';
import { rnd, jit, setSeed } from '../engine/util.js';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { paperAtlas, pageEdgeTexture, grainTexture } from '../engine/textures.js';
import { patchPaper } from '../engine/shaders.js';

export const archive = {
  id: '01', name: 'Information',
  build(E){
    const S = E.scene, T = E.T, U = E.U;
    setSeed(11);
    const PW = .34, PD = .48, PT = .0042;
    // The archive is laid out like a small city: 4 columns x 5 rows = 20 blocks. One block holds the ledgers,
    // one the receipt box; of the other 18, the nine on "even" cells hold two stacks and the nine on "odd" cells
    // one, 27 stacks in all. Six streets run between and around the rows, one for each system in the core.
    const cols = [-6.75, -5.55, -4.35, -3.15], rows = [-2.2, -1.1, 0, 1.1, 2.2];
    E.streets = [-2.75, -1.65, -.55, .55, 1.65, 2.75];
    const stacks = [], sheets = [];
    E.clipStacks = [];
    cols.forEach((cx, ci) => rows.forEach((cz, ri) => {
      if ((ci === 0 && ri === 2) || (ci === 3 && ri === 4)) return;
      const two = (ci + ri) % 2 === 0, turn = !two && ri % 2 === 1;
      const spots = two ? [[-.22, jit(.05)], [.22, jit(.05)]] : [[jit(.05), jit(.05)]];
      spots.forEach(sp => {
        const tall = rnd() < .18, n0 = tall ? 64 + rnd() * 18 : 12 + rnd() * 46;
        stacks.push({ x: cx + sp[0], z: cz + sp[1], n0, ry: (turn ? Math.PI / 2 : 0) + jit(.035), ci, street: rnd() < .5 ? ri : ri + 1 });
      });
    }));
    E.stacks = stacks;
    stacks.forEach((st, k) => {
      const n = Math.max(5, Math.round(st.n0 * T.scale)), h = PT * (st.n0 / n);
      const leanX = jit(.0008), leanZ = jit(.0008);
      for (let i = 0; i < n; i++){
        const y = PT / 2 + i * h, out = rnd() < .07 ? .03 + rnd() * .045 : 0, oa = rnd() * 6.283, top = i === n - 1;
        sheets.push({ x: st.x + jit(.012) + i * leanX + Math.cos(oa) * out, y, z: st.z + jit(.012) + i * leanZ + Math.sin(oa) * out,
          ry: st.ry + jit(.035), curve: st.street, delay: .06 + st.ci * .065 + (1 - i / n) * .24 + rnd() * .03, w: PW, d: PD,
          curl: top ? .01 + rnd() * .014 : .0015 + rnd() * .003, ao: .8 + .2 * (i / (n - 1)), tint: rnd() < .2 ? .3 + rnd() * .5 : rnd() * .12,
          kind: top ? 1 : 0, rank: n - 1 - i });
      }
      if (k % 9 === 2 && E.clipStacks.length < 3) E.clipStacks.push({ x: st.x + (n - 1) * leanX, z: st.z + (n - 1) * leanZ, ry: st.ry, h: n * h, delay: .06 + st.ci * .065 });
      E.contact(st.x, st.z, PW * 2.2, PD * 2);
      st.top = n * h;
    });
    // a few sheets have slid off into the streets
    const loose = Math.round(30 * T.scale);
    for (let i = 0; i < loose; i++){
      const k = i % E.streets.length, x = -7.2 + rnd() * 4.5, z = E.streets[k] + jit(.16);
      sheets.push({ x, y: .0035 + i * .00045, z, ry: rnd() * 6.283, curve: k, delay: .04 + rnd() * .12, w: PW, d: PD, curl: .012 + rnd() * .026, ao: 1, tint: rnd() * .35, kind: 1, rank: 99 });
    }
    // rose-gold channels inlaid along each street, joined by one across the back
    const chan = E.streets.map(z => new THREE.BoxGeometry(5.1, .006, .028).translate(-4.95, .003, z));
    chan.push(new THREE.BoxGeometry(.028, .006, 5.528).translate(-7.5, .003, 0));
    const channels = new THREE.Mesh(mergeGeometries(chan), new THREE.MeshStandardMaterial({ color: 0xc98f7c, metalness: 1, roughness: .28 }));
    channels.receiveShadow = !!T.shadow; S.add(channels);
    // receipt box: walls merged into one mesh, lid beside it
    const bx = -3.15, bz = 2.2, bw = .62, bd = .44, bh = .22;
    const boxMat = new THREE.MeshStandardMaterial({ color: C.plumDeep, roughness: .62, metalness: .15 });
    const wall = (w, h, d, x, y, z) => new RoundedBoxGeometry(w, h, d, 2, .008).translate(x, y, z);
    const box = new THREE.Mesh(mergeGeometries([wall(bw, .012, bd, bx, .006, bz), wall(bw, bh, .014, bx, bh / 2, bz - bd / 2), wall(bw, bh, .014, bx, bh / 2, bz + bd / 2),
      wall(.014, bh, bd, bx - bw / 2, bh / 2, bz), wall(.014, bh, bd, bx + bw / 2, bh / 2, bz)]), boxMat);
    box.castShadow = box.receiveShadow = !!T.shadow; S.add(box);
    const lid = new THREE.Mesh(new RoundedBoxGeometry(bw + .03, .05, bd + .03, 2, .01), boxMat);
    lid.position.set(bx + .52, .025, bz + .05); lid.rotation.y = 1.45; lid.castShadow = !!T.shadow; S.add(lid);
    E.contact(bx, bz + .2, 1.5, 1.3);
    const nr = Math.round(60 * T.scale);
    for (let i = 0; i < nr; i++){
      sheets.push({ x: bx + jit(.16), y: .02 + i * (.17 / nr), z: bz + jit(.08), ry: jit(.12), rx: -.35 + jit(.1),
        delay: .3 + rnd() * .2, w: .1, d: .2, curl: .003 + rnd() * .004, ao: .86 + rnd() * .14, tint: .25 + rnd() * .5, kind: 2, rank: 99, curve: rnd() < .5 ? 4 : 5 });
    }

    // ledgers: leather-grained covers in four plum shades, ruled page edges, rose-gold corners and a ribbon
    const lx = -6.75, lz = 0, nb = 4;
    const coverMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .62, metalness: .05, bumpMap: grainTexture(), bumpScale: 1.2 });
    const covers = new THREE.InstancedMesh(new RoundedBoxGeometry(.5, .085, .68, 2, .014), coverMat, nb);
    const pages = new THREE.InstancedMesh(new THREE.BoxGeometry(.47, .068, .655), new THREE.MeshStandardMaterial({ map: pageEdgeTexture(), roughness: .9 }), nb);
    const corners = new THREE.InstancedMesh(new RoundedBoxGeometry(.075, .095, .075, 1, .008), new THREE.MeshStandardMaterial({ color: 0xd9a08a, metalness: 1, roughness: .24 }), nb * 2);
    const shades = [0x5a2a44, 0x47203a, 0x6b3350, 0x3e1d30], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
    const local = new THREE.Matrix4();
    for (let i = 0; i < nb; i++){
      const ry = jit(.15), p = new THREE.Vector3(lx + jit(.03), .0425 + i * .088, lz + jit(.03));
      q.setFromEuler(e.set(0, ry, 0)); m4.compose(p, q, one);
      covers.setMatrixAt(i, m4); covers.setColorAt(i, new THREE.Color(shades[i]));
      pages.setMatrixAt(i, local.makeTranslation(.02, 0, 0).premultiply(m4));
      corners.setMatrixAt(i * 2, local.makeTranslation(.235, 0, .315).premultiply(m4));
      corners.setMatrixAt(i * 2 + 1, local.makeTranslation(.235, 0, -.315).premultiply(m4));
      if (i === nb - 1){
        const rib = new THREE.Mesh(new THREE.PlaneGeometry(.026, .16), new THREE.MeshStandardMaterial({ color: 0xb04a78, roughness: .5, side: THREE.DoubleSide }));
        rib.applyMatrix4(local.makeTranslation(-.06, -.03, .4).multiply(new THREE.Matrix4().makeRotationX(-1.35)).premultiply(m4)); S.add(rib);
      }
    }
    [covers, pages, corners].forEach(m => { m.castShadow = m.receiveShadow = !!T.shadow; S.add(m); });
    E.ledger = new THREE.Vector3(lx, .36, lz);
    E.contact(lx, lz, 1.1, 1.4);

    // the pages themselves: two instanced meshes (A4 sheets, receipts) sharing one material
    const atlas = paperAtlas();
    const mat = new THREE.MeshStandardMaterial({ map: atlas, color: 0xe6dbe0, roughness: .84, metalness: 0, emissive: 0x000000 });
    patchPaper(mat, U, false);
    const dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); patchPaper(dmat, U, true);
    // three instanced meshes: sheets inside a stack (flat, cheap), top and loose sheets (curled), receipts
    const groups = [sheets.filter(s => s.kind === 0), sheets.filter(s => s.kind === 1), sheets.filter(s => s.kind === 2)];
    E.sheets = sheets;
    groups.forEach((list, gi) => {
      const w = gi === 2 ? .1 : PW, d = gi === 2 ? .2 : PD, sg = gi === 0 ? 1 : gi === 2 ? 2 : T.seg;
      const geo = new THREE.BoxGeometry(w, PT, d, sg, 1, sg);
      const pos = geo.attributes.position, aN = new Float32Array(pos.count * 2);
      for (let v = 0; v < pos.count; v++){ aN[v * 2] = pos.getX(v) / (w / 2); aN[v * 2 + 1] = pos.getZ(v) / (d / 2); }
      geo.setAttribute('aN', new THREE.BufferAttribute(aN, 2));
      const n = list.length, at = (k) => new Float32Array(n);
      const aD = at(), aS = at(), aV = at(), aC = at(), aT = at(), aA = at(), aR = at();
      const mesh = new THREE.InstancedMesh(geo, mat, n);
      list.forEach((s, i) => {
        e.set(s.rx || 0, s.ry, 0); q.setFromEuler(e);
        m4.compose(new THREE.Vector3(s.x, s.y, s.z), q, one);
        mesh.setMatrixAt(i, m4);
        s.seed = rnd(); aD[i] = s.delay; aS[i] = s.seed; aV[i] = Math.floor(rnd() * 8); aC[i] = s.curl; aT[i] = s.tint; aA[i] = s.ao; aR[i] = s.rank;
      });
      [['aDelay', aD], ['aSeed', aS], ['aVar', aV], ['aCurl', aC], ['aTint', aT], ['aAO', aA], ['aRank', aR]].forEach(([k, a]) => geo.setAttribute(k, new THREE.InstancedBufferAttribute(a, 1)));
      mesh.customDepthMaterial = dmat; mesh.castShadow = mesh.receiveShadow = !!T.shadow;
      mesh.frustumCulled = false;
      S.add(mesh);
      (E.paperMeshes || (E.paperMeshes = [])).push({ mesh, gone: Math.max(...list.map(s => s.delay)) + .17 });
    });

    // binder clips on three stacks: black steel jaws, rose-gold wire handles; they go when their stack goes
    const steel = new THREE.MeshStandardMaterial({ color: 0x1c1418, metalness: .85, roughness: .32 });
    const wire = new THREE.MeshStandardMaterial({ color: 0xd9a08a, metalness: 1, roughness: .22 });
    const handle = (lean) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-.027, 0, 0], [-.027, .04, -.012 * lean], [0, .05, -.02 * lean], [.027, .04, -.012 * lean], [.027, 0, 0]].map(a => new THREE.Vector3(...a))), 24, .0022, 5, false);
    // each clip is two draw calls: the steel jaws in one mesh, the two wire handles in another
    const bake = (geo, x, y, z, rx = 0) => geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(1, 1, 1)));
    E.clips = E.clipStacks.map(c => {
      const g = new THREE.Group(), jaw = .004;
      const jaws = new THREE.Mesh(mergeGeometries([bake(new THREE.BoxGeometry(.07, jaw, .036), 0, c.h + jaw / 2, PD / 2 - .018),
        bake(new THREE.BoxGeometry(.07, c.h + jaw * 2, jaw), 0, (c.h + jaw) / 2, PD / 2 + jaw / 2)]), steel);
      const wires = new THREE.Mesh(mergeGeometries([bake(handle(1), 0, c.h + jaw, PD / 2 - .03, -.9), bake(handle(-1), 0, c.h * .5, PD / 2 + .006, 1.25)]), wire);
      g.add(jaws, wires); g.position.set(c.x, 0, c.z); g.rotation.y = c.ry;
      g.traverse(o => { if (o.isMesh) o.castShadow = !!T.shadow; });
      S.add(g); return { g, delay: c.delay };
    });
    E.paperCentre = new THREE.Vector3(-4.5, .2, 0);
  },

  update(E, k){
    E.paperMeshes.forEach(p => { p.mesh.visible = k.dis < p.gone; });
    E.clips.forEach(c => { const f = 1 - ss(c.delay - .01, c.delay + .06, k.dis); c.g.scale.setScalar(Math.max(f, 1e-4)); c.g.visible = f > .001; });
  },

  // pointer interaction is live while the archive is on screen
  active: (k) => k.s > .06 && k.s < .36,
  // the ray from the pointer: move the lift centre along the floor, return the stack under the pointer (if any)
  probe(E, dt){
    const U = E.U, hit = E.hit || (E.hit = new THREE.Vector3());
    let near = null;
    if (E.ray.ray.intersectPlane(E.floorPlane, hit)){ U.ptr.value.lerp(hit, 1 - Math.exp(-dt * 10));
      const q = E.q1 || (E.q1 = new THREE.Vector3()); let bd = .1;
      E.stacks.forEach(st => { const d = E.ray.ray.distanceSqToPoint(q.set(st.x, (st.top || .1) * .7, st.z)); if (d < bd){ bd = d; near = st; } }); }
    return near;
  },
  respond(E, on, near, dt){
    const U = E.U;
    if (E.wantPick){ E.wantPick = false; if (near){ U.pickC.value.set(near.x, 0, near.z); E.pickT0 = U.time.value; } }
    const age = E.pickT0 === undefined ? 99 : U.time.value - E.pickT0;
    U.pick.value = on ? ss(0, .45, age) * (1 - ss(2.6, 3.3, age)) : 0;
    U.hov.value += ((on && E.ndc.x < 5 ? 1 : 0) - U.hov.value) * (1 - Math.exp(-dt * 5));
    return on && !!near;
  },

  text: (k) => ss(.03, .09, k.s) * (1 - ss(.34, .4, k.s)),
  railFrom: 0,
  range: [0, .5],
  warmAt: [.08]   // the whole story's scroll (stage 01 is its first 16 %)
};
