// Light that builds: one stream of light points runs down a page. Above each section it gathers into a
// small three-dimensional figure of what that section is about, often with a word or two written in light,
// then it loosens into a thread and flows down to build the next one. The same language as the five-stage
// story on the home page: dark plum, rose light, points and threads.
//
// The canvas is fixed behind the page content (section backgrounds < light < text), so text always stays
// in front and readable. Figures are built only where index.html left a band for them (<div class="lite">),
// and every figure is drawn from the page's own data: real dates, real roles, real organisation names.
import * as THREE from '../js/three.module.min.js';

const Q = new URLSearchParams(location.search);
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const COARSE = matchMedia('(pointer: coarse)').matches;
const LOW = Q.get('tier') === 'C' || (COARSE && Math.min(screen.width, screen.height) < 820);
const N = LOW ? 8000 : 20000;
const DPR = Math.min(devicePixelRatio || 1, LOW ? 1.5 : 2);

let R, canvas, scene, cam, pts, glow, mid, geo, mat, matGlow, matMid, W = 0, H = 0, D = 1;
let page = null, bands = [], targets = [], seg = -1, lightMode = -1, raf = 0;
const mouse = { x: -9999, y: -9999 };
const t0 = performance.now() / 1000;

// ---------------------------------------------------------------- point recipes (local units: about 3.4 wide, 2.2 high)
const rnd = Math.random;
function P(){ return { p: [], k: [] }; }
function put(S, x, y, z, k = 0){ S.p.push(x, y, z); S.k.push(k); }
function line(S, a, b, n, j = .012, k = 0){ for (let i = 0; i < n; i++){ const t = rnd(); put(S, a[0] + (b[0] - a[0]) * t + (rnd() - .5) * j, a[1] + (b[1] - a[1]) * t + (rnd() - .5) * j, a[2] + (b[2] - a[2]) * t + (rnd() - .5) * j, k); } }
function poly(S, pts, n, j, k){ let L = 0; const seg = []; for (let i = 1; i < pts.length; i++){ const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]); seg.push(d); L += d; } for (let i = 1; i < pts.length; i++) line(S, pts[i - 1], pts[i], Math.max(1, Math.round(n * seg[i - 1] / L)), j, k); }
function boxEdges(S, c, w, h, d, n, k = 0){
  const x0 = c[0] - w / 2, x1 = c[0] + w / 2, y0 = c[1] - h / 2, y1 = c[1] + h / 2, z0 = c[2] - d / 2, z1 = c[2] + d / 2;
  const E = [[[x0, y0, z0], [x1, y0, z0]], [[x0, y1, z0], [x1, y1, z0]], [[x0, y0, z1], [x1, y0, z1]], [[x0, y1, z1], [x1, y1, z1]],
    [[x0, y0, z0], [x0, y1, z0]], [[x1, y0, z0], [x1, y1, z0]], [[x0, y0, z1], [x0, y1, z1]], [[x1, y0, z1], [x1, y1, z1]],
    [[x0, y0, z0], [x0, y0, z1]], [[x1, y0, z0], [x1, y0, z1]], [[x0, y1, z0], [x0, y1, z1]], [[x1, y1, z0], [x1, y1, z1]]];
  const L = E.map((e) => Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1], e[1][2] - e[0][2])), T = L.reduce((a, b) => a + b, 0);
  E.forEach((e, i) => line(S, e[0], e[1], Math.max(1, Math.round(n * L[i] / T)), .008, k));
}
function rectFill(S, c, w, h, n, k = 0, z = 0){ for (let i = 0; i < n; i++) put(S, c[0] + (rnd() - .5) * w, c[1] + (rnd() - .5) * h, c[2] + (rnd() - .5) * z, k); }
function ring(S, c, rx, rz, n, plane = 'xz', k = 0){ for (let i = 0; i < n; i++){ const a = rnd() * Math.PI * 2, j = (rnd() - .5) * .015; if (plane === 'xz') put(S, c[0] + Math.cos(a) * rx + j, c[1] + j, c[2] + Math.sin(a) * rz, k); else put(S, c[0] + Math.cos(a) * rx + j, c[1] + Math.sin(a) * rz + j, c[2], k); } }
function ball(S, c, r, n, k = 0){ for (let i = 0; i < n; i++){ const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u), rr = r * Math.cbrt(rnd()); put(S, c[0] + s * Math.cos(a) * rr, c[1] + u * rr, c[2] + s * Math.sin(a) * rr, k); } }
const TEXT = {};
function text(S, str, cx, cy, width, n, serif = false){
  // writes a word in light: sample the lit pixels of the word drawn on a canvas
  const key = str + '|' + serif;
  let on = TEXT[key];
  if (!on){
    const c = document.createElement('canvas'); c.width = 1400; c.height = 260; const g = c.getContext('2d');
    g.font = serif ? "500 170px Newsreader, Georgia, serif" : "700 170px 'Inria Sans', Nunito, sans-serif";
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    const tw = g.measureText(str).width, sc = Math.min(1, 1340 / tw); g.setTransform(sc, 0, 0, sc, 700 * (1 - sc), 130 * (1 - sc));
    g.fillText(str, 700, 134);
    const d = g.getImageData(0, 0, 1400, 260).data; on = [];
    let minx = 1400, maxx = 0;
    for (let y = 0; y < 260; y++) for (let x = 0; x < 1400; x++) if (d[(y * 1400 + x) * 4 + 3] > 150){ on.push(x, y); minx = Math.min(minx, x); maxx = Math.max(maxx, x); }
    on.minx = minx; on.maxx = maxx; TEXT[key] = on;
  }
  if (!on.length) return;
  const span = Math.max(1, on.maxx - on.minx), s = width / span, mid = (on.minx + on.maxx) / 2;
  for (let i = 0; i < n; i++){ const j = (Math.floor(rnd() * on.length / 2)) * 2; put(S, cx + (on[j] - mid) * s + (rnd() - .5) * s, cy - (on[j + 1] - 130) * s + (rnd() - .5) * s, (rnd() - .5) * .03, 1); }
}

// ---------------------------------------------------------------- page data
function sec(id){ return ((window.F && F.sections) || []).filter((s) => s.id === id)[0]; }
function lines(t){ return String(t || '').split('\n').map((x) => x.trim()).filter(Boolean); }
const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
function careers(){
  const s = sec('exp-career'); const out = [];
  lines(s && s.items).forEach((l) => {
    const c = l.split('|').map((x) => x.trim()), p = (c[2] || '').toLowerCase();
    const m = p.match(/([a-z]{3})[a-z]*\s*(\d{4})?\s+to\s+(present|([a-z]{3})[a-z]*\s*(\d{4}))/); if (!m) return;
    const y2 = m[3] === 'present' ? null : +m[5], y1 = +(m[2] || m[5]), now = new Date();
    out.push({ a: y1 + MON[m[1]] / 12, b: y2 == null ? now.getFullYear() + now.getMonth() / 12 : y2 + (MON[m[4]] + 1) / 12 });
  });
  return out.sort((x, y) => x.a - y.a);
}
function short(name){
  const w = String(name).split(/\s+/).filter(Boolean);
  if (w[0] && w[0] === w[0].toUpperCase() && w[0].length > 1) return w[0];
  return w.filter((x) => /^[A-Z]/.test(x)).map((x) => x[0]).join('');
}

// ---------------------------------------------------------------- figures, one per kind of section
// Every figure has layers, as the creative director asked: a bright structure in front, secondary links,
// a ground of light, and faint traces behind. Point kinds: 0 structure, 1 written word, 2 ground, 3 trace.
function traces(S, n, w = 3.2, h = 1.6){ for (let i = 0; i < n; i++) put(S, (rnd() - .5) * w, (rnd() - .4) * h, -.55 - rnd() * .5, 3); }
function arc(S, a, b, lift, n, k = 0){ for (let i = 0; i < n; i++){ const t = rnd(), m = 4 * t * (1 - t); put(S, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + lift * m, a[2] + (b[2] - a[2]) * t + (rnd() - .5) * .01, k); } }
const FIG = {
  // the career path: a pathway that climbs and comes forward, one glowing node for every role at its real start
  path(S){
    const C = careers(); if (!C.length) return FIG.mark(S, 'Career');
    const a0 = Math.floor(C[0].a), a1 = Math.max(...C.map((c) => c.b)), X = (y) => -1.55 + (y - a0) / (a1 - a0) * 3.1;
    const step = 1.25 / C.length, P0 = [];
    let y = -.62, z = -.45;
    P0.push([-1.7, y, z]);
    C.forEach((c) => { P0.push([X(c.a), y, z]); y += step; z += .9 / C.length; P0.push([X(c.a), y, z]); });
    P0.push([1.72, y, z]);
    poly(S, P0, N * .3, .012, 0);
    P0.forEach((p, i) => { if (i && i % 2 === 0 && i < P0.length - 1){ ball(S, p, .055, N * .03, 1); ring(S, p, .12, .12, N * .012, 'xz', 0); line(S, p, [p[0], -.88, p[2]], N * .012, .006, 3); } });
    text(S, a0 + ' — today', 0, -1.08, 1.75, N * .22, true);
    traces(S, N * .06);
  },
  // career at a glance: a long plinth of light with every role raised on it at its real length
  timeline(S){
    const C = careers(); if (!C.length) return FIG.mark(S, 'Career');
    const a0 = Math.floor(C[0].a), last = Math.max(...C.map((c) => c.b)), a1 = Math.floor(last), X = (y) => -1.6 + (y - a0) / (last - a0) * 3.2;
    boxEdges(S, [0, -.5, 0], 3.4, .08, .7, N * .12);
    for (let y = a0; y <= a1; y++){ ball(S, [X(y), -.44, .36], .018, N * .004, 0); }
    C.forEach((c, i) => {
      const w = Math.max(.05, X(c.b) - X(c.a)), h = c.cur ? .55 : .26, cx = X(c.a) + w / 2;
      boxEdges(S, [cx, -.46 + h / 2, 0], w, h, .42, N * (.035 + w * .05));
      rectFill(S, [cx, -.46 + h, 0], w, .01, N * (.01 + w * .03), 0, .42);
      if (c.cur) line(S, [cx - w / 2, -.46 + h + .02, 0], [cx + w / 2, -.46 + h + .02, 0], N * .03, .006, 1);
    });
    line(S, [-1.7, -.53, .36], [1.7, -.53, .36], N * .05, .006, 1);
    text(S, String(a0), -1.45, -.82, .38, N * .06, true); text(S, String(a1), 1.45, -.82, .38, N * .06, true);
    traces(S, N * .05);
  },
  // Imam Bukhari Trust: the two buildings, seven and eleven storeys, on one shared podium, with their floors,
  // columns and lit windows
  towers(S, word){
    boxEdges(S, [-.05, -.86, 0], 2.2, .1, 1, N * .07);
    const t = (cx, n, w, d, k) => {
      const h = .12, y0 = -.81;
      for (let i = 0; i <= n; i++) boxEdges(S, [cx, y0 + i * h, 0], w, .012, d, N * .016 * k);
      [-1, -.33, .33, 1].forEach((qx) => [-1, 1].forEach((qz) => line(S, [cx + qx * w / 2, y0, qz * d / 2], [cx + qx * w / 2, y0 + n * h, qz * d / 2], N * .006 * k, .006)));
      for (let i = 0; i < n; i++) for (let c = 0; c < 5; c++) if (rnd() > .35) rectFill(S, [cx - w * .4 + c * w * .2, y0 + i * h + h * .55, d / 2 + .005], w * .12, h * .35, N * .0016 * k, 1, 0);
    };
    t(-.6, 7, .72, .55, 1); t(.48, 11, .58, .48, .85);
    if (word) text(S, word, 0, -1.12, 2.1, N * .2, true);
    traces(S, N * .05);
  },
  // TecTesla: a layered control structure, lit rows of modules, control points and a central system pathway
  panel(S, word){
    boxEdges(S, [0, .02, -.1], 1.3, 1.6, .4, N * .12);
    boxEdges(S, [-.85, .02, .28], .04, 1.6, .9, N * .03);
    [.55, .15, -.25, -.6].forEach((y, r) => {
      line(S, [-.55, y, .05], [.55, y, .05], N * .03, .006);
      for (let i = 0; i < 8; i++){ boxEdges(S, [-.48 + i * .137, y + .1, .08], .1, .17, .08, N * .007); ball(S, [-.48 + i * .137, y + .16, .13], .012, N * .0018, 1); }
    });
    line(S, [0, -.78, .16], [0, .78, .16], N * .05, .008, 1);
    ball(S, [0, .78, .16], .05, N * .02, 1);
    if (word) text(S, word, 0, -1.1, 2, N * .2, true);
    traces(S, N * .05);
  },
  // YouthBees: a network in depth, a coordinating hub and devices on two layers, joined by curved links
  network(S, word){
    const hub = [0, .05, 0], nodes = [[-1.15, .55, -.5], [-1.25, -.35, .45], [-.55, .82, .5], [.55, .78, -.45], [1.2, .25, .5], [1.05, -.5, -.45], [-.25, -.62, .55], [.35, -.2, .7]];
    ball(S, hub, .12, N * .06, 1); ring(S, hub, .24, .24, N * .03, 'xz', 0); ring(S, hub, .34, .1, N * .02, 'xz', 0);
    nodes.forEach((n, i) => { ball(S, n, .055, N * .022, 0); arc(S, hub, n, .18 * (i % 2 ? 1 : -1), N * .03); });
    arc(S, nodes[0], nodes[2], .12, N * .015); arc(S, nodes[3], nodes[4], .12, N * .015); arc(S, nodes[5], nodes[6], -.1, N * .015); arc(S, nodes[1], nodes[6], -.1, N * .015);
    if (word) text(S, word, 0, -1.08, 1.6, N * .2, true);
    traces(S, N * .05);
  },
  // early career: one information structure, the receipt from the point of sale feeding the MIS report
  receipt(S, word){
    const zz = []; for (let i = 0; i <= 10; i++) zz.push([-1.4 + i * .07, -.62 + (i % 2) * .05, .1]);
    poly(S, [[-1.4, .8, .1], [-.7, .8, .1], [-.7, -.62, .1]], N * .06); poly(S, zz, N * .04); line(S, [-1.4, .8, .1], [-1.4, -.62, .1], N * .03);
    for (let r = 0; r < 9; r++) line(S, [-1.3, .66 - r * .13, .1], [-.9 - (r % 3) * .05, .66 - r * .13, .1], N * .008);
    for (let i = 0; i < 3; i++) arc(S, [-.68, .4 - i * .3, .1], [.05 + i * .35, -.1 + i * .1, 0], .25, N * .02, 3);
    [.35, .6, .45, .8, .65].forEach((h, i) => { boxEdges(S, [.1 + i * .28, -.62 + h * .6, 0], .17, h * 1.2, .3, N * .035); rectFill(S, [.1 + i * .28, -.62 + h * 1.2, 0], .17, .01, N * .01, 1, .3); });
    boxEdges(S, [.65, -.66, 0], 1.6, .04, .5, N * .04);
    if (word) text(S, word, 0, -1.08, 1.7, N * .2, true);
    traces(S, N * .05);
  },
  // management scope: an oval of 10 places joined to a central coordination ring, the team size written below
  team(S, word){
    ring(S, [0, -.2, 0], 1.15, .62, N * .12);
    ring(S, [0, -.2, 0], .4, .22, N * .05, 'xz', 1);
    ball(S, [0, -.05, 0], .07, N * .03, 1); line(S, [0, -.2, 0], [0, .1, 0], N * .01, .005, 1);
    for (let i = 0; i < 10; i++){
      const a = i / 10 * Math.PI * 2, p = [Math.cos(a) * 1.4, -.2, Math.sin(a) * .78];
      ball(S, [p[0], -.02, p[2]], .045, N * .012, 0); line(S, p, [p[0], -.02, p[2]], N * .006, .005);
      line(S, [Math.cos(a) * .4, -.2, Math.sin(a) * .22], p, N * .009, .004, 3);
    }
    if (word) text(S, word, 0, -1.02, 1.75, N * .2, true);
    traces(S, N * .05);
  },
  // affiliations: three rings at different depths, joined by fine filaments and one stream running through
  rings(S, names){
    const n = Math.max(1, names.length), sp = 3 / n, C = names.map((nm, i) => [(i - (n - 1) / 2) * sp, .05 + (i % 2 ? .12 : -.05), (i - (n - 1) / 2) * -.35]);
    names.forEach((nm, i) => { const r = Math.min(.58, sp * .42); ring(S, C[i], r, r, N * .1 / n * 3, 'xy'); ring(S, C[i], r * 1.12, r * 1.12, N * .03 / n * 3, 'xy', 3); text(S, nm, C[i][0], C[i][1], Math.min(.72, sp * .52), N * .11 / n * 3); });
    for (let i = 1; i < n; i++) arc(S, C[i - 1], C[i], .22, N * .03, 0);
    const pts = [[-1.8, -.5, .4], ...C.map((c) => [c[0], c[1] - .02, c[2]]), [1.8, .5, -.4]]; poly(S, pts, N * .06, .02, 1);
    traces(S, N * .05);
  },
  // a short word alone, when nothing more specific fits
  mark(S, word){ text(S, word, 0, 0, 2.4, N * .5, true); ring(S, [0, 0, 0], 1.6, .3, N * .2); traces(S, N * .06); }
};
function fill(S, ground = true){
  if (ground && S.k.length){ ring(S, [0, -.98, 0], 1.75, .32, N * .05, 'xz', 2); ring(S, [0, -.98, 0], 1.1, .2, N * .025, 'xz', 2); }
  // every figure has exactly N points: repeat or trim, so each point always has a place to go
  const n = S.k.length, p = new Float32Array(N * 3), k = new Float32Array(N);
  if (!n){ for (let i = 0; i < N; i++){ p[i * 3] = (rnd() - .5) * 3; p[i * 3 + 1] = (rnd() - .5) * 2; p[i * 3 + 2] = 0; } return { p, k }; }
  const order = Array.from({ length: n }, (_, i) => i).sort(() => rnd() - .5);
  for (let i = 0; i < N; i++){ const j = order[i % n]; p[i * 3] = S.p[j * 3]; p[i * 3 + 1] = S.p[j * 3 + 1]; p[i * 3 + 2] = S.p[j * 3 + 2]; k[i] = S.k[j]; }
  return { p, k };
}
function figureFor(el){
  const S = P(), kind = el.dataset.fig, arg = el.dataset.arg || '';
  try {
    if (kind === 'rings') FIG.rings(S, arg.split('|').filter(Boolean).map(short));
    else (FIG[kind] || FIG.mark)(S, arg);
  } catch (e) { console.warn('light', kind, e); }
  return fill(S);
}

// ---------------------------------------------------------------- renderer
const VS = `
attribute vec3 aFrom; attribute vec3 aTo; attribute float aSeed; attribute float aKf; attribute float aKt;
uniform float uF, uT, uS0, uS1, uR0, uR1, uSize, uD, uCalm, uGlow, uSwing;
uniform vec3 uC0, uC1; uniform vec2 uMouse;
varying float vA, vK, vM, vZ, vSeed;
vec3 rotY(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
vec3 rotX(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
float h(float n){ return fract(sin(n) * 43758.5453); }
void main(){
  // figures are seen a little from above, so tables, floors and rings open up; written words stay upright
  vec3 la = rotX(rotY(aFrom, uR0), (aKf == 1. ? .08 : .4)), lb = rotX(rotY(aTo, uR1), (aKt == 1. ? .08 : .4));
  vec3 A = la * uS0 + uC0, B = lb * uS1 + uC1;
  float st = aSeed * .5, k = clamp((uF - st) / .5, 0., 1.); k = k * k * (3. - 2. * k);
  float m = sin(3.14159265 * k);
  // between two figures the points draw together into a curving ribbon of light that flows to the next one
  float q = clamp(k + (h(aSeed * 5.) - .5) * .18, 0., 1.);
  vec3 axis = mix(uC0, uC1, q);
  axis.x += sin(3.14159265 * q) * uSwing + sin(q * 9.4 + uT * 1.3) * 10.;
  float ang = aSeed * 60. + uT * 2.;
  vec3 th = axis + vec3(cos(ang) * (6. + h(aSeed * 91.) * 16.), (h(aSeed * 17.) - .5) * 10., sin(ang) * (6. + h(aSeed * 37.) * 16.));
  vec3 p = mix(mix(A, B, k), th, m * .92);
  float t = uT + aSeed * 40.;
  p += vec3(sin(t * .7), cos(t * .9), sin(t * .5)) * 1.2 * uCalm;
  vec2 d = p.xy - uMouse; float r = length(d);
  p.xy += d / max(r, 1.) * 52. * exp(-r * r / (2. * 64. * 64.)) * (1. - m);
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  float z = mix(la.z, lb.z, k);                         // depth inside the figure: nearer points are larger and brighter
  vZ = clamp(.5 + z * .9, 0., 1.);
  gl_PointSize = uSize * (.55 + h(aSeed * 13.) * .9) * (uD / -mv.z) * (.8 + vZ * .5) * (1. + m * .2);
  vA = (.4 + .6 * h(aSeed * 7.)) * (1. - m * .3) * (.78 + .22 * sin(uT * 2.6 + aSeed * 50.) * uCalm);
  vK = mix(aKf, aKt, k); vM = m; vSeed = aSeed;
  vA *= mix(1., .32, clamp(vK - 2., 0., 1.));
}`;
const FS = `
uniform vec3 uCol, uColB, uColT, uColG; uniform float uLight, uGlow;
varying float vA, vK, vM, vZ, vSeed;
void main(){
  float d = length(gl_PointCoord - .5); float a = smoothstep(.5, 0., d);
  a = uGlow > 1.5 ? a * a * .07 : (uGlow > .5 ? a * a * .3 : pow(a, 1.9) * 1.3);
  // rose and pink on the figure, warm white for written words, a deeper rose for the ground ring
  vec3 c = mix(mix(uCol, uColB, fract(vSeed * 7.31)), uColT, clamp(vK, 0., 1.));
  c = mix(c, uColG, clamp(vK - 1., 0., 1.));
  c = mix(c, uCol * .7, clamp(vK - 2., 0., 1.));
  c *= .7 + vZ * .55;
  if (uLight > .5) gl_FragColor = vec4(c, a * vA);
  else gl_FragColor = vec4(c * a * vA, a * vA);
}`;
function setup(){
  canvas = document.createElement('canvas'); canvas.id = 'lite'; canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  R = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: true });
  R.setPixelRatio(DPR); R.setClearColor(0, 0);
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(30, 1, 10, 20000);
  geo = new THREE.BufferGeometry();
  const seed = new Float32Array(N); for (let i = 0; i < N; i++) seed[i] = rnd();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  geo.setAttribute('aFrom', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  geo.setAttribute('aTo', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  geo.setAttribute('aKf', new THREE.BufferAttribute(new Float32Array(N), 1));
  geo.setAttribute('aKt', new THREE.BufferAttribute(new Float32Array(N), 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const U = () => ({ uF: { value: 0 }, uT: { value: 0 }, uS0: { value: 100 }, uS1: { value: 100 }, uR0: { value: 0 }, uR1: { value: 0 }, uSize: { value: 3 }, uD: { value: 1 },
    uCalm: { value: REDUCE ? 0 : 1 }, uC0: { value: new THREE.Vector3() }, uC1: { value: new THREE.Vector3() }, uMouse: { value: new THREE.Vector2(-9999, -9999) },
    uCol: { value: new THREE.Color(0xf2b9cf) }, uColB: { value: new THREE.Color(0xffcfb5) }, uColT: { value: new THREE.Color(0xfff3ea) }, uColG: { value: new THREE.Color(0xb44f7c) },
    uLight: { value: 0 }, uGlow: { value: 0 }, uSwing: { value: 0 } });
  mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: U(), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
  matGlow = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: U(), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
  matGlow.uniforms.uGlow.value = 2;
  matMid = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: U(), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
  matMid.uniforms.uGlow.value = 1;
  pts = new THREE.Points(geo, mat); glow = new THREE.Points(geo, matGlow); mid = new THREE.Points(geo, matMid);
  pts.frustumCulled = glow.frustumCulled = mid.frustumCulled = false;
  scene.add(glow, mid, pts);
  addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
  addEventListener('pointerleave', () => { mouse.x = mouse.y = -9999; });
  document.body.classList.add('lite-on');
}
function isLight(el){
  const s = el.closest('.sec'); if (!s) return false;
  const m = getComputedStyle(s).backgroundColor.match(/[\d.]+/g); if (!m) return false;
  return (.2126 * m[0] + .7152 * m[1] + .0722 * m[2]) / 255 > .5;
}
function place(el){
  const r = el.getBoundingClientRect();
  return { c: new THREE.Vector3(r.left + r.width / 2, -(r.top + r.height / 2) + r.height * .04, 0), s: Math.min(r.height * (el.classList.contains('role') ? .38 : .44), r.width / 3.7), vis: r.bottom > -200 && r.top < innerHeight + 200 };
}
function setSeg(i){
  if (i === seg) return; seg = i;
  const A = targets[i], B = targets[Math.min(i + 1, targets.length - 1)];
  geo.attributes.aFrom.array.set(A.p); geo.attributes.aTo.array.set(B.p);
  geo.attributes.aKf.array.set(A.k); geo.attributes.aKt.array.set(B.k);
  ['aFrom', 'aTo', 'aKf', 'aKt'].forEach((a) => { geo.attributes[a].needsUpdate = true; });
}
function frame(){
  raf = requestAnimationFrame(frame);
  if (!bands.length || document.hidden) return;
  const w = innerWidth, h = innerHeight;
  if (w !== W || h !== H){ W = w; H = h; R.setSize(W, H, false); D = H / 2 / Math.tan(THREE.MathUtils.degToRad(15)); cam.aspect = W / H; cam.position.set(W / 2, -H / 2, D); cam.lookAt(W / 2, -H / 2, 0); cam.near = D * .2; cam.far = D * 3; cam.updateProjectionMatrix(); }
  // which two figures are we between? the reading line sits a little above the middle of the screen
  const P = bands.map(place), L = -(H * .42);
  let i = 0; while (i < P.length - 1 && P[i + 1].c.y >= L) i++;
  let f = 0;
  if (i < P.length - 1){ const a = P[i].c.y, b = P[i + 1].c.y; f = (a - L) / Math.max(1, a - b); f = Math.min(1, Math.max(0, f)); }
  // the reader at the end of the page: let the last figure come in
  const left = document.documentElement.scrollHeight - (scrollY + H);
  if (i === P.length - 2 && left < H * .5) f = Math.max(f, 1 - left / (H * .5));
  f = Math.min(1, Math.max(0, (f - .18) / .64)); if (REDUCE) f = f < .5 ? 0 : 1;
  setSeg(i);
  const A = P[i], B = P[Math.min(i + 1, P.length - 1)], t = performance.now() / 1000 - t0;
  const lightNow = isLight(f < .5 ? bands[i] : bands[Math.min(i + 1, bands.length - 1)]) ? 1 : 0;
  if (lightNow !== lightMode){
    lightMode = lightNow;
    [mat, matMid, matGlow].forEach((m) => { const u = m.uniforms; m.blending = lightNow ? THREE.NormalBlending : THREE.AdditiveBlending; u.uLight.value = lightNow; u.uCol.value.set(lightNow ? 0x7e3a5e : 0xf2b9cf); u.uColB.value.set(lightNow ? 0x9a4a70 : 0xffcfb5); u.uColT.value.set(lightNow ? 0x3f1b2e : 0xfff3ea); u.uColG.value.set(lightNow ? 0xb98aa0 : 0xb44f7c); m.needsUpdate = true; });
    glow.visible = mid.visible = !lightNow;
  }
  const sway = REDUCE ? 0 : Math.sin(t * .25) * .35;
  const mx = mouse.x > -9000 ? (mouse.x / W - .5) * .7 : 0;
  [mat, matMid, matGlow].forEach((m) => {
    const u = m.uniforms;
    u.uF.value = f; u.uT.value = t; u.uC0.value.copy(A.c); u.uC1.value.copy(B.c); u.uS0.value = A.s; u.uS1.value = B.s;
    // each figure also turns a little as it passes through the screen, so its depth shows
    u.uR0.value = sway + mx + (A.c.y / H + .5) * .5; u.uR1.value = sway + mx + (B.c.y / H + .5) * .5; u.uD.value = D;
    u.uSwing.value = (seg % 2 ? 1 : -1) * Math.min(W * .16, 240);
    u.uSize.value = (m === matGlow ? 22 : m === matMid ? 7 : 2.4) * DPR * (LOW ? 1.3 : 1);
    u.uMouse.value.set(mouse.x, -mouse.y);
  });
  R.render(scene, cam);
}
function mount(v){
  page = v;
  bands = [...document.querySelectorAll('#v-' + v + ' .lite[data-fig]')];
  if (!bands.length){ if (canvas) canvas.style.opacity = 0; return; }
  if (!R) setup();
  canvas.style.opacity = 1;
  targets = bands.map(figureFor); seg = -1;
  if (!raf) raf = requestAnimationFrame(frame);
}
async function start(v){
  try { await Promise.all(["700 120px 'Inria Sans'", '500 120px Newsreader'].map((f) => document.fonts.load(f))); } catch (e) {}
  mount(v);
}
window.LIGHT = { mount: start };
const cur = document.querySelector('#app .view:not([hidden])');
if (cur) start(cur.id.slice(2));
