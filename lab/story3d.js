// Operations story, stages 01 (Information) and 02 (Intelligence): a real-time Three.js stage.
// Paper sheets, a receipt box and ledgers stand on a dark plum floor. As the reader scrolls, every
// sheet burns away into points of light; the points rise, travel along glowing conduits and build
// a glass data core. Everything is geometry and shaders: no models, no video, no image sequence.
//
// Drop-in shape: the same mount pattern as js/system3d.js — window.STORY3D.mount(sectionElement).
// Lab switches: ?tier=A|B|C|D forces a device tier, ?debug shows frame time and draw calls.
import * as THREE from '../js/three.module.min.js';
import { Reflector } from './vendor/Reflector.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { EffectComposer } from './vendor/EffectComposer.js';
import { RenderPass } from './vendor/RenderPass.js';
import { UnrealBloomPass } from './vendor/UnrealBloomPass.js';
import { OutputPass } from './vendor/OutputPass.js';

// switches come from the query (?tier=A&debug) or, where only a plain hash can pass, from #tier-a-debug
const Q = new URLSearchParams(location.search);
{ const h = location.hash.slice(1).toLowerCase(), m = h.match(/tier-([abcd])/);
  if (m && !Q.has('tier')) Q.set('tier', m[1]);
  if (h.includes('debug')) Q.set('debug', '');
  if (h.includes('nowarm')) Q.set('nowarm', '');
  const at = h.match(/at-(\d+)/); if (at && !Q.has('at')) Q.set('at', String(+at[1] / 100)); }
const DEBUG = Q.has('debug');

// ---------- design tokens (the same values as the CSS) -------------------------------------------
const C = {
  ink: 0x0e0b0d, floor: 0x1b1016, plum: 0x7e3a5e, plumDeep: 0x3a1d2d, pink: 0xd6a9c0,
  rose: 0xd9a58f, paper: 0xf1e6ea, key: 0xffd9c4, hemiSky: 0x5a3346, fog: 0x150b11, ridge: 0x0d060a
};
const SYSTEMS = ['Income', 'Expenses', 'KPIs', 'Inventory', 'Attendance', 'Tasks'];

// ---------- device tiers --------------------------------------------------------------------------
function gpuName(){
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return null;
    const e = gl.getExtension('WEBGL_debug_renderer_info');
    return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown';
  } catch (e) { return null; }
}
function pickTier(){
  const forced = (Q.get('tier') || '').toUpperCase();
  if ('ABCD'.includes(forced) && forced) return forced;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 'D';
  if (navigator.connection && navigator.connection.saveData) return 'D';
  const g = gpuName();
  if (g === null) return 'D';
  const coarse = matchMedia('(pointer: coarse)').matches;
  const small = Math.min(screen.width, screen.height) < 820;
  if (coarse && small) return 'C';
  if (/swiftshader|llvmpipe|software|basic render/i.test(g)) return 'C';
  const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 8;
  if (coarse || mem < 4 || cores < 4 || /Intel.*(HD|UHD) Graphics/i.test(g)) return 'B';
  return 'A';
}
const TIERS = {
  A: { seg: 6, dpr: 1.75, scale: 1, parts: 22, shadow: 2048, mirror: true, glass: true, bloom: true, ambient: 1400, dust: 420 },
  B: { seg: 5, dpr: 1.25, scale: .75, parts: 15, shadow: 1024, mirror: false, glass: false, bloom: false, ambient: 900, dust: 240 },
  C: { seg: 2, dpr: 1.5, scale: .4, parts: 11, shadow: 0, mirror: false, glass: false, bloom: false, ambient: 500, dust: 120 }
};

// ---------- small helpers -------------------------------------------------------------------------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const jit = (s) => (rnd() - .5) * 2 * s;

// Eight kinds of page (letter, ledger, form, memo; the second row folded once). Fibre, soft edges,
// ink lines, a stamp, a signature stroke and punched holes, but no readable words.
function paperAtlas(){
  const W = 512, H = 724, cv = document.createElement('canvas');
  cv.width = W * 4; cv.height = H * 2;
  const g = cv.getContext('2d');
  seed = 5;
  const ink = 'rgba(64,46,58,', plum = 'rgba(126,58,94,';
  const lines = (ox, y0, y1, x0, w, gap, a) => { g.fillStyle = ink + a + ')'; for (let y = y0; y < y1; y += gap) g.fillRect(ox + x0, y, w * (.45 + .55 * rnd()), 2.6); };
  const sign = (x, y) => { g.strokeStyle = 'rgba(52,48,92,.55)'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x, y);
    for (let i = 0; i < 6; i++) g.bezierCurveTo(x + i * 22 + 8, y - 18 + rnd() * 10, x + i * 22 + 14, y + 14 - rnd() * 8, x + (i + 1) * 22, y + jit(4)); g.stroke(); };
  for (let v = 0; v < 8; v++){
    const ox = (v % 4) * W, oy = Math.floor(v / 4) * H, kind = v % 4;
    g.fillStyle = v === 6 ? '#EFE6DA' : '#F6EFF1'; g.fillRect(ox, oy, W, H);
    for (let i = 0; i < 1800; i++){ g.fillStyle = 'rgba(90,70,80,' + (rnd() * .05).toFixed(3) + ')'; g.fillRect(ox + rnd() * W, oy + rnd() * H, 1 + rnd() * 2, 1); }
    const e = g.createRadialGradient(ox + W / 2, oy + H / 2, W * .35, ox + W / 2, oy + H / 2, W * .95);
    e.addColorStop(0, 'rgba(80,55,65,0)'); e.addColorStop(1, 'rgba(80,55,65,.14)'); g.fillStyle = e; g.fillRect(ox, oy, W, H);
    if (kind === 0){
      g.fillStyle = plum + '.6)'; g.fillRect(ox + 44, oy + 50, 150, 14); g.fillRect(ox + W - 160, oy + 50, 116, 6);
      lines(ox, oy + 120, oy + 300, 44, W - 88, 20, .2); lines(ox, oy + 330, oy + 520, 44, W - 88, 20, .2);
      sign(ox + 60, oy + 600);
      g.strokeStyle = plum + '.45)'; g.lineWidth = 4;
      g.beginPath(); g.arc(ox + W - 110, oy + 600, 40, 0, 7); g.stroke(); g.beginPath(); g.arc(ox + W - 110, oy + 600, 30, 0, 7); g.stroke();
    } else if (kind === 1){
      g.fillStyle = plum + '.55)'; g.fillRect(ox + 44, oy + 46, 200, 12);
      g.strokeStyle = ink + '.28)'; g.lineWidth = 1.6;
      for (let y = oy + 110; y <= oy + H - 70; y += 26){ g.beginPath(); g.moveTo(ox + 40, y); g.lineTo(ox + W - 40, y); g.stroke(); }
      [40, 120, 300, 390, W - 40].forEach(x => { g.beginPath(); g.moveTo(ox + x, oy + 110); g.lineTo(ox + x, oy + H - 70); g.stroke(); });
      g.fillStyle = ink + '.32)';
      for (let y = oy + 118; y < oy + H - 80; y += 26){ g.fillRect(ox + 50, y + 8, 40 + rnd() * 20, 3); g.fillRect(ox + 130, y + 8, 80 + rnd() * 80, 3); g.fillRect(ox + 310 + rnd() * 20, y + 8, 50, 3); g.fillRect(ox + 400 + rnd() * 20, y + 8, 50, 3); }
    } else if (kind === 2){
      g.fillStyle = plum + '.55)'; g.fillRect(ox + 44, oy + 46, 120, 12);
      for (let i = 0; i < 5; i++){
        g.strokeStyle = ink + '.3)'; g.lineWidth = 2; g.strokeRect(ox + 44, oy + 110 + i * 62, W - 88, 44);
        g.fillStyle = ink + '.22)'; g.fillRect(ox + 56, oy + 124 + i * 62, 90, 3); g.fillRect(ox + 190, oy + 136 + i * 62, 140 + rnd() * 100, 3);
      }
      g.strokeStyle = plum + '.5)'; g.lineWidth = 3; g.strokeRect(ox + W - 210, oy + 450, 166, 60);
      sign(ox + 70, oy + 620);
    } else {
      lines(ox, oy + 90, oy + H - 90, 70, W - 120, 22, .18);
      g.fillStyle = 'rgba(30,20,26,.5)'; [H * .3, H * .7].forEach(y => { g.beginPath(); g.arc(ox + 30, oy + y, 9, 0, 7); g.fill(); });
    }
    if (v >= 4){
      const fy = oy + H * .5, f = g.createLinearGradient(0, fy - 14, 0, fy + 14);
      f.addColorStop(0, 'rgba(60,40,50,0)'); f.addColorStop(.5, 'rgba(60,40,50,.11)'); f.addColorStop(.53, 'rgba(255,255,255,.28)'); f.addColorStop(1, 'rgba(60,40,50,0)');
      g.fillStyle = f; g.fillRect(ox, fy - 14, W, 28);
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// page edges of a closed book: many fine horizontal lines
function pageEdgeTexture(){
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256;
  const g = cv.getContext('2d'); g.fillStyle = '#EDE2E5'; g.fillRect(0, 0, 64, 256);
  seed = 9; for (let y = 0; y < 256; y += 2){ g.fillStyle = 'rgba(90,60,75,' + (.06 + rnd() * .12).toFixed(3) + ')'; g.fillRect(0, y, 64, 1); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// leather grain for ledger covers (used as a bump map)
function grainTexture(){
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
  seed = 13; for (let i = 0; i < 9000; i++){ const c = 90 + rnd() * 80 | 0; g.fillStyle = `rgb(${c},${c},${c})`; g.beginPath(); g.arc(rnd() * S, rnd() * S, .6 + rnd() * 1.6, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 3); return t;
}
// a studio for reflections: a warm overhead softbox, pink and rose side strips, a thin line behind
function studioEnv(renderer){
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.BoxGeometry(24, 12, 24), new THREE.MeshBasicMaterial({ color: 0x140b11, side: THREE.BackSide })));
  const panel = (w, h, color, k, x, y, z, rx, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m); };
  panel(9, 3.5, 0xffd9c4, 2.4, -2.5, 5.5, 2, Math.PI / 2, 0);
  panel(1.4, 8, 0xd6a9c0, 1.3, 11, 1, -2, 0, -Math.PI / 2);
  panel(1.4, 8, 0xf2cdb9, 1.0, -11, 1, 3, 0, Math.PI / 2);
  panel(12, .7, 0xffffff, 2.2, 0, 3.2, -11, 0, 0);
  panel(5, 5, 0x7e3a5e, 1.2, 4, -5.5, 4, -Math.PI / 2, 0);
  const pm = new THREE.PMREMGenerator(renderer), tex = pm.fromScene(s, .025).texture; pm.dispose();
  return tex;
}

// floor: dark polished stone in two-metre slabs, faint pink veins; a matching roughness map (veins and slabs
// polished, joints matt). One texture covers 16 x 16 m and repeats.
function stoneTextures(){
  const S = 1024, cv = document.createElement('canvas'), rv = document.createElement('canvas');
  cv.width = cv.height = rv.width = rv.height = S;
  const g = cv.getContext('2d'), r = rv.getContext('2d');
  seed = 17;
  g.fillStyle = '#150d12'; g.fillRect(0, 0, S, S); r.fillStyle = 'rgb(110,110,110)'; r.fillRect(0, 0, S, S);
  const T = S / 8;
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++){
    const k = rnd() * .06; g.fillStyle = `rgba(${rnd() < .5 ? '40,22,32' : '8,4,6'},${k.toFixed(3)})`; g.fillRect(i * T, j * T, T, T);
    const q = 96 + rnd() * 34 | 0; r.fillStyle = `rgb(${q},${q},${q})`; r.fillRect(i * T, j * T, T, T);
  }
  for (let i = 0; i < 9000; i++){ g.fillStyle = `rgba(90,60,75,${(rnd() * .05).toFixed(3)})`; g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1); }
  for (let v = 0; v < 9; v++){
    let x = rnd() * S, y = rnd() * S; const w = .6 + rnd() * 1.4, a = .03 + rnd() * .05;
    g.strokeStyle = `rgba(214,169,192,${a.toFixed(3)})`; g.lineWidth = w; r.strokeStyle = 'rgb(70,70,70)'; r.lineWidth = w + 1;
    g.beginPath(); r.beginPath(); g.moveTo(x, y); r.moveTo(x, y);
    for (let k = 0; k < 6; k++){ const nx = x + jit(220), ny = y + jit(220); g.quadraticCurveTo(x + jit(90), y + jit(90), nx, ny); r.quadraticCurveTo(x, y, nx, ny); x = nx; y = ny; }
    g.stroke(); r.stroke();
  }
  g.fillStyle = 'rgba(0,0,0,.55)'; r.fillStyle = 'rgb(210,210,210)';
  for (let i = 0; i <= 8; i++){ g.fillRect(i * T - 1, 0, 2, S); g.fillRect(0, i * T - 1, S, 2); r.fillRect(i * T - 1, 0, 2, S); r.fillRect(0, i * T - 1, S, 2); }
  const map = new THREE.CanvasTexture(cv), rough = new THREE.CanvasTexture(rv);
  map.colorSpace = THREE.SRGBColorSpace;
  [map, rough].forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 10); t.anisotropy = 8; });
  return { map, rough };
}
function blobTexture(stops){
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), r = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  stops.forEach(s => r.addColorStop(s[0], s[1]));
  g.fillStyle = r; g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const NOISE = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1., 0.)), u.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), u.x), u.y); }
`;

// Paper: each sheet lifts, then burns away from one edge with a glowing rim. The same code runs in
// the shadow pass so a sheet that has gone casts no shadow.
function patchPaper(material, U, depth){
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uDis: U.dis, uSettle: U.settle, uHov: U.hov, uPtr: U.ptr, uTime: U.time, uPick: U.pick, uPickC: U.pickC });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aDelay; attribute float aSeed; attribute float aVar; attribute float aCurl; attribute float aTint; attribute float aAO; attribute vec2 aN; attribute float aRank;
        uniform float uDis, uSettle, uHov, uTime, uPick; uniform vec3 uPtr, uPickC;
        varying float vD; varying float vSeed; varying vec2 vLUv; varying vec2 vPUv; varying float vTint; varying float vAO;`)
      .replace('#include <project_vertex>', `
        vLUv = uv; vSeed = aSeed; vTint = aTint; vAO = aAO;
        vPUv = vec2((uv.x + mod(aVar, 4.)) * .25, (uv.y + floor(aVar / 4.)) * .5);
        transformed.y += aCurl * (aN.x * aN.x * .65 + aN.y * aN.y * .35 + aN.x * aN.y * .3);
        vec3 ic = (instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
        float d = clamp((uDis - aDelay) / .16, 0., 1.); vD = d;
        float st = smoothstep(ic.y * 1.6 + aSeed * .08, ic.y * 1.6 + aSeed * .08 + .3, uSettle);
        float lift = smoothstep(0., .6, d) * (.16 + aSeed * .22);
        float hov = uHov * (1. - smoothstep(.2, 1.15, length(ic.xz - uPtr.xz))) * (.015 + ic.y * .45);
        float pk = uPick * step(length(ic.xz - uPickC.xz), .3) * step(aRank, 7.5);
        float fan = pk * (.16 + (7. - aRank) * .06);
        vec3 off = vec3(sin(uTime * 1.3 + aSeed * 30.) * .025 * d + pk * (aSeed - .5) * .12, lift + hov + fan + (1. - st) * (1.1 + aSeed * .3), cos(uTime * 1.1 + aSeed * 20.) * .025 * d + pk * (3.5 - aRank) * .035);
        if (pk > 0.){ float ang = pk * (aSeed - .5) * .5, ca = cos(ang), sa = sin(ang); vec3 tr = transformed;
          transformed.x = tr.x * ca - tr.y * sa; transformed.y = tr.x * sa + tr.y * ca + sin(uTime * 1.7 + aSeed * 9.) * .004 * pk; }
        vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        mvPosition.xyz += off;
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`);
    const cut = `
        float nz = vn(vLUv * vec2(7., 10.) + vSeed * 17.) * .55 + vn(vLUv * 29. + vSeed * 3.) * .2 + vLUv.y * .25;
        float th = vD * 1.06 - .03;
        if (nz < th) discard;
        float edge = (1. - smoothstep(th, th + .07, nz)) * step(.001, vD);`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying float vD; varying float vSeed; varying vec2 vLUv; varying vec2 vPUv; varying float vTint; varying float vAO;` + NOISE);
    if (depth){
      sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', cut + '\n#include <clipping_planes_fragment>');
    } else {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <map_fragment>', cut + `
          diffuseColor *= texture2D(map, vPUv);
          diffuseColor.rgb *= mix(vec3(1.), vec3(1.02, .97, .9), vTint) * vAO * (.97 + .06 * vSeed);
          diffuseColor.rgb *= 1. - edge * .6;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += vec3(1., .58, .76) * edge * 1.7;`);
    }
  };
  material.customProgramCacheKey = () => depth ? 'paper-depth' : 'paper';
}

const BEZ = `
uniform vec3 uC[32];
vec3 bez(int i, float t){ vec3 a = uC[i * 4], b = uC[i * 4 + 1], c = uC[i * 4 + 2], d = uC[i * 4 + 3]; float u = 1. - t;
  return u * u * u * a + 3. * u * u * t * b + 3. * u * t * t * c + t * t * t * d; }
vec3 bezT(int i, float t){ vec3 a = uC[i * 4], b = uC[i * 4 + 1], c = uC[i * 4 + 2], d = uC[i * 4 + 3]; float u = 1. - t;
  return 3. * u * u * (b - a) + 6. * u * t * (c - b) + 3. * t * t * (d - c); }
`;

// Points of light: born on a sheet as it burns, they lift, join a conduit, follow it and spiral into the core.
const PARTICLE_VS = BEZ + `
uniform float uDis, uSize, uPR, uTime;
uniform vec3 uCore;
attribute vec3 aStart; attribute vec3 aLift; attribute float aCurve, aDelay, aSeed, aJoin; attribute vec2 aOff;
varying float vA; varying float vHot;
void main(){
  float lp = clamp((uDis - aDelay) / .42, 0., 1.);
  int ci = int(aCurve + .5);
  vec3 p; float hot = 0.;
  if (lp < .22){
    float a = lp / .22, e = 1. - pow(1. - a, 3.);
    p = mix(aStart, aLift, e);
    p.x += sin(a * 6. + aSeed * 20.) * .06 * a; p.z += cos(a * 5. + aSeed * 13.) * .06 * a;
    hot = 1. - a * .6;
  } else if (lp < .34){
    float a = (lp - .22) / .12; vec3 c0 = bez(ci, aJoin);
    vec3 m = mix(aLift, c0, .5) + vec3(0., .3, 0.); float u = 1. - a;
    p = u * u * aLift + 2. * u * a * m + a * a * c0;
  } else if (lp < .86){
    float a = mix(aJoin, 1., (lp - .34) / .52);
    p = bez(ci, a);
    vec3 T = normalize(bezT(ci, a)); vec3 N = normalize(cross(T, vec3(0., 1., 0.)) + 1e-4); vec3 B = cross(T, N);
    p += (N * aOff.x + B * aOff.y) * .05;
  } else {
    float a = (lp - .86) / .14; vec3 e = bez(ci, 1.);
    vec3 c = vec3(uCore.x, e.y + (aSeed - .5) * .5, uCore.z);
    vec2 d = e.xz - c.xz; float r = length(d) * (1. - a), ang = a * 2.6 + aSeed;
    vec2 dir = normalize(d + 1e-4); float ca = cos(ang), sa = sin(ang);
    vec2 rd = vec2(dir.x * ca - dir.y * sa, dir.x * sa + dir.y * ca);
    p = vec3(c.x + rd.x * r, mix(e.y, c.y, a), c.z + rd.y * r);
  }
  float alpha = smoothstep(0., .02, lp) * (1. - smoothstep(.94, 1., lp));
  vA = alpha; vHot = hot;
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = alpha <= 0. ? 0. : uSize * uPR * (.55 + .9 * fract(aSeed * 7.13)) * (1. + hot * .5) / -mv.z;
}`;
const PARTICLE_FS = `
uniform float uBoost;
varying float vA; varying float vHot;
void main(){
  float d = length(gl_PointCoord - .5);
  float a = smoothstep(.5, .0, d); a *= a;
  vec3 col = mix(vec3(.84, .5, .68), vec3(1., .9, .86), vHot * .7 + smoothstep(.25, 0., d) * .5);
  gl_FragColor = vec4(col * uBoost, a * vA);
}`;

// The data that keeps flowing once the core is built.
const AMBIENT_VS = BEZ + `
uniform float uTime, uAmb, uSize, uPR;
attribute float aCurve, aPhase, aSeed; attribute vec2 aOff;
varying float vA;
void main(){
  int ci = int(aCurve + .5);
  float t = fract(aPhase + uTime * (.045 + aSeed * .03));
  vec3 p = bez(ci, t);
  vec3 T = normalize(bezT(ci, t)); vec3 N = normalize(cross(T, vec3(0., 1., 0.)) + 1e-4); vec3 B = cross(T, N);
  p += (N * aOff.x + B * aOff.y) * .04;
  vA = uAmb * smoothstep(0., .08, t) * (1. - smoothstep(.9, 1., t));
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = vA <= 0. ? 0. : uSize * uPR * (.5 + aSeed) / -mv.z;
}`;
const AMBIENT_FS = `
uniform float uBoost; varying float vA;
void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, 0., d); gl_FragColor = vec4(vec3(.9, .62, .76) * uBoost, a * a * vA); }`;

// Conduits: thin lines of light drawn from the paper to the core, with pulses running along them.
const TUBE_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const TUBE2_VS = `attribute float aOff; attribute float aK; varying vec2 vUv; varying float vOff; varying float vK; void main(){ vUv = uv; vOff = aOff; vK = aK; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const TUBE_FS = `
uniform float uReveal, uTime, uOn, uBoost, uHalo, uHi;
varying vec2 vUv; varying float vOff; varying float vK;
void main(){
  float x = vUv.x;
  if (x > uReveal) discard;
  float head = smoothstep(uReveal - .06, uReveal, x) * step(uReveal, .999);
  float f = fract(x * 6. - uTime * .55 + vOff);
  float pulse = smoothstep(0., .015, f) * (1. - smoothstep(.015, .07, f)) * smoothstep(.04, .2, x);
  float hi = step(abs(vK - uHi), .1);
  float b = (.2 + hi * .3 * uOn + pulse * .95 * uOn * (1. + hi * 1.5) + head * 1.6) * (1. - uHalo * .85);
  gl_FragColor = vec4(vec3(.86, .56, .72) * b * uBoost, (uHalo > .5 ? .16 : 1.) * smoothstep(0., .02, x));
}`;


// ---------- the scene ------------------------------------------------------------------------------
class Story {
  constructor(root){
    this.root = root;
    this.pin = root.querySelector('.story-pin');
    this.canvas = root.querySelector('.story-gl');
    this.steps = [...root.querySelectorAll('.story-step')];
    this.rail = [...root.querySelectorAll('.story-rail li')];
    this.tip = root.querySelector('.story-tip');
    this.end = root.querySelector('.story-end');
    this.tierName = pickTier();
    root.dataset.tier = this.tierName;
    if (this.tierName === 'D'){ root.classList.add('still'); return; }
    this.T = TIERS[this.tierName];
    this.U = {
      dis: { value: 0 }, settle: { value: 0 }, hov: { value: 0 }, ptr: { value: new THREE.Vector3(-4, 0, 0) },
      time: { value: 0 }, boost: { value: this.T.bloom ? 1.9 : 1.05 }, pick: { value: 0 }, pickC: { value: new THREE.Vector3(99, 0, 99) }
    };
    this.hiTier = { value: -1 };
    this.cur = 0; this.target = 0; this.mouse = new THREE.Vector2(); this.mouseS = new THREE.Vector2();
    this.hovS = 0; this.tipOn = false; this.last = performance.now(); this.frames = []; this.visible = true;
    this.build();
    this.bind();
    this.loop = this.loop.bind(this);
    const start = () => requestAnimationFrame(this.loop);
    this.shownFrames = 0;
    (this.renderer.compileAsync ? this.renderer.compileAsync(this.scene, this.camera).catch(() => {}) : Promise.resolve())
      .then(() => { if (!Q.has('nowarm')) this.warm(); }).then(start);
  }

  build(){
    const T = this.T, U = this.U;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !T.bloom, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, T.dpr));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .95;
    r.localClippingEnabled = true; r.info.autoReset = false;
    if (T.shadow){ r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = true; }
    this.frameNo = 0;

    const S = this.scene = new THREE.Scene();
    S.background = new THREE.Color(C.fog);
    S.fog = new THREE.FogExp2(C.fog, .032);
    S.environment = studioEnv(r);
    S.environmentIntensity = .34;

    this.camera = new THREE.PerspectiveCamera(32, 1, .1, 80);

    // lights: warm rose-gold key with shadows, plum fill, pink rim, a pool of light on the paper, and the core's own glow
    S.add(new THREE.HemisphereLight(C.hemiSky, C.ink, .5));
    const key = this.key = new THREE.DirectionalLight(C.key, 1.35);
    key.position.set(-4, 10, 6); key.target.position.set(-1, 0, 0); S.add(key, key.target);
    if (T.shadow){
      key.castShadow = true; key.shadow.mapSize.set(T.shadow, T.shadow);
      Object.assign(key.shadow.camera, { left: -9, right: 9, top: 7, bottom: -7, near: 1, far: 30 });
      key.shadow.bias = -.0004; key.shadow.normalBias = .02;
    }
    const rim = new THREE.DirectionalLight(C.pink, .5); rim.position.set(5, 5, -8); S.add(rim);
    const pool = new THREE.SpotLight(0xffe3d3, 10, 16, .5, .75, 1.4);
    this.shaftFrom = new THREE.Vector3(-7.4, 6.4, 3.8); this.shaftTo = new THREE.Vector3(-5.1, 0, -.3);
    pool.position.copy(this.shaftFrom); pool.target.position.copy(this.shaftTo); S.add(pool, pool.target);
    this.coreLight = new THREE.PointLight(0xe7a6c6, 0, 11, 1.8); this.coreLight.position.set(3.2, 1.9, 0); S.add(this.coreLight);

    this.buildFloor();
    this.buildSky();
    this.buildPaper();
    this.buildCore();
    this.flushContacts();
    this.buildConduits();
    this.buildParticles();
    this.buildDust();
    this.buildShaft();
    this.buildCaustics();
    if (this.mirror){
      const m = this.mirror;
      m.skip = () => { if (m.frame === this.frameNo) return true; m.frame = this.frameNo; return false; };
      const hide = () => [this.dust, this.shaft, this.caus].filter(Boolean);
      m.onMirrorStart = () => { if (this.glassCheap) this.glass.material = this.glassCheap; hide().forEach(o => { o.userData.v = o.visible; o.visible = false; }); };
      m.onMirrorEnd = () => { if (this.glassCheap) this.glass.material = this.glassMat; hide().forEach(o => { o.visible = o.userData.v; }); };
    }

    if (T.bloom){
      this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 }));
      this.composer.addPass(new RenderPass(S, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .42, .5, .92);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }
    this.path();
    this.resize();
  }

  buildFloor(){
    const S = this.scene, T = this.T, U = this.U;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x120a0f, roughness: .6, metalness: .2 }));
    ground.position.y = -.03; S.add(ground);
    if (T.mirror){
      const w = innerWidth * Math.min(devicePixelRatio, T.dpr) * .5;
      const m = this.mirror = new Reflector(new THREE.PlaneGeometry(16, 10.2), { textureWidth: w, textureHeight: w * .62, color: 0x8a7480 });
      m.rotation.x = -Math.PI / 2; m.position.y = -.02; S.add(m);
    }
    const stone = stoneTextures();
    const topMat = new THREE.MeshStandardMaterial({ map: stone.map, roughnessMap: stone.rough, roughness: T.mirror ? .9 : 1.15, metalness: .25, transparent: T.mirror });
    if (T.mirror){
      // see-through over the mirror in the middle, solid stone towards the mirror's edges, so its rectangle never shows
      topMat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
          .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a = mix(.8, 1., max(smoothstep(5.8, 7.8, abs(vWP.x)), smoothstep(3.3, 4.9, abs(vWP.z))));');
      };
    }
    const top = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), topMat);
    top.renderOrder = -5;   // the see-through floor is drawn before the light trails, never over them
    top.rotation.x = -Math.PI / 2; top.position.y = .0015; top.receiveShadow = !!T.shadow; S.add(top);

    // rim of light around the floor, drawn in from the front as the stage opens
    const hw = 8.05, hd = 5.15, rr = .35, pts = [];
    const corner = (cx, cz, a0) => { for (let i = 0; i <= 8; i++){ const a = a0 + i / 8 * Math.PI / 2; pts.push(new THREE.Vector3(cx + Math.cos(a) * rr, .012, cz + Math.sin(a) * rr)); } };
    corner(hw - rr, hd - rr, 0); corner(-hw + rr, hd - rr, Math.PI / 2); corner(-hw + rr, -hd + rr, Math.PI); corner(hw - rr, -hd + rr, Math.PI * 1.5);
    const loop = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', .1);
    this.rimU = { uReveal: { value: 0 }, uTime: U.time, uOn: { value: 1 }, uBoost: U.boost, uHalo: { value: 0 }, uOff: { value: 0 } };
    const rimMat = new THREE.ShaderMaterial({ uniforms: this.rimU, vertexShader: TUBE_VS, fragmentShader: `
      uniform float uReveal, uBoost; varying vec2 vUv;
      void main(){ float x = abs(fract(vUv.x + .125) - .5) * 2.; if (x > uReveal) discard;
        float head = smoothstep(uReveal - .05, uReveal, x) * step(uReveal, .999);
        gl_FragColor = vec4(vec3(.86, .58, .74) * (.3 + head * 2.) * uBoost, 1.); }`, fog: false });
    S.add(new THREE.Mesh(new THREE.TubeGeometry(loop, 240, .014, 6, true), rimMat));

    // the disc from the opening scene settles onto the floor and becomes this rim
    this.disc = new THREE.Sprite(new THREE.SpriteMaterial({ map: blobTexture([[0, 'rgba(255,238,230,1)'], [.25, 'rgba(240,190,210,.6)'], [1, 'rgba(214,169,192,0)']]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.disc.scale.set(3, 3, 1); S.add(this.disc);

    // soft contact shadows, so every object sits on the floor even without a shadow map
    this.blob = blobTexture([[0, 'rgba(0,0,0,.75)'], [1, 'rgba(0,0,0,0)']]);
  }
  contact(x, z, w, d){ (this.contacts || (this.contacts = [])).push([x, z, w, d]); }
  flushContacts(){
    const list = this.contacts, g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: this.blob, transparent: true, depthWrite: false, opacity: .58 }), list.length), m4 = new THREE.Matrix4();
    list.forEach((c, i) => { m4.makeScale(c[2], 1, c[3]).setPosition(c[0], .004, c[1]); m.setMatrixAt(i, m4); });
    m.frustumCulled = false; this.scene.add(m);
  }

  buildPaper(){
    const S = this.scene, T = this.T, U = this.U;
    seed = 11;
    const PW = .34, PD = .48, PT = .0042;
    // The archive is laid out like a small city: 4 columns x 5 rows = 20 blocks. One block holds the ledgers,
    // one the receipt box; of the other 18, the nine on "even" cells hold two stacks and the nine on "odd" cells
    // one, 27 stacks in all. Six streets run between and around the rows, one for each system in the core.
    const cols = [-6.75, -5.55, -4.35, -3.15], rows = [-2.2, -1.1, 0, 1.1, 2.2];
    this.streets = [-2.75, -1.65, -.55, .55, 1.65, 2.75];
    const stacks = [], sheets = [];
    this.clipStacks = [];
    cols.forEach((cx, ci) => rows.forEach((cz, ri) => {
      if ((ci === 0 && ri === 2) || (ci === 3 && ri === 4)) return;
      const two = (ci + ri) % 2 === 0, turn = !two && ri % 2 === 1;
      const spots = two ? [[-.22, jit(.05)], [.22, jit(.05)]] : [[jit(.05), jit(.05)]];
      spots.forEach(sp => {
        const tall = rnd() < .18, n0 = tall ? 64 + rnd() * 18 : 12 + rnd() * 46;
        stacks.push({ x: cx + sp[0], z: cz + sp[1], n0, ry: (turn ? Math.PI / 2 : 0) + jit(.035), ci, street: rnd() < .5 ? ri : ri + 1 });
      });
    }));
    this.stacks = stacks;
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
      if (k % 9 === 2 && this.clipStacks.length < 3) this.clipStacks.push({ x: st.x + (n - 1) * leanX, z: st.z + (n - 1) * leanZ, ry: st.ry, h: n * h, delay: .06 + st.ci * .065 });
      this.contact(st.x, st.z, PW * 2.2, PD * 2);
      st.top = n * h;
    });
    // a few sheets have slid off into the streets
    const loose = Math.round(30 * T.scale);
    for (let i = 0; i < loose; i++){
      const k = i % this.streets.length, x = -7.2 + rnd() * 4.5, z = this.streets[k] + jit(.16);
      sheets.push({ x, y: .0035 + i * .00045, z, ry: rnd() * 6.283, curve: k, delay: .04 + rnd() * .12, w: PW, d: PD, curl: .012 + rnd() * .026, ao: 1, tint: rnd() * .35, kind: 1, rank: 99 });
    }
    // rose-gold channels inlaid along each street, joined by one across the back
    const chan = this.streets.map(z => new THREE.BoxGeometry(5.1, .006, .028).translate(-4.95, .003, z));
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
    this.contact(bx, bz + .2, 1.5, 1.3);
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
    this.ledger = new THREE.Vector3(lx, .36, lz);
    this.contact(lx, lz, 1.1, 1.4);

    // the pages themselves: two instanced meshes (A4 sheets, receipts) sharing one material
    const atlas = paperAtlas();
    const mat = new THREE.MeshStandardMaterial({ map: atlas, color: 0xe6dbe0, roughness: .84, metalness: 0, emissive: 0x000000 });
    patchPaper(mat, U, false);
    const dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); patchPaper(dmat, U, true);
    // three instanced meshes: sheets inside a stack (flat, cheap), top and loose sheets (curled), receipts
    const groups = [sheets.filter(s => s.kind === 0), sheets.filter(s => s.kind === 1), sheets.filter(s => s.kind === 2)];
    this.sheets = sheets;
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
      (this.paperMeshes || (this.paperMeshes = [])).push({ mesh, gone: Math.max(...list.map(s => s.delay)) + .17 });
    });

    // binder clips on three stacks: black steel jaws, rose-gold wire handles; they go when their stack goes
    const steel = new THREE.MeshStandardMaterial({ color: 0x1c1418, metalness: .85, roughness: .32 });
    const wire = new THREE.MeshStandardMaterial({ color: 0xd9a08a, metalness: 1, roughness: .22 });
    const handle = (lean) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-.027, 0, 0], [-.027, .04, -.012 * lean], [0, .05, -.02 * lean], [.027, .04, -.012 * lean], [.027, 0, 0]].map(a => new THREE.Vector3(...a))), 24, .0022, 5, false);
    this.clips = this.clipStacks.map(c => {
      const g = new THREE.Group(), jaw = .004;
      const top = new THREE.Mesh(new THREE.BoxGeometry(.07, jaw, .036), steel); top.position.set(0, c.h + jaw / 2, PD / 2 - .018);
      const front = new THREE.Mesh(new THREE.BoxGeometry(.07, c.h + jaw * 2, jaw), steel); front.position.set(0, (c.h + jaw) / 2, PD / 2 + jaw / 2);
      const h1 = new THREE.Mesh(handle(1), wire); h1.position.set(0, c.h + jaw, PD / 2 - .03); h1.rotation.x = -.9;
      const h2 = new THREE.Mesh(handle(-1), wire); h2.position.set(0, c.h * .5, PD / 2 + .006); h2.rotation.x = 1.25;
      g.add(top, front, h1, h2); g.position.set(c.x, 0, c.z); g.rotation.y = c.ry;
      g.traverse(o => { if (o.isMesh) o.castShadow = !!T.shadow; });
      S.add(g); return { g, delay: c.delay };
    });
    this.paperCentre = new THREE.Vector3(-4.5, .2, 0);
  }

  buildCore(){
    const S = this.scene, T = this.T, U = this.U;
    const cx = 3.2, base = .34, H = 3.3, R = .8;
    this.coreC = new THREE.Vector3(cx, base + H / 2, 0);
    this.coreBase = base; this.coreH = H; this.coreR = R;
    this.clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), base);
    const clips = [this.clip];
    const rose = new THREE.MeshStandardMaterial({ color: 0xd9a08a, metalness: 1, roughness: .2, envMapIntensity: 1.5 });
    const roseClip = rose.clone(); roseClip.clippingPlanes = clips;
    const hex = (r, h, y) => new THREE.CylinderGeometry(r, r * 1.02, h, 72).translate(cx, y, 0);

    // plinth in two steps, dark plum metal; rose-gold edges; a hexagon inlay that lights as the core charges
    const plinth = new THREE.Mesh(mergeGeometries([hex(1.32, .16, .08), hex(1.02, .18, .25)]), new THREE.MeshStandardMaterial({ color: 0x21121a, metalness: .85, roughness: .26 }));
    plinth.castShadow = plinth.receiveShadow = !!T.shadow; S.add(plinth);
    const bandG = (r, y) => new THREE.CylinderGeometry(r, r, .022, 72, 1, true).translate(cx, y, 0);
    S.add(new THREE.Mesh(mergeGeometries([bandG(1.332, .15), bandG(1.032, .33)]), rose));
    this.inlay = new THREE.Mesh(new THREE.TorusGeometry(.9, .007, 4, 96).rotateX(Math.PI / 2).translate(cx, base + .002, 0), new THREE.MeshBasicMaterial({ color: 0xf2bcd6 }));
    S.add(this.inlay);
    this.contact(cx, 0, 3.8, 3.8);
    // a pool of pink light on the floor around the plinth
    this.floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 5.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
      map: blobTexture([[0, 'rgba(240,170,205,.9)'], [.3, 'rgba(214,140,180,.45)'], [1, 'rgba(126,58,94,0)']]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    this.floorGlow.position.set(cx, .006, 0); S.add(this.floorGlow);

    // the glass: a bevelled hexagonal prism. Tier A refracts (transmission) with a little dispersion at the edges.
    // (a fluted column: 28 shallow, rounded vertical flutes)
    const shp = new THREE.Shape(), rb = .035, NF = 28, NP = NF * 8;
    for (let k = 0; k < NP; k++){ const a = k / NP * Math.PI * 2, r = (R - rb) - .016 * (.5 - .5 * Math.cos(a * NF));
      const x = Math.cos(a) * r, y = Math.sin(a) * r; k ? shp.lineTo(x, y) : shp.moveTo(x, y); }
    const glassGeo = new THREE.ExtrudeGeometry(shp, { depth: H - rb * 2, bevelEnabled: true, bevelThickness: rb, bevelSize: rb, bevelSegments: 3, curveSegments: 1 })
      .rotateX(-Math.PI / 2).translate(0, rb, 0);
    const glassMat = T.glass
      ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: .045, transmission: 1, thickness: .85, ior: 1.5, dispersion: 0,
          attenuationColor: new THREE.Color(0xd9a2be), attenuationDistance: 2.4, specularIntensity: .6, clearcoat: .45, clearcoatRoughness: .1, envMapIntensity: .8 })
      : new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: .04, transparent: true, opacity: .16, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 2.6, depthWrite: false });
    glassMat.clippingPlanes = clips;
    if (T.glass){ this.glassCheap = new THREE.MeshPhysicalMaterial({ color: 0xf2d6e2, roughness: .05, transparent: true, opacity: .22, clearcoat: 1, envMapIntensity: 1.6, depthWrite: false }); this.glassCheap.clippingPlanes = clips; this.glassMat = glassMat; }
    const glass = this.glass = new THREE.Mesh(glassGeo, glassMat);
    glass.position.set(cx, base, 0); glass.renderOrder = 10; S.add(glass);
    // grazing-angle glow on the faces, brighter as the core charges
    this.fres = { uOn: { value: 0 }, uBoost: U.boost, uH: { value: H }, uK: { value: T.glass ? .5 : .85 } };
    const fres = new THREE.Mesh(glassGeo, new THREE.ShaderMaterial({ uniforms: this.fres, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, clipping: true,
      vertexShader: `uniform float uH; varying vec3 vN; varying vec3 vV; varying float vY;
        #include <clipping_planes_pars_vertex>
        void main(){ vec4 mvPosition = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mvPosition.xyz); vY = position.y / uH;
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
        }`,
      fragmentShader: `uniform float uOn, uBoost, uK; varying vec3 vN; varying vec3 vV; varying float vY;
        #include <clipping_planes_pars_fragment>
        void main(){
        #include <clipping_planes_fragment>
        float f = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.4);
        float a = (f * .5 + .02 + (1. - vY) * .05) * uOn * uK;
        gl_FragColor = vec4(vec3(.9, .6, .76) * uBoost * a, a); }` }));
    fres.material.clippingPlanes = clips;
    fres.position.copy(glass.position); fres.renderOrder = 11; S.add(fres); this.fresMesh = fres;

    this.ghost = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(R, R, H, 12, 1)), new THREE.LineBasicMaterial({ color: C.pink, transparent: true, opacity: .22, depthWrite: false }));
    this.ghost.position.set(cx, base + H / 2, 0); S.add(this.ghost);

    // rose-gold frame: six edges, a base ring and a heavier crown ring, all in two draw calls
    const edges = new THREE.InstancedMesh(new THREE.BoxGeometry(.024, H, .012), roseClip, 6), em = new THREE.Matrix4(), eq = new THREE.Quaternion();
    for (let k = 0; k < 6; k++){ const a = k / 6 * Math.PI * 2 + Math.PI / 6; eq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2);
      em.compose(new THREE.Vector3(cx + Math.cos(a) * (R - .026), base + H / 2, -Math.sin(a) * (R - .026)), eq, new THREE.Vector3(1, 1, 1)); edges.setMatrixAt(k, em); }
    S.add(edges);
    const ring = (r, t, y) => new THREE.TorusGeometry(r, t, 8, 96).rotateX(Math.PI / 2).translate(cx, y, 0);
    S.add(new THREE.Mesh(mergeGeometries([ring(R * 1.005, .02, base + .01), ring(R * 1.01, .034, base + H)]), roseClip));

    // the moving build edge: a hexagon of light that climbs with the clip plane
    this.buildEdge = new THREE.Mesh(new THREE.TorusGeometry(R * 1.02, .012, 6, 96).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd6e6, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.buildEdge.position.set(cx, base, 0); S.add(this.buildEdge);

    // inside (opaque, so it shows through the refracting glass): a column of light with bands rising through it,
    // five dashed data rings (one mesh), and a helix of points
    this.colU = { uOn: { value: 0 }, uTime: U.time, uBoost: U.boost };
    const col = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, H * .86, 12, 1, true), new THREE.ShaderMaterial({ uniforms: this.colU, side: THREE.DoubleSide, clipping: true,
      vertexShader: `varying vec2 vUv;
        #include <clipping_planes_pars_vertex>
        void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
        }`,
      fragmentShader: `uniform float uOn, uTime, uBoost; varying vec2 vUv;
        #include <clipping_planes_pars_fragment>
        void main(){
        #include <clipping_planes_fragment>
        float f = fract(vUv.y * 3.5 - uTime * .22);
        float band = exp(-pow((f - .5) * 9., 2.));
        float ends = smoothstep(0., .12, vUv.y) * smoothstep(1., .88, vUv.y);
        gl_FragColor = vec4(vec3(.86, .5, .7) * (.12 + band * .42) * ends * uOn * uBoost, 1.); }` }));
    col.material.clippingPlanes = clips; col.position.set(cx, base + H / 2, 0); S.add(col);

    const rg = [];
    this.ringYs = [];
    // six rings, one for each system: income, expenses, KPIs, inventory, attendance, tasks (bottom to top)
    this.NR = 6;
    for (let k = 0; k < this.NR; k++){
      const y = base + .4 + k * (H - .8) / (this.NR - 1); this.ringYs.push(y);
      const t = new THREE.TorusGeometry(.4 + (k % 2) * .12, .011, 6, 128).rotateX(Math.PI / 2).translate(cx, y, 0);
      t.setAttribute('aRing', new THREE.BufferAttribute(new Float32Array(t.attributes.position.count).fill(k), 1)); rg.push(t);
    }
    this.ringU = { uOn: { value: 0 }, uBoost: U.boost, uSpin: { value: 0 }, uClipY: { value: base }, uHi: this.hiTier };
    const rings = new THREE.Mesh(mergeGeometries(rg), new THREE.ShaderMaterial({ uniforms: this.ringU,
      vertexShader: `attribute float aRing; varying vec2 vUv; varying float vR; varying float vY;
        void main(){ vUv = uv; vR = aRing; vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform float uOn, uBoost, uSpin, uClipY, uHi; varying vec2 vUv; varying float vR; varying float vY;
        void main(){
          if (vY > uClipY - .02) discard;
          float dash = 16. + mod(vR * 7., 5.) * 6.;
          float sp = (mod(vR, 2.) < .5 ? 1. : -1.) * (.25 + vR * .07);
          if (fract(vUv.x * dash + uSpin * sp) < .35) discard;
          float hi = step(abs(vR - uHi), .1);
          gl_FragColor = vec4(vec3(.95, .7, .84) * uOn * uBoost * (.85 + hi * .9), 1.); }` }));
    S.add(rings);
    const sp = [];
    this.ringYs.forEach((y, k) => { const r = .4 + (k % 2) * .12;
      for (let j = 0; j < 6; j++){ const a = j / 6 * Math.PI * 2 + (k % 2) * Math.PI / 6;
        sp.push(new THREE.BoxGeometry(r - .04, .006, .006).translate((r + .04) / 2, 0, 0).rotateY(a).translate(cx, y, 0)); } });
    this.spokes = new THREE.Mesh(mergeGeometries(sp), new THREE.MeshBasicMaterial({ color: 0x6e3552 }));
    this.spokes.material.clippingPlanes = clips; S.add(this.spokes);

    const hn = 420, hp = new Float32Array(hn * 3);
    for (let k = 0; k < hn; k++){ const t = k / hn, a = t * Math.PI * 14 + (k % 2) * Math.PI; hp[k * 3] = Math.cos(a) * .3; hp[k * 3 + 1] = t * (H - .5) + .25; hp[k * 3 + 2] = Math.sin(a) * .3; }
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(hp, 3));
    this.helix = new THREE.Points(hg, new THREE.PointsMaterial({ color: 0xf0bcd6, size: .045, map: blobTexture([[0, 'rgba(255,255,255,1)'], [.45, 'rgba(255,255,255,1)'], [.55, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,0)']]), alphaTest: .5 }));
    this.helix.material.clippingPlanes = clips;
    this.helix.position.set(cx, base, 0); S.add(this.helix);
  }

  buildConduits(){
    const S = this.scene, U = this.U, c = this.coreC, R = this.coreR, NC = this.streets.length;
    this.curves = []; this.ports = [];
    // street k (back to front) feeds ring NC-1-k (top to bottom), so no two streams cross on the way in
    this.streets.forEach((z, k) => {
      const tier = NC - 1 - k, y3 = this.ringYs[tier], u = k / (NC - 1);
      const ang = Math.PI - (u - .5) * .9, rh = R - .035 + .014;
      const p3 = new THREE.Vector3(c.x + Math.cos(ang) * rh, y3, Math.sin(ang) * rh);
      const p0 = new THREE.Vector3(-7.5, .045, z), p1 = new THREE.Vector3(-2.1, .045, z);
      const p2 = new THREE.Vector3(c.x - R - 2.3, y3, p3.z * 1.25);
      const cv = new THREE.CubicBezierCurve3(p0, p1, p2, p3); cv.tier = tier;
      this.curves.push(cv); this.ports.push([p3, ang]);
    });
    this.curvePts = this.curves.map(cv => cv.getPoints(80));
    const flat = [];
    this.curves.forEach(cv => flat.push(cv.v0, cv.v1, cv.v2, cv.v3));
    while (flat.length < 32) flat.push(new THREE.Vector3());   // the shader array has room for eight streams
    this.uC = { value: flat };
    this.tubes = [];
    // all conduits in one mesh (and their halos in a second, on tiers without bloom)
    [0, 1].forEach(halo => {
      if (halo && this.T.bloom) return;
      const geos = this.curves.map((cv, k) => { const g = new THREE.TubeGeometry(cv, 170, halo ? .05 : .011, halo ? 8 : 5, false);
        g.setAttribute('aOff', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(k * .17), 1));
        g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(cv.tier), 1)); return g; });
      const u = { uReveal: { value: 0 }, uTime: U.time, uOn: { value: 0 }, uBoost: U.boost, uHalo: { value: halo }, uHi: this.hiTier };
      S.add(new THREE.Mesh(mergeGeometries(geos), new THREE.ShaderMaterial({ uniforms: u, vertexShader: TUBE2_VS, fragmentShader: TUBE_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
      this.tubes.push(u);
    });
    const port = new THREE.InstancedMesh(new THREE.TorusGeometry(.04, .009, 6, 16), new THREE.MeshBasicMaterial({ color: 0xf2bcd6 }), this.ports.length), pm = new THREE.Matrix4(), pq = new THREE.Quaternion();
    this.ports.forEach(([p, a], i) => { pq.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(Math.cos(a), 0, Math.sin(a))); pm.compose(p, pq, new THREE.Vector3(1, 1, 1)); port.setMatrixAt(i, pm); });
    port.material.clippingPlanes = [this.clip]; this.port = port; S.add(port);
  }

  buildParticles(){
    const S = this.scene, T = this.T, U = this.U;
    seed = 31;
    const per = Math.max(2, Math.round(T.parts * .36)), list = [];
    const v = new THREE.Vector3();
    this.sheets.forEach(s => {
      const n = s.w < .2 ? Math.max(2, Math.round(per * .5)) : per;
      for (let i = 0; i < n; i++){
        v.set(jit(s.w / 2), 0, jit(s.d / 2)).applyAxisAngle(new THREE.Vector3(0, 1, 0), s.ry);
        const liftY = .16 + s.seed * .22;
        const st = new THREE.Vector3(s.x + v.x, s.y + liftY * .7, s.z + v.z);
        const lf = st.clone().add(new THREE.Vector3(jit(.25), .45 + rnd() * .6, jit(.25)));
        list.push([st, lf, s.curve, s.delay + .03 + rnd() * .1, rnd(), jit(1), jit(1)]);
      }
    });
    // the ledgers: data drawn out of closed books into the streets either side
    const nl = Math.round(420 * T.scale);
    for (let i = 0; i < nl; i++){
      const st = new THREE.Vector3(this.ledger.x + jit(.22), .36, this.ledger.z + jit(.3));
      list.push([st, st.clone().add(new THREE.Vector3(jit(.1), .5 + rnd() * .4, jit(.1))), rnd() < .5 ? 2 : 3, .12 + rnd() * .45, rnd(), jit(1), jit(1)]);
    }
    const joins = list.map(q => { const pts = this.curvePts[q[2]]; let bi = 0, bd = 1e9;
      for (let j = 0; j <= 56; j++){ const d = (pts[j].x - q[1].x) ** 2 + (pts[j].z - q[1].z) ** 2; if (d < bd){ bd = d; bi = j; } } return bi / 80; });
    const n = list.length, g = new THREE.BufferGeometry();
    const aStart = new Float32Array(n * 3), aLift = new Float32Array(n * 3), aCurve = new Float32Array(n), aDelay = new Float32Array(n), aSeed = new Float32Array(n), aOff = new Float32Array(n * 2);
    list.forEach((p, i) => { p[0].toArray(aStart, i * 3); p[1].toArray(aLift, i * 3); aCurve[i] = p[2]; aDelay[i] = p[3]; aSeed[i] = p[4]; aOff[i * 2] = p[5]; aOff[i * 2 + 1] = p[6]; });
    g.setAttribute('position', new THREE.BufferAttribute(aStart, 3));
    g.setAttribute('aStart', new THREE.BufferAttribute(aStart, 3)); g.setAttribute('aLift', new THREE.BufferAttribute(aLift, 3));
    g.setAttribute('aCurve', new THREE.BufferAttribute(aCurve, 1)); g.setAttribute('aDelay', new THREE.BufferAttribute(aDelay, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1)); g.setAttribute('aOff', new THREE.BufferAttribute(aOff, 2));
    g.setAttribute('aJoin', new THREE.BufferAttribute(new Float32Array(joins), 1));
    this.pr = { value: this.renderer.getPixelRatio() };
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uDis: U.dis, uSize: { value: 26 }, uPR: this.pr, uTime: U.time, uCore: { value: this.coreC }, uC: this.uC, uBoost: U.boost },
      vertexShader: PARTICLE_VS, fragmentShader: PARTICLE_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    pts.frustumCulled = false; S.add(pts);
    this.particleCount = n;

    const na = T.ambient, ga = new THREE.BufferGeometry();
    const bC = new Float32Array(na), bP = new Float32Array(na), bS = new Float32Array(na), bO = new Float32Array(na * 2);
    for (let i = 0; i < na; i++){ bC[i] = i % this.curves.length; bP[i] = rnd(); bS[i] = rnd(); bO[i * 2] = jit(1); bO[i * 2 + 1] = jit(1); }
    ga.setAttribute('position', new THREE.BufferAttribute(new Float32Array(na * 3), 3));
    ga.setAttribute('aCurve', new THREE.BufferAttribute(bC, 1)); ga.setAttribute('aPhase', new THREE.BufferAttribute(bP, 1));
    ga.setAttribute('aSeed', new THREE.BufferAttribute(bS, 1)); ga.setAttribute('aOff', new THREE.BufferAttribute(bO, 2));
    this.amb = { value: 0 };
    const ap = new THREE.Points(ga, new THREE.ShaderMaterial({
      uniforms: { uTime: U.time, uAmb: this.amb, uSize: { value: 18 }, uPR: this.pr, uC: this.uC, uBoost: U.boost },
      vertexShader: AMBIENT_VS, fragmentShader: AMBIENT_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    ap.frustumCulled = false; S.add(ap);
  }

  // a sky that meets the fogged floor at the horizon, with low ridges like the opening's hills
  buildSky(){
    const col = (h) => new THREE.Color(h);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(60, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uFog: { value: col(C.fog) }, uInk: { value: col(C.ink) }, uGlow: { value: col(C.plum) }, uRidge: { value: col(C.ridge) } },
      vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform vec3 uFog, uInk, uGlow, uRidge; varying vec3 vP;` + NOISE + `
        void main(){
          float e = vP.y; vec2 d = normalize(vP.xz + 1e-5);
          vec3 col = mix(uFog, uInk, smoothstep(0., .3, e));
          col += uGlow * .2 * exp(-max(e, 0.) * 16.);
          float h = .016 + .042 * vn(d * 2.4 + 3.) + .016 * vn(d * 8.5 + 7.);
          float ridge = 1. - smoothstep(h - .003, h + .003, e);
          col = mix(col, uRidge, ridge);
          col += uGlow * .06 * smoothstep(.008, 0., abs(e - h)) * step(-.02, e);
          gl_FragColor = vec4(col, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.scene.add(this.sky);
  }

  // the pool light made visible: a soft cone of warm light over the archive, fading as the archive burns
  buildShaft(){
    if (!this.T.shadow) return;
    const from = this.shaftFrom, dir = this.shaftTo.clone().sub(from), L = dir.length();
    const g = new THREE.CylinderGeometry(.3, 2.3, L, 40, 1, true).translate(0, -L / 2, 0);
    this.shaftU = { uK: { value: 0 }, uTime: this.U.time, uL: { value: L } };
    this.shaft = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.shaftU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: `uniform float uL; varying vec3 vN; varying vec3 vV; varying float vH; varying vec2 vUv;
        void main(){ vUv = uv; vH = -position.y / uL; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uK, uTime; varying vec3 vN; varying vec3 vV; varying float vH; varying vec2 vUv;` + NOISE + `
        void main(){
          float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.4);
          float n = .55 + .45 * vn(vec2(vUv.x * 22., vH * 3. - uTime * .05));
          float a = f * n * smoothstep(0., .15, vH) * smoothstep(1., .7, vH) * uK;
          gl_FragColor = vec4(vec3(1., .86, .8), a); }` }));
    this.shaft.position.copy(from); this.shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
    this.shaft.frustumCulled = false; this.scene.add(this.shaft);
  }

  // light through the fluted glass falls on the floor around the column as slowly moving caustics
  buildCaustics(){
    if (!this.T.shadow) return;
    this.causU = { uOn: { value: 0 }, uTime: this.U.time, uBoost: this.U.boost };
    this.caus = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: this.causU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform float uOn, uTime, uBoost; varying vec2 vUv;
        void main(){
          vec2 p = vUv * 2. - 1.; float r = length(p);
          vec2 q = p * 5.; float v = 0.;
          for (int n = 0; n < 3; n++){ float fn = float(n);
            q += vec2(sin(q.y * 1.3 + uTime * .3 + fn), cos(q.x * 1.2 - uTime * .25 + fn * 1.7)) * .6;
            v += smoothstep(.9, 1., sin(q.x * 2.) * sin(q.y * 2.) * .5 + .5); }
          v = clamp(v / 2., 0., 1.);
          float m = smoothstep(.46, .6, r) * smoothstep(1., .62, r);
          gl_FragColor = vec4(vec3(.95, .62, .78) * v * m * uOn * .2 * uBoost, 1.); }` }));
    this.caus.position.set(this.coreC.x, .009, 0); this.scene.add(this.caus);
  }

  buildDust(){
    const n = this.T.dust, p = new Float32Array(n * 3);
    seed = 41;
    const q = this.shaftTo ? new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), this.shaftTo.clone().sub(this.shaftFrom).normalize()) : null;
    const L = this.shaftTo ? this.shaftTo.distanceTo(this.shaftFrom) : 0, v = new THREE.Vector3();
    for (let i = 0; i < n; i++){
      if (q && i % 2){ const t = .15 + rnd() * .75, rr = (.3 + 2. * t) * Math.sqrt(rnd()), a = rnd() * 6.283;
        v.set(Math.cos(a) * rr, -t * L, Math.sin(a) * rr).applyQuaternion(q).add(this.shaftFrom); p[i * 3] = v.x; p[i * 3 + 1] = v.y; p[i * 3 + 2] = v.z; continue; }
      p[i * 3] = jit(9); p[i * 3 + 1] = .2 + rnd() * 5; p[i * 3 + 2] = jit(6); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.dust = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xd6a9c0, size: .018, transparent: true, opacity: .35, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.scene.add(this.dust);
  }

  // camera: one continuous path. Low and close to the paper, rising to show the conduits, then around the core.
  path(){
    const P = (x, y, z) => new THREE.Vector3(x, y, z);
    this.camKeys = [0, .1, .34, .56, .8, 1];
    this.fovKeys = [36, 38, 37, 34, 32, 31];
    this.camPos = new THREE.CatmullRomCurve3([P(-1.5, 6.5, 11), P(-8.1, 1.15, 4.4), P(-6.3, 1.45, 5.4), P(-1.2, 4.4, 12.6), P(3.4, 3.0, 10.2), P(8.2, 3.4, 7.6)], false, 'centripetal');
    this.camLook = new THREE.CatmullRomCurve3([P(-2.5, 0, 0), P(-4.9, .3, .1), P(-4.4, .35, 0), P(-.5, 1.0, 0), P(1.6, 1.5, 0), P(2.5, 1.75, 0)], false, 'centripetal');
  }
  camAt(s){
    const k = this.camKeys;
    let i = 0; while (i < k.length - 2 && s > k[i + 1]) i++;
    const f = ss(0, 1, (s - k[i]) / (k[i + 1] - k[i]));
    const u = (i + f) / (k.length - 1);
    this.fovNow = this.fovKeys[i] + (this.fovKeys[i + 1] - this.fovKeys[i]) * f;
    return [this.camPos.getPoint(u), this.camLook.getPoint(u)];
  }

  bind(){
    this.onScroll = () => {
      const r = this.root.getBoundingClientRect(), span = this.root.offsetHeight - this.pin.offsetHeight;
      this.target = span > 0 ? clamp(-r.top / span) : 0;
      if (Q.has('at')) this.target = parseFloat(Q.get('at'));   // lab: hold the story at one point
    };
    this.onResize = () => this.resize();
    addEventListener('scroll', this.onScroll, { passive: true });
    addEventListener('resize', this.onResize);
    this.ray = new THREE.Raycaster(); this.floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.ndc = new THREE.Vector2(9, 9);
    const move = (e) => {
      const b = this.canvas.getBoundingClientRect();
      this.mouse.set((e.clientX - b.left) / b.width * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
      this.ndc.copy(this.mouse);
    };
    this.canvas.addEventListener('pointermove', move);
    this.canvas.addEventListener('pointerleave', () => { this.ndc.set(9, 9); this.mouse.set(0, 0); });
    this.canvas.addEventListener('pointerdown', (e) => { move(e); this.tapT = performance.now(); this.wantPick = true; });
    if ('IntersectionObserver' in window){
      new IntersectionObserver(es => { this.visible = es[0].isIntersecting; if (this.visible) this.last = performance.now(); }).observe(this.root);
    }
    this.onScroll();
    this.cur = this.target;
  }

  resize(){
    const w = this.pin.clientWidth, h = this.pin.clientHeight;
    this.renderer.setSize(w, h, false);
    const cam = this.camera;
    cam.aspect = w / h;
    this.portrait = w < h * .9;
    cam.fov = this.portrait ? 44 : 32;
    // keep the subject clear of the text: right of the text column on wide screens, above the text panel on phones
    // the subject sits right of the text column on wide screens and above the text panel on phones;
    // done by aiming the camera (see loop), not with a view offset, which the floor mirror cannot follow
    this.shiftX = !this.portrait && w > 900 ? .3 : 0;
    this.shiftY = this.portrait ? .26 : 0;
    cam.updateProjectionMatrix();
    this.pr.value = this.renderer.getPixelRatio();
    if (this.composer){ this.composer.setSize(w, h); this.composer.setPixelRatio(this.renderer.getPixelRatio()); }
    if (this.mirror){ const k = this.renderer.getPixelRatio() * .5; this.mirror.getRenderTarget().setSize(w * k, h * k); }
  }

  // drop one level when frames run long for two seconds
  adapt(dt){
    this.frames.push(dt);
    if (this.frames.length < 120) return;
    const avg = this.frames.reduce((a, b) => a + b, 0) / this.frames.length; this.frames = [];
    this.avgMs = avg;
    if (avg < 25 || Q.has('tier')) return;
    if (this.composer){ this.composer = null; this.U.boost.value = 1.05; this.downgraded = 'bloom off'; return; }
    const pr = this.renderer.getPixelRatio();
    if (pr > 1){ this.renderer.setPixelRatio(Math.max(1, pr - .25)); this.resize(); this.downgraded = 'resolution ' + this.renderer.getPixelRatio(); }
  }

  loop(now){
    requestAnimationFrame(this.loop);
    const dt = Math.min(.1, (now - this.last) / 1000); this.last = now;
    if (!this.visible || document.hidden) return;
    this.adapt(dt * 1000);
    this.renderer.info.reset();
    this.U.time.value += dt;
    // scroll is smoothed so the camera glides and stops softly
    this.cur += (this.target - this.cur) * (1 - Math.exp(-dt * 5.5));
    this.frameNo++;
    this.draw(this.cur, dt);
    if (!this.shown){ this.shown = true; this.root.classList.add('live'); this.firstT = now; }
    if (now - this.firstT < 4000 && this.shownFrames++ > 1) this.worstMs = Math.max(this.worstMs || 0, dt * 1000);
    if (DEBUG) this.hud(now, dt);
  }

  // one frame of the story at scroll position s
  draw(s, dt){
    const U = this.U;

    const rim = ss(0, .08, s), settle = ss(.015, .14, s), reveal = ss(.33, .5, s);
    const dis = clamp((s - .38) / .44), charge = ss(.12, .95, dis), amb = ss(.8, .92, s);
    U.settle.value = settle; U.dis.value = dis;
    this.rimU.uReveal.value = rim;
    this.disc.position.set(-2.2, 4.2 - rim * 4.1, 0); this.disc.material.opacity = (1 - rim) * .95; this.disc.visible = rim < .999;
    this.disc.scale.setScalar(1.4 + rim * 7);
    this.tubes.forEach(u => { u.uReveal.value = reveal; u.uOn.value = ss(.45, .7, s); });
    // the core builds from the plinth up
    const clipY = this.coreBase + charge * this.coreH;
    this.clip.constant = clipY;
    this.buildEdge.position.y = clipY; this.buildEdge.visible = charge > .005 && charge < .995;
    this.buildEdge.material.opacity = Math.sin(charge * Math.PI) * 1.2;
    this.ringU.uOn.value = .6 + .4 * charge + this.hovS * .3; this.ringU.uClipY.value = clipY; this.ringU.uSpin.value += dt * (1 + this.hovS * 3) * .06;
    this.helix.material.color.set(0xf0bcd6).multiplyScalar(.2 + charge * (this.T.bloom ? 1.4 : 1));
    this.ghost.material.opacity = ss(.3, .45, s) * .28 * (1 - charge); this.fres.uOn.value = .25 + charge * .75 + this.hovS * .4;
    this.colU.uOn.value = charge * (1 + this.hovS * .5);
    this.inlay.material.color.set(0xf2bcd6).multiplyScalar(.15 + charge * (this.T.bloom ? 1.6 : 1));
    this.floorGlow.material.opacity = charge * .5 + this.hovS * .15;
    this.paperMeshes.forEach(p => { p.mesh.visible = dis < p.gone; });
    this.glass.visible = this.fresMesh.visible = charge > .002; this.port.material.color.set(0xf2bcd6).multiplyScalar(.1 + charge * (this.T.bloom ? 1.2 : .9));
    if (this.T.shadow){
      const k = dis.toFixed(4) + settle.toFixed(4) + U.hov.value.toFixed(3) + U.ptr.value.x.toFixed(2) + U.ptr.value.z.toFixed(2) + U.pick.value.toFixed(3);
      if (k !== this.shadowKey){ this.shadowKey = k; this.renderer.shadowMap.needsUpdate = true; }
    }
    this.clips.forEach(c => { const k = 1 - ss(c.delay - .01, c.delay + .06, dis); c.g.scale.setScalar(Math.max(k, 1e-4)); c.g.visible = k > .001; }); this.helix.rotation.y += dt * (.3 + this.hovS * 1.2);
    this.coreLight.intensity = charge * 7 + this.hovS * 2.5;
    this.amb.value = amb;
    this.dust.rotation.y = 0;
    if (this.shaftU) this.shaftU.uK.value = .075 * (1 - ss(.3, .44, s)) * ss(.02, .1, s);
    if (this.causU) this.causU.uOn.value = charge * (.7 + this.hovS * .5);

    // pointer: in stage 01 nearby sheets lift; in stage 02 the core answers
    this.mouseS.lerp(this.mouse, 1 - Math.exp(-dt * 4));
    const stage1 = s > .06 && s < .36, stage2 = s > .86;
    let hovCore = false, nearStack = null, tier = -1;
    if (this.ndc.x < 5){
      this.ray.setFromCamera(this.ndc, this.camera);
      if (stage1){ const hit = this.hit || (this.hit = new THREE.Vector3());
        if (this.ray.ray.intersectPlane(this.floorPlane, hit)){ U.ptr.value.lerp(hit, 1 - Math.exp(-dt * 10));
          const q = this.q1 || (this.q1 = new THREE.Vector3()); let bd = .1;
          this.stacks.forEach(st => { const d = this.ray.ray.distanceSqToPoint(q.set(st.x, (st.top || .1) * .7, st.z)); if (d < bd){ bd = d; nearStack = st; } }); } }
      if (stage2){ const hs = this.ray.intersectObject(this.glass, false); hovCore = hs.length > 0;
        if (hovCore){ const y = hs[0].point.y; let bd = .3; this.ringYs.forEach((ry, k) => { if (Math.abs(ry - y) < bd){ bd = Math.abs(ry - y); tier = k; } }); } }
    }
    if (this.wantPick){ this.wantPick = false; if (nearStack){ U.pickC.value.set(nearStack.x, 0, nearStack.z); this.pickT0 = U.time.value; } }
    const age = this.pickT0 === undefined ? 99 : U.time.value - this.pickT0;
    U.pick.value = stage1 ? ss(0, .45, age) * (1 - ss(2.6, 3.3, age)) : 0;
    this.canvas.style.cursor = (stage1 && nearStack) || (stage2 && hovCore) ? 'pointer' : '';
    this.hiTier.value = tier; this.tier = tier;
    U.hov.value += ((stage1 && this.ndc.x < 5 ? 1 : 0) - U.hov.value) * (1 - Math.exp(-dt * 5));
    this.hovS += ((hovCore ? 1 : 0) - this.hovS) * (1 - Math.exp(-dt * 6));
    this.showTip(stage2 && this.hovS > .5);

    // camera on its path, with a small turn toward the pointer (at most about 1.5 degrees)
    const [pos, look] = this.camAt(s);
    const cam = this.camera;
    const fv = this.fovNow + (this.portrait ? 12 : 0);
    if (Math.abs(cam.fov - fv) > .01){ cam.fov = fv; cam.updateProjectionMatrix(); }
    cam.position.copy(pos);
    if (this.portrait){ look.x += 1.4 * ss(.4, .75, s); cam.position.x += 1.4 * ss(.4, .75, s); cam.position.sub(look).multiplyScalar(1.3).add(look); }
    if (this.shiftX || this.shiftY){
      const fwd = this.v1 || (this.v1 = new THREE.Vector3()), right = this.v2 || (this.v2 = new THREE.Vector3()), up = this.v3 || (this.v3 = new THREE.Vector3());
      fwd.subVectors(look, cam.position); const dist = fwd.length(); fwd.normalize();
      right.crossVectors(fwd, cam.up).normalize(); up.crossVectors(right, fwd);
      const half = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * dist;
      look.addScaledVector(right, -half * cam.aspect * this.shiftX).addScaledVector(up, -half * this.shiftY);
    }
    cam.lookAt(look);
    cam.rotateY(-this.mouseS.x * .026); cam.rotateX(this.mouseS.y * .016);
    this.sky.position.copy(cam.position);

    this.text(s);
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, cam);
  }

  // before the section is on screen: compile every shader and upload every texture by drawing the key moments once,
  // so the first real frames do not stall
  warm(){
    const keep = this.cur;
    [.2, .5, .7, .95].forEach(s => { this.frameNo++; this.renderer.shadowMap.needsUpdate = true; this.draw(s, 0); });
    this.pickT0 = undefined;
    this.cur = keep; this.shadowKey = null; this.warmed = true;
  }

  text(s){
    const a1 = ss(.03, .09, s) * (1 - ss(.34, .4, s)), a2 = ss(.62, .72, s);
    [a1, a2].forEach((a, i) => {
      const el = this.steps[i]; if (!el) return;
      el.style.opacity = a.toFixed(3);
      el.style.transform = `translateY(${((1 - a) * 18).toFixed(1)}px)`;
      el.style.visibility = a < .01 ? 'hidden' : 'visible';
    });
    this.rail.forEach((li, i) => li.classList.toggle('on', i === (s < .5 ? 0 : 1)));
    if (this.end) this.end.style.opacity = ss(.95, 1, s).toFixed(3);
  }
  showTip(on){
    if (!this.tip) return;
    if (on){
      if (!this.tipB){ this.tipB = this.tip.querySelector('b'); this.tipS = this.tip.querySelector('span'); this.tipDef = [this.tipB.textContent, this.tipS.textContent]; }
      const t = this.tier, key = String(t);
      if (key !== this.tipKey){ this.tipKey = key;
        this.tipB.textContent = t >= 0 ? SYSTEMS[t] : this.tipDef[0];
        this.tipS.textContent = t >= 0 ? 'One of the six connected systems, built in Google Sheets.' : this.tipDef[1]; }
      // beside the core (at the ring's height when one is named), and always inside the frame
      const w = this.pin.clientWidth, h = this.pin.clientHeight, tw = this.tip.offsetWidth || 260, th = this.tip.offsetHeight || 90;
      const p = new THREE.Vector3(this.coreC.x - this.coreR * 1.25, t >= 0 ? this.ringYs[t] : this.coreC.y + .2, 0).project(this.camera);
      const x = clamp((p.x * .5 + .5) * w, tw + 16, w - 16), y = clamp((-p.y * .5 + .5) * h, th / 2 + 16, h - th / 2 - 16);
      this.tip.style.left = x.toFixed(0) + 'px';
      this.tip.style.top = y.toFixed(0) + 'px';
    }
    if (on !== this.tipOn){ this.tip.classList.toggle('on', on); this.tipOn = on; }
  }
  hud(now, dt){
    if (!this.hudEl){ this.hudEl = document.createElement('pre'); this.hudEl.className = 'story-hud'; this.pin.appendChild(this.hudEl); this.fps = []; this.gpu = gpuName(); }
    this.fps.push(dt); if (this.fps.length > 60) this.fps.shift();
    if (now - (this.hudT || 0) < 250) return; this.hudT = now;
    const ms = this.fps.reduce((a, b) => a + b, 0) / this.fps.length * 1000, info = this.renderer.info.render;
    this.hudEl.textContent = `tier ${this.tierName}${this.downgraded ? ' (' + this.downgraded + ')' : ''}\n${(1000 / ms).toFixed(0)} fps  ${ms.toFixed(1)} ms\ndraw calls ${info.calls}\ntriangles ${(info.triangles / 1000).toFixed(1)}k\npoints ${this.particleCount}\npixel ratio ${this.renderer.getPixelRatio()}\nworst early frame ${(this.worstMs || 0).toFixed(0)} ms\nscroll ${this.cur.toFixed(3)}\n${this.gpu || ''}`;
  }
}

window.STORY3D = { mount(root){ if (!root.__story) root.__story = new Story(root); return root.__story; } };
if (window._story){ const r = window._story; window._story = null; window.STORY3D.mount(r); }
