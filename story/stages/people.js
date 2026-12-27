// Stage 03, People: systems only work when people run them together. Shown without any human figure:
// a stone plaza with three bands of turned bronze and smoked-glass columns, and eleven stations on stone
// plinths. The centre station is the role (administration and operations); the inner ring is the Management
// Committee and the teams coordinated inside the Trust; the outer ring is who the work reaches outside it.
// Coordination is shown as paired exchanges: a pulse leaves the centre, the receiving station lights,
// and it answers (to its neighbour, or back to the centre). One exchange every three seconds; the rest is quiet.
// Every label comes from the experience page (data.json, "Management scope" and the role description).
import { THREE, ss, clamp } from '../engine/util.js';
import { rnd, setSeed } from '../engine/util.js';
import { makeThread } from '../engine/thread.js';
import { materialTextures, rep } from '../engine/textures.js';
import { mergeGeometries as mergeRaw } from '../vendor/BufferGeometryUtils.js';
const mergeGeometries = (list) => mergeRaw(list.some(g => !g.index) ? list.map(g => g.index ? g.toNonIndexed() : g) : list);

export const PC = new THREE.Vector3(15, 0, 0);   // the plaza's centre

const HUBS = [
  { name: 'Administration and Operations', text: 'My role: day-to-day administration and operations, leading a team of 8 to 10 staff.', r: 0, a: 0, h: 2.5 },
  { name: 'Management Committee', text: 'I report to the Committee, prepare its reports and turn its decisions into assigned, tracked work.', r: 3.1, a: -90, h: 1.9 },
  { name: 'Programme managers', text: 'Programmes, training and events, coordinated across the Trust.', r: 3.1, a: -30, h: 1.9 },
  { name: 'Scholars', text: 'Programmes, training and events coordinated with the Trust\'s scholars.', r: 3.1, a: 30, h: 1.9 },
  { name: 'Accounts', text: 'Budgeting, expense monitoring and financial documentation, reported to the Committee.', r: 3.1, a: 90, h: 1.9 },
  { name: 'Media', text: 'One of the teams coordinated across the Trust\'s programmes.', r: 3.1, a: 150, h: 1.9 },
  { name: 'Volunteers', text: 'Programmes and events run with volunteers alongside the staff.', r: 3.1, a: 210, h: 1.9 },
  { name: 'Contractors and engineers', text: 'The operations side of the mosque and academic building works.', r: 5.6, a: -135, h: 1.45 },
  { name: 'Suppliers', text: 'RFQs, comparative statements, purchase orders and delivery follow-up.', r: 5.6, a: -45, h: 1.45 },
  { name: 'Partner institutions', text: 'Programmes and training coordinated with partner institutions.', r: 5.6, a: 45, h: 1.45 },
  { name: 'Donors', text: 'Fundraising coordinated through a 32-initiative annual plan.', r: 5.6, a: 135, h: 1.45 }
];
// the order the centre reaches out in: inner teams and outside partners, interleaved
const ORDER = [4, 8, 2, 10, 6, 1, 9, 3, 7, 5];

// station light (the line inside the glass core, its cap and the ring at its collar): brightness per station
const HUB_VS = `attribute float aK; varying float vK; varying float vD; void main(){ vK = aK; vec4 mv = modelViewMatrix * vec4(position, 1.); vD = -mv.z; gl_Position = projectionMatrix * mv; }`;
const HUB_FS = `uniform float uG[11]; uniform float uOn, uBoost; varying float vK; varying float vD;
  void main(){ float g = uG[int(vK + .5)]; float a = (.3 + g * .75) * uOn * exp(-pow(.032 * vD, 2.)); gl_FragColor = vec4(vec3(1., .8, .88) * a * uBoost, 1.); }`;

function columnProfile(h, r){
  const p = [[0, 0], [r * 2, 0], [r * 2, h * .045], [r * 1.35, h * .065], [r * 1.08, h * .09], [r, h * .5], [r * .93, h * .9], [r * 1.5, h * .935], [r * 1.75, h * .965], [r * 1.75, h], [0, h]];
  return p.map(([x, y]) => new THREE.Vector2(x, y));
}

export const people = {
  id: '03', name: 'People',
  build(E){
    const S = E.scene, T = E.T, U = E.U, lite = T.scale < .5;
    setSeed(53);
    const hub = HUBS.map((h, i) => {
      const a = h.a * Math.PI / 180, p = new THREE.Vector3(PC.x + Math.sin(a) * h.r, 0, PC.z - Math.cos(a) * h.r);
      const plinth = i === 0 ? [.42, .22] : h.r < 4 ? [.32, .18] : [.27, .16];
      return { ...h, i, p, plinth, top: new THREE.Vector3(p.x, h.h + .02, p.z) };
    });
    E.hubs = hub;

    // the plaza: polished dark stone with bronze inlays: an outer ring, the ring of the inner stations,
    // and an inlaid walk from the centre to every station (the paths the exchanges follow)
    const MT = materialTextures(lite);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(6.6, 120).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x30222a, metalness: .35, roughness: .42, bumpScale: .25, envMapIntensity: 1.3, map: rep(MT.stone.map, 5), bumpMap: rep(MT.stone.bump, 5), roughnessMap: rep(MT.stone.rough, 5) }));
    disc.position.set(PC.x, .004, PC.z); disc.receiveShadow = !!T.shadow; S.add(disc);
    const rose = new THREE.MeshStandardMaterial({ color: 0xd9a08a, metalness: 1, roughness: .24, envMapIntensity: 1.4 });
    const inlay = [[6.6, .02], [3.1, .012], [1.05, .012], [4.9, .008]].map(([r, w]) => new THREE.TorusGeometry(r, w, 4, 180).rotateX(Math.PI / 2).translate(PC.x, .008, PC.z));
    hub.slice(1).forEach(h => {
      const d = h.p.clone().sub(PC), L = d.length(), g = new THREE.BoxGeometry(.035, .01, L - .5 - h.plinth[0]);
      g.translate(0, .009, (L - .5 - h.plinth[0]) / 2 + .48).rotateY(Math.atan2(d.x, d.z)).translate(PC.x, 0, PC.z);
      inlay.push(g);
    });
    S.add(new THREE.Mesh(mergeGeometries(inlay), rose));

    // three bands of turned columns (bronze, smoked glass, bronze), clear of the stations and walks
    const near = (x, z) => hub.some(h => Math.hypot(h.p.x - x, h.p.z - z) < .8);
    const onWalk = (x, z) => hub.slice(1).some(h => {
      const dx = h.p.x - PC.x, dz = h.p.z - PC.z, L = Math.hypot(dx, dz), t = ((x - PC.x) * dx + (z - PC.z) * dz) / (L * L);
      if (t < 0 || t > 1) return false;
      return Math.hypot(PC.x + dx * t - x, PC.z + dz * t - z) < .42; });
    const spots = [], gap = lite ? 1.5 : 1.05;
    [[2.1, 2.2], [4.1, 1.85], [5.7, 1.5]].forEach(([r, h], ri) => {
      const n = Math.floor(Math.PI * 2 * r / gap);
      for (let i = 0; i < n; i++){
        const a = (i + (ri % 2) * .5) / n * Math.PI * 2, X = PC.x + Math.cos(a) * r, Z = PC.z + Math.sin(a) * r;
        if (near(X, Z) || onWalk(X, Z)) continue;
        spots.push([X, Z, h * (.97 + rnd() * .06), ri]);
      }
    });
    const bronze = new THREE.MeshStandardMaterial({ color: 0xd99a7e, metalness: .9, roughness: .61, envMapIntensity: 1.9, map: rep(MT.metal.map, 1, 2), roughnessMap: rep(MT.metal.rough, 1, 1) });
    const glassM = new THREE.MeshPhysicalMaterial({ color: 0x3e2432, metalness: .2, roughness: .06, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 2.6, emissive: 0x1e0a16 });
    const stone = new THREE.MeshStandardMaterial({ color: 0x7a6470, metalness: .06, roughness: .95, bumpScale: 1.2, envMapIntensity: 1.4, map: rep(MT.stone.map, 1.5), bumpMap: rep(MT.stone.bump, 1.5), roughnessMap: rep(MT.stone.rough, 1.5) });
    const colG = new THREE.LatheGeometry(columnProfile(1, .055), 14);
    const nG = spots.filter(sp => sp[3] === 1).length, nB = spots.length - nG;
    const imB = new THREE.InstancedMesh(colG, bronze, nB), imG = new THREE.InstancedMesh(colG, glassM, nG);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
    let b = 0, g = 0;
    spots.forEach(([x, z, h, ri]) => {
      m4.compose(ps.set(x, 0, z), q, sc.set(ri === 1 ? 1.25 : 1, h, ri === 1 ? 1.25 : 1));
      if (ri === 1) imG.setMatrixAt(g++, m4); else imB.setMatrixAt(b++, m4);
      E.contact(x, z, .42, .42);
    });
    [imB, imG].forEach(m => { m.castShadow = !!T.shadow; m.receiveShadow = !!T.shadow; S.add(m); });

    // the stations: a stone plinth with a bronze rim, a smoked-glass core, a bronze collar near the top
    const plinths = [], cores = [], collars = [];
    hub.forEach(h => {
      const [pr, ph] = h.plinth, cr = h.i === 0 ? .12 : h.r < 4 ? .09 : .075;
      plinths.push(new THREE.CylinderGeometry(pr, pr * 1.06, ph, 40).translate(h.p.x, ph / 2, h.p.z));
      collars.push(new THREE.TorusGeometry(pr * 1.02, .018, 6, 48).rotateX(Math.PI / 2).translate(h.p.x, ph, h.p.z));
      cores.push(new THREE.CylinderGeometry(cr, cr, h.h - ph, 24).translate(h.p.x, ph + (h.h - ph) / 2, h.p.z));
      collars.push(new THREE.CylinderGeometry(cr * 1.45, cr * 1.45, .12, 24).translate(h.p.x, h.h - .2, h.p.z));
      E.contact(h.p.x, h.p.z, pr * 3.2, pr * 3.2);
    });
    const pl = new THREE.Mesh(mergeGeometries(plinths), stone), co = new THREE.Mesh(mergeGeometries(cores), glassM), cl = new THREE.Mesh(mergeGeometries(collars), bronze);
    [pl, co, cl].forEach(m => { m.castShadow = !!T.shadow; m.receiveShadow = !!T.shadow; S.add(m); });

    // each station's light: a line inside its core, a frosted cap, a ring at its collar (one shader, lit per station)
    E.hubG = new Array(11).fill(0);
    E.hubU = { uG: { value: E.hubG }, uOn: { value: 0 }, uBoost: U.boost };
    const lights = [];
    const tag = (geo, k) => { geo.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(k), 1)); return geo; };
    hub.forEach(h => {
      const cr = h.i === 0 ? .12 : h.r < 4 ? .09 : .075;
      lights.push(tag(new THREE.CylinderGeometry(.012, .012, h.h - h.plinth[1] - .1, 6).translate(h.p.x, h.plinth[1] + (h.h - h.plinth[1]) / 2, h.p.z), h.i));
      lights.push(tag(new THREE.CylinderGeometry(cr * .95, cr * .95, .03, 24).translate(h.p.x, h.h + .015, h.p.z), h.i));
      lights.push(tag(new THREE.TorusGeometry(cr * 1.5, .01, 6, 40).rotateX(Math.PI / 2).translate(h.p.x, h.h - .135, h.p.z), h.i));
    });
    E.hubLights = new THREE.Mesh(mergeGeometries(lights), new THREE.ShaderMaterial({ uniforms: E.hubU, vertexShader: HUB_VS, fragmentShader: HUB_FS }));
    S.add(E.hubLights);
    // a soft pool of light on the stone under every station, brighter while the station is active
    E.hubPool = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: E.blob2 || (E.blob2 = E.glowTex()), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 11);
    hub.forEach(h => { const s = h.i === 0 ? 2.8 : h.r < 4 ? 1.9 : 1.6; m4.makeScale(s, 1, s).setPosition(h.p.x, .012, h.p.z); E.hubPool.setMatrixAt(h.i, m4); E.hubPool.setColorAt(h.i, new THREE.Color(0)); });
    E.hubPool.frustumCulled = false; S.add(E.hubPool);

    // the bridges, between the stations' tops: centre to each station (slots 0-9), the inner ring (10-15),
    // and the six lines from the data core that become the centre's input (16-21)
    const C0 = hub[0].top, curves = [];
    E.spokeK = {}; E.ringK = {};
    hub.slice(1).forEach((h, j) => {
      const m = C0.clone().lerp(h.top, .5); m.y += h.r > 4 ? .75 : .45;
      curves.push({ curve: new THREE.QuadraticBezierCurve3(C0.clone(), m, h.top.clone()), k: j }); E.spokeK[h.i] = j;
    });
    for (let i = 1; i <= 6; i++){
      const a = hub[i].top, c = hub[i % 6 + 1].top, m = a.clone().lerp(c, .5); m.y += .3;
      curves.push({ curve: new THREE.QuadraticBezierCurve3(a.clone(), m, c.clone()), k: 9 + i }); E.ringK[i] = 9 + i;
    }
    const cc = E.coreC || new THREE.Vector3(3.2, 1.9, 0), R = E.coreR || .8;
    for (let i = 0; i < 6; i++){
      const y0 = E.ringYs ? E.ringYs[i] : 1 + i * .4, z0 = (i - 2.5) * .16;
      const a = new THREE.Vector3(cc.x + R * .95, y0, z0), bb = new THREE.Vector3(C0.x - .05, C0.y - .25 + (i - 2.5) * .04, C0.z + (i - 2.5) * .03);
      curves.push({ curve: new THREE.CubicBezierCurve3(a, new THREE.Vector3(cc.x + 4, y0 + .4, z0 * 4), new THREE.Vector3(C0.x - 5, C0.y + 1.4, z0 * 3), bb), k: 16 + i, r: .009 });
    }
    const th = makeThread(E, curves, { radius: .014, base: .3, width: .045, color: 0xf2bcd6, segments: 80 });
    E.bridgeU = th.U;
    E.bridges = new THREE.Mesh(mergeGeometries(th.geos), th.mat); E.bridges.renderOrder = 6; S.add(E.bridges);
    E.ev = { n: -1 };
  },

  update(E, k, dt){
    const S = k.S, t = E.U.time.value, U = E.bridgeU, G = E.hubG;
    const on = ss(.44, .5, S) * (1 - ss(.7, .73, S) * .7);
    U.uOn.value = Math.max(on, ss(.395, .42, S) * (1 - ss(.6, .66, S)));
    E.hubU.uOn.value = .25 + .75 * ss(.44, .5, S);
    // the data core's six lines draw across and arrive at the centre: the information becomes the role's input
    const hand = ss(.395, .465, S);
    for (let i = 16; i < 22; i++){ U.uRev.value[i] = hand > 0 ? Math.max(.002, hand) : 0; U.uPul.value[i] = hand > 0 && hand < 1 ? hand : -1; }
    const arrive = ss(.46, .475, S) * (1 - ss(.475, .5, S));
    // the bridges draw out from the centre
    const rev = ss(.45, .52, S);
    for (let i = 0; i < 16; i++){ U.uRev.value[i] = rev > 0 ? Math.max(.002, rev) : 0; U.uPul.value[i] = -1; }
    for (let i = 0; i < 11; i++) G[i] *= Math.exp(-(dt || 0) * 2.2);
    G[0] = Math.max(G[0], arrive);
    // one exchange every three seconds: centre → station (the station lights) → its answer
    if (rev >= 1){
      const cyc = 3.0, n = Math.floor(t / cyc), f = t - n * cyc;
      const target = ORDER[((n % ORDER.length) + ORDER.length) % ORDER.length], sk = E.spokeK[target];
      G[0] = Math.max(G[0], 1 - ss(0, .25, f));
      if (f < .9) U.uPul.value[sk] = f / .9;
      if (f >= .9) G[target] = Math.max(G[target], 1 - ss(.9, 1.6, f) * .7);
      if (f > 1.05 && f < 2.05){
        const p = (f - 1.05) / 1.0;
        if (target <= 6){   // an inner team answers its neighbour: the pair lights together
          const nb = target % 6 + 1, rk = E.ringK[target];
          U.uPul.value[rk] = p;
          if (p > .95) G[nb] = Math.max(G[nb], 1);
        } else {            // an outside partner answers back to the centre
          U.uPul.value[sk] = 1 - p;
          if (p > .95) G[0] = Math.max(G[0], 1);
        }
      }
    }
    // the hovered station and its links
    const hi = E.hubHi === undefined ? -1 : E.hubHi;
    for (let i = 0; i < 16; i++) U.uHi.value[i] = 0;
    if (hi === 0) for (let i = 0; i < 10; i++) U.uHi.value[i] = .45;
    else if (hi > 0){
      U.uHi.value[E.spokeK[hi]] = 1;
      if (hi <= 6){ U.uHi.value[E.ringK[hi]] = .7; U.uHi.value[E.ringK[(hi + 4) % 6 + 1]] = .7; }
      G[hi] = Math.max(G[hi], .8);
    }
    const col = E.colP || (E.colP = new THREE.Color());
    for (let i = 0; i < 11; i++) E.hubPool.setColorAt(i, col.setHex(0xd98fb2).multiplyScalar((.18 + G[i] * .55) * ss(.45, .52, S)));
    E.hubPool.instanceColor.needsUpdate = true;
  },

  active: (k) => k.S > .47 && k.S < .61,
  probe(E){
    let best = -1, bd = .5;
    E.hubs.forEach(h => { const d = E.ray.ray.distanceSqToPoint(h.top); if (d < bd){ bd = d; best = h.i; } });
    return best;
  },
  respond(E, on, hit){
    const i = on && hit !== null ? hit : -1;
    E.hubHi = i;
    if (i >= 0){ const h = E.hubs[i]; E.wantTip(h.name, h.text, null, true); }
    return i >= 0;
  },

  text: (k) => ss(.435, .465, k.S) * (1 - ss(.6, .63, k.S)),
  railFrom: .43,
  range: [.36, .74],
  warmAt: [.44, .55]
};
