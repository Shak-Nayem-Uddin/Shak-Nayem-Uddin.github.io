// Sitewide 3D layer: one transparent WebGL canvas, fixed behind every section's text (section backgrounds
// below it, section content above it), shared by the whole portfolio.
//
// It draws two things:
//   1. the thread: a fine light running down the margin of each page, with a bronze node at every section;
//      a node lights when its section arrives and a pulse runs down the thread to it.
//   2. emblems: small scenes drawn only inside empty "slots" that index.html places in the layout
//      (<div class="amb-slot" data-amb="kind">). Each emblem assembles piece by piece once when its section
//      arrives, then rests; it follows the pointer and the scroll, and pieces with data show a short note.
//
// Emblems use only real data from the page (career dates, entry counts, credential lists); where there is
// no data they are symbolic. Nothing is ever drawn behind paragraphs: slots are empty parts of the layout.
// Only slots on screen are drawn, and nothing is drawn while the five-stage story fills the screen.
// Reduced motion: every emblem is shown assembled, without movement.
import { THREE, pickTier, clamp } from '../story/engine/util.js';
import { studioEnv } from '../story/engine/textures.js';

const TIER = pickTier();
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
const DPR = Math.min(devicePixelRatio || 1, TIER === 'A' ? 2 : 1.5);
const LITE = TIER === 'C';
const ease = (x) => 1 - Math.pow(1 - clamp(x), 3);
const back = (x) => { x = clamp(x); const c = 1.4; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const now = () => performance.now() / 1000;

let R, canvas, env, tip, W = 0, H = 0;
let dirty = true, lastScroll = -1, mouse = { x: 0, y: 0, cx: .5, cy: .5 }, themeKey = '';
const slots = [];
const ray = new THREE.Raycaster(), v2 = new THREE.Vector2();

// ---------------------------------------------------------------- materials (dark and light sections)
function mats(light){
  const S = (o) => new THREE.MeshStandardMaterial(o);
  return light ? {
    bronze: S({ color: 0x8e5a46, metalness: .85, roughness: .46, envMapIntensity: 1.3 }),
    bronzeDim: S({ color: 0x6f4a44, metalness: .8, roughness: .55, envMapIntensity: 1.1 }),
    stone: S({ color: 0xd9ccd2, metalness: .02, roughness: .86, envMapIntensity: .9 }),
    plum: S({ color: 0x4d2a3d, metalness: .25, roughness: .5, envMapIntensity: 1.1 }),
    graphite: S({ color: 0x3a2d34, metalness: .35, roughness: .5, envMapIntensity: 1 }),
    paper: S({ color: 0xfbf6f8, metalness: 0, roughness: .92, envMapIntensity: .8 }),
    ink: S({ color: 0x2c1a24, metalness: .1, roughness: .7 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x6b4558, metalness: .1, roughness: .1, clearcoat: 1, transparent: true, opacity: .32, envMapIntensity: 1.6, depthWrite: false }),
    glow: new THREE.MeshBasicMaterial({ color: 0xa2416f, toneMapped: false }),
    glowSoft: new THREE.MeshBasicMaterial({ color: 0xa2416f, transparent: true, opacity: .35, depthWrite: false, toneMapped: false }),
    shadow: new THREE.MeshBasicMaterial({ map: blob(), color: 0x2a1420, transparent: true, opacity: .28, depthWrite: false }),
    exposure: 1.05
  } : {
    bronze: S({ color: 0xd99a7e, metalness: .9, roughness: .42, envMapIntensity: 1.8 }),
    bronzeDim: S({ color: 0x8a5a4c, metalness: .85, roughness: .55, envMapIntensity: 1.3 }),
    stone: S({ color: 0x2e2028, metalness: .06, roughness: .8, envMapIntensity: 1.1 }),
    plum: S({ color: 0x5e3a4b, metalness: .3, roughness: .5, envMapIntensity: 1.4 }),
    graphite: S({ color: 0x241820, metalness: .35, roughness: .5, envMapIntensity: 1.2 }),
    paper: S({ color: 0xcfc2c8, metalness: 0, roughness: .88, envMapIntensity: .85 }),
    ink: S({ color: 0x3a2531, metalness: .1, roughness: .7 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x3e2432, metalness: .15, roughness: .08, clearcoat: 1, transparent: true, opacity: .42, envMapIntensity: 2.4, depthWrite: false }),
    glow: new THREE.MeshBasicMaterial({ color: 0xffc6da, toneMapped: false }),
    glowSoft: new THREE.MeshBasicMaterial({ color: 0xffb3cf, transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    shadow: new THREE.MeshBasicMaterial({ map: blob(), color: 0x000000, transparent: true, opacity: .45, depthWrite: false }),
    exposure: 1.15
  };
}
let BLOB;
function blob(){
  if (BLOB) return BLOB;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.55, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return (BLOB = new THREE.CanvasTexture(c));
}
const MAT = {};
function M(light){ const k = light ? 'l' : 'd'; return MAT[k] || (MAT[k] = mats(light)); }
function isLight(el){
  const s = el && el.closest('.sec'); if (!s) return false;
  const m = getComputedStyle(s).backgroundColor.match(/[\d.]+/g); if (!m) return false;
  return (.2126 * m[0] + .7152 * m[1] + .0722 * m[2]) / 255 > .5;
}

// ---------------------------------------------------------------- small geometry helpers
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (rt, rb, h, m, s = 32) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, s), m);
const role = (mesh, r) => { mesh.userData.role = r; return mesh; };
function piece(E, obj, o = {}){
  // a part that assembles: it arrives from an offset (drop, rise or slide) and scales in, at its own delay
  obj.userData.to = { p: obj.position.clone(), r: obj.rotation.clone(), s: obj.scale.clone() };
  obj.userData.from = o.from || new THREE.Vector3(0, .5, 0);
  obj.userData.rot = o.rot || null;
  obj.userData.at = o.at != null ? o.at : E.pieces.length * (o.step || .08);
  obj.userData.dur = o.dur || .7;
  obj.userData.grow = o.grow || null;            // 'y' grows from the base instead of scaling evenly
  E.pieces.push(obj); E.root.add(obj);
  return obj;
}
function shadowUnder(E, w, d, y = 0){
  const s = role(new THREE.Mesh(new THREE.PlaneGeometry(w, d), E.M.shadow), 'shadow');
  s.rotation.x = -Math.PI / 2; s.position.y = y + .002; s.renderOrder = -1; E.root.add(s); return s;
}
function hoverable(mesh, text, go){ mesh.userData.tip = text; if (go) mesh.userData.go = go; return mesh; }

// ---------------------------------------------------------------- data from the page
const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
function sec(id){ return ((window.F && F.sections) || []).filter((s) => s.id === id)[0]; }
function lines(t){ return String(t || '').split('\n').map((x) => x.trim()).filter(Boolean); }
function careers(){
  // "Title | Org | Nov 2023 to present | ..." or "Jul to Nov 2023"
  const s = sec('exp-career'); const out = [];
  lines(s && s.items).forEach((l) => {
    const c = l.split('|').map((x) => x.trim()), p = (c[2] || '').toLowerCase();
    const m = p.match(/([a-z]{3})[a-z]*\s*(\d{4})?\s+to\s+(present|([a-z]{3})[a-z]*\s*(\d{4}))/);
    if (!m) return;
    const y2 = m[3] === 'present' ? null : +m[5], y1 = +(m[2] || m[5]);
    const a = y1 + MON[m[1]] / 12, b = y2 == null ? new Date().getFullYear() + new Date().getMonth() / 12 : y2 + (MON[m[4]] + 1) / 12;
    out.push({ title: c[0], org: c[1], when: c[2], a, b, cur: m[3] === 'present' });
  });
  return out.sort((x, y) => x.a - y.a);
}
function badgesOf(el){
  return [...el.closest('.sec').querySelectorAll('.badge')].map((b) => ({
    t: (b.querySelector('b') || {}).textContent || '', y: ((b.querySelector('time') || {}).textContent || '').trim()
  })).filter((x) => x.t);
}
function byYear(){
  const n = {};
  (window.DATA || []).forEach((d) => { const y = +(d.year || String(d.date || '').slice(-4)); if (y > 2000) n[y] = (n[y] || 0) + 1; });
  return Object.keys(n).map(Number).sort().map((y) => ({ y, n: n[y] }));
}

// ---------------------------------------------------------------- emblems
// each returns { root, pieces, view:{ w, h, dir, y, fov }, update?(E, t) }
const KIND = {
  // Home and Programmes "in numbers": one bronze marker under each figure; they light in turn as the counters
  // finish. Equal heights: they mark the figures, they do not chart them.
  markers(E){
    const n = Math.max(1, E.el.closest('.sec').querySelectorAll('.nums > div').length);
    for (let i = 0; i < n; i++){
      const g = new THREE.Group(); g.position.x = (i + .5) - n / 2; g.scale.setScalar(.85);
      const base = role(box(.3, .035, .16, E.M.stone), 'stone'); base.position.y = .018; g.add(base);
      const step = role(box(.12, .03, .1, E.M.stone), 'stone'); step.position.y = .05; g.add(step);
      const col = role(box(.045, .26, .045, E.M.bronze), 'bronze'); col.position.y = .195; g.add(col);
      const cap = role(box(.075, .012, .075, E.M.bronzeDim), 'bronzeDim'); cap.position.y = .332; g.add(cap);
      const line = role(box(.9, .004, .004, E.M.bronzeDim), 'bronzeDim'); line.position.set(0, .006, .11); g.add(line);
      g.userData.cap = cap; g.userData.lit = .7 + i * .3;
      const label = E.el.closest('.sec').querySelectorAll('.nums > div strong')[i];
      hoverable(col, label ? label.textContent : '');
      piece(E, g, { from: new THREE.Vector3(0, -.45, 0), at: .05 + i * .08, dur: .55 });
    }
    E.view = { w: n * 1.0, h: .5, dir: [0, .2, 1], y: .2, fov: 5, fitW: true };
    E.update = (E, t) => E.pieces.forEach((g) => {
      const on = t > g.userData.lit; const want = on ? 'glow' : 'bronzeDim';
      if (g.userData.cap.userData.role !== want){ g.userData.cap.userData.role = want; g.userData.cap.material = E.M[want]; }
    });
    E.busyFor = .7 + n * .3 + .2;
  },

  // Core capabilities, one emblem per column: layered plates locking together (systems), a tangled thread
  // drawing straight (process improvement), a frame rising floor by floor (projects and initiatives).
  caps(E){
    const k = +E.el.dataset.i || 0;
    if (k === 0){
      // four thin plates held apart by slender bronze posts: separate procedures becoming one system
      const P = 1.5, D = 1.05;
      for (let i = 0; i < 4; i++){
        const top = i === 3, p = role(box(P, .028, D, top ? E.M.bronze : E.M.stone), top ? 'bronze' : 'stone');
        p.position.y = .06 + i * .2; piece(E, p, { from: new THREE.Vector3((i % 2 ? .9 : -.9), 0, 0), rot: new THREE.Euler(0, .7 * (i % 2 ? 1 : -1), 0), at: .05 + i * .1, dur: .6 });
      }
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach((c, i) => { const post = role(box(.03, .62, .03, E.M.bronze), 'bronze'); post.position.set(c[0] * (P / 2 - .08), .37, c[1] * (D / 2 - .08)); piece(E, post, { grow: 'y', from: new THREE.Vector3(), at: .45 + i * .04, dur: .4 }); });
      const edge = role(box(P, .006, .02, E.M.glow), 'glow'); edge.position.set(0, .676, D / 2); piece(E, edge, { from: new THREE.Vector3(0, 0, 0), at: .75, dur: .3 });
      shadowUnder(E, 2.4, 1.8, 0);
      E.view = { w: 2.1, h: 1.3, dir: [.95, .7, 1], y: .34, fov: 24 };
    } else if (k === 1){
      // before and after: a faint tangled path stays behind; the working path draws itself straight
      const N = 90, pts = [];
      for (let i = 0; i <= N; i++) pts.push(new THREE.Vector3(-1.1 + 2.2 * i / N, 0, 0));
      const tangle = (x) => [Math.sin(x * 3.3 + .6) * .32 + Math.sin(x * 8.1) * .12, Math.cos(x * 2.7) * .3];
      const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N, .04, 10, false);
      const ghostPts = pts.map((p) => { const t = tangle(p.x); return new THREE.Vector3(p.x, t[0], t[1]); });
      const ghost = role(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ghostPts), N, .014, 6, false), E.M.bronzeDim), 'bronzeDim'); E.root.add(ghost);
      const mat = E.M.glow.clone();
      const u = { uK: { value: 0 } };
      mat.onBeforeCompile = (sh) => { sh.uniforms.uK = u.uK; sh.vertexShader = 'uniform float uK;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nfloat q=(1.-uK); transformed.y += q*(sin(position.x*3.3+.6)*.32+sin(position.x*8.1)*.12); transformed.z += q*(cos(position.x*2.7)*.3);'); };
      const m = new THREE.Mesh(tube, mat); m.userData.role = 'thread'; E.root.add(m);
      E.beads = [-1.1, 0, 1.1].map((x, i) => { const b = role(cyl(.075, .075, .05, E.M.bronze, 28), 'bronze'); b.rotation.z = Math.PI / 2; b.position.x = x; return piece(E, b, { from: new THREE.Vector3(0, .3, 0), at: .05 + i * .08, dur: .5 }); });
      E.update = (E, t) => {
        const kk = ease((t - .35) / .9); u.uK.value = kk;
        E.beads.forEach((b) => { const x = b.userData.to.p.x, q = 1 - kk, tt = tangle(x); b.userData.to.p.y = q * tt[0]; b.userData.to.p.z = q * tt[1]; });
      };
      E.busyFor = 1.4;
      E.view = { w: 2.6, h: .95, dir: [0, .42, 1], y: 0, fov: 24 };
    } else {
      // a structural frame: four columns, perimeter beams and floor plates, built up in turn
      const X = .5, Z = .38, FL = 4, FH = .3;
      [[-X, -Z], [X, -Z], [-X, Z], [X, Z]].forEach((c, i) => { const p = role(box(.07, FL * FH + .05, .07, E.M.bronze), 'bronze'); p.position.set(c[0], (FL * FH + .05) / 2, c[1]); piece(E, p, { grow: 'y', from: new THREE.Vector3(), at: .03 * i, dur: .45 }); });
      for (let f = 0; f < FL; f++){
        const y = .04 + f * FH;
        const s = role(box(2 * X + .14, .05, 2 * Z + .14, f === FL - 1 ? E.M.bronze : E.M.stone), f === FL - 1 ? 'bronze' : 'stone'); s.position.y = y;
        piece(E, s, { from: new THREE.Vector3(0, -.25, 0), at: .2 + f * .1, dur: .45 });
        if (f){ [[0, -Z - .07, 2 * X + .14, .03], [0, Z + .07, 2 * X + .14, .03]].forEach((b) => { const bm = role(box(b[2], .04, b[3], E.M.bronzeDim), 'bronzeDim'); bm.position.set(b[0], y - .045, b[1]); piece(E, bm, { from: new THREE.Vector3(0, -.2, 0), at: .25 + f * .1, dur: .4 }); }); }
      }
      shadowUnder(E, 2, 1.7, 0);
      E.view = { w: 1.7, h: 1.6, dir: [.85, .5, 1], y: .6, fov: 24 };
    }
  },

  // Experience: the career rail. One block per role, placed and sized by its real dates on a time axis;
  // the current role is the bronze block at the end, and a light runs along the rail to the present.
  rail(E){
    const C = careers(); if (!C.length) return;
    const a0 = Math.floor(C[0].a), a1 = Math.max(...C.map((c) => c.b)) + .1, L = E.big ? 7 : 5.8, X = (y) => -L / 2 + (y - a0) / (a1 - a0) * L;
    const rod = role(cyl(.018, .018, L + .25, E.M.bronzeDim, 16), 'bronzeDim'); rod.rotation.z = Math.PI / 2; rod.position.y = .16; piece(E, rod, { from: new THREE.Vector3(-1, 0, 0), at: 0, dur: .5 });
    const bed = role(box(L + .4, .03, .42, E.M.stone), 'stone'); bed.position.y = -.015; piece(E, bed, { from: new THREE.Vector3(0, -.2, 0), at: 0, dur: .5 });
    for (let y = a0; y <= Math.floor(a1); y++){
      const tk = role(box(.012, .012, .42, E.M.bronzeDim), 'bronzeDim'); tk.position.set(X(y), .006, 0); hoverable(tk, String(y)); piece(E, tk, { from: new THREE.Vector3(0, .1, 0), at: .1, dur: .3 });
    }
    C.forEach((c, i) => {
      const w = Math.max(.1, X(c.b) - X(c.a)), x = X(c.a) + w / 2;
      const g = new THREE.Group(); g.position.set(x, .16, 0);
      const body = role(box(Math.max(.02, w - .07), .2, .2, c.cur ? E.M.plum : E.M.graphite), c.cur ? 'plum' : 'graphite'); g.add(body);
      [-1, 1].forEach((s) => { const cap = role(box(.035, .26, .26, E.M.bronze), 'bronze'); cap.position.x = s * (w / 2 - .017); g.add(cap); });
      if (c.cur){ const top = role(box(Math.max(.02, w - .07), .008, .2, E.M.glow), 'glow'); top.position.y = .104; g.add(top); }
      g.children.forEach((m) => hoverable(m, c.title + ' · ' + c.org + ' · ' + c.when));
      piece(E, g, { from: new THREE.Vector3(0, .35, 0), at: .2 + i * .1, dur: .5 });
    });
    const spark = role(new THREE.Mesh(new THREE.SphereGeometry(.035, 16, 10), E.M.glow), 'glow'); spark.position.set(-L / 2, .16, .14); E.root.add(spark);
    E.update = (E, t) => { const k = ease((t - .3) / 1.1); spark.position.x = -L / 2 + k * (X(a1 - .1) + L / 2); spark.visible = k > .001 && k < .999; };
    E.busyFor = 1.5;
    shadowUnder(E, L + 1.2, 1.1, -.03);
    E.view = { w: L + .4, h: .6, dir: [-.12, .42, 1], y: .14, fov: E.big ? 16 : 15 };
  },

  // Projects: a dossier. One sheet for each written case study, fanned in a folder; each sheet carries a
  // photograph frame and an index tab. Pointing lifts a sheet; selecting it opens that case study.
  dossier(E){
    const view = E.el.closest('.view'), arts = view ? [...view.querySelectorAll('article.proj')] : [];
    const P = arts.map((a) => ({ title: ((a.querySelector('h3') || {}).textContent || '').trim(), el: a }));
    const n = Math.max(1, Math.min(6, P.length || 3));
    const folder = role(box(3.1, .07, 2.1, E.M.plum), 'plum'); folder.position.y = -.04; piece(E, folder, { from: new THREE.Vector3(0, -.3, 0), at: 0, dur: .7 });
    shadowUnder(E, 4, 3, -.08);
    for (let i = 0; i < n; i++){
      const g = new THREE.Group();
      const sh = role(box(2.5, .016, 1.72, E.M.paper), 'paper'); g.add(sh);
      const ph = role(box(1, .004, .7, E.M.ink), 'ink'); ph.position.set(-.55, .011, -.2); g.add(ph);
      for (let r = 0; r < 4; r++){ const ln = role(box(.9, .003, .035, E.M.bronzeDim), 'bronzeDim'); ln.position.set(.6, .01, -.45 + r * .16); g.add(ln); }
      const tab = role(box(.32, .02, .14, E.M.bronze), 'bronze'); tab.position.set(-1.05 + i * (2.1 / Math.max(1, n - 1)), 0, -.91); g.add(tab);
      g.position.set((i - (n - 1) / 2) * .12, .02 + i * .035, (i - (n - 1) / 2) * .1); g.rotation.y = (i - (n - 1) / 2) * .07;
      const title = P[i] ? P[i].title : '';
      g.children.forEach((c) => hoverable(c, title, P[i] ? { el: P[i].el } : null));
      g.userData.lift = 0; g.userData.sheet = true;
      piece(E, g, { from: new THREE.Vector3(0, .9, -.3), rot: new THREE.Euler(-.35, 0, 0), at: .2 + i * .09, dur: .55 });
    }
    const clip = role(box(.08, .05, .5, E.M.bronze), 'bronze'); clip.position.set(.9, .05 + n * .035 + .02, -.7); piece(E, clip, { from: new THREE.Vector3(0, .4, 0), at: .45 + n * .16, dur: .5 });
    E.view = { w: 3.7, h: 2.3, dir: [0, 1.25, 1], y: -.05, fov: 24 };
  },

  // Achievements: the archive. One column per year, one thin slab for every logged entry (the real
  // counts), each year standing on a bronze marker. Pointing at a column gives the year and its count.
  archive(E){
    const Y = byYear(); if (!Y.length) return;
    const total = Y.reduce((a, y) => a + y.n, 0), cw = .028, yg = .16, L = total * cw + (Y.length - 1) * yg;
    const tray = role(box(L + .4, .05, .62, E.M.stone), 'stone'); tray.position.y = -.025; piece(E, tray, { from: new THREE.Vector3(0, -.2, 0), at: 0, dur: .5 });
    [-1, 1].forEach((s) => { const side = role(box(L + .4, .12, .025, E.M.bronzeDim), 'bronzeDim'); side.position.set(0, .04, s * .3); piece(E, side, { from: new THREE.Vector3(0, -.15, 0), at: .05, dur: .4 }); });
    shadowUnder(E, L + 1.2, 1.3, -.05);
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(cw * .72, .42, .5), E.M.paper, total); im.userData.role = 'paper'; im.count = total; E.root.add(im);
    const list = []; let x = -L / 2;
    Y.forEach((y, i) => {
      const x0 = x;
      const div = role(box(.012, .52, .54, E.M.bronze), 'bronze'); div.position.set(x0 - yg / 2 + .02, .26, 0);
      if (i) piece(E, div, { from: new THREE.Vector3(0, .3, 0), at: .1 + i * .03, dur: .35 });
      const tab = role(box(.11, .07, .012, E.M.bronze), 'bronze'); tab.position.set(x0 + .04, .52, .26); hoverable(tab, y.y + ' · ' + y.n + (y.n === 1 ? ' entry' : ' entries')); piece(E, tab, { from: new THREE.Vector3(0, .2, 0), at: .15 + i * .03, dur: .35 });
      for (let j = 0; j < y.n; j++){ list.push({ x: x + cw / 2, at: .2 + list.length * .008 }); x += cw; }
      const hit = new THREE.Mesh(new THREE.BoxGeometry(y.n * cw + .06, .5, .52), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.set(x0 + (y.n * cw) / 2, .23, 0); hoverable(hit, y.y + ' · ' + y.n + (y.n === 1 ? ' entry' : ' entries')); E.root.add(hit);
      x += yg;
    });
    const tm = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    E.update = (E, t) => { list.forEach((d, i) => { const a = ease((t - d.at) / .35); p.set(d.x, .23 + (1 - a) * .35, 0); sc.setScalar(Math.max(.001, a)); tm.compose(p, q, sc); im.setMatrixAt(i, tm); }); im.instanceMatrix.needsUpdate = true; };
    E.busyFor = .2 + total * .008 + .5;
    E.view = { w: L + .5, h: 1, dir: [-.3, .75, 1], y: .2, fov: 20 };
  },

  // Profile and Meet: an architectural frame around the real portrait (the photograph stays in the page,
  // in front): two slender bronze posts, a lintel, a smoked glass pane set back, and a low rose light.
  frame(E){
    const r = E.el.getBoundingClientRect(), a = r.width / Math.max(1, r.height), hgt = 3, wid = hgt * a;
    const pw = wid * .7, ph = hgt * .72;
    [-1, 1].forEach((s, i) => { const p = role(box(.05, ph + .5, .05, E.M.bronze), 'bronze'); p.position.set(s * (pw / 2 + .16), 0, -.1); piece(E, p, { grow: 'y', from: new THREE.Vector3(), at: .1 + i * .12, dur: .8 }); });
    const lin = role(box(pw + .5, .05, .05, E.M.bronze), 'bronze'); lin.position.set(0, ph / 2 + .25, -.1); piece(E, lin, { from: new THREE.Vector3(0, .6, 0), at: .5, dur: .7 });
    const gl = role(new THREE.Mesh(new THREE.PlaneGeometry(pw + .2, ph + .2), E.M.glass), 'glass'); gl.position.set(.22, -.18, -.45); piece(E, gl, { from: new THREE.Vector3(.8, 0, 0), at: .7, dur: .9 });
    const sill = role(box(pw + .6, .04, .3, E.M.stone), 'stone'); sill.position.set(0, -ph / 2 - .25, 0); piece(E, sill, { from: new THREE.Vector3(0, -.3, 0), at: .25, dur: .6 });
    const lg = role(new THREE.Mesh(new THREE.PlaneGeometry(pw + .4, .5), E.M.glowSoft), 'glowSoft'); lg.position.set(0, -ph / 2 - .5, -.3); piece(E, lg, { from: new THREE.Vector3(0, -.2, 0), at: .9, dur: 1 });
    E.view = { w: wid, h: hgt, dir: [0, 0, 1], y: 0, fov: 22, flat: true };
    E.parallax = .35;
  },

  // CTA and Contact: the light beacon, a quiet echo of the opening rocket and the Stage 05 pavilion.
  beacon(E){
    const h = E.behind ? 3.4 : 2.1;
    if (!E.behind){ const pl = role(cyl(.62, .7, .1, E.M.stone, 48), 'stone'); pl.position.y = .05; piece(E, pl, { from: new THREE.Vector3(0, -.3, 0), at: 0, dur: .5 }); shadowUnder(E, 2.4, 2.4, 0); }
    if (!E.behind) [.5, .38, .26].forEach((r, i) => { const ring = role(new THREE.Mesh(new THREE.TorusGeometry(r, .018, 10, 64), E.M.bronze), 'bronze'); ring.rotation.x = Math.PI / 2; ring.position.y = .12 + i * .05; piece(E, ring, { from: new THREE.Vector3(0, .5, 0), at: .2 + i * .14, dur: .6 }); });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(E.behind ? .1 : .05, E.behind ? .16 : .09, h, 24, 1, true), new THREE.ShaderMaterial({
      uniforms: { uK: { value: 0 }, uC: { value: new THREE.Color(E.light ? 0xa2416f : 0xffd2e2) }, uL: { value: E.light ? 1 : 0 }, uB: { value: E.behind ? .45 : 0 } },
      vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform float uK,uL,uB; uniform vec3 uC; varying vec2 vU; void main(){ float v=vU.y; float a=smoothstep(uK,uK-.25,v)*(1.-v*.85)*smoothstep(0.,uB+.001,v); if(a<.003) discard; gl_FragColor=uL>.5? vec4(uC*a*.8, a*.8) : vec4(uC*a*1.6, a); }',
      transparent: true, depthWrite: false, blending: E.light ? THREE.NormalBlending : THREE.AdditiveBlending, side: THREE.DoubleSide
    }));
    beam.position.y = .15 + h / 2; E.root.add(beam);
    if (!E.behind){ const core = role(new THREE.Mesh(new THREE.SphereGeometry(.07, 20, 12), E.M.glow), 'glow'); core.position.y = .2; piece(E, core, { from: new THREE.Vector3(0, 0, 0), at: .6, dur: .5 }); }
    E.update = (E, t) => { beam.material.uniforms.uK.value = 1.25 * ease((t - .35) / 1.1); };
    E.busyFor = 1.5;
    E.view = E.behind ? { w: 2.2, h: h + .6, dir: [0, .32, 1], y: h / 2, fov: 24, flat: true } : { w: 3.2, h: h + .4, dir: [0, .42, 1], y: h / 2 - .1, fov: 22 };
  },

  // Journal and research: an open folio; pages turn one after another, and rose threads run across the
  // left-hand page (connected notes). One page for each item shown in the section (at most six).
  folio(E){
    const n = Math.max(2, Math.min(6, E.el.closest('.sec').querySelectorAll('.card, .badge').length || 3));
    const cov = (s) => { const c = role(box(1.25, .04, 1.6, E.M.plum), 'plum'); c.position.set(s * .64, 0, 0); c.rotation.z = -s * .08; return c; };
    piece(E, cov(-1), { from: new THREE.Vector3(-.4, -.2, 0), at: 0, dur: .6 }); piece(E, cov(1), { from: new THREE.Vector3(.4, -.2, 0), at: .05, dur: .6 });
    shadowUnder(E, 3.4, 2.4, -.05);
    const lp = role(box(1.15, .01, 1.5, E.M.paper), 'paper'); lp.position.set(-.6, .06, 0); lp.rotation.z = .08; piece(E, lp, { from: new THREE.Vector3(0, .3, 0), at: .2, dur: .6 });
    for (let r = 0; r < 5; r++){ const ln = role(box(.8 - (r % 2) * .25, .004, .03, E.M.glow), 'glow'); ln.position.set(-.62 - (r % 2) * .1, .075 + .05 * .08 * (5 - r), -.5 + r * .24); ln.rotation.z = .08; piece(E, ln, { from: new THREE.Vector3(-.3, 0, 0), at: .5 + r * .12, dur: .5 }); }
    E.turn = [];
    for (let i = 0; i < n; i++){
      const pv = new THREE.Group(); pv.position.set(0, .07 + i * .006, 0);
      const pg = role(box(1.15, .008, 1.5, E.M.paper), 'paper'); pg.position.x = .58; pv.add(pg); pv.rotation.z = -.08;
      E.root.add(pv); E.turn.push({ pv, at: .45 + i * .16 });
    }
    E.update = (E, t) => E.turn.forEach((p, i) => { const k = ease((t - p.at) / .5); p.pv.rotation.z = -.08 + k * (Math.PI - .16 - (n - i) * .012); p.pv.visible = t > .3; });
    E.busyFor = .45 + n * .16 + .6;
    E.view = { w: 3.2, h: 2, dir: [0, 1.1, 1], y: 0, fov: 24 };
  },

  // Education and certifications: credential panels in the order they were earned, all the same size
  // (no ranking), each a bronze-edged panel standing on a time line. Pointing shows the credential.
  panels(E){
    let B = badgesOf(E.el); if (!B.length) return;
    B = B.slice(0, 10).map((b, i) => ({ ...b, k: parseInt(b.y, 10) || 9999, i })).sort((a, b) => a.k - b.k || a.i - b.i);
    const n = B.length, gap = Math.min(.82, 6 / n), L = n * gap;
    const line = role(box(L + .4, .035, .3, E.M.stone), 'stone'); line.position.y = -.02; piece(E, line, { from: new THREE.Vector3(-.8, 0, 0), at: 0, dur: .7 });
    shadowUnder(E, L + 1.2, 1.1, -.04);
    B.forEach((b, i) => {
      const g = new THREE.Group(); g.position.set((i - (n - 1) / 2) * gap, .34, 0); g.rotation.x = -.06;
      const pane = role(box(gap * .76, .56, .008, E.M.glass), 'glass'); g.add(pane);
      const top = role(box(gap * .76, .008, .012, E.M.bronze), 'bronze'); top.position.y = .28; g.add(top);
      const foot = role(box(gap * .76, .008, .012, E.M.bronze), 'bronze'); foot.position.y = -.28; g.add(foot);
      for (let r = 0; r < 3; r++){ const ln = role(box(gap * (.5 - r * .1), .01, .004, E.M.bronzeDim), 'bronzeDim'); ln.position.set(0, .12 - r * .07, .006); g.add(ln); }
      const seal = role(new THREE.Mesh(new THREE.CircleGeometry(.045, 24), E.M.glow), 'glow'); seal.position.set(0, -.15, .006); g.add(seal);
      g.children.forEach((c) => hoverable(c, b.t + (b.y ? ' · ' + b.y : '')));
      piece(E, g, { from: new THREE.Vector3(0, .25, 0), at: .1 + i * .06, dur: .5 });
    });
    E.view = { w: L + .5, h: 1, dir: [-.15, .28, 1], y: .3, fov: 18 };
  },

  // Awards: engraved recognition plates on a ledge, one for each award listed; a light passes once.
  plates(E){
    const B = badgesOf(E.el).slice(0, 6); if (!B.length) return;
    const n = B.length, gap = 1.15;
    const ledge = role(box(n * gap + .3, .025, .22, E.M.stone), 'stone'); piece(E, ledge, { from: new THREE.Vector3(0, -.3, 0), at: 0, dur: .6 });
    shadowUnder(E, n * gap + 1, 1, -.03);
    B.forEach((b, i) => {
      const g = new THREE.Group(); g.position.set((i - (n - 1) / 2) * gap, .36, -.05); g.rotation.x = -.1;
      const pl = role(box(.95, .6, .014, E.M.bronze), 'bronze'); g.add(pl);
      const inset = role(box(.84, .49, .004, E.M.graphite), 'graphite'); inset.position.z = .009; g.add(inset);
      for (let r = 0; r < 3; r++){ const ln = role(box(.5 - r * .12, .014, .003, E.M.bronzeDim), 'bronzeDim'); ln.position.set(0, .1 - r * .085, .012); g.add(ln); }
      g.children.forEach((c) => hoverable(c, b.t + (b.y ? ' · ' + b.y : '')));
      piece(E, g, { from: new THREE.Vector3(0, .3, .1), at: .1 + i * .08, dur: .55 });
    });
    const sweep = role(new THREE.Mesh(new THREE.PlaneGeometry(.12, .8), E.M.glowSoft), 'glowSoft'); sweep.position.set(-9, .38, .03); E.root.add(sweep);
    E.update = (E, t) => { const k = (t - .6) / 1.1; sweep.visible = k > 0 && k < 1; sweep.position.x = -(n * gap) / 2 + k * n * gap; };
    E.busyFor = 1.8;
    E.view = { w: n * gap + .2, h: .95, dir: [0, .25, 1], y: .36, fov: 20 };
  }
};

// ---------------------------------------------------------------- slots
function build(S){
  const light = isLight(S.el);
  const E = { el: S.el, root: new THREE.Group(), pieces: [], M: M(light), light, big: S.el.classList.contains('big'), behind: S.el.classList.contains('behind'), page: (S.el.closest('.view') || {}).id ? S.el.closest('.view').id.slice(2) : '' };
  try { KIND[S.kind](E); } catch (e) { console.warn('amb', S.kind, e); }
  if (!E.view || !E.pieces.length && !E.update){ S.empty = true; return; }
  E.scene = new THREE.Scene(); E.scene.environment = env; E.scene.add(E.root);
  const key = new THREE.DirectionalLight(0xffe2d2, light ? 1.6 : 1.9); key.position.set(-3, 5, 4); E.scene.add(key);
  E.scene.add(new THREE.HemisphereLight(light ? 0xffffff : 0x8a5a72, light ? 0xd9ccd2 : 0x140b11, light ? .55 : .5));
  E.cam = new THREE.PerspectiveCamera(E.view.fov || 24, 1, .05, 100);
  E.hits = []; E.root.traverse((o) => { if (o.isMesh && o.userData.tip !== undefined) E.hits.push(o); });
  S.E = E; S.lightKey = light;
}
function placeCam(E, aspect){
  const v = E.view, c = E.cam, d = new THREE.Vector3(...v.dir).normalize();
  c.aspect = aspect; c.fov = v.fov || 24;
  const t = Math.tan(THREE.MathUtils.degToRad(c.fov / 2));
  const dist = v.fitW ? (v.w / 2) / (t * aspect) : Math.max((v.h / 2) / t, (v.w / 2) / (t * aspect)) * (v.flat ? 1 : 1.08) + (v.flat ? 0 : v.w * .25 * Math.abs(d.y));
  c.position.copy(d.multiplyScalar(dist)).add(new THREE.Vector3(0, v.y, 0));
  c.lookAt(0, v.y, 0); c.updateProjectionMatrix();
}
function assemble(E, t){
  let busy = false;
  E.pieces.forEach((o) => {
    const u = o.userData, k = (t - u.at) / u.dur, a = REDUCE ? 1 : ease(k), b = REDUCE ? 1 : back(k);
    if (!REDUCE && k < 1) busy = true;
    o.visible = REDUCE || k > 0;
    o.position.copy(u.to.p).addScaledVector(u.from, 1 - a);
    if (u.lift) o.position.y += u.lift;
    o.rotation.set(u.to.r.x + (u.rot ? u.rot.x * (1 - a) : 0), u.to.r.y + (u.rot ? u.rot.y * (1 - a) : 0), u.to.r.z + (u.rot ? u.rot.z * (1 - a) : 0));
    if (u.grow === 'y'){ o.scale.set(u.to.s.x, Math.max(.001, u.to.s.y * a), u.to.s.z); o.position.y = u.to.p.y * a + (u.lift || 0); }
    else o.scale.copy(u.to.s).multiplyScalar(Math.max(.001, Math.min(b, 1.06)));
  });
  return busy;
}

// ---------------------------------------------------------------- the thread and its section nodes
let SP; // { scene, cam, line, nodes: [{sec, mesh, core, btn, docY, on, at}], pulse }
const TH = {
  vertexShader: 'varying vec2 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xy; gl_Position=projectionMatrix*viewMatrix*w; }',
  fragmentShader: `
    uniform float uX, uTop, uBot, uLit, uPulse, uPA; uniform vec3 uBand[24]; uniform int uN;
    varying vec2 vP;
    void main(){
      float y=-vP.y; if(y<uTop||y>uBot) discard;
      float light=0.; for(int i=0;i<24;i++){ if(i>=uN) break; if(y>=uBand[i].x && y<uBand[i].y) light=uBand[i].z; }
      float dx=abs(vP.x-uX), core=smoothstep(1.3,.2,dx), halo=exp(-dx*.45)*.35;
      float lit=smoothstep(uLit+30.,uLit-10.,y), p=uPA*exp(-abs(y-uPulse)/34.);
      vec3 dimD=vec3(.5,.33,.42), litD=vec3(.98,.76,.86), dimL=vec3(.66,.55,.6), litL=vec3(.52,.2,.36);
      vec3 col=mix(mix(dimD,litD,lit),mix(dimL,litL,lit),light);
      float a=core*(mix(.6,1.,lit)+p) + halo*(.12+lit*.5+p*1.4)*(1.-light*.6);
      a*= smoothstep(uTop,uTop+60.,y)*smoothstep(uBot,uBot-60.,y);
      gl_FragColor=vec4(col*a + vec3(1.,.85,.92)*p*core*(1.-light), a);
    }`
};
function buildSpine(){
  const scene = new THREE.Scene(); scene.environment = env;
  const key = new THREE.DirectionalLight(0xffe2d2, 2); key.position.set(-1, 2, 3); scene.add(key);
  const cam = new THREE.OrthographicCamera(0, 1, 0, -1, -200, 200);
  const bands = Array.from({ length: 24 }, () => new THREE.Vector3());
  const mat = new THREE.ShaderMaterial({ ...TH, transparent: true, depthTest: false, depthWrite: false,
    uniforms: { uX: { value: 0 }, uTop: { value: 0 }, uBot: { value: 0 }, uLit: { value: -1 }, uPulse: { value: -999 }, uPA: { value: 0 }, uBand: { value: bands }, uN: { value: 0 } } });
  const line = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); line.frustumCulled = false; scene.add(line);
  SP = { scene, cam, line, mat, bands, nodes: [], pulse: null, ring: new THREE.TorusGeometry(7.5, 1.6, 12, 44), dot: new THREE.SphereGeometry(3, 16, 10) };
}
function threadX(){
  const w = document.querySelector('#app .view:not([hidden]) .sec:not(.type-hero):not(.type-system) > .w');
  if (!w) return 12;
  const r = w.getBoundingClientRect(), pad = parseFloat(getComputedStyle(w).paddingLeft) || 0;
  const left = r.left + pad;
  return left > 90 ? Math.round(left - 46) : 11;
}
function syncNodes(){
  // one node per section of the page on screen, except the opening landscape and the story
  if (!SP) return;
  const view = document.querySelector('#app .view:not([hidden])');
  const secs = view ? [...view.querySelectorAll('.sec')].filter((s) => !s.matches('.type-hero, .type-system')) : [];
  SP.nodes.forEach((n) => { if (!secs.includes(n.sec)){ SP.scene.remove(n.g); if (n.btn) n.btn.remove(); } });
  SP.nodes = secs.map((s) => SP.nodes.find((n) => n.sec === s) || makeNode(s));
  SP.x = threadX(); layoutNodes();
}
function makeNode(s){
  const light = isLight(s), m = M(light);
  const g = new THREE.Group();
  const ring = new THREE.Mesh(SP.ring, m.bronze); ring.userData.role = 'bronze'; g.add(ring);
  const core = new THREE.Mesh(SP.dot, m.bronzeDim); core.userData.role = 'bronzeDim'; g.add(core);
  g.scale.setScalar(innerWidth < 700 ? .62 : 1);
  SP.scene.add(g);
  const name = s.getAttribute('data-h') || (s.querySelector('h1,h2') || {}).textContent || '';
  let btn = null;
  const w = s.querySelector(':scope > .w');
  if (name && w){
    btn = document.createElement('button'); btn.type = 'button'; btn.className = 'amb-node'; btn.tabIndex = -1; btn.setAttribute('aria-hidden', 'true');
    btn.innerHTML = '<span>' + name.replace(/[<&]/g, (c) => c === '<' ? '&lt;' : '&amp;') + '</span>';
    btn.addEventListener('click', () => s.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'start' }));
    w.appendChild(btn);
  }
  return { sec: s, g, ring, core, btn, light, on: false, at: 0 };
}
function layoutNodes(){
  if (!SP) return;
  const sy = scrollY;
  SP.nodes.forEach((n) => {
    const h = n.sec.querySelector('.amb-slot:not(.behind), h1, h2, h3');
    const r = (h || n.sec).getBoundingClientRect();
    n.docY = (h ? r.top + Math.min(r.height, 120) / 2 : r.top + 90) + sy;
    n.top = n.sec.getBoundingClientRect().top + sy; n.bot = n.top + n.sec.offsetHeight;
    if (n.btn){ const w = n.btn.parentNode.getBoundingClientRect(); n.btn.style.left = (SP.x - w.left) + 'px'; n.btn.style.top = (n.docY - sy - w.top) + 'px'; }
  });
}
function drawSpine(t){
  if (!SP || !SP.nodes.length) return false;
  const sy = scrollY, x = SP.x;
  let busy = false, last = null;
  SP.nodes.forEach((n) => {
    const y = n.docY - sy;
    if (!n.on && (y < H * .64 || REDUCE)){
      n.on = true; n.at = t;
      const prev = SP.nodes.filter((m) => m.on && m !== n && m.docY < n.docY).pop();
      if (!REDUCE && y > -40) SP.pulse = { a: prev ? prev.docY : n.docY - 260, b: n.docY, t0: t };
    }
    if (n.on) last = n;
    const k = n.on ? (REDUCE ? 1 : ease((t - n.at) / .9)) : 0;
    if (n.on && k < 1) busy = true;
    const want = k > .35 ? 'glow' : 'bronzeDim';
    if (n.core.userData.role !== want){ n.core.userData.role = want; n.core.material = M(n.light)[want]; }
    n.g.position.set(x, -y, 0);
    n.ring.rotation.set(1.1 - k * .5, k * Math.PI * 1.5 + .6, 0);
    n.g.visible = y > -30 && y < H + 30;
  });
  const u = SP.mat.uniforms;
  u.uX.value = x; u.uTop.value = SP.nodes[0].docY - sy - 70; u.uBot.value = SP.nodes[SP.nodes.length - 1].docY - sy + 120;
  u.uLit.value = last ? last.docY - sy : -1e4;
  if (SP.pulse){
    const k = (t - SP.pulse.t0) / .9;
    if (k >= 1) SP.pulse = null; else { busy = true; u.uPulse.value = SP.pulse.a + (SP.pulse.b - SP.pulse.a) * ease(k) - sy; u.uPA.value = Math.sin(Math.PI * clamp(k)) * 1.2; }
  }
  if (!SP.pulse) u.uPA.value = 0;
  let nb = 0;
  SP.nodes.forEach((n) => { if (nb < 24 && n.bot - sy > 0 && n.top - sy < H){ SP.bands[nb++].set(n.top - sy, n.bot - sy, n.light ? 1 : 0); } });
  u.uN.value = nb;
  SP.line.position.set(x, -H / 2, 0); SP.line.scale.set(16, H, 1);
  SP.cam.right = W; SP.cam.bottom = -H; SP.cam.updateProjectionMatrix();
  R.setViewport(0, 0, W, H); R.setScissorTest(false);
  R.toneMappingExposure = 1.1;
  R.render(SP.scene, SP.cam);
  return busy;
}

// ---------------------------------------------------------------- frame loop (draws only when something changed)
function storyCovers(){
  const st = document.querySelector('#app .view:not([hidden]) .story.live .story-pin');
  if (!st) return false;
  const r = st.getBoundingClientRect(); return r.top < 100 && r.bottom >= H - 2;
}
function resize(){
  const w = innerWidth, h = innerHeight;
  if (w === W && h === H) return;
  W = w; H = h; R.setSize(W, H, false); dirty = true;
  if (SP){ SP.x = threadX(); layoutNodes(); }
}
function frame(){
  requestAnimationFrame(frame);
  if (document.hidden) return;
  resize();
  if (scrollY !== lastScroll){ lastScroll = scrollY; dirty = true; }
  const tk = theme(); if (tk !== themeKey){ const first = !themeKey; themeKey = tk; if (!first) setTimeout(() => { retheme(); dirty = true; }, 450); }
  if (!dirty) return;
  dirty = false;
  R.info.reset(); R.setScissorTest(false); R.setViewport(0, 0, W, H); R.clear();
  if (storyCovers()) return;
  const t = now();
  if (drawSpine(t)) dirty = true;
  for (const S of slots){
    if (S.empty || !S.el.isConnected || !S.el.offsetParent) continue;
    const r = S.el.getBoundingClientRect();
    if (r.bottom < -40 || r.top > H + 40 || r.width < 8 || r.height < 8) continue;
    if (!S.E){ build(S); if (S.empty) continue; }
    const E = S.E;
    if (S.t0 == null && r.top < H * .86) S.t0 = REDUCE ? -99 : t + .05;
    const et = S.t0 == null ? -1 : t - S.t0;
    let busy = assemble(E, et);
    if (E.update) E.update(E, et);
    if (E.busyFor && et < E.busyFor) busy = true;
    // pointer and scroll give every emblem its depth: it turns a little toward the pointer and with the scroll
    const sc = (r.top + r.height / 2) / H - .5;
    const hx = S.hover ? (mouse.x - r.left) / r.width - .5 : (mouse.cx - .5) * .4, hy = S.hover ? (mouse.y - r.top) / r.height - .5 : (mouse.cy - .5) * .3;
    const ry = REDUCE ? 0 : hx * (E.parallax || .5) - sc * .22, rx = REDUCE ? 0 : hy * (E.parallax ? E.parallax * .6 : .22);
    E.ry = E.ry == null ? ry : E.ry + (ry - E.ry) * .14; E.rx = E.rx == null ? rx : E.rx + (rx - E.rx) * .14;
    if (Math.abs(ry - E.ry) > .001 || Math.abs(rx - E.rx) > .001) busy = true;
    E.root.rotation.set(E.rx, E.ry, 0);
    E.pieces.forEach((o) => { if (o.userData.sheet){ const want = S.hot && S.hot.parent === o ? .14 : 0; o.userData.lift = (o.userData.lift || 0) + (want - (o.userData.lift || 0)) * .2; if (Math.abs(want - o.userData.lift) > .002) busy = true; } });
    placeCam(E, r.width / r.height);
    const x = Math.round(r.left), y = Math.round(H - r.bottom), w = Math.round(r.width), h = Math.round(r.height);
    R.setScissorTest(true); R.setScissor(x, y, w, h); R.setViewport(x, y, w, h);
    R.toneMappingExposure = E.M.exposure;
    R.render(E.scene, E.cam);
    if (busy) dirty = true;
  }
}

// ---------------------------------------------------------------- pointer: hover notes and selection
function slotAt(x, y){
  for (const S of slots){ if (!S.E || !S.el.offsetParent) continue; const r = S.el.getBoundingClientRect(); if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return { S, r }; }
  return null;
}
function pick(S, r, x, y){
  v2.set((x - r.left) / r.width * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(v2, S.E.cam);
  const h = ray.intersectObjects(S.E.hits, false).find((i) => i.object.userData.tip);
  return h ? h.object : null;
}
function onMove(e){
  mouse.x = e.clientX; mouse.y = e.clientY; mouse.cx = e.clientX / W; mouse.cy = e.clientY / H; dirty = true;
  const hit = slotAt(e.clientX, e.clientY);
  slots.forEach((S) => { const on = hit && hit.S === S; if (S.hover !== on){ S.hover = on; if (!on) S.hot = null; } });
  if (!hit){ tip.classList.remove('on'); document.body.style.cursor = ''; return; }
  const o = pick(hit.S, hit.r, e.clientX, e.clientY); hit.S.hot = o;
  if (o && o.userData.tip){
    tip.textContent = o.userData.tip; tip.classList.add('on');
    const tx = Math.min(e.clientX + 16, W - tip.offsetWidth - 12); tip.style.transform = 'translate(' + tx + 'px,' + (e.clientY + 18) + 'px)';
    document.body.style.cursor = o.userData.go ? 'pointer' : '';
  } else { tip.classList.remove('on'); document.body.style.cursor = ''; }
}
function onClick(e){
  const hit = slotAt(e.clientX, e.clientY); if (!hit) return;
  const o = pick(hit.S, hit.r, e.clientX, e.clientY);
  if (o && o.userData.go && o.userData.go.el){ const el = o.userData.go.el, a = el.querySelector('a.lmore'); if (a) a.click(); else el.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'start' }); }
}

// ---------------------------------------------------------------- theme (light and dark sections swap materials)
function theme(){ return (document.documentElement.getAttribute('data-theme') || '') + '|' + (document.documentElement.className || ''); }
function retheme(){
  slots.forEach((S) => { if (!S.E) return; const l = isLight(S.el); if (l !== S.lightKey){ S.E = null; S.empty = false; } });
  if (SP){ SP.nodes.forEach((n) => { const l = isLight(n.sec); if (l !== n.light){ n.light = l; const m = M(l); n.ring.material = m.bronze; n.core.material = m[n.core.userData.role] || m.bronzeDim; } }); }
}

// ---------------------------------------------------------------- mount (called after every render of the page)
function mount(){
  if (!R){
    canvas = document.createElement('canvas'); canvas.id = 'amb'; canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    try {
      R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    } catch (e) { canvas.remove(); return; }
    R.setPixelRatio(DPR); R.setClearColor(0x000000, 0); R.autoClear = false; R.info.autoReset = false;
    R.toneMapping = THREE.ACESFilmicToneMapping; R.outputColorSpace = THREE.SRGBColorSpace;
    env = studioEnv(R);
    tip = document.createElement('div'); tip.className = 'amb-tip'; tip.setAttribute('aria-hidden', 'true'); document.body.appendChild(tip);
    buildSpine();
    addEventListener('pointermove', onMove, { passive: true });
    addEventListener('click', onClick);
    addEventListener('resize', () => { dirty = true; });
    addEventListener('hashchange', () => setTimeout(rescan, 60));
    addEventListener('popstate', () => setTimeout(rescan, 60));
    if ('ResizeObserver' in window) new ResizeObserver(() => { if (SP){ SP.x = threadX(); layoutNodes(); } dirty = true; }).observe(document.getElementById('app'));
    document.body.classList.add('amb-on');
    requestAnimationFrame(frame);
  }
  rescan();
}
function rescan(){
  const els = [...document.querySelectorAll('.amb-slot[data-amb]')];
  for (let i = slots.length - 1; i >= 0; i--) if (!els.includes(slots[i].el)) slots.splice(i, 1);
  els.forEach((el) => { if (!slots.some((s) => s.el === el) && KIND[el.dataset.amb]) slots.push({ el, kind: el.dataset.amb }); });
  syncNodes(); dirty = true;
}
window.AMBIENT = { mount, rescan, info: () => ({ calls: R && R.info.render.calls, tris: R && R.info.render.triangles, slots: slots.filter((s) => s.E).length, tier: TIER }) };
mount();
