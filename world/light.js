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

let R, canvas, scene, cam, pts, glow, geo, mat, matGlow, W = 0, H = 0, D = 1;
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
const FIG = {
  // the career path: one step up for every role, placed by its real start date, and the years written below
  path(S){
    const C = careers(); if (!C.length) return FIG.mark(S, 'Career');
    const a0 = Math.floor(C[0].a), a1 = Math.max(...C.map((c) => c.b)), X = (y) => -1.6 + (y - a0) / (a1 - a0) * 3.2;
    const pts = [[-1.7, -.7, 0]];
    C.forEach((c, i) => { const y = -.7 + (i + 1) * (1.3 / C.length); pts.push([X(c.a), pts[pts.length - 1][1], 0], [X(c.a), y, 0]); });
    pts.push([1.7, pts[pts.length - 1][1], 0]);
    poly(S, pts, N * .42, .016, 0);
    C.forEach((c, i) => ball(S, [X(c.a), -.7 + (i + 1) * (1.3 / C.length), 0], .06, N * .04, 0));
    text(S, a0 + '  —  today', 0, -1.05, 1.9, N * .3, true);
  },
  // career at a glance: the time axis with every role as a bar of its real length
  timeline(S){
    const C = careers(); if (!C.length) return FIG.mark(S, 'Career');
    const a0 = Math.floor(C[0].a), last = Math.max(...C.map((c) => c.b)), a1 = Math.floor(last), X = (y) => -1.65 + (y - a0) / (last - a0) * 3.3;
    line(S, [-1.7, -.35, 0], [1.7, -.35, 0], N * .14);
    for (let y = a0; y <= a1; y++) line(S, [X(y), -.43, 0], [X(y), -.27, 0], N * .006);
    C.forEach((c, i) => { const w = Math.max(.04, X(c.b) - X(c.a)); boxEdges(S, [X(c.a) + w / 2, -.12 + (i % 2) * .0, 0], w, .26, .26, N * (.05 + w * .06)); rectFill(S, [X(c.a) + w / 2, -.12, 0], w, .26, N * w * .05, 0, .26); });
    text(S, String(a0), -1.5, -.72, .42, N * .08); text(S, String(a1), 1.5, -.72, .42, N * .08);
  },
  // Imam Bukhari Trust: the two buildings, seven and eleven storeys, floor by floor
  towers(S, word){
    const t = (cx, n, w, d, k) => { const h = .13; for (let i = 0; i <= n; i++) boxEdges(S, [cx, -.85 + i * h, 0], w, .012, d, N * .022 * k); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach((q) => line(S, [cx + q[0] * w / 2, -.85, q[1] * d / 2], [cx + q[0] * w / 2, -.85 + n * h, q[1] * d / 2], N * .012 * k)); };
    t(-.55, 7, .7, .5, 1); t(.45, 11, .55, .45, .8);
    line(S, [-1.4, -.86, .35], [1.3, -.86, .35], N * .03);
    if (word) text(S, word, 0, -1.12, 2.4, N * .26);
  },
  // TecTesla: an automation control panel, its DIN rails, PLC modules and status lights
  panel(S, word){
    boxEdges(S, [0, .05, 0], 1.25, 1.55, .35, N * .2);
    [.55, .1, -.35].forEach((y, r) => { line(S, [-.5, y, -.1], [.5, y, -.1], N * .03); for (let i = 0; i < (r ? 7 : 6); i++) boxEdges(S, [-.42 + i * .14, y + .09, -.05], .1, .18, .1, N * .012); });
    for (let i = 0; i < 18; i++) ball(S, [-.42 + (i % 6) * .14, .7 - Math.floor(i / 6) * .03, .01], .012, N * .003, 1);
    if (word) text(S, word, 0, -1.02, 2.2, N * .24);
  },
  // YouthBees: a network, devices joined by links, around a switch
  network(S, word){
    const nodes = [[0, .05, 0], [-1.1, .5, -.2], [-1.2, -.3, .2], [-.5, .75, .3], [.6, .7, -.2], [1.2, .2, .2], [1, -.5, -.2], [-.3, -.6, .3]];
    nodes.forEach((n, i) => { ball(S, n, i ? .07 : .13, N * (i ? .03 : .06), i ? 0 : 1); if (i) line(S, nodes[0], n, N * .035); });
    line(S, nodes[1], nodes[3], N * .02); line(S, nodes[4], nodes[5], N * .02); line(S, nodes[6], nodes[7], N * .02);
    boxEdges(S, [0, .05, 0], .5, .08, .25, N * .04);
    if (word) text(S, word, 0, -1.02, 1.6, N * .22);
  },
  // early career: a printed receipt from the point of sale, beside an MIS report chart
  receipt(S, word){
    const zz = []; for (let i = 0; i <= 10; i++) zz.push([-1.35 + i * .07, -.6 + (i % 2) * .05, 0]);
    poly(S, [[-1.35, .8, 0], [-.65, .8, 0], [-.65, -.6, 0]], N * .08); poly(S, zz, N * .05); line(S, [-1.35, .8, 0], [-1.35, -.6, 0], N * .04);
    for (let r = 0; r < 8; r++) line(S, [-1.25, .65 - r * .14, 0], [-.85 - (r % 3) * .05, .65 - r * .14, 0], N * .012);
    [.35, .6, .45, .8, .65].forEach((h, i) => { boxEdges(S, [.05 + i * .28, -.6 + h * .6, 0], .17, h * 1.2, .17, N * .045); });
    line(S, [-.15, -.62, 0], [1.4, -.62, 0], N * .04);
    if (word) text(S, word, 0, -1.02, 1.9, N * .2);
  },
  // management scope: the team around one table, and the team size written beneath
  team(S, word){
    ring(S, [0, -.15, 0], 1.05, .5, N * .18);
    rectFill(S, [0, -.15, 0], 1.6, .01, N * .05, 0, .6);
    for (let i = 0; i < 10; i++){ const a = i / 10 * Math.PI * 2; boxEdges(S, [Math.cos(a) * 1.4, -.1, Math.sin(a) * .78], .18, .26, .18, N * .02); }
    ball(S, [0, .1, 0], .08, N * .04, 1);
    if (word) text(S, word, 0, -1.0, 1.9, N * .22);
  },
  // affiliations: one ring for each organisation, its short name written inside
  rings(S, names){
    const n = Math.max(1, names.length), sp = 3.2 / n;
    names.forEach((nm, i) => { const x = (i - (n - 1) / 2) * sp; ring(S, [x, 0, 0], Math.min(.62, sp * .44), Math.min(.62, sp * .44), N * .12 / n * 3, 'xy'); text(S, nm, x, 0, Math.min(.75, sp * .55), N * .14 / n * 3); });
  },
  // a short word alone, when nothing more specific fits
  mark(S, word){ text(S, word, 0, 0, 2.6, N * .6, true); ring(S, [0, 0, 0], 1.6, .3, N * .2); }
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
}`;
const FS = `
uniform vec3 uCol, uColB, uColT, uColG; uniform float uLight, uGlow;
varying float vA, vK, vM, vZ, vSeed;
void main(){
  float d = length(gl_PointCoord - .5); float a = smoothstep(.5, 0., d);
  a = uGlow > .5 ? a * a * .17 : pow(a, 1.7) * 1.25;
  // rose and pink on the figure, warm white for written words, a deeper rose for the ground ring
  vec3 c = mix(mix(uCol, uColB, fract(vSeed * 7.31)), uColT, clamp(vK, 0., 1.));
  c = mix(c, uColG, clamp(vK - 1., 0., 1.));
  c *= .7 + vZ * .55;
  if (uLight > .5) gl_FragColor = vec4(c, a * vA);
  else gl_FragColor = vec4(c * a * vA, a * vA);
}`;
// faint dust that hangs in the air behind everything, drifting slowly and moving a little with the scroll
const DVS = `
attribute float aSeed; uniform float uT, uY, uSize, uW, uH; varying float vA;
float h(float n){ return fract(sin(n) * 43758.5453); }
void main(){
  float y = fract(position.y + uY * (.08 + h(aSeed) * .2) + uT * .004 * (h(aSeed * 3.) - .5));
  vec4 mv = modelViewMatrix * vec4(position.x * uW, -y * uH, position.z, 1.);
  gl_Position = projectionMatrix * mv; gl_PointSize = uSize * (.4 + h(aSeed * 9.) * 1.1);
  vA = (.08 + .16 * h(aSeed * 5.)) * (.55 + .45 * sin(uT * .8 + aSeed * 30.));
}`;
const DFS = `
uniform vec3 uCol; uniform float uLight; varying float vA;
void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, 0., d); a *= a * vA; gl_FragColor = uLight > .5 ? vec4(uCol, a * .6) : vec4(uCol * a, a); }`;
let dust, dustMat;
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
  matGlow.uniforms.uGlow.value = 1;
  pts = new THREE.Points(geo, mat); glow = new THREE.Points(geo, matGlow);
  pts.frustumCulled = glow.frustumCulled = false;
  const dg = new THREE.BufferGeometry(), DN = LOW ? 260 : 650, dp = new Float32Array(DN * 3), ds = new Float32Array(DN);
  for (let i = 0; i < DN; i++){ dp[i * 3] = rnd(); dp[i * 3 + 1] = rnd(); dp[i * 3 + 2] = (rnd() - .5) * 300; ds[i] = rnd(); }
  dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dg.setAttribute('aSeed', new THREE.BufferAttribute(ds, 1));
  dustMat = new THREE.ShaderMaterial({ vertexShader: DVS, fragmentShader: DFS, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uY: { value: 0 }, uSize: { value: 3 }, uW: { value: 1 }, uH: { value: 1 }, uCol: { value: new THREE.Color(0xf6c6d8) }, uLight: { value: 0 } } });
  dust = new THREE.Points(dg, dustMat); dust.frustumCulled = false;
  scene.add(dust, glow, pts);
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
    [mat, matGlow].forEach((m) => { const u = m.uniforms; m.blending = lightNow ? THREE.NormalBlending : THREE.AdditiveBlending; u.uLight.value = lightNow; u.uCol.value.set(lightNow ? 0x7e3a5e : 0xf2b9cf); u.uColB.value.set(lightNow ? 0x9a4a70 : 0xffcfb5); u.uColT.value.set(lightNow ? 0x3f1b2e : 0xfff3ea); u.uColG.value.set(lightNow ? 0xb98aa0 : 0xb44f7c); m.needsUpdate = true; });
    dustMat.blending = lightNow ? THREE.NormalBlending : THREE.AdditiveBlending; dustMat.uniforms.uLight.value = lightNow; dustMat.uniforms.uCol.value.set(lightNow ? 0x9a6a82 : 0xf6c6d8); dustMat.needsUpdate = true;
    glow.visible = !lightNow;
  }
  const sway = REDUCE ? 0 : Math.sin(t * .25) * .35;
  const mx = mouse.x > -9000 ? (mouse.x / W - .5) * .7 : 0;
  [mat, matGlow].forEach((m) => {
    const u = m.uniforms;
    u.uF.value = f; u.uT.value = t; u.uC0.value.copy(A.c); u.uC1.value.copy(B.c); u.uS0.value = A.s; u.uS1.value = B.s;
    // each figure also turns a little as it passes through the screen, so its depth shows
    u.uR0.value = sway + mx + (A.c.y / H + .5) * .5; u.uR1.value = sway + mx + (B.c.y / H + .5) * .5; u.uD.value = D;
    u.uSwing.value = (seg % 2 ? 1 : -1) * Math.min(W * .16, 240);
    u.uSize.value = (m === matGlow ? 16 : 2.6) * DPR * (LOW ? 1.3 : 1);
    u.uMouse.value.set(mouse.x, -mouse.y);
  });
  const du = dustMat.uniforms; du.uT.value = t; du.uY.value = scrollY / H; du.uW.value = W; du.uH.value = H; du.uSize.value = 3.2 * DPR;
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
