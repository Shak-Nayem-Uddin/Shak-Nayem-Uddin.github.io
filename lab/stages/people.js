// Stage 03, People: systems only work when people run them together. Shown without any human figure:
// a plaza of slender bronze and dark-glass columns, with hubs of light joined by bridges of light.
// The centre hub is the role (administration and operations); the inner ring is the Management Committee
// and the teams coordinated inside the Trust; the outer ring is who the work reaches outside it.
// Every label comes from the experience page (data.json, "Management scope" and the role description).
import { THREE, ss, clamp } from '../engine/util.js';
import { rnd, jit, setSeed } from '../engine/util.js';
import { mergeGeometries as mergeRaw } from '../vendor/BufferGeometryUtils.js';
// merge shapes of mixed kinds (some indexed, some not) into one geometry
const mergeGeometries = (list) => mergeRaw(list.some(g => !g.index) ? list.map(g => g.index ? g.toNonIndexed() : g) : list);

export const PC = new THREE.Vector3(15, 0, 0);   // the plaza's centre

const HUBS = [
  { name: 'Administration and Operations', text: 'My role: day-to-day administration and operations, leading a team of 8 to 10 staff.', r: 0, a: 0, h: 2.5 },
  { name: 'Management Committee', text: 'I report to the Committee, prepare its reports and turn its decisions into assigned, tracked work.', r: 3.1, a: -90, h: 2.1 },
  { name: 'Programme managers', text: 'Programmes, training and events, coordinated across the Trust.', r: 3.1, a: -30, h: 1.8 },
  { name: 'Scholars', text: 'Programmes, training and events coordinated with the Trust\'s scholars.', r: 3.1, a: 30, h: 1.8 },
  { name: 'Accounts', text: 'Budgeting, expense monitoring and financial documentation, reported to the Committee.', r: 3.1, a: 90, h: 1.8 },
  { name: 'Media', text: 'One of the teams coordinated across the Trust\'s programmes.', r: 3.1, a: 150, h: 1.8 },
  { name: 'Volunteers', text: 'Programmes and events run with volunteers alongside the staff.', r: 3.1, a: 210, h: 1.8 },
  { name: 'Contractors and engineers', text: 'The operations side of the mosque and academic building works.', r: 5.6, a: -135, h: 1.4 },
  { name: 'Suppliers', text: 'RFQs, comparative statements, purchase orders and delivery follow-up.', r: 5.6, a: -45, h: 1.4 },
  { name: 'Partner institutions', text: 'Programmes and training coordinated with partner institutions.', r: 5.6, a: 45, h: 1.4 },
  { name: 'Donors', text: 'Fundraising coordinated across 32 campaigns.', r: 5.6, a: 135, h: 1.4 }
];

// light that runs along a tube: dashes travel from the centre outwards; the pointed-at hub's bridges glow
const BRIDGE_VS = `attribute float aK; varying vec2 vUv; varying float vK; void main(){ vUv = uv; vK = aK; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const BRIDGE_FS = `uniform float uTime, uOn, uHi, uReveal, uBoost; varying vec2 vUv; varying float vK;
  void main(){
    if (vUv.x > uReveal) discard;
    float hi = 1. - step(.5, abs(vK - uHi));
    float dash = smoothstep(.55, 1., fract(vUv.x * 9. - uTime * .35));
    float a = (.22 + .55 * dash + hi * (1.2 + dash)) * uOn;
    gl_FragColor = vec4(vec3(.95, .68, .8) * a * uBoost, 1.); }`;

export const people = {
  id: '03', name: 'People',
  build(E){
    const S = E.scene, T = E.T, U = E.U;
    setSeed(53);
    const hub = HUBS.map((h, i) => {
      const a = h.a * Math.PI / 180, p = new THREE.Vector3(PC.x + Math.sin(a) * h.r, 0, PC.z - Math.cos(a) * h.r);
      return { ...h, i, p, top: new THREE.Vector3(p.x, h.h + .12, p.z) };
    });
    E.hubs = hub;

    // the plaza: a polished dark disc with two rose-gold inlay rings, and paths of light inlaid towards every hub
    const disc = new THREE.Mesh(new THREE.CircleGeometry(6.6, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x170d13, metalness: .55, roughness: .32, envMapIntensity: .8 }));
    disc.position.set(PC.x, .004, PC.z); disc.receiveShadow = !!T.shadow; S.add(disc);
    const rose = new THREE.MeshStandardMaterial({ color: 0xd9a08a, metalness: 1, roughness: .22, envMapIntensity: 1.4 });
    const inlay = [6.6, 4.35].map(r => new THREE.TorusGeometry(r, .016, 4, 160).rotateX(Math.PI / 2).translate(PC.x, .008, PC.z));
    S.add(new THREE.Mesh(mergeGeometries(inlay), rose));

    // the columns: a grid of slender bronze and dark-glass shafts, leaving clear walks to the hubs
    const near = (x, z) => hub.some(h => Math.hypot(h.p.x - x, h.p.z - z) < .62);
    const onWalk = (x, z) => hub.slice(1).some(h => {
      const dx = h.p.x - PC.x, dz = h.p.z - PC.z, L = Math.hypot(dx, dz), t = ((x - PC.x) * dx + (z - PC.z) * dz) / (L * L);
      if (t < 0 || t > 1) return false;
      return Math.hypot(PC.x + dx * t - x, PC.z + dz * t - z) < .34; });
    // colonnades: concentric rings of columns, taller towards the centre, leaving the hub circles and walks clear
    const spots = [], gap = T.scale < .5 ? 1.05 : .7;
    [1.65, 2.35, 3.85, 4.65, 6.15].forEach((r, ri) => {
      const n = Math.floor(Math.PI * 2 * r / gap);
      for (let i = 0; i < n; i++){
        const a = (i + (ri % 2) * .5) / n * Math.PI * 2, X = PC.x + Math.cos(a) * r, Z = PC.z + Math.sin(a) * r;
        if (near(X, Z) || onWalk(X, Z)) continue;
        spots.push([X, Z, r, ri]);
      }
    });
    const bronze = new THREE.MeshStandardMaterial({ color: 0xc98d72, metalness: .75, roughness: .3, envMapIntensity: 1.8 });
    const glassM = new THREE.MeshStandardMaterial({ color: 0x3a2230, metalness: .3, roughness: .1, envMapIntensity: 2.2, emissive: 0x2a1020 });
    const colG = new THREE.CylinderGeometry(.04, .046, 1, 10).translate(0, .5, 0);
    const glsG = new THREE.CylinderGeometry(.075, .075, 1, 16).translate(0, .5, 0);
    const nB = spots.filter(sp => sp[3] % 2 === 0).length, nG = spots.length - nB;
    const imB = new THREE.InstancedMesh(colG, bronze, nB), imG = new THREE.InstancedMesh(glsG, glassM, nG + hub.length);
    const m4 = new THREE.Matrix4(); let b = 0, g = 0;
    E.colH = [];
    spots.forEach(([x, z, r, ri]) => {
      const h = 2.3 - ri * .3 + rnd() * .12;   // each ring a little lower than the one inside it
      if (ri % 2 === 0){ m4.makeScale(1, h, 1).setPosition(x, 0, z); imB.setMatrixAt(b++, m4); }
      else { m4.makeScale(.8, h, .8).setPosition(x, 0, z); imG.setMatrixAt(g++, m4); }
    });
    // each hub stands on a taller, wider glass shaft
    hub.forEach(h => { m4.makeScale(h.r ? 1.5 : 2.1, h.h, h.r ? 1.5 : 2.1).setPosition(h.p.x, 0, h.p.z); imG.setMatrixAt(g++, m4); });
    [imB, imG].forEach(m => { m.castShadow = !!T.shadow; m.receiveShadow = !!T.shadow; m.instanceMatrix.needsUpdate = true; S.add(m); });
    hub.forEach(h => E.contact(h.p.x, h.p.z, .8, .8));

    // a thin line of light inside every glass shaft, and a ring of light around each hub's top
    E.peopleU = { uTime: U.time, uOn: { value: 0 }, uHi: { value: -1 }, uReveal: { value: 0 }, uBoost: U.boost };
    const lines = [], rings = [];
    hub.forEach(h => {
      lines.push(new THREE.CylinderGeometry(.012, .012, h.h - .08, 6).translate(h.p.x, h.h / 2, h.p.z));
      const rg = new THREE.TorusGeometry(h.r ? .2 : .3, .014, 6, 48).rotateX(Math.PI / 2).translate(h.top.x, h.top.y - .1, h.top.z);
      const k = new Float32Array(rg.attributes.position.count).fill(h.i); rg.setAttribute('aK', new THREE.BufferAttribute(k, 1)); rings.push(rg);
    });
    E.hubGlow = new THREE.Mesh(mergeGeometries(lines), new THREE.MeshBasicMaterial({ color: 0xf2bcd6 }));
    S.add(E.hubGlow);
    // a soft pool of light on the floor under every hub, so the hubs read as the nodes of the network
    const pools = hub.map(h => new THREE.PlaneGeometry(h.r ? 1.7 : 2.6, h.r ? 1.7 : 2.6).rotateX(-Math.PI / 2).translate(h.p.x, .01, h.p.z));
    E.hubPool = new THREE.Mesh(mergeGeometries(pools), new THREE.MeshBasicMaterial({ map: E.blob2 || (E.blob2 = E.glowTex()), color: 0xd98fb2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    S.add(E.hubPool);
    const ringMat = new THREE.ShaderMaterial({ uniforms: E.peopleU, vertexShader: BRIDGE_VS, fragmentShader: `uniform float uOn, uHi, uBoost; varying float vK;
      void main(){ float hi = 1. - step(.5, abs(vK - uHi)); gl_FragColor = vec4(vec3(1., .78, .88) * (.5 + hi * 1.6) * uOn * uBoost, 1.); }` });
    S.add(new THREE.Mesh(mergeGeometries(rings), ringMat));

    // bridges of light hung between the hub tops: centre to every hub, and the inner ring joined round
    const tubes = [];
    const bridge = (a, b, k, sag) => {
      const m = a.clone().lerp(b, .5); m.y += sag;
      const c = new THREE.QuadraticBezierCurve3(a, m, b);
      const tg = new THREE.TubeGeometry(c, 48, .011, 5, false);
      tg.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(tg.attributes.position.count).fill(k), 1));
      tubes.push(tg);
    };
    const C0 = hub[0].top;
    hub.slice(1).forEach(h => bridge(C0, h.top, h.i, h.r > 4 ? .9 : .55));
    for (let i = 1; i <= 6; i++) bridge(hub[i].top, hub[i % 6 + 1].top, -9, .35);
    const bridgeMat = new THREE.ShaderMaterial({ uniforms: E.peopleU, vertexShader: BRIDGE_VS, fragmentShader: BRIDGE_FS });
    E.bridges = new THREE.Mesh(mergeGeometries(tubes), bridgeMat); S.add(E.bridges);

    // the six system lines leave the data core and run on to the plaza's centre
    E.handU = { uTime: U.time, uOn: { value: 0 }, uHi: { value: -1 }, uReveal: { value: 0 }, uBoost: U.boost };
    const hand = [];
    const cc = E.coreC || new THREE.Vector3(3.2, 1.9, 0), R = E.coreR || .8;
    for (let i = 0; i < 6; i++){
      const y0 = E.ringYs ? E.ringYs[i] : 1 + i * .4, z0 = (i - 2.5) * .16;
      const a = new THREE.Vector3(cc.x + R * .95, y0, z0), b = new THREE.Vector3(C0.x - .1, C0.y - .05 + (i - 2.5) * .03, C0.z + (i - 2.5) * .02);
      const c = new THREE.CubicBezierCurve3(a, new THREE.Vector3(cc.x + 4, y0 + .4, z0 * 4), new THREE.Vector3(C0.x - 5, C0.y + 1.6, z0 * 3), b);
      hand.push(new THREE.TubeGeometry(c, 96, .009, 5, false));
    }
    E.handoff = new THREE.Mesh(mergeGeometries(hand), new THREE.ShaderMaterial({ uniforms: E.handU, vertexShader: BRIDGE_VS.replace('attribute float aK;', '').replace('vK = aK;', 'vK = -1.;'), fragmentShader: BRIDGE_FS }));
    S.add(E.handoff);
  },

  update(E, k){
    const S = k.S;
    E.handU.uReveal.value = ss(.395, .47, S);
    E.handU.uOn.value = 1 - ss(.6, .66, S);
    E.peopleU.uReveal.value = ss(.45, .53, S);
    E.peopleU.uOn.value = ss(.44, .5, S) * (1 - ss(.7, .72, S) * .6);
    E.hubGlow.material.color.set(0xf2bcd6).multiplyScalar(.15 + ss(.44, .5, S) * (E.T.bloom ? 1.5 : 1));
    E.hubPool.material.opacity = ss(.45, .52, S) * .55;
  },

  active: (k) => k.S > .47 && k.S < .61,
  probe(E){
    let best = -1, bd = .5;
    E.hubs.forEach(h => { const d = E.ray.ray.distanceSqToPoint(h.top); if (d < bd){ bd = d; best = h.i; } });
    return best;
  },
  respond(E, on, hit, dt){
    const i = on && hit !== null ? hit : -1;
    E.peopleU.uHi.value = i;
    if (i >= 0){ const h = E.hubs[i]; E.wantTip(h.name, h.text, (E.tipAt3 || (E.tipAt3 = new THREE.Vector3())).set(h.top.x - .3, h.top.y, h.top.z)); }
    return i >= 0;
  },

  text: (k) => ss(.47, .51, k.S) * (1 - ss(.59, .62, k.S)),
  railFrom: .43,
  range: [.36, .74],
  warmAt: [.44, .55]
};
