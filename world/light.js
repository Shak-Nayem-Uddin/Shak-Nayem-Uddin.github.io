// Light that builds: one stream of light points runs down a page. At each section it gathers into a
// three-dimensional figure of what that section is about, with its name written in light, then it leaves
// as a ribbon of two or three twisting filaments and flows on to build the next one. The same language as
// the five-stage story on the home page: dark plum, rose light, points and threads.
//
// The canvas is fixed behind the page content (section backgrounds < light < text), so text always stays
// in front and readable. Figures are built only where index.html left a band for them (<div class="lite">),
// and every figure is drawn from the page's own data: real dates, real roles, real organisation names.
//
// Iteration 10, with the creative director's review: points have five roles with their own brightness and
// colour (main structure, written word, ground, faint trace, secondary link); words have a set type size,
// are written and then hold still; figures are larger and more architectural; the stream is a ribbon.
import * as THREE from '../js/three.module.min.js';

const Q = new URLSearchParams(location.search);
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const COARSE = matchMedia('(pointer: coarse)').matches;
const LOW = Q.get('tier') === 'C' || (COARSE && Math.min(screen.width, screen.height) < 820);
const N = LOW ? 9000 : 22000;
const DPR = Math.min(devicePixelRatio || 1, LOW ? 1.5 : 2);
const MAIN = 0, WORD = 1, GROUND = 2, TRACE = 3, SEC = 4, TYPE = 5, HEAD = 6;
const PITCH = .38;   // every figure is seen from slightly above; written type faces the reader

let R, canvas, scene, cam, pts, glow, mid, geo, mat, matGlow, matMid, W = 0, H = 0, D = 1;
let bands = [], targets = [], seg = -1, lightMode = -1, raf = 0, arr = -1;
const mouse = { x: -9999, y: -9999 };
const t0 = performance.now() / 1000;

// ---------------------------------------------------------------- point recipes (local units: about 3.5 wide, 2.2 high)
const rnd = Math.random;
function P(){ return { p: [], k: [] }; }
function put(S, x, y, z, k){ S.p.push(x, y, z); S.k.push(k); }
function line(S, a, b, n, k = MAIN, j = .006){ n = Math.round(n); for (let i = 0; i < n; i++){ const t = rnd(); put(S, a[0] + (b[0] - a[0]) * t + (rnd() - .5) * j, a[1] + (b[1] - a[1]) * t + (rnd() - .5) * j, a[2] + (b[2] - a[2]) * t + (rnd() - .5) * j, k); } }
function poly(S, pts, n, k = MAIN, j = .006){ let L = 0; const d = []; for (let i = 1; i < pts.length; i++){ const v = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]); d.push(v); L += v; } for (let i = 1; i < pts.length; i++) line(S, pts[i - 1], pts[i], Math.max(1, n * d[i - 1] / L), k, j); }
function boxEdges(S, c, w, h, d, n, k = MAIN){
  const x0 = c[0] - w / 2, x1 = c[0] + w / 2, y0 = c[1] - h / 2, y1 = c[1] + h / 2, z0 = c[2] - d / 2, z1 = c[2] + d / 2;
  const E = [[[x0, y0, z0], [x1, y0, z0]], [[x0, y1, z0], [x1, y1, z0]], [[x0, y0, z1], [x1, y0, z1]], [[x0, y1, z1], [x1, y1, z1]],
    [[x0, y0, z0], [x0, y1, z0]], [[x1, y0, z0], [x1, y1, z0]], [[x0, y0, z1], [x0, y1, z1]], [[x1, y0, z1], [x1, y1, z1]],
    [[x0, y0, z0], [x0, y0, z1]], [[x1, y0, z0], [x1, y0, z1]], [[x0, y1, z0], [x0, y1, z1]], [[x1, y1, z0], [x1, y1, z1]]];
  const L = E.map((e) => Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1], e[1][2] - e[0][2])), T = L.reduce((a, b) => a + b, 0);
  E.forEach((e, i) => line(S, e[0], e[1], Math.max(1, n * L[i] / T), k, .005));
}
function face(S, c, w, h, n, k = SEC, plane = 'xy'){ n = Math.round(n); for (let i = 0; i < n; i++){ const a = (rnd() - .5) * w, b = (rnd() - .5) * h; if (plane === 'xy') put(S, c[0] + a, c[1] + b, c[2], k); else put(S, c[0] + a, c[1], c[2] + b, k); } }
function ring(S, c, rx, rz, n, k = MAIN, plane = 'xz', band = 0){ n = Math.round(n); for (let i = 0; i < n; i++){ const a = rnd() * Math.PI * 2, s = 1 + (rnd() - .5) * band, j = (rnd() - .5) * .006; if (plane === 'xz') put(S, c[0] + Math.cos(a) * rx * s + j, c[1] + j, c[2] + Math.sin(a) * rz * s, k); else put(S, c[0] + Math.cos(a) * rx * s + j, c[1] + Math.sin(a) * rz * s + j, c[2], k); } }
function ring3(S, c, r, ry, n, k = MAIN){ n = Math.round(n); const cs = Math.cos(ry), sn = Math.sin(ry); for (let i = 0; i < n; i++){ const a = rnd() * Math.PI * 2, x = Math.cos(a) * r, y = Math.sin(a) * r; put(S, c[0] + x * cs, c[1] + y + (rnd() - .5) * .006, c[2] - x * sn, k); } }
function ball(S, c, r, n, k = MAIN){ n = Math.round(n); for (let i = 0; i < n; i++){ const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u), rr = r * Math.cbrt(rnd()); put(S, c[0] + s * Math.cos(a) * rr, c[1] + u * rr, c[2] + s * Math.sin(a) * rr, k); } }
function arc(S, a, b, lift, n, k = SEC, j = .006){ n = Math.round(n); for (let i = 0; i < n; i++){ const t = rnd(), m = 4 * t * (1 - t); put(S, a[0] + (b[0] - a[0]) * t + (rnd() - .5) * j, a[1] + (b[1] - a[1]) * t + lift * m + (rnd() - .5) * j, a[2] + (b[2] - a[2]) * t, k); } }
function traces(S, n, w = 3.4, h = 1.6){ n = Math.round(n); for (let i = 0; i < n; i++) put(S, (rnd() - .5) * w, (rnd() - .35) * h, -.6 - rnd() * .5, TRACE); }

// words written in light. em is the type size in figure units (about 32 px on a desktop band)
const TEXT = {};
function text(S, str, cx, cy, em, n){
  let on = TEXT[str];
  if (!on){
    const c = document.createElement('canvas'); c.width = 2000; c.height = 300; const g = c.getContext('2d');
    // long words are drawn smaller on the canvas so they fit, then scaled back to the same type size
    g.font = "500 200px Newsreader, Georgia, serif"; const fs = Math.min(200, 200 * 1900 / Math.max(1, g.measureText(str).width));
    g.font = "500 " + fs + "px Newsreader, Georgia, serif"; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
    g.fillText(str, 1000, 150 + fs * .3); on = [];
    const d = g.getImageData(0, 0, 2000, 300).data;
    for (let y = 0; y < 300; y++) for (let x = 0; x < 2000; x++) if (d[(y * 2000 + x) * 4 + 3] > 160) on.push(x, y);
    on.fs = fs; TEXT[str] = on;
  }
  if (!on.length) return;
  const main = em >= .16;   // a word or caption; smaller type is a label that belongs to the figure
  if (main && S.noWord) return;
  const s = em / on.fs, i0 = S.k.length; n = Math.round(n);
  for (let i = 0; i < n; i++){ const j = Math.floor(rnd() * on.length / 2) * 2; put(S, cx + (on[j] - 1000) * s, cy - (on[j + 1] - 150) * s, 0, TYPE); }
  if (main) (S.tx = S.tx || []).push([i0, S.k.length]);
}

// every figure is centred on its own drawn bounds and scaled to one common size; its caption, if any, is set
// just under it. The half width and half height of the whole group are kept (S.hw, S.hh), so the figure can be
// set against an edge: standing on its heading, hanging from its lead, or flush with the right of its column.
// Bounds are taken as the figure is seen, leaving out the ground, the traces and the caption.
function normalise(S){
  const p = S.p, k = S.k, n = k.length; S.hw = 1.65; S.hh = .95; if (!n) return;
  const cap = new Uint8Array(n); (S.tx || []).forEach(([a, b]) => { for (let i = a; i < b; i++) cap[i] = 1; });
  const c = Math.cos(PITCH), sn = Math.sin(PITCH);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < n; i++){
    if (cap[i] || k[i] === GROUND || k[i] === TRACE) continue;
    const x = p[3 * i], y = k[i] === TYPE ? p[3 * i + 1] : c * p[3 * i + 1] - sn * p[3 * i + 2];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x0 > x1) return;
  const q = Math.min(3.3 / Math.max(.01, x1 - x0), 1.7 / Math.max(.01, y1 - y0), 1.35), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  let t0 = 1e9, t1 = -1e9;
  for (let i = 0; i < n; i++){
    if (cap[i]){ const y = p[3 * i + 1]; if (y < t0) t0 = y; if (y > t1) t1 = y; continue; }
    p[3 * i] = (p[3 * i] - cx) * q; p[3 * i + 1] = (p[3 * i + 1] - (k[i] === TYPE ? cy : cy / c)) * q; p[3 * i + 2] *= q;
  }
  const fh = (y1 - y0) * q, th = t1 > t0 ? t1 - t0 : 0, gap = th ? .16 : 0, lift = (th + gap) / 2;
  for (let i = 0; i < n; i++){
    if (cap[i]) p[3 * i + 1] += -fh / 2 - gap - t1 + lift;
    else p[3 * i + 1] += k[i] === TYPE ? lift : lift / c;
  }
  S.hw = (x1 - x0) * q / 2; S.hh = (fh + gap + th) / 2;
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
    out.push({ a: y1 + MON[m[1]] / 12, b: y2 == null ? now.getFullYear() + now.getMonth() / 12 : y2 + (MON[m[4]] + 1) / 12, cur: m[3] === 'present' });
  });
  return out.sort((x, y) => x.a - y.a);
}
function short(name){
  const w = String(name).split(/\s+/).filter(Boolean);
  if (w[0] && w[0] === w[0].toUpperCase() && w[0].length > 1) return w[0];
  return w.filter((x) => /^[A-Z]/.test(x)).map((x) => x[0]).join('');
}

// ---------------------------------------------------------------- figures
const EM = .2, EM_LONG = .165, WORD_Y = -1.02;
const FIG = {
  // experience: a career built across several fields, as a suspension bridge: two towers, the main cables and
  // their hangers, one deck, and a lamp on the deck at the start of each real role
  bridge(S){
    const X = 1.7, T = .82, Z = .2, deck = -.3, top = .72, low = -.14;
    const cable = (x) => { const a = Math.abs(x); if (a <= T) return low + (top - low) * (a / T) * (a / T); const u = (a - T) / (X - T); return top + (deck - top) * (1 - (1 - u) * (1 - u) * .82 - .18 * (1 - u)); };
    [-Z, Z].forEach((z) => {
      line(S, [-X, deck, z], [X, deck, z], N * .05, MAIN, .004); line(S, [-X, deck - .07, z], [X, deck - .07, z], N * .02, SEC, .003);
      const c = []; for (let i = 0; i <= 68; i++){ const x = -X + i / 68 * 2 * X; c.push([x, cable(x), z]); } poly(S, c, N * .07, MAIN, .004);
      for (let x = -X + .14; x < X - .1; x += .115) if (Math.abs(Math.abs(x) - T) > .05) line(S, [x, deck, z], [x, cable(x), z], N * .0022, SEC, .002);
      [-T, T].forEach((x) => { line(S, [x - .035, -.78, z], [x - .035, top + .06, z], N * .017, MAIN, .003); line(S, [x + .035, -.78, z], [x + .035, top + .06, z], N * .017, MAIN, .003); });
    });
    [-T, T].forEach((x) => { [-.5, .1, .42, top + .06].forEach((y) => { line(S, [x, y, -Z], [x, y, Z], N * .006, MAIN, .004); }); boxEdges(S, [x, -.79, 0], .24, .06, .6, N * .012, MAIN); });
    for (let x = -X; x <= X + .01; x += X / 14) line(S, [x, deck, -Z], [x, deck, Z], N * .0016, SEC, .002);
    const C = careers(); if (C.length){ const a0 = C[0].a, a1 = Math.max(...C.map((c) => c.b)); C.forEach((c) => { const x = -X + .12 + (c.a - a0) / (a1 - a0) * (2 * X - .24); line(S, [x, deck, Z], [x, deck + .13, Z], N * .003, WORD, .002); ball(S, [x, deck + .16, Z], .032, N * .006, WORD); }); }
    traces(S, N * .01);
  },
  // the career path: a two-rail pathway that climbs and comes forward, a glowing node at each real role start
  path(S){
    const C = careers(); if (!C.length) return FIG.mark(S, 'Career');
    const a0 = Math.floor(C[0].a), a1 = Math.max(...C.map((c) => c.b)), X = (y) => -1.65 + (y - a0) / (a1 - a0) * 3.3;
    const step = 1.15 / C.length, P0 = [];
    let y = -.5, z = -.75;
    P0.push([-1.8, y, z]);
    C.forEach((c) => { P0.push([X(c.a), y, z]); y += step; z += 1.35 / C.length; P0.push([X(c.a), y, z]); });
    P0.push([1.8, y, z]);
    [-.08, .08].forEach((dz) => poly(S, P0.map((p) => [p[0], p[1], p[2] + dz]), N * .15, MAIN, .004));
    for (let i = 1; i < P0.length; i++){ const a = P0[i - 1], b = P0[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = 0; t < L; t += .09){ const q = t / L; line(S, [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q - .08], [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q + .08], 9, SEC, .003); } }
    // every landing stands on two supports, so the path is raised above its own shadow
    for (let i = 0; i < P0.length; i += 2){ const p = P0[i]; [-.08, .08].forEach((dz) => line(S, [p[0], p[1], p[2] + dz], [p[0], -.74, p[2] + dz], N * .007, SEC, .003)); }
    P0.forEach((p, i) => { if (i % 2 === 0 && i && i < P0.length - 1){ ball(S, p, .05, N * .014, MAIN); ring(S, p, .13, .13, N * .01, SEC); } });
    poly(S, P0.map((p) => [p[0], -.74, p[2]]), N * .03, GROUND, .03);
    ring(S, [0, -.74, 0], 1.8, .32, N * .035, GROUND);
    text(S, a0 + ' — today', 0, WORD_Y, EM, N * .2);
    traces(S, N * .025);
  },
  // career at a glance: an architectural walkway from the first year to this one, every role raised on it at
  // its real length, the current role highest, with the two end years on pylons
  timeline(S){
    const C = careers(); if (!C.length) return FIG.mark(S, 'Career');
    const a0 = Math.floor(C[0].a), last = Math.max(...C.map((c) => c.b)), a1 = Math.floor(last), X = (y) => -1.62 + (y - a0) / (last - a0) * 3.24;
    boxEdges(S, [0, -.42, 0], 3.5, .07, .6, N * .1, MAIN);
    face(S, [0, -.385, 0], 3.5, .6, N * .025, SEC, 'xz');
    for (let y = a0; y <= a1; y++) line(S, [X(y), -.38, -.3], [X(y), -.38, .3], N * .003, SEC, .003);
    C.forEach((c) => {
      const w = Math.max(.06, X(c.b) - X(c.a)), h = c.cur ? .62 : .26, cx = X(c.a) + w / 2;
      boxEdges(S, [cx, -.385 + h / 2, 0], w, h, .4, N * (.03 + w * .045), MAIN);
      face(S, [cx, -.385 + h, 0], w, .4, N * (.008 + w * .02), c.cur ? WORD : SEC, 'xz');
    });
    [[-1.75, String(a0)], [1.75, String(a1)]].forEach(([x, yr]) => { line(S, [x, -.42, .3], [x, .25, .3], N * .02, MAIN); ball(S, [x, .27, .3], .04, N * .008, MAIN); text(S, yr, x, -.68, .11, N * .035); });
    traces(S, N * .02);
  },
  // Imam Bukhari Trust: two buildings of six and ten storeys on one substantial podium, ordered windows
  towers(S, word){
    boxEdges(S, [0, -.74, 0], 2.7, .16, 1.25, N * .07, MAIN);
    face(S, [0, -.66, 0], 2.7, 1.25, N * .018, SEC, 'xz');
    const t = (cx, n, w, d, fh, k) => {
      const y0 = -.66;
      for (let i = 0; i <= n; i++) boxEdges(S, [cx, y0 + i * fh, 0], w, .01, d, N * .011 * k, i === 0 || i === n ? MAIN : SEC);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach((q) => line(S, [cx + q[0] * w / 2, y0, q[1] * d / 2], [cx + q[0] * w / 2, y0 + n * fh, q[1] * d / 2], N * .014 * k, MAIN, .003));
      [-.33, .33].forEach((q) => line(S, [cx + q * w / 2, y0, d / 2], [cx + q * w / 2, y0 + n * fh, d / 2], N * .006 * k, SEC, .003));
      for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) face(S, [cx - w * .375 + c * w * .25, y0 + i * fh + fh * .5, d / 2 + .004], w * .14, fh * .42, N * .0011 * k, SEC);
    };
    t(-.66, 6, .84, .72, .13, 1); t(.62, 10, .7, .6, .14, .9);
    text(S, word || 'Imam Bukhari Trust', 0, WORD_Y - .2, EM_LONG, N * .2);
    traces(S, N * .02);
  },
  // TecTesla: automation as three layers, input, processing and output, joined by flows, with a central pathway
  panel(S, word){
    const L = [[-1.2, .05, .35, .66, 1.0], [0, .1, 0, 1.0, 1.32], [1.2, .05, -.35, .66, 1.0]];
    L.forEach(([x, y, z, w, h], i) => {
      boxEdges(S, [x, y, z], w, h, .08, N * (i === 1 ? .09 : .05), MAIN);
      const rows = i === 1 ? 4 : 3;
      for (let r = 0; r < rows; r++){ const ry = y + h / 2 - (r + 1) * h / (rows + 1); line(S, [x - w * .38, ry, z + .05], [x + w * .38, ry, z + .05], N * (i === 1 ? .018 : .01), i === 1 ? WORD : SEC, .004); for (let c = 0; c < (i === 1 ? 6 : 3); c++) ball(S, [x - w * .32 + c * (w * .64 / Math.max(1, (i === 1 ? 5 : 2))), ry + .05, z + .06], .014, N * .0018, MAIN); }
    });
    line(S, [0, -.56, .06], [0, .76, .06], N * .03, WORD, .004);
    arc(S, [-.87, .1, .35], [-.5, .1, 0], .12, N * .02, SEC); arc(S, [.5, .1, 0], [.87, .1, -.35], .12, N * .02, SEC);
    arc(S, [-.87, -.25, .35], [-.5, -.25, 0], -.1, N * .012, SEC); arc(S, [.5, -.25, 0], [.87, -.25, -.35], -.1, N * .012, SEC);
    ring(S, [0, -.74, 0], 1.75, .3, N * .03, GROUND);
    text(S, word || 'Automation', 0, WORD_Y - .04, EM, N * .19);
    traces(S, N * .02);
  },
  // YouthBees: an IT network, a central rack as the hub, devices on two levels joined to it by straight links,
  // standing on a circuit plate
  network(S, word){
    boxEdges(S, [0, .0, 0], .5, .78, .42, N * .06, MAIN);
    for (let i = 0; i < 6; i++) line(S, [-.2, .3 - i * .11, .215], [.2, .3 - i * .11, .215], N * .006, WORD, .003);
    ring(S, [0, -.39, 0], .42, .3, N * .02, SEC);
    const up = [], dn = [];
    for (let i = 0; i < 4; i++){ const a = (i + .5) / 4 * Math.PI * 2; up.push([Math.cos(a) * 1.4, .5, Math.sin(a) * .5]); }
    for (let i = 0; i < 4; i++){ const a = i / 4 * Math.PI * 2; dn.push([Math.cos(a) * 1.25, -.42, Math.sin(a) * .62]); }
    up.forEach((n) => { boxEdges(S, n, .2, .12, .14, N * .014, MAIN); ball(S, [n[0], n[1] + .02, n[2] + .08], .012, N * .0015, WORD); line(S, [0, .39, 0], n, N * .02, SEC, .003); });
    dn.forEach((n) => { boxEdges(S, n, .22, .1, .16, N * .014, MAIN); line(S, [0, -.39, 0], n, N * .018, SEC, .003); line(S, n, [n[0], -.72, n[2]], N * .004, TRACE, .002); });
    boxEdges(S, [0, -.74, 0], 3, .02, 1.5, N * .04, SEC);
    for (let i = 0; i < 5; i++){ const x = -1.2 + i * .6; line(S, [x, -.73, -.7], [x, -.73, .7], N * .006, TRACE, .002); }
    text(S, word || 'IT support', 0, WORD_Y - .04, EM, N * .18);
    traces(S, N * .02);
  },
  // early career: the receipt from the point of sale feeds a visible data pathway into the MIS report
  receipt(S, word){
    const rx = -1.05, rw = .82, top = .7, bot = -.6, zz = [];
    for (let i = 0; i <= 12; i++) zz.push([rx - rw / 2 + i * rw / 12, bot + (i % 2) * .05, .1]);
    poly(S, [[rx - rw / 2, bot, .1], [rx - rw / 2, top, .1], [rx + rw / 2, top, .1], [rx + rw / 2, bot, .1]], N * .07, MAIN);
    poly(S, zz, N * .025, MAIN);
    for (let r = 0; r < 5; r++) line(S, [rx - rw * .36, top - .16 - r * .2, .1], [rx + rw * (r % 2 ? .1 : .3), top - .16 - r * .2, .1], N * .012, SEC, .003);
    [-.05, .05].forEach((o) => arc(S, [rx + rw / 2 + .02, .15 + o, .1], [.25, -.48 + o, 0], .35, N * .045, WORD, .004));
    [.42, .7, .55, .9, .74].forEach((h, i) => { const x = .3 + i * .28; boxEdges(S, [x, -.6 + h / 2, 0], .18, h, .3, N * .03, MAIN); face(S, [x, -.6 + h, 0], .18, .3, N * .006, WORD, 'xz'); });
    boxEdges(S, [-.1, -.66, 0], 3.1, .06, .7, N * .05, SEC);
    text(S, word || 'POS · MIS', 0, WORD_Y - .08, EM, N * .18);
    traces(S, N * .02);
  },
  // management scope: a strong oval of ten places at slightly different heights, joined to a central
  // coordination ring
  team(S, word){
    // the table: an oval top with an inner and an outer edge, ten places set evenly around it, and a raised
    // coordination hub in the middle with a spoke to every place
    const Y = -.34;
    ring(S, [0, Y, 0], 1.32, .66, N * .1, MAIN, 'xz', .01);
    ring(S, [0, Y, 0], 1.1, .52, N * .05, MAIN, 'xz', .01);
    for (let i = 0; i < 260; i++){ const a = rnd() * Math.PI * 2, u = 1.1 + rnd() * .22; put(S, Math.cos(a) * u, Y, Math.sin(a) * u * .5, SEC); }
    ring(S, [0, Y, 0], .34, .18, N * .035, WORD); ring(S, [0, Y + .26, 0], .34, .18, N * .035, WORD);
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach((q) => line(S, [q[0] * .34, Y, q[1] * .18], [q[0] * .34, Y + .26, q[1] * .18], N * .006, WORD, .003));
    line(S, [0, Y + .26, 0], [0, Y + .62, 0], N * .012, WORD, .004); ball(S, [0, Y + .66, 0], .07, N * .02, WORD);
    for (let i = 0; i < 10; i++){
      const a = (i + .5) / 10 * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), x = c * 1.58, z = sn * .8;
      boxEdges(S, [x, Y + .07, z], .17, .14, .12, N * .012, MAIN);
      face(S, [x, Y + .14, z], .17, .12, N * .002, WORD, 'xz');
      line(S, [c * .34, Y + .02, sn * .18], [c * 1.08, Y + .02, sn * .54], N * .008, SEC, .003);
    }
    ring(S, [0, -.74, 0], 1.85, .38, N * .025, GROUND);
    text(S, word || 'Team', 0, WORD_Y, EM, N * .2);
    traces(S, N * .015);
  },
  // affiliations: three rings in perspective at different depths, linked where they meet, with one stream
  // running through all three
  rings(S, names){
    const n = Math.max(1, names.length), sp = 3 / n, r = Math.min(.6, sp * .56);
    const C = names.map((nm, i) => [(i - (n - 1) / 2) * sp, 0, i % 2 ? .1 : -.1]);
    names.forEach((nm, i) => { const ry = (i - (n - 1) / 2) * -.22; ring3(S, C[i], r, ry, N * .14 / n * 3, MAIN); ring3(S, C[i], r * .93, ry, N * .035 / n * 3, SEC); text(S, nm, C[i][0], 0, .15, N * .09 / n * 3); });
    // where two organisations meet in one person: a point of light in each overlap
    for (let i = 1; i < n; i++){ const x = (C[i - 1][0] + C[i][0]) / 2; [.17, -.17].forEach((y) => ball(S, [x, y, 0], .032, N * .006, WORD)); }
  },
  // ---- home page: each figure says what its section holds, never one of the Experience figures again
  // meet: the desk where the systems are built, an open ledger, a laptop and a lamp lighting the work
  desk(S, word){
    const T = -.18;
    boxEdges(S, [0, T, 0], 2.9, .07, 1.05, N * .08, MAIN);
    face(S, [0, T + .036, 0], 2.9, 1.05, N * .02, SEC, 'xz');
    [[-1.35, -.45], [1.35, -.45], [-1.35, .45], [1.35, .45]].forEach((q) => line(S, [q[0], T - .035, q[1]], [q[0], -.74, q[1]], N * .01, MAIN, .004));
    // the open ledger: two pages rising gently from the spine, lines of entries on both
    const lx = -.55;
    [-1, 1].forEach((sd) => {
      const pg = []; for (let i = 0; i <= 10; i++){ const u = i / 10; pg.push([lx + sd * u * .52, T + .05 + Math.sin(u * Math.PI) * .05 * (1 - u * .4), .12]); }
      poly(S, [...pg, [lx + sd * .52, T + .05, -.28], [lx, T + .05, -.28]], N * .03, MAIN, .003);
      for (let r = 0; r < 5; r++){ const z = .02 - r * .065; line(S, [lx + sd * .07, T + .075, z], [lx + sd * .44, T + .075, z], N * .005, WORD, .003); }
    });
    line(S, [lx, T + .05, .12], [lx, T + .05, -.28], N * .006, MAIN, .003);
    // the laptop: base on the desk, screen leaning back, rows lit on the screen
    const bx = .65;
    boxEdges(S, [bx, T + .055, .05], .78, .02, .5, N * .03, MAIN);
    const sc = (u, v) => [bx - .39 + u * .78, T + .065 + v * .48, -.2 - v * .12];
    poly(S, [sc(0, 0), sc(0, 1), sc(1, 1), sc(1, 0)], N * .035, MAIN, .003);
    for (let r = 0; r < 5; r++){ const v = .2 + r * .14; line(S, sc(.12, v), sc(r % 2 ? .62 : .86, v), N * .006, WORD, .003); }
    // the lamp: base, two arms, a shade, and a soft cone of light falling on the ledger
    const L0 = [-1.25, T + .04, -.3], L1 = [-1.2, T + .62, -.32], L2 = [-.8, T + .78, -.12];
    ring(S, L0, .12, .08, N * .008, MAIN); poly(S, [L0, L1, L2], N * .02, MAIN, .003);
    ring(S, [-.74, T + .7, -.08], .13, .09, N * .012, MAIN);
    for (let i = 0; i < N * .03; i++){ const q = rnd(), a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * (.13 + q * .32); put(S, -.74 + (lx + .02 - -.74) * q + Math.cos(a) * rr, T + .7 - q * .64, -.08 + (-.06 - -.08) * q + Math.sin(a) * rr * .6, TRACE); }
    text(S, word || 'Leadership', 0, WORD_Y, EM, N * .19);
    traces(S, N * .015);
  },
  // core capabilities: a drafting board with the plan of a working system laid out on it, a set square and rule
  board(S, word){
    const tilt = .62, c = Math.cos(tilt), sn = Math.sin(tilt), B = (u, v, o = 0) => [u, -.2 + v * sn + o * c, -v * c + o * sn];
    poly(S, [B(-1.45, -.62), B(-1.45, .62), B(1.45, .62), B(1.45, -.62), B(-1.45, -.62)], N * .08, MAIN, .004);
    for (let i = 0; i < N * .02; i++) put(S, ...B((rnd() - .5) * 2.9, (rnd() - .5) * 1.24), SEC);
    // the plan of a process: steps in a flow, one decision, and a feedback loop back to the start
    const st = [[-1.15, -.05], [-.55, -.05], [.05, -.05], [.65, .25], [.65, -.35]];
    st.forEach(([u, v], i) => { const w = .38, h = .26; if (i === 2){ poly(S, [B(u - .2, v, .01), B(u, v + .17, .01), B(u + .2, v, .01), B(u, v - .17, .01), B(u - .2, v, .01)], N * .018, WORD, .003); } else poly(S, [B(u - w / 2, v - h / 2, .01), B(u + w / 2, v - h / 2, .01), B(u + w / 2, v + h / 2, .01), B(u - w / 2, v + h / 2, .01), B(u - w / 2, v - h / 2, .01)], N * .018, WORD, .003); });
    [[-.96, -.36, -.05, -.05], [-.36, -.2, -.05, -.05], [.25, .46, -.05, .25], [.25, .46, -.05, -.35]].forEach(([u0, u1, v0, v1]) => { line(S, B(u0, v0, .012), B(u1, v1, .012), N * .006, MAIN, .002); ball(S, B(u1, v1, .014), .018, N * .0015, MAIN); });
    poly(S, [B(.84, .25, .012), B(1.0, .25, .012), B(1.0, .5, .012), B(-1.15, .5, .012), B(-1.15, .08, .012)], N * .016, SEC, .003);
    // set square and rule resting on the board
    poly(S, [B(.85, -.5, .03), B(1.3, -.5, .03), B(.85, .25, .03), B(.85, -.5, .03)], N * .02, MAIN, .003);
    poly(S, [B(-1.4, .5, .03), B(.9, .5, .03), B(.9, .56, .03), B(-1.4, .56, .03), B(-1.4, .5, .03)], N * .016, SEC, .003);
    // the stand
    [[-1.2, 1], [1.2, 1]].forEach(([u]) => { line(S, B(u, -.62), [u, -.74, .2], N * .008, MAIN, .003); line(S, B(u, .62), [u, -.74, -.4], N * .008, SEC, .003); });
    ring(S, [0, -.74, 0], 1.75, .32, N * .025, GROUND);
    text(S, word || 'Capabilities', 0, WORD_Y - .04, EM, N * .19);
    traces(S, N * .015);
  },
  // featured projects: a tower crane raising a frame, storey by storey, with a beam on its hook
  crane(S, word){
    const mx = -.95, top = .78;
    [-.08, .08].forEach((dx) => [-.08, .08].forEach((dz) => line(S, [mx + dx, -.74, dz], [mx + dx, top, dz], N * .018, MAIN, .003)));
    for (let y = -.74; y < top - .05; y += .12){ line(S, [mx - .08, y, .08], [mx + .08, y + .12, .08], N * .003, SEC, .002); line(S, [mx + .08, y, -.08], [mx - .08, y + .12, -.08], N * .003, SEC, .002); }
    // jib and counter-jib with the ties to the peak
    [[-.05], [.05]].forEach(([dz]) => line(S, [mx - .62, top, dz], [mx + 2.3, top, dz], N * .03, MAIN, .003));
    line(S, [mx, top + .32, 0], [mx + 2.3, top, 0], N * .012, SEC, .003); line(S, [mx, top + .32, 0], [mx - .62, top, 0], N * .008, SEC, .003);
    line(S, [mx, top, 0], [mx, top + .32, 0], N * .006, MAIN, .003);
    boxEdges(S, [mx - .5, top - .1, 0], .22, .18, .16, N * .01, MAIN);
    for (let x = mx + .1; x < mx + 2.25; x += .14) line(S, [x, top, -.05], [x + .07, top, .05], N * .0015, SEC, .002);
    // trolley, cable and the beam on its hook
    const hx = mx + 1.55; line(S, [hx, top, 0], [hx, .28, 0], N * .01, WORD, .002);
    boxEdges(S, [hx, .24, 0], .6, .05, .07, N * .012, WORD);
    // the frame being raised: three storeys standing, the fourth still open
    const fx = .75, fw = 1.1, fd = .7, fh = .26;
    for (let i = 0; i <= 3; i++) boxEdges(S, [fx, -.74 + i * fh, 0], fw, .012, fd, N * (i === 3 ? .012 : .02), i === 3 ? SEC : MAIN);
    [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1]].forEach((q) => line(S, [fx + q[0] * fw / 2, -.74, q[1] * fd / 2], [fx + q[0] * fw / 2, -.74 + 3 * fh, q[1] * fd / 2], N * .009, MAIN, .003));
    ring(S, [0, -.74, 0], 1.85, .34, N * .022, GROUND);
    text(S, word || 'Projects', 0, WORD_Y, EM, N * .19);
    traces(S, N * .015);
  },
  // professional experience: the roles as layers laid one on another in time order, each as long as the role
  layers(S, word){
    const C = careers(); if (!C.length) return FIG.mark(S, 'Experience');
    const top = Math.max(...C.map((c) => c.b - c.a)), n = C.length, gap = Math.min(.26, 1.25 / n);
    C.forEach((c, i) => {
      const y = -.66 + i * gap, w = .8 + 2.3 * (c.b - c.a) / top, d = .5 + .3 * (c.b - c.a) / top;
      boxEdges(S, [0, y, 0], w, .05, d, N * (.035 + w * .018), c.cur ? WORD : MAIN);
      face(S, [0, y + .026, 0], w, d, N * (.008 + w * .006), c.cur ? WORD : SEC, 'xz');
    });
    // one line of light runs up through every layer: the roles were built on one another
    line(S, [0, -.74, 0], [0, -.66 + (n - 1) * gap + .2, 0], N * .02, WORD, .004);
    ball(S, [0, -.66 + (n - 1) * gap + .22, 0], .05, N * .008, WORD);
    ring(S, [0, -.74, 0], 1.7, .32, N * .022, GROUND);
    text(S, word || 'Experience', 0, WORD_Y - .02, EM, N * .19);
    traces(S, N * .015);
  },
  // the journal: an open book, pages curving up from the spine, a few pages still turning
  book(S, word){
    const Y = -.38;
    [-1, 1].forEach((sd) => {
      for (let i = 0; i < N * .035; i++){ const u = rnd(), z = (rnd() - .5) * 1.1; put(S, sd * u * 1.25, Y + Math.sin(Math.min(1, u * 1.6) * Math.PI / 2) * .16 * (1 - u * .35), z, u > .97 || Math.abs(z) > .53 ? MAIN : SEC); }
      const edge = []; for (let i = 0; i <= 12; i++){ const u = i / 12; edge.push([sd * u * 1.25, Y + Math.sin(Math.min(1, u * 1.6) * Math.PI / 2) * .16 * (1 - u * .35), .55]); }
      poly(S, edge, N * .03, MAIN, .003); poly(S, edge.map((e) => [e[0], e[1], -.55]), N * .03, MAIN, .003);
      for (let r = 0; r < 6; r++){ const z = .38 - r * .14; for (let i = 0; i < N * .006; i++){ const u = .12 + rnd() * .75; put(S, sd * u * 1.25, Y + .01 + Math.sin(Math.min(1, u * 1.6) * Math.PI / 2) * .16 * (1 - u * .35), z, WORD); } }
    });
    // pages turning over the spine
    [.4, .56].forEach((q) => {
      const a = Math.PI * q, tip = (u) => [Math.cos(a) * u * 1.1, Y + .03 + Math.sin(a) * u * .9];
      const P1 = tip(1);
      poly(S, [[0, Y + .03, .55], [P1[0], P1[1], .55], [P1[0], P1[1], -.55], [0, Y + .03, -.55]], N * .03, MAIN, .003);
      for (let i = 0; i < N * .008; i++){ const u = .1 + rnd() * .85, z = (rnd() - .5) * 1.0, T = tip(u); put(S, T[0], T[1], z, SEC); }
    });
    line(S, [0, Y + .01, -.56], [0, Y + .01, .56], N * .01, MAIN, .003);
    line(S, [.08, Y + .03, .55], [.12, Y - .3, .62], N * .006, WORD, .003);
    text(S, word || 'Journal', 0, WORD_Y, EM, N * .19);
    traces(S, N * .015);
  },
  // education: one book for each degree on record, stacked, with the mortarboard resting on top
  cap(S, n, word){
    n = Math.max(1, Math.min(4, n || 3)); let y = -.74;
    for (let i = 0; i < n; i++){
      const w = 2.3 - i * .16, d = .8 - i * .04, h = .22, rot = (i % 2 ? 1 : -1) * .06 * i;
      const cx = (i % 2 ? .06 : -.06);
      boxEdges(S, [cx, y + h / 2, 0], w, h, d, N * .04, MAIN);
      line(S, [cx - w / 2 + .05, y + h / 2, d / 2 + .004], [cx + w / 2 - .05, y + h / 2, d / 2 + .004], N * .006, WORD, .003);
      face(S, [cx, y + h / 2, d / 2 + .003], w - .06, h - .05, N * .006, SEC);
      y += h;
    }
    const s = 1.0, cy = y + .2, a = Math.PI / 4, Pq = [0, 1, 2, 3, 0].map((i) => [Math.cos(a + i * Math.PI / 2) * s, cy, Math.sin(a + i * Math.PI / 2) * s * .9]);
    poly(S, Pq, N * .05, MAIN, .004); face(S, [0, cy, 0], 1.25, 1.25, N * .015, SEC, 'xz');
    ring(S, [0, y + .02, 0], .42, .36, N * .025, MAIN); line(S, [-.42, y + .02, 0], [-.42, cy, 0], N * .005, MAIN, .003); line(S, [.42, y + .02, 0], [.42, cy, 0], N * .005, MAIN, .003);
    ball(S, [0, cy + .015, 0], .03, N * .003, WORD);
    poly(S, [[0, cy + .015, 0], [.86, cy, .45], [.9, cy - .4, .48]], N * .014, WORD, .003); ball(S, [.9, cy - .44, .48], .05, N * .008, WORD);
    ring(S, [0, -.74, 0], 1.6, .3, N * .022, GROUND);
    text(S, word || 'Education', 0, WORD_Y, EM, N * .19);
    traces(S, N * .015);
  },
  // research: papers laid out, a lens over one of them, and the references drawn out as linked points
  lens(S, word){
    // three papers fanned evenly about the middle one
    [[-.62, 0, .13], [.62, 0, -.13], [0, .22, 0]].forEach(([x, z, r], j) => {
      const c = Math.cos(r), sn = Math.sin(r), Q2 = (u, v) => [x + u * c - v * sn, -.5 + j * .02, z + u * sn + v * c];
      poly(S, [Q2(-.42, -.32), Q2(.42, -.32), Q2(.42, .32), Q2(-.42, .32), Q2(-.42, -.32)], N * .035, MAIN, .003);
      for (let i = 0; i < 5; i++){ const v = -.2 + i * .1; line(S, Q2(-.32, v), Q2(i === 0 ? .1 : .32, v), N * .004, j === 2 ? WORD : SEC, .002); }
    });
    // the lens over the middle paper
    const L = [0, -.06, .16]; ring3(S, L, .25, 0, N * .045, MAIN); ring3(S, L, .215, 0, N * .012, SEC);
    line(S, [.17, -.25, .16], [.36, -.46, .2], N * .016, MAIN, .008);
    // the references it leads to: linked points in an even arc above
    const nodes = [[-1.15, .12, 0], [-.68, .5, -.1], [0, .66, -.15], [.68, .5, -.1], [1.15, .12, 0]];
    nodes.forEach((q, i) => { ball(S, q, .05, N * .008, i % 2 ? MAIN : WORD); ring(S, q, .095, .095, N * .007, SEC, 'xy'); if (i) line(S, nodes[i - 1], q, N * .012, SEC, .003); });
    line(S, [0, .2, .16], nodes[2], N * .01, SEC, .003); line(S, nodes[1], nodes[3], N * .008, SEC, .003);
    text(S, word || 'Research', 0, WORD_Y, EM, N * .19);
    traces(S, N * .01);
  },
  // featured projects: the evidence of one project — its photograph shown on an easel,
  // standing on the rose-gold rail the project ran along, with a point of light at each stage
  dossier(S, word){
    const F = (u, v) => [u, -.06 + v * .96, -.2 - v * .2];
    poly(S, [F(-.95, -.5), F(.95, -.5), F(.95, .5), F(-.95, .5), F(-.95, -.5)], N * .07, MAIN, .004);
    poly(S, [F(-.87, -.42), F(.87, -.42), F(.87, .42), F(-.87, .42), F(-.87, -.42)], N * .022, SEC, .003);
    // inside the frame, the plain sign of a photograph: a horizon of hills and a sun
    poly(S, [F(-.87, -.22), F(-.5, .1), F(-.22, -.12), F(.15, .2), F(.52, -.08), F(.87, .04)], N * .03, SEC, .003);
    ring(S, F(.48, .26), .075, .075, N * .007, WORD, 'xy');
    // the easel it is shown on: two front legs, one behind, and the ledge under the frame
    [-1, 1].forEach((d) => { line(S, [d * .56, -.6, .0], [d * .72, -.98, .1], N * .012, MAIN, .005); line(S, [d * .1, .62, -.3], [d * .16, .42, -.3], N * .006, MAIN, .005); });
    line(S, [0, -.6, -.3], [0, -.86, -.5], N * .005, SEC, .004); line(S, [-.1, .62, -.3], [.1, .62, -.3], N * .005, MAIN, .005);
    line(S, [-.62, -.56, .02], [.62, -.56, .02], N * .016, WORD, .008);
    // the rail the project ran along, with its stages
    line(S, [-1.5, -.98, .1], [1.5, -.98, .1], N * .025, SEC, .003);
    [-1.5, -.75, 0, .75, 1.5].forEach((x) => ball(S, [x, -.98, .1], .032, N * .005, WORD));
    text(S, word || 'Projects', 0, WORD_Y, EM, N * .19);
    traces(S, N * .01);
  },
  // projects page: the case studies as framed plates standing along one rail, each with its document in front
  workbench(S, n){
    n = Math.max(1, Math.min(7, n || 5));
    const sel = Math.floor((n - 1) / 2);
    for (let i = 0; i < n; i++){
      const t = n === 1 ? 0 : i / (n - 1) - .5, x = t * 3, z = -Math.abs(t) * .7 + .1, on = i === sel;
      const w = .52, h = .66, y0 = -.6, lean = .1 + Math.abs(t) * .08, ry = -t * .5, c = Math.cos(ry), sn = Math.sin(ry);
      const Q = (u, v, o = 0) => [x + u * c + o * sn, y0 + v, z - lean * v / h - u * sn + o * c];
      poly(S, [Q(-w / 2, 0), Q(w / 2, 0), Q(w / 2, h), Q(-w / 2, h), Q(-w / 2, 0)], N * (on ? .045 : .028), on ? SEC : MAIN, .003);
      // the dossier sheet inside the frame: a title block, then lines of the case, about four fifths of the frame
      const sw = w * .84, sh = h * .86, sy = h * .07;
      poly(S, [Q(-sw / 2, sy, .01), Q(sw / 2, sy, .01), Q(sw / 2, sy + sh, .01), Q(-sw / 2, sy + sh, .01), Q(-sw / 2, sy, .01)], N * (on ? .02 : .016), on ? WORD : SEC, .002);
      for (let j = 0; j < N * (on ? .006 : .004); j++) put(S, ...Q(-sw * .4 + rnd() * sw * .5, sy + sh * .82 + rnd() * sh * .1, .012), on ? WORD : SEC);
      for (let r = 0; r < 6; r++){ const v = sy + sh * (.66 - r * .1); line(S, Q(-sw * .4, v, .012), Q(r % 3 === 2 ? 0 : sw * .4, v, .012), N * (on ? .004 : .003), on ? WORD : SEC, .002); }
      ball(S, [x, -.72, z + .32], on ? .045 : .03, N * (on ? .006 : .003), on ? WORD : MAIN);
    }
    const rail = []; for (let i = 0; i <= 20; i++){ const t = i / 20 - .5; rail.push([t * 3.2, -.72, -Math.abs(t) * .7 + .42]); }
    poly(S, rail, N * .035, SEC, .003);
    text(S, n + (n === 1 ? ' case study' : ' case studies'), 0, WORD_Y - .02, EM, N * .19);
    traces(S, N * .012);
  },
  // achievements: the record as an archive, one drawer for each year with one card for each entry in it,
  // the latest year drawn out and brightest
  archive(S){
    const Y = window.YRS; if (!Y) return FIG.mark(S, 'Record');
    const yrs = []; for (let y = Y.minY; y <= Y.maxY; y++) if (Y.perY[y]) yrs.push(y);
    const n = yrs.length, W = 3.3, dw = W / n, total = yrs.reduce((a, y) => a + Y.perY[y], 0);
    boxEdges(S, [0, -.5, 0], W + .08, .5, .8, N * .07, MAIN);
    yrs.forEach((y, i) => {
      const x = -W / 2 + dw * (i + .5), last = i === n - 1, out = last ? .5 : 0, c = Y.perY[y];
      boxEdges(S, [x, -.5, .4 + out / 2], dw * .9, .4, out || .02, N * (last ? .03 : .01), last ? WORD : SEC);
      if (last) for (let k = 0; k < c; k++){ const z = .45 + (k / Math.max(1, c - 1)) * .38; line(S, [x - dw * .38, -.34, z], [x + dw * .38, -.34, z], N * .0012, WORD, .002); line(S, [x - dw * .38, -.34, z], [x - dw * .38, -.18, z], N * .0006, WORD, .002); }
      else { const hh = Math.min(.36, .06 + .3 * c / Y.peak); for (let k = 0; k < Math.min(c, 12); k++) line(S, [x - dw * .32 + k * dw * .64 / 12, -.25, 0], [x - dw * .32 + k * dw * .64 / 12, -.25 + hh, 0], N * .0015, MAIN, .002); }
      ball(S, [x, -.5, .43 + out], .018, N * .0015, MAIN);
      line(S, [x, -.75, .42], [x, y % 5 === 0 ? -.82 : -.79, .42], N * .002, MAIN, .002);
      text(S, "'" + String(y).slice(2), x, -1.2, .11, N * .014);
    });
    text(S, total + ' entries', 0, WORD_Y - .2, EM, N * .17);
    traces(S, N * .015);
  },
  // profile: an open folio, an empty frame where the portrait sits on the page, and four chapter tabs
  folio(S, chapters){
    // the folio stands open on the desk, both pages raised toward the reader like the drafting board
    const tl = .95, ct = Math.cos(tl), st2 = Math.sin(tl), B = (u, v, o = 0) => [u, -.62 + (v + .55) * st2 + o * ct, -(v + .55) * ct + o * st2 + .2];
    poly(S, [B(-1.6, -.55), B(1.6, -.55), B(1.6, .55), B(-1.6, .55), B(-1.6, -.55)], N * .06, MAIN, .004);
    line(S, B(0, -.55, .01), B(0, .55, .01), N * .012, SEC, .003);
    for (let i = 0; i < N * .012; i++) put(S, ...B((rnd() - .5) * 3.2, (rnd() - .5) * 1.1), TRACE);
    // left page: a name block and the lines of the profile
    for (let j = 0; j < N * .02; j++) put(S, ...B(-1.35 + rnd() * .75, .3 + rnd() * .1, .01), WORD);
    line(S, B(-1.35, .18, .01), B(-.25, .18, .01), N * .006, SEC, .002);
    for (let r = 0; r < 6; r++) line(S, B(-1.35, .05 - r * .1, .01), B(r % 3 === 2 ? -.75 : -.25, .05 - r * .1, .01), N * .005, SEC, .002);
    // right page: four chapters as sheets, each tab standing above the page edge
    (chapters || []).slice(0, 4).forEach((c, i) => {
      const o = .015 + i * .012, y1 = .42 - i * .1, tx = .2 + i * .34;
      poly(S, [B(.15, -.48, o), B(1.45, -.48, o), B(1.45, y1, o), B(.15, y1, o), B(.15, -.48, o)], N * .016, i === 0 ? WORD : SEC, .003);
      poly(S, [B(tx, y1, o), B(tx, y1 + .1, o), B(tx + .28, y1 + .1, o), B(tx + .28, y1, o)], N * .006, MAIN, .002);
    });
    poly(S, [B(-.02, .55, .02), B(.05, -.2, .02), B(.02, -.7, .02)], N * .01, WORD, .003);
    text(S, (chapters || []).join('  ·  '), 0, WORD_Y - .02, .16, N * .19);
    traces(S, N * .012);
  },
  // contact: the card, a quiet beacon of light, and a thin line out to each way of reaching me
  beacon(S, dests){
    const bx = -.15;
    ring(S, [bx, -.72, 0], .2, .12, N * .015, MAIN); ring(S, [bx, -.72, 0], .1, .06, N * .008, SEC);
    [-.025, .025].forEach((d) => line(S, [bx + d, -.72, 0], [bx + d * .4, .72, 0], N * .04, WORD, .005));
    ring(S, [bx, .1, 0], .06, .04, N * .004, SEC); ring(S, [bx, -.3, 0], .08, .05, N * .004, SEC);
    for (let i = 0; i < N * .03; i++){ const v = Math.pow(rnd(), .7); put(S, bx + (rnd() - .5) * .08 * (1 - v), -.72 + v * 1.44, (rnd() - .5) * .08 * (1 - v), SEC); }
    ball(S, [bx, .74, 0], .05, N * .01, WORD);
    // the card at the foot of the beacon
    poly(S, [[-1.55, -.7, .35], [-.55, -.7, .35], [-.55, -.7, -.25], [-1.55, -.7, -.25], [-1.55, -.7, .35]], N * .04, MAIN, .003);
    for (let r = 0; r < 4; r++) line(S, [-1.45, -.69, .2 - r * .12], [r ? -.9 : -.7, -.69, .2 - r * .12], N * .005, r ? SEC : WORD, .002);
    line(S, [-.55, -.7, .05], [bx, -.7, 0], N * .008, SEC, .002);
    (dests || []).slice(0, 3).forEach((d, i) => {
      const p2 = [.85, .45 - i * .42, -.1 + i * .1], from = [bx, .45 - i * .42 + .08, 0];
      line(S, from, p2, N * .014, SEC, .003); ball(S, p2, .05, N * .008, MAIN); ring(S, p2, .11, .11, N * .006, SEC, 'xy');
      text(S, d, p2[0] + .45, p2[1] - .03, .15, N * .035);
    });
    text(S, 'Contact', 0, WORD_Y - .02, EM, N * .17);
    traces(S, N * .012);
  },
  // professional experience: a briefcase, closed and ready, with a folder of work standing in front of it
  briefcase(S){
    const W = 2.3, H = 1.15, D = .5, y0 = -.74, cy = y0 + H / 2;
    boxEdges(S, [0, cy, 0], W, H, D, N * .11, MAIN);
    // the lid seam all round, the two latches and the corner guards
    const sy = y0 + H - .3;
    poly(S, [[-W / 2, sy, D / 2 + .004], [W / 2, sy, D / 2 + .004], [W / 2, sy, -D / 2], [-W / 2, sy, -D / 2], [-W / 2, sy, D / 2 + .004]], N * .03, SEC, .003);
    [-.7, .7].forEach((x) => { boxEdges(S, [x, sy, D / 2 + .02], .2, .14, .04, N * .01, WORD); });
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([sx, sy2]) => { const cx = sx * (W / 2 - .07), yy = sy2 > 0 ? y0 + H - .07 : y0 + .07; line(S, [cx - .07 * sx, yy, D / 2 + .006], [cx + .07 * sx, yy, D / 2 + .006], N * .002, SEC, .002); });
    // the handle: a raised loop on two posts
    [-.32, .32].forEach((x) => line(S, [x, y0 + H, 0], [x, y0 + H + .12, 0], N * .006, MAIN, .004));
    arc(S, [-.32, y0 + H + .12, 0], [.32, y0 + H + .12, 0], .24, N * .025, MAIN, .004);
    arc(S, [-.24, y0 + H + .12, 0], [.24, y0 + H + .12, 0], .16, N * .012, SEC, .003);
    // a light fill on the front face so it reads as a surface
    face(S, [0, cy, D / 2 + .002], W - .1, H - .1, N * .02, SEC);
    traces(S, N * .01);
  },
  // education: one certificate for each degree on record, standing side by side, each with its seal and ribbon
  diploma(S, n){
    n = Math.max(1, Math.min(4, n || 2));
    const w = Math.min(.68, 1.5 / n), h = .5, gap = .2, m = 1 / n;
    for (let i = 0; i < n; i++){
      const off = i - (n - 1) / 2, cx = off * (2 * w + gap), ry = off * -.3, c = Math.cos(ry), sn = Math.sin(ry);
      const F = (u, v, o = 0) => [cx + u * c + o * sn, v, -u * sn * -1 - .12 * v + o * c];
      // the sheet, its corners cut in like an engraved border
      const R4 = (a, b, k) => [F(-a + k, -b), F(a - k, -b), F(a - k, -b + k), F(a, -b + k), F(a, b - k), F(a - k, b - k), F(a - k, b), F(-a + k, b), F(-a + k, b - k), F(-a, b - k), F(-a, -b + k), F(-a + k, -b + k), F(-a + k, -b)];
      poly(S, R4(w, h, .07), N * .13 * m, MAIN, .004); poly(S, R4(w - .06, h - .06, .06), N * .05 * m, SEC, .003);
      // title, lines, signature
      line(S, F(-w * .5, .27, .01), F(w * .5, .27, .01), N * .03 * m, WORD, .014);
      [[.68, .12], [.68, .03], [.45, -.06]].forEach(([a, v]) => line(S, F(-w * a, v, .01), F(w * a, v, .01), N * .014 * m, SEC, .002));
      // the seal on the lower edge, its two ribbons hanging below the sheet
      const se = F(0, -h + .1, .03); ring3(S, se, .115, ry, N * .035 * m, WORD); ring3(S, se, .07, ry, N * .014 * m, WORD); ball(S, se, .03, N * .006 * m, WORD);
      [-1, 1].forEach((d) => { const P2 = (u, v) => F(d * u, -h + .1 + v, .02); poly(S, [P2(.02, -.11), P2(.07, -.34), P2(.11, -.29), P2(.16, -.32), P2(.09, -.08)], N * .02 * m, WORD, .003); });
    }
    traces(S, N * .008);
  },
  // the invitation at the end: a doorway standing open, light spilling out across the floor
  door(S, word){
    const w = .8, h = 1.3, y0 = -.74;
    poly(S, [[-w / 2, y0, 0], [-w / 2, y0 + h, 0], [w / 2, y0 + h, 0], [w / 2, y0, 0]], N * .07, MAIN, .004);
    boxEdges(S, [0, y0 + h + .04, 0], w + .14, .08, .14, N * .02, MAIN);
    // the door itself, swung open toward us
    const sw = 1.1, dx = Math.cos(sw) * w, dz = Math.sin(sw) * w;
    poly(S, [[w / 2, y0, 0], [w / 2 - dx, y0, dz], [w / 2 - dx, y0 + h, dz], [w / 2, y0 + h, 0]], N * .04, MAIN, .004);
    ball(S, [w / 2 - dx * .86, y0 + h * .48, dz * .86], .025, N * .003, WORD);
    // the light from inside: filling the opening and falling forward over the floor
    for (let i = 0; i < N * .06; i++) put(S, (rnd() - .5) * w * .96, y0 + rnd() * h, -.02, WORD);
    for (let i = 0; i < N * .05; i++){ const q = Math.sqrt(rnd()), u = (rnd() - .5); put(S, u * (w + q * 1.3), y0 + .005, q * .75, q < .5 ? SEC : TRACE); }
    ring(S, [0, y0, .4], 1.8, .4, N * .02, GROUND);
    text(S, word || 'Get in touch', 0, WORD_Y, EM, N * .19);
    traces(S, N * .012);
  },
  mark(S, word){ text(S, word, 0, 0, .3, N * .45); ring(S, [0, -.4, 0], 1.6, .3, N * .15, SEC); traces(S, N * .04); }
};
// a section heading written in light: the words of the real heading (the <h2> right after the band), in the
// heading's own typeface, broken into the lines that let the type be largest. The light takes the place of the
// heading, so its points are set evenly, a clean contour first and the inside after it, and hold still once
// written. Coordinates are in hundreds of pixels: one unit is always 100 px and nothing is rescaled.
const HF = '"Inria Sans", system-ui, sans-serif';
function headWords(h){
  const out = []; let open = false;
  const w = document.createTreeWalker(h, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) n.nodeValue.split(/(\s+)/).forEach((t) => {
    if (!t) return; if (/^\s+$/.test(t)){ open = false; return; }
    const run = [t, !!n.parentNode.closest('strong, b')]; if (open) out[out.length - 1].push(run); else out.push([run]); open = true;
  });
  return out;
}
function headLayout(el){
  const h = el.nextElementSibling, w = el.clientWidth, ws = headWords(h), g = document.createElement('canvas').getContext('2d');
  const thin = 300, sp = .03, font = (b, px) => (b ? 700 : thin) + ' ' + px + 'px ' + HF;
  const wide = (t, b) => { g.font = font(b, 100); return g.measureText(t).width / 100 + sp * t.length; };
  ws.forEach((x) => { x.w = x.reduce((a, q) => a + wide(q[0], q[1]), 0); });
  const gap = wide(' ', false) + .03, W1 = (a, b) => { let t = 0; for (let i = a; i < b; i++) t += ws[i].w + (i > a ? gap : 0); return t - sp; };
  const LH = 1.14, cap = w < 620 ? Math.min(34, w * .1) : Math.min(50, w * .052), room = 2.35 * Math.max(92, w * .2);
  let best = null;
  const go = (a, cuts) => {
    const all = [...cuts, ws.length]; let m = 0, p = 0; all.forEach((c) => { m = Math.max(m, W1(p, c)); p = c; });
    const px = Math.min(cap, w * .985 / m, room / (all.length * LH));
    // the largest type wins; between equals, fewer lines, then the evenest ones
    const q = px - all.length * .5 - m * .1; if (!best || q > best.q) best = { q, px, cuts: all };
    if (cuts.length < 3) for (let c = a + 1; c < ws.length; c++) go(c, [...cuts, c]);
  };
  if (ws.length) go(0, []);
  return { ws, best, gap, sp, font, LH, w, W1 };
}
function headFigure(el){
  const L = headLayout(el); if (!L.best) return null;
  const { ws, best: { px, cuts }, gap, sp, font, LH } = L, K = 3, lh = px * LH, hh = cuts.length * lh, PAD = 8;
  const c = document.createElement('canvas'); c.width = Math.ceil((L.w + PAD * 2) * K); c.height = Math.ceil((hh + PAD * 2) * K);
  const g = c.getContext('2d', { willReadFrequently: true }); g.scale(K, K); g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
  let a = 0;
  cuts.forEach((b, i) => {
    let x = PAD + (L.w - L.W1(a, b) * px) / 2; const y = PAD + (i + .5) * lh + px * .33;
    for (let j = a; j < b; j++){ ws[j].forEach(([t, bold]) => { g.font = font(bold, px); if ('letterSpacing' in g) g.letterSpacing = (sp * px) + 'px'; g.fillText(t, x, y); x += g.measureText(t).width + ('letterSpacing' in g ? 0 : sp * px * t.length); }); x += gap * px; }
    a = b;
  });
  const w = c.width, h = c.height, d = g.getImageData(0, 0, w, h).data, ink = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 127;
  // the contour, thinned to one point for every small cell
  const edge = [], full = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (ink(x, y)){ full.push(x, y); if (!ink(x - 1, y) || !ink(x + 1, y) || !ink(x, y - 1) || !ink(x, y + 1)) edge.push(x, y); }
  if (!full.length) return null;
  const thinned = (src, cell) => { const seen = new Set(), o = []; for (let i = 0; i < src.length; i += 2){ const q = Math.floor(src[i] / cell) * 65536 + Math.floor(src[i + 1] / cell); if (seen.has(q)) continue; seen.add(q); o.push(src[i], src[i + 1]); } return o; };
  let cell = K * .8, E = thinned(edge, cell); while (E.length / 2 > N * .5) E = thinned(edge, cell *= 1.12);
  // the inside, on an even triangular grid just fine enough to use the rest of the light
  const inside = (q) => { const o = []; for (let r = 0, y = q / 2; y < h; y += q * .866, r++) for (let x = (r % 2) * q / 2; x < w; x += q){ const X = Math.round(x), Y = Math.round(y); if (ink(X, Y)) o.push(x + (rnd() - .5) * q * .12, y + (rnd() - .5) * q * .12); } return o; };
  let q = Math.sqrt(full.length / 2 / Math.max(1, N - E.length / 2)) * 1.07, I = inside(q); while (I.length / 2 > N - E.length / 2) I = inside(q *= 1.03);
  const S = P(), at = (o) => { for (let i = 0; i < o.length; i += 2) put(S, (o[i] - w / 2) / K / 100, (h / 2 - o[i + 1]) / K / 100, 0, HEAD); };
  at(E); at(I);
  const T = fill(S); T.head = true; T.w = L.w; T.hw = L.w / 200; T.hh = hh / 200; T.dot = Math.max(3., q / K * 3.1);
  el.style.height = Math.round(hh + (L.w < 900 ? 58 : 46)) + 'px';   // room above the first line for the thread of light that leads in
  return T;
}
function fill(S){
  // every figure has exactly N points: repeat or trim, so each point always has a place to go
  const n = S.k.length, p = new Float32Array(N * 3), k = new Float32Array(N);
  if (!n){ for (let i = 0; i < N; i++){ p[i * 3] = (rnd() - .5) * 3; p[i * 3 + 1] = (rnd() - .5) * 2; p[i * 3 + 2] = 0; k[i] = TRACE; } return { p, k }; }
  const order = Array.from({ length: n }, (_, i) => i).sort(() => rnd() - .5);
  for (let i = 0; i < N; i++){ const j = order[i % n]; p[i * 3] = S.p[j * 3]; p[i * 3 + 1] = S.p[j * 3 + 1]; p[i * 3 + 2] = S.p[j * 3 + 2]; k[i] = S.k[j]; }
  return { p, k };
}
function figureFor(el){
  if (el.dataset.fig === 'heading') return headFigure(el) || fill(P());
  const S = P(), kind = el.dataset.fig, arg = el.dataset.arg || '';
  S.noWord = el.dataset.word === 'none';
  try {
    if (kind === 'rings') FIG.rings(S, arg.split('|').filter(Boolean).map(short));
    else if (kind === 'cap') FIG.cap(S, +arg || 0);
    else if (kind === 'diploma') FIG.diploma(S, +arg || 0);
    else if (kind === 'workbench') FIG.workbench(S, +arg || 0);
    else if (kind === 'folio' || kind === 'beacon') FIG[kind](S, arg.split('|').filter(Boolean));
    else (FIG[kind] || FIG.mark)(S, arg);
  } catch (e) { console.warn('light', kind, e); }
  normalise(S);
  const T = fill(S); T.hw = S.hw || 1.65; T.hh = S.hh || .95; return T;
}

// ---------------------------------------------------------------- renderer
// kinds: 0 main structure, 1 written word, 2 ground, 3 trace, 4 secondary link
const VS = `
attribute vec3 aFrom; attribute vec3 aTo; attribute float aSeed; attribute float aKf; attribute float aKt;
uniform float uF, uT, uS0, uS1, uR0, uR1, uSize, uD, uCalm, uGlow, uSwing, uE0, uE1, uPulse, uFlow, uIn, uGhost, uArr, uDot, uTop, uLight;
uniform vec3 uC0, uC1; uniform vec2 uMouse, uView;
uniform vec3 uMain, uWord, uSec, uAtm; uniform vec4 uBox[24]; uniform float uBoxes;
varying float vA; varying vec3 vCol;
vec3 rotY(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
vec3 rotX(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
float h(float n){ return fract(sin(n) * 43758.5453); }
float kA(float k){ return k > 5.5 ? (.74 + .8 * pow(h(aSeed * 19.), 3.)) * (uLight > .5 ? 1.25 : 1.) : k > 4.5 ? 1. : k < .5 ? .8 : k < 1.5 ? 1. : k < 2.5 ? .42 : k < 3.5 ? .12 : .45; }
float kS(float k){ return k > 5.5 ? uDot : k > 4.5 ? .82 : k < .5 ? 1.15 : k < 1.5 ? .82 : k < 2.5 ? .9 : k < 3.5 ? .8 : .85; }
float fly = 0.;
float kG(float k){ return k > 5.5 ? (uGlow > 1.5 ? 2. : .8) : k > 4.5 ? .45 : k < .5 ? 1. : k < 1.5 ? .45 : .12; }
vec3 kC(float k){ return k > 5.5 ? mix(uWord, uMain, .75) : k > 4.5 ? uWord : k < .5 ? uMain : k < 1.5 ? uWord : k < 3.5 ? uAtm : uSec; }
float late(float k){ return k < .5 ? 1. : k < 1.5 ? .7 : k > 4.5 ? .6 : 0.; }     // fine detail leaves first, the main lines last
float fine(float k){ return k < .5 ? 0. : k < 1.5 ? .8 : k > 4.5 ? 1. : .5; }      // the main lines arrive first, the writing last
void main(){
  // the journey, driven by the scroll: the figure comes apart, its points travel together, and build the next one
  float dep = late(aKf) * .1 + aSeed * .16, k = clamp((uF - dep) / (.66 + fine(aKt) * .08), 0., 1.); k = k * k * (3. - 2. * k);
  float m = sin(3.14159265 * k);
  // a figure loosens with a slow turn as it leaves, and the next one turns gently into place
  float ra = uR0 - k * 1.1, rb = uR1 + (1. - k) * 1.1;
  vec3 la = rotX(rotY(aFrom, aKf > 4.5 ? uR0 * .2 : ra), aKf > 4.5 ? 0. : .38);
  vec3 lb = rotX(rotY(aTo, aKt > 4.5 ? uR1 * .2 : rb), aKt > 4.5 ? 0. : .38);
  vec3 A = la * uS0 * (1. + k * .5) + uC0, B = lb * uS1 * (1. + (1. - k) * .5) + uC1;
  // a heading gathers out of the whole page: rays of light, one for each stretch of the words, and loose sparks
  // between them come down from above and in from every side as the reader scrolls, and settle into the letters
  if (uArr < .9999 && aKf > 5.5){
    float ray = floor(aFrom.x * 1.9) + 37. * step(0., aFrom.y), loose = step(.7, h(aSeed * 7.3));
    float th = loose > .5 ? 6.2831853 * h(aSeed * 17.) : 3.14159265 * mix(-.16, 1.16, h(ray * 1.73 + .37));
    vec3 from = vec3(uView.x * .5 + cos(th) * uView.x * .66, -uView.y * .5 + sin(th) * uView.y * .72, (h(ray * 3.1) - .5) * 420.);
    from += (vec3(h(aSeed * 31.), h(aSeed * 37.), h(aSeed * 41.)) - .5) * (loose > .5 ? 260. : 16.);
    float e = clamp((uArr - h(aSeed * 9.1) * .55) / .45, 0., 1.); e = e * e * (3. - 2. * e);
    fly = sin(3.14159265 * e);
    vec3 bend = vec3(cos(th + 1.57), sin(th + 1.57), .6) * (h(ray * 5.7) - .5) * uView.y * .5;
    A = mix(from, A, e) + bend * fly * (1. - e);
    fly = 1. - smoothstep(.8, 1., e);
  }
  // the ribbon: filaments twisting round one spine, down an S-curve through the middle of the composition;
  // while the reader pauses, the points keep moving slowly along it
  float q = clamp(k + m * .035 * uCalm * sin(uT * .7 + aSeed * 60.), 0., 1.);
  vec3 s0 = uC0 - vec3(0., uE0 * .6, 0.), s1 = uC1 + vec3(0., uE1 * .6, 0.);
  vec3 axis = mix(s0, s1, q); axis.x += sin(6.2831853 * q) * uSwing - sin(3.14159265 * q) * uIn;
  float hh = h(aSeed * 5.), spine = hh < .3 ? 1. : 0., core = hh < .78 ? 1. : 0.;
  float fil = floor(h(aSeed * 11.) * 3.), tw = q * 9. + uT * .5 + fil * 2.094;
  float rad = spine > .5 ? 1.5 : (15. + 15. * m) * (core > .5 ? 1. : 2.4);
  vec3 rib = axis + vec3(cos(tw) * rad, 0., sin(tw) * rad) + (vec3(h(aSeed * 21.), h(aSeed * 23.), h(aSeed * 29.)) - .5) * (spine > .5 ? 1.6 : core > .5 ? 2.2 : 14.);
  vec3 p = mix(mix(A, B, k), rib, smoothstep(0., .35, m));
  float t = uT + aSeed * 40.;
  float still = ((aKf > 4.5 && k < .05) || (aKt > 4.5 && k > .95)) ? 0. : 1.;
  p += vec3(sin(t * .7), cos(t * .9), sin(t * .5)) * .8 * uCalm * still;
  vec2 d = p.xy - uMouse; float r = length(d);
  p.xy += d / max(r, 1.) * 20. * exp(-r * r / (2. * 46. * 46.)) * (1. - m);
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  float z = mix(la.z, lb.z, k), vZ = clamp(.5 + z * .8, 0., 1.);
  float ks = mix(kS(aKf), kS(aKt), k);
  gl_PointSize = uSize * ks * (1. + fly * (uGlow > .5 ? .9 : .35)) * (aKf > 5.5 && k < .02 && fly < .01 ? 1.08 : .75 + h(aSeed * 13.) * .5) * (uD / -mv.z) * (.85 + vZ * .35);
  // the ribbon carries part of the light; the rest dims while it travels, so the stream stays a ribbon
  float carry = h(aSeed * 3.1) < .5 ? 1. : 1. - m;
  float a = mix(kA(aKf), kA(aKt), k) * carry * (uGlow > .5 ? mix(kG(aKf), kG(aKt), k) : 1.);
  a *= mix(1., (spine > .5 ? 1.3 : core > .5 ? .85 : .5) * uFlow, m);   // on a phone the ribbon has to pass behind the text, so it is softer there
  a *= (1. + uPulse) * uGhost;
  a *= 1. + fly * (aKf > 5.5 ? .9 : 0.); a *= 1. - fly * (h(aSeed * 3.7) < .6 ? .1 : .65) * mix(1., .6, smoothstep(uTop - 30., uTop + 60., p.y));
  a *= 1. + .05 * uCalm * still * sin(uT * 1.6 + aSeed * 50.);
  // light that is on its way fades where it passes behind words and brightens again beyond them; a figure that
  // stands complete keeps all of its light
  vec2 sp = vec2(gl_Position.x / gl_Position.w * .5 + .5, .5 - gl_Position.y / gl_Position.w * .5) * uView;
  float cover = 0.;
  for (int i = 0; i < 24; i++){
    if (float(i) >= uBoxes) break;
    vec4 b = uBox[i]; vec2 o = max(max(b.xy - sp, sp - b.zw), 0.);
    cover = max(cover, 1. - smoothstep(6., 40., length(o)));
  }
  a *= 1. - cover * max(smoothstep(0., .06, m), fly) * (uLight > .5 ? .94 : .78);
  vA = a; vCol = mix(kC(aKf), kC(aKt), k) * (.8 + vZ * .35);
}`;
const FS = `
uniform float uLight, uGlow;
varying float vA; varying vec3 vCol;
void main(){
  float d = length(gl_PointCoord - .5); float a = smoothstep(.5, 0., d);
  a = uGlow > 1.5 ? a * a * .065 : (uGlow > .5 ? a * a * .24 : pow(a, 2.2) * 1.1);
  if (uLight > .5) gl_FragColor = vec4(vCol, a * vA);
  else gl_FragColor = vec4(vCol * a * vA, a * vA);
}`;
const PAL = {
  dark: { main: 0xfbe2ec, word: 0xe6c1d2, sec: 0xcfa08e, atm: 0x8e4a6c },
  light: { main: 0x4d2238, word: 0x6a2e4c, sec: 0x9a6a78, atm: 0xc7a6b6 }
};
// where the words are: the box round each piece of text, neighbours in one column joined, in page coordinates.
// Read again twice a second, because folds open, lists are filtered and pictures push the text down
const BOX = Array.from({ length: 24 }, () => new THREE.Vector4()); let words = [], wordsAt = -1e9;
function readWords(now){
  if (now - wordsAt < 500) return; wordsAt = now;
  const v = bands[0].closest('.view') || document.body, X = scrollX, Y = scrollY, g = document.createRange(), o = [];
  const tw = document.createTreeWalker(v, NodeFilter.SHOW_TEXT); let n;
  while ((n = tw.nextNode())){
    if (!n.nodeValue.trim()) continue;
    g.selectNodeContents(n); const q = g.getBoundingClientRect();
    if (q.width < 4 || q.height < 4 || q.bottom < -H || q.top > H * 2 || n.parentNode.closest('.meet-h') && document.body.classList.contains('lite-words')) continue;
    o.push([q.left + X, q.top + Y, q.right + X, q.bottom + Y]);
  }
  o.sort((a, b) => a[1] - b[1]); words = [];
  o.forEach((q) => {
    const c = words.find((e) => q[1] - e[3] < 30 && q[0] < e[2] + 24 && q[2] > e[0] - 24 && (Math.abs(q[0] - e[0]) < 40 || (q[0] >= e[0] && q[2] <= e[2])));
    if (c){ c[0] = Math.min(c[0], q[0]); c[2] = Math.max(c[2], q[2]); c[3] = Math.max(c[3], q[3]); } else words.push(q);
  });
}
function wordBoxes(){
  let n = 0;
  for (const q of words){
    const y0 = q[1] - scrollY, y1 = q[3] - scrollY; if (y1 < -40 || y0 > H + 40) continue;
    BOX[n++].set(q[0] - scrollX, y0, q[2] - scrollX, y1); if (n === 24) break;
  }
  return n;
}
function setup(){
  canvas = document.createElement('canvas'); canvas.id = 'lite'; canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true });
  R.setPixelRatio(DPR); R.setClearColor(0, 0); R.autoClear = false;
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(30, 1, 10, 20000);
  geo = new THREE.BufferGeometry();
  const seed = new Float32Array(N); for (let i = 0; i < N; i++) seed[i] = rnd();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  ['aFrom', 'aTo'].forEach((a) => geo.setAttribute(a, new THREE.BufferAttribute(new Float32Array(N * 3), 3)));
  ['aKf', 'aKt'].forEach((a) => geo.setAttribute(a, new THREE.BufferAttribute(new Float32Array(N), 1)));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const U = (g) => ({ uF: { value: 0 }, uT: { value: 0 }, uS0: { value: 100 }, uS1: { value: 100 }, uR0: { value: 0 }, uR1: { value: 0 }, uSize: { value: 3 }, uD: { value: 1 },
    uCalm: { value: REDUCE ? 0 : 1 }, uC0: { value: new THREE.Vector3() }, uC1: { value: new THREE.Vector3() }, uMouse: { value: new THREE.Vector2(-9999, -9999) },
    uMain: { value: new THREE.Color() }, uWord: { value: new THREE.Color() }, uSec: { value: new THREE.Color() }, uAtm: { value: new THREE.Color() },
    uLight: { value: 0 }, uGlow: { value: g }, uSwing: { value: 0 }, uE0: { value: 0 }, uE1: { value: 0 }, uPulse: { value: 0 }, uFlow: { value: 1 }, uIn: { value: 0 }, uGhost: { value: 1 }, uArr: { value: 1 }, uDot: { value: .8 }, uTop: { value: 0 }, uView: { value: new THREE.Vector2(1, 1) }, uBox: { value: BOX }, uBoxes: { value: 0 } });
  const M = (g) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: U(g), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
  mat = M(0); matMid = M(1); matGlow = M(2);
  pts = new THREE.Points(geo, mat); mid = new THREE.Points(geo, matMid); glow = new THREE.Points(geo, matGlow);
  pts.frustumCulled = glow.frustumCulled = mid.frustumCulled = false;
  scene.add(glow, mid, pts);
  addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
  addEventListener('pointerleave', () => { mouse.x = mouse.y = -9999; });
  document.body.classList.add('lite-on');
  // if the light goes out, the ordinary heading comes back
  canvas.addEventListener('webglcontextlost', () => document.body.classList.remove('lite-words'));
  canvas.addEventListener('webglcontextrestored', () => heads(true));
}
function isLight(el){
  const s = el.closest('.sec'); if (!s) return false;
  const m = getComputedStyle(s).backgroundColor.match(/[\d.]+/g); if (!m) return false;
  return (.2126 * m[0] + .7152 * m[1] + .0722 * m[2]) / 255 > .5;
}
// a figure belongs to an edge of its band: it stands on the heading below it (the default), hangs from the
// text above it (top), or sits flush right and level with the title of its entry (side)
function place(el, i){
  const r = el.getBoundingClientRect(), T = targets[i];
  if (T.head) return { c: new THREE.Vector3(r.left + r.width / 2, -(r.bottom - T.hh * 100), 0), s: 100, e: T.hh * 100, side: false };
  const a = el.dataset.anchor || 'bottom', side = a === 'side' && r.width < W * .6;
  const s = Math.min(r.height / 2.1, r.width / 3.4), hh = T.hh * s, hw = T.hw * s;
  const x = side ? r.right - hw : r.left + r.width / 2, y = a === 'bottom' ? r.bottom - hh : r.top + hh;
  return { c: new THREE.Vector3(x, -y, 0), s, e: hh, side };
}
function setSeg(i){
  if (i === seg || i < 0) return; seg = i;
  const A = targets[i], B = targets[Math.min(i + 1, targets.length - 1)];
  geo.attributes.aFrom.array.set(A.p); geo.attributes.aTo.array.set(B.p);
  geo.attributes.aKf.array.set(A.k); geo.attributes.aKt.array.set(B.k);
  ['aFrom', 'aTo', 'aKf', 'aKt'].forEach((a) => { geo.attributes[a].needsUpdate = true; });
}
// the outline of a figure: a third of its points, on a geometry of its own
function outline(T){
  if (T.g) return T.g;
  const g = T.g = new THREE.BufferGeometry(), n = T.head ? N : Math.floor(N * .36), p = new THREE.BufferAttribute(T.p.slice(0, n * 3), 3), k = new THREE.BufferAttribute(T.k.slice(0, n), 1);
  ['position', 'aFrom', 'aTo'].forEach((a) => g.setAttribute(a, p)); ['aKf', 'aKt'].forEach((a) => g.setAttribute(a, k));
  g.setAttribute('aSeed', new THREE.BufferAttribute(geo.attributes.aSeed.array.slice(0, n), 1));
  return g;
}
// on a slower machine the widest glow goes first
let slow = 0, seen = 0, lastT = 0, plain = false;
function watch(now){
  const dt = now - lastT; lastT = now; if (plain || dt > 200) return;
  slow += dt; if (++seen < 90) return;
  if (slow / seen > 25) plain = true; slow = seen = 0;
}
// keep the middle of the stream in the middle of the screen, however far apart the two figures are: u is how far
// the reader has come between them, and the answer is the moment at which half of the light has come as far
function pace(u){
  const mid = (v) => .13 + .7 * (.5 - Math.sin(Math.asin(1 - 2 * v) / 3)), e = .12;
  return u < e ? u / e * mid(e) : u > 1 - e ? 1 - (1 - u) / e * (1 - mid(1 - e)) : mid(u);
}
let idle = false, pos = 0, prev = 0, pulseAt = 0, wasWhole = true;
function frame(){
  raf = requestAnimationFrame(frame);
  if (!bands.length || document.hidden) return;
  const w = innerWidth, h = innerHeight;
  // when no figure is near the screen (the hero and the five-stage story above the first figure, or the page
  // end below the last) nothing is drawn, so the story keeps the whole GPU: sharing it made the story turn its
  // bloom off and lower its resolution, which left its lights dim and its pages shimmering
  const r0 = bands[0].getBoundingClientRect(), r1 = bands[bands.length - 1].getBoundingClientRect();
  if (r0.top > h * 1.25 || r1.bottom < -h * .25){ if (!idle){ idle = true; canvas.style.opacity = 0; R.clear(); } return; }
  if (idle){ idle = false; canvas.style.opacity = 1; }
  if (w !== W || h !== H){ W = w; H = h; R.setSize(W, H, false); D = H / 2 / Math.tan(THREE.MathUtils.degToRad(15)); cam.aspect = W / H; cam.position.set(W / 2, -H / 2, D); cam.lookAt(W / 2, -H / 2, 0); cam.near = D * .2; cam.far = D * 3; cam.updateProjectionMatrix(); heads(); }
  // Which two figures are we between, and how far? In pixels of scroll: a figure is whole by the time it has come
  // up to 70% of the way down the screen, and starts to leave once it has risen to 27%. Between the two its light
  // is on the way, so the reader always sees it travel. The last figure is always finished at the end of the page.
  const P = bands.map(place), left = document.documentElement.scrollHeight - (scrollY + H);
  let goal = 0;
  for (let j = 0; j < P.length - 1; j++){
    const a = -P[j].c.y, b = -P[j + 1].c.y, d = Math.max(1, b - a);
    let from = a - H * (targets[j].head ? .17 : .27), to = b - H * .7;                           // how much scroll is left until each moment
    if (to - from < d * .55){ const c = (a + b) / 2 - H * .48; from = c - d * .275; to = c + d * .275; }
    if (to > left - 30){ to = left - 30; from = Math.min(from, to - Math.min(d, H) * .5); }
    if (from <= 0) goal = j + pace(Math.min(1, -from / (to - from)));
  }
  if (REDUCE) goal = Math.round(goal);
  // the light follows the scroll with a little weight, so a wheel step becomes a glide
  const now = performance.now(), dt = Math.min(.1, (now - prev) / 1000); prev = now;
  if (seg < 0 || Math.abs(goal - pos) > 1.6 || REDUCE) pos = goal; else pos += (goal - pos) * (1 - Math.exp(-dt * 7));
  if (Math.abs(goal - pos) < .0015) pos = goal;
  const i = Math.max(0, Math.min(P.length - 2, Math.floor(pos))), f = P.length < 2 ? 0 : Math.min(1, pos - i);
  setSeg(i);
  // a heading at the head of the page is written as it rises from the foot of the screen to just above the middle
  let ag = 1; if (targets[0].head && !REDUCE) ag = Math.max(0, Math.min(1, (H * 1.04 + P[0].c.y) / (H * .5)));
  if (arr < 0 || i > 0) arr = ag; else arr += (ag - arr) * (1 - Math.exp(-dt * 7)); if (Math.abs(ag - arr) < .002) arr = ag;
  // a soft swell of light at the moment a figure is complete
  const whole = (f < .004 && (i > 0 || arr > .985)) || f > .996; if (whole && !wasWhole) pulseAt = now; wasWhole = whole;
  const pulse = whole && !REDUCE ? .16 * Math.exp(-(now - pulseAt) / 260) : 0;
  const A = P[i], B = P[Math.min(i + 1, P.length - 1)], t = performance.now() / 1000 - t0;
  const lightNow = isLight(f < .5 ? bands[i] : bands[Math.min(i + 1, bands.length - 1)]) ? 1 : 0;
  if (lightNow !== lightMode){
    lightMode = lightNow; const C = lightNow ? PAL.light : PAL.dark;
    [mat, matMid, matGlow].forEach((m) => { const u = m.uniforms; m.blending = lightNow ? THREE.NormalBlending : THREE.AdditiveBlending; u.uLight.value = lightNow; u.uMain.value.set(C.main); u.uWord.value.set(C.word); u.uSec.value.set(C.sec); u.uAtm.value.set(C.atm); m.needsUpdate = true; });
  }
  watch(performance.now());
  mid.visible = !lightNow; glow.visible = !lightNow && !plain;
  const sway = REDUCE ? 0 : Math.sin(t * .22) * .05, mx = mouse.x > -9000 ? (mouse.x / W - .5) * .12 : 0;
  const turn = (q) => sway + mx + Math.max(-.5, Math.min(.5, q.c.y / H + .5)) * .12;
  // an S through the middle of the page between centred figures; a narrower one inside the column beside the roles
  const swing = (seg % 2 ? 1 : -1) * W * (W < 700 ? .12 : A.side && B.side ? .05 : A.side || B.side ? .09 : .16);
  // over the end of the story above, the arriving light is softer, so its last lines stay easy to read
  const top = arr < 1 && targets[0].head ? -bands[0].closest('.sec').getBoundingClientRect().top : 0;
  readWords(now); const boxes = wordBoxes();
  const dot = (targets.filter((T) => T.head)[0] || { dot: 3. }).dot;
  [mat, matMid, matGlow].forEach((m) => {
    const u = m.uniforms;
    u.uF.value = f; u.uT.value = t; u.uC0.value.copy(A.c); u.uC1.value.copy(B.c); u.uS0.value = A.s; u.uS1.value = B.s;
    u.uE0.value = A.e; u.uE1.value = B.e; u.uSwing.value = swing; u.uPulse.value = pulse; u.uFlow.value = W < 700 ? .42 : .95; u.uIn.value = A.side && B.side ? W * .055 : 0;
    u.uArr.value = i === 0 ? arr : 1; u.uView.value.set(W, H); u.uBoxes.value = boxes; u.uTop.value = top;
    // figures face the reader, square to the line of type they stand on, with only a slight turn for depth
    u.uR0.value = turn(A); u.uR1.value = turn(B); u.uD.value = D;
    u.uSize.value = (m === matGlow ? 20 : m === matMid ? 7.5 : 3.0) * DPR * (LOW ? 1.25 : 1);
    u.uMouse.value.set(mouse.x, -mouse.y);
    u.uDot.value = m === mat ? dot / (3 * (LOW ? 1.25 : 1)) : m === matMid ? 1 : .8;
  });
  R.clear(); R.render(scene, cam);
  // where the light is not, a quiet outline of each figure keeps its place, so no part of the page stands empty:
  // the stream arrives and lights the drawing up, and leaves the drawing behind when it goes
  mid.visible = glow.visible = false; const u = mat.uniforms; u.uF.value = 0; u.uPulse.value = 0; u.uArr.value = 1;
  P.forEach((q, j) => {
    const y = -q.c.y, g = j === i ? Math.min(1, f * 3) : j === i + 1 ? Math.min(1, (1 - f) * 3) : 1;
    if (g < .02 || y + q.e < -20 || y - q.e > H + 20) return;
    pts.geometry = outline(targets[j]); u.uGhost.value = (targets[j].head ? .8 : .4) * g; u.uC0.value.copy(q.c); u.uC1.value.copy(q.c); u.uS0.value = u.uS1.value = q.s; u.uR0.value = u.uR1.value = turn(q);
    R.render(scene, cam);
  });
  u.uGhost.value = 1; pts.geometry = geo;
}
// headings written in light are set again when the page changes width or the typeface arrives
function heads(force){
  const on = bands.filter((b) => b.dataset.fig === 'heading');
  if (on.length && R && !R.getContext().isContextLost()) document.body.classList.add('lite-words');
  on.forEach((b) => { const j = bands.indexOf(b), T = targets[j]; if (!T || (!force && T.w === b.clientWidth)) return; if (T.g) T.g.dispose(); targets[j] = figureFor(b); seg = -1; });
}
function mount(v){
  bands = [...document.querySelectorAll('#v-' + v + ' .lite[data-fig]')];
  if (!bands.length){ if (canvas) canvas.style.opacity = 0; return; }
  if (!R) setup();
  canvas.style.opacity = 1;
  targets.forEach((T) => { if (T.g) T.g.dispose(); });
  if (bands.some((b) => b.dataset.fig === 'heading')) document.body.classList.add('lite-words');
  targets = bands.map(figureFor); seg = -1;
  if (!raf) raf = requestAnimationFrame(frame);
}
async function start(v){
  try { await Promise.all(['500 120px Newsreader', '300 90px "Inria Sans"', '400 90px "Inria Sans"', '700 90px "Inria Sans"'].map((q) => document.fonts.load(q))); } catch (e) {}
  mount(v);
}
window.LIGHT = { mount: start };
if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', (e) => { if (R && [...(e.fontfaces || [])].some((q) => /Inria/.test(q.family))) heads(true); });
const cur = document.querySelector('#app .view:not([hidden])');
if (cur) start(cur.id.slice(2));
