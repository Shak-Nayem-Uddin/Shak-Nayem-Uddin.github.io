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
  rose: 0xd9a58f, paper: 0xf1e6ea, key: 0xffd9c4, hemiSky: 0x5a3346
};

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

// floor: plum-black with a faint one-metre grid and darker edges
function floorTexture(){
  const S = 1024, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = '#170E13'; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(214,169,192,.07)'; g.lineWidth = 2;
  for (let i = 0; i <= 16; i++){ const x = i * S / 16; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.stroke(); g.beginPath(); g.moveTo(0, x); g.lineTo(S, x); g.stroke(); }
  const v = g.createRadialGradient(S / 2, S / 2, S * .2, S / 2, S / 2, S * .72);
  v.addColorStop(0, 'rgba(14,11,13,0)'); v.addColorStop(1, 'rgba(14,11,13,.85)');
  g.fillStyle = v; g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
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
    Object.assign(sh.uniforms, { uDis: U.dis, uSettle: U.settle, uHov: U.hov, uPtr: U.ptr, uTime: U.time });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aDelay; attribute float aSeed; attribute float aVar; attribute float aCurl; attribute float aTint; attribute float aAO; attribute vec2 aN;
        uniform float uDis, uSettle, uHov, uTime; uniform vec3 uPtr;
        varying float vD; varying float vSeed; varying vec2 vLUv; varying vec2 vPUv; varying float vTint; varying float vAO;`)
      .replace('#include <project_vertex>', `
        vLUv = uv; vSeed = aSeed; vTint = aTint; vAO = aAO;
        vPUv = vec2((uv.x + mod(aVar, 4.)) * .25, (uv.y + floor(aVar / 4.)) * .5);
        transformed.y += aCurl * (aN.x * aN.x * .65 + aN.y * aN.y * .35 + aN.x * aN.y * .3);
        vec3 ic = (instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
        float d = clamp((uDis - aDelay) / .16, 0., 1.); vD = d;
        float st = smoothstep(ic.y * 2.4 + aSeed * .08, ic.y * 2.4 + aSeed * .08 + .3, uSettle);
        float lift = smoothstep(0., .6, d) * (.16 + aSeed * .22);
        float hov = uHov * (1. - smoothstep(.2, 1.15, length(ic.xz - uPtr.xz))) * (.015 + ic.y * .45);
        vec3 off = vec3(sin(uTime * 1.3 + aSeed * 30.) * .025 * d, lift + hov + (1. - st) * (1.1 + aSeed * .3), cos(uTime * 1.1 + aSeed * 20.) * .025 * d);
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
attribute vec3 aStart; attribute vec3 aLift; attribute float aCurve, aDelay, aSeed; attribute vec2 aOff;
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
    float a = (lp - .22) / .12; vec3 c0 = bez(ci, 0.);
    vec3 m = mix(aLift, c0, .5) + vec3(0., .3, 0.); float u = 1. - a;
    p = u * u * aLift + 2. * u * a * m + a * a * c0;
  } else if (lp < .86){
    float a = (lp - .34) / .52;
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
const TUBE2_VS = `attribute float aOff; varying vec2 vUv; varying float vOff; void main(){ vUv = uv; vOff = aOff; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const TUBE_FS = `
uniform float uReveal, uTime, uOn, uBoost, uHalo;
varying vec2 vUv; varying float vOff;
void main(){
  float x = vUv.x;
  if (x > uReveal) discard;
  float head = smoothstep(uReveal - .06, uReveal, x) * step(uReveal, .999);
  float f = fract(x * 6. - uTime * .55 + vOff);
  float pulse = smoothstep(0., .015, f) * (1. - smoothstep(.015, .07, f)) * smoothstep(.04, .2, x);
  float b = (.2 + pulse * .95 * uOn + head * 1.6) * (1. - uHalo * .85);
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
      time: { value: 0 }, boost: { value: this.T.bloom ? 1.9 : 1.05 }
    };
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
    S.background = new THREE.Color(C.ink);
    S.fog = new THREE.FogExp2(C.ink, .034);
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
    const pool = new THREE.SpotLight(0xffe3d3, 9, 14, .55, .7, 1.4);
    pool.position.set(-5.2, 5.5, 3.2); pool.target.position.set(-4.3, 0, .1); S.add(pool, pool.target);
    this.coreLight = new THREE.PointLight(0xe7a6c6, 0, 11, 1.8); this.coreLight.position.set(3.2, 1.9, 0); S.add(this.coreLight);

    this.buildFloor();
    this.buildPaper();
    this.buildCore();
    this.flushContacts();
    this.buildConduits();
    this.buildParticles();
    this.buildDust();
    if (this.mirror){
      const m = this.mirror;
      m.skip = () => { if (m.frame === this.frameNo) return true; m.frame = this.frameNo; return false; };
      m.onMirrorStart = () => { if (this.glassCheap) this.glass.material = this.glassCheap; this.dust.visible = false; };
      m.onMirrorEnd = () => { if (this.glassCheap) this.glass.material = this.glassMat; this.dust.visible = true; };
    }

    if (T.bloom){
      this.composer = new EffectComposer(r);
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
    const slab = new THREE.Mesh(new RoundedBoxGeometry(16.4, .5, 10.6, 4, .14),
      new THREE.MeshStandardMaterial({ color: C.floor, roughness: .5, metalness: .35 }));
    slab.position.y = -.285; S.add(slab);
    if (T.mirror){
      const w = innerWidth * Math.min(devicePixelRatio, T.dpr) * .5;
      const m = this.mirror = new Reflector(new THREE.PlaneGeometry(16, 10.2), { textureWidth: w, textureHeight: w * .62, color: 0x8a7480 });
      m.rotation.x = -Math.PI / 2; m.position.y = -.02; S.add(m);
    }
    const top = new THREE.Mesh(new THREE.PlaneGeometry(16, 10.2), new THREE.MeshStandardMaterial({
      map: floorTexture(), roughness: T.mirror ? .42 : .6, metalness: T.mirror ? .3 : .2, transparent: T.mirror, opacity: T.mirror ? .86 : 1
    }));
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
        gl_FragColor = vec4(vec3(.86, .58, .74) * (.55 + head * 2.) * uBoost, 1.); }`, fog: false });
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
    const stacks = [[-5.7, -1.5, 58, .3], [-4.65, -.35, 46, -.2], [-5.95, .8, 34, .5], [-3.75, -1.95, 50, .1], [-3.45, .95, 28, -.4], [-4.85, 1.95, 40, .25], [-2.75, -.45, 22, .6]];
    this.stacks = stacks;
    const sheets = [];
    this.clipStacks = [];
    stacks.forEach((s, k) => {
      const n = Math.max(6, Math.round(s[2] * T.scale)), h = PT * (s[2] / n);
      const leanX = jit(.0011), leanZ = jit(.0011);
      for (let i = 0; i < n; i++){
        const y = PT / 2 + i * h, out = rnd() < .08 ? .04 + rnd() * .05 : 0, oa = rnd() * 6.283, top = i === n - 1;
        sheets.push({ x: s[0] + jit(.018) + i * leanX + Math.cos(oa) * out, y, z: s[1] + jit(.018) + i * leanZ + Math.sin(oa) * out,
          ry: s[3] + jit(.05), curve: k, delay: .1 + k * .035 + (1 - i / n) * .26 + rnd() * .03, w: PW, d: PD,
          curl: top ? .012 + rnd() * .014 : .0015 + rnd() * .004, ao: .82 + .18 * (i / (n - 1)), tint: rnd() < .2 ? .3 + rnd() * .5 : rnd() * .12 });
      }
      if (k === 0 || k === 3 || k === 5) this.clipStacks.push({ x: s[0] + (n - 1) * leanX, z: s[1] + (n - 1) * leanZ, ry: s[3], h: n * h, delay: .1 + k * .035 });
      this.contact(s[0], s[1], PW * 2.4, PD * 2.2);
    });
    const loose = Math.round(26 * T.scale);
    for (let i = 0; i < loose; i++){
      const st = stacks[i % stacks.length], a = rnd() * 6.283, rad = .3 + rnd() * .45;
      const x = st[0] + Math.cos(a) * rad, z = st[1] + Math.sin(a) * rad;
      let k = 0, best = 1e9; stacks.forEach((s, j) => { const dd = (s[0] - x) ** 2 + (s[1] - z) ** 2; if (dd < best){ best = dd; k = j; } });
      sheets.push({ x, y: .0035 + i * .00045, z, ry: rnd() * 6.283, curve: k, delay: .02 + rnd() * .1, w: PW, d: PD, curl: .012 + rnd() * .026, ao: 1, tint: rnd() * .35 });
    }
    // receipt box: walls merged into one mesh, lid beside it
    const bx = -2.35, bz = 2.25, bw = .62, bd = .44, bh = .22;
    const boxMat = new THREE.MeshStandardMaterial({ color: C.plumDeep, roughness: .62, metalness: .15 });
    const wall = (w, h, d, x, y, z) => new RoundedBoxGeometry(w, h, d, 2, .008).translate(x, y, z);
    const box = new THREE.Mesh(mergeGeometries([wall(bw, .012, bd, bx, .006, bz), wall(bw, bh, .014, bx, bh / 2, bz - bd / 2), wall(bw, bh, .014, bx, bh / 2, bz + bd / 2),
      wall(.014, bh, bd, bx - bw / 2, bh / 2, bz), wall(.014, bh, bd, bx + bw / 2, bh / 2, bz)]), boxMat);
    box.castShadow = box.receiveShadow = !!T.shadow; S.add(box);
    const lid = new THREE.Mesh(new RoundedBoxGeometry(bw + .03, .05, bd + .03, 2, .01), boxMat);
    lid.position.set(bx + .1, .05, bz + .52); lid.rotation.y = .35; lid.castShadow = !!T.shadow; S.add(lid);
    this.contact(bx, bz + .2, 1.5, 1.3);
    const nr = Math.round(60 * T.scale);
    for (let i = 0; i < nr; i++){
      sheets.push({ x: bx + jit(.16), y: .02 + i * (.17 / nr), z: bz + jit(.08), ry: jit(.12), curve: 7, rx: -.35 + jit(.1),
        delay: .2 + rnd() * .3, w: .1, d: .2, curl: .003 + rnd() * .004, ao: .86 + rnd() * .14, tint: .25 + rnd() * .5 });
    }

    // ledgers: leather-grained covers in four plum shades, ruled page edges, rose-gold corners and a ribbon
    const lx = -6.55, lz = -.4, nb = 4;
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
    const groups = [sheets.filter(s => s.w > .2), sheets.filter(s => s.w < .2)];
    this.sheets = sheets;
    groups.forEach((list, gi) => {
      const w = gi ? .1 : PW, d = gi ? .2 : PD, sg = gi ? 2 : T.seg;
      const geo = new THREE.BoxGeometry(w, PT, d, sg, 1, sg);
      const pos = geo.attributes.position, aN = new Float32Array(pos.count * 2);
      for (let v = 0; v < pos.count; v++){ aN[v * 2] = pos.getX(v) / (w / 2); aN[v * 2 + 1] = pos.getZ(v) / (d / 2); }
      geo.setAttribute('aN', new THREE.BufferAttribute(aN, 2));
      const n = list.length, at = (k) => new Float32Array(n);
      const aD = at(), aS = at(), aV = at(), aC = at(), aT = at(), aA = at();
      const mesh = new THREE.InstancedMesh(geo, mat, n);
      list.forEach((s, i) => {
        e.set(s.rx || 0, s.ry, 0); q.setFromEuler(e);
        m4.compose(new THREE.Vector3(s.x, s.y, s.z), q, one);
        mesh.setMatrixAt(i, m4);
        s.seed = rnd(); aD[i] = s.delay; aS[i] = s.seed; aV[i] = Math.floor(rnd() * 8); aC[i] = s.curl; aT[i] = s.tint; aA[i] = s.ao;
      });
      [['aDelay', aD], ['aSeed', aS], ['aVar', aV], ['aCurl', aC], ['aTint', aT], ['aAO', aA]].forEach(([k, a]) => geo.setAttribute(k, new THREE.InstancedBufferAttribute(a, 1)));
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
    const cx = 3.2, base = .34, H = 3.2, R = .9;
    this.coreC = new THREE.Vector3(cx, base + H / 2, 0);
    this.coreBase = base; this.coreH = H; this.coreR = R;
    this.clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), base);
    const clips = [this.clip];
    const rose = new THREE.MeshStandardMaterial({ color: 0xd9a08a, metalness: 1, roughness: .2, envMapIntensity: 1.5 });
    const roseClip = rose.clone(); roseClip.clippingPlanes = clips;
    const hex = (r, h, y) => new THREE.CylinderGeometry(r, r * 1.03, h, 6).rotateY(Math.PI / 6).translate(cx, y, 0);

    // plinth in two steps, dark plum metal; rose-gold edges; a hexagon inlay that lights as the core charges
    const plinth = new THREE.Mesh(mergeGeometries([hex(1.44, .16, .08), hex(1.13, .18, .25)]), new THREE.MeshStandardMaterial({ color: 0x21121a, metalness: .85, roughness: .26 }));
    plinth.castShadow = plinth.receiveShadow = !!T.shadow; S.add(plinth);
    const bandG = (r, y) => new THREE.CylinderGeometry(r, r, .022, 6, 1, true).rotateY(Math.PI / 6).translate(cx, y, 0);
    S.add(new THREE.Mesh(mergeGeometries([bandG(1.452, .15), bandG(1.142, .33)]), rose));
    this.inlay = new THREE.Mesh(new THREE.TorusGeometry(1.0, .007, 4, 6).rotateX(Math.PI / 2).translate(cx, base + .002, 0), new THREE.MeshBasicMaterial({ color: 0xf2bcd6 }));
    S.add(this.inlay);
    this.contact(cx, 0, 3.8, 3.8);
    // a pool of pink light on the floor around the plinth
    this.floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 5.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
      map: blobTexture([[0, 'rgba(240,170,205,.9)'], [.3, 'rgba(214,140,180,.45)'], [1, 'rgba(126,58,94,0)']]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    this.floorGlow.position.set(cx, .006, 0); S.add(this.floorGlow);

    // the glass: a bevelled hexagonal prism. Tier A refracts (transmission) with a little dispersion at the edges.
    const shp = new THREE.Shape(), rb = .035;
    for (let k = 0; k < 6; k++){ const a = k / 6 * Math.PI * 2, x = Math.cos(a) * (R - rb), y = Math.sin(a) * (R - rb); k ? shp.lineTo(x, y) : shp.moveTo(x, y); }
    const glassGeo = new THREE.ExtrudeGeometry(shp, { depth: H - rb * 2, bevelEnabled: true, bevelThickness: rb, bevelSize: rb, bevelSegments: 3, curveSegments: 1 })
      .rotateX(-Math.PI / 2).translate(0, rb, 0);
    const glassMat = T.glass
      ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: .045, transmission: 1, thickness: .85, ior: 1.5, dispersion: .9,
          attenuationColor: new THREE.Color(0xd9a2be), attenuationDistance: 2.4, specularIntensity: .6, clearcoat: .6, clearcoatRoughness: .08, iridescence: .12, iridescenceIOR: 1.3, envMapIntensity: .8 })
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

    this.ghost = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(R, R, H, 6, 1).rotateY(Math.PI / 2)), new THREE.LineBasicMaterial({ color: C.pink, transparent: true, opacity: .22, depthWrite: false }));
    this.ghost.position.set(cx, base + H / 2, 0); S.add(this.ghost);

    // rose-gold frame: six edges, a base ring and a heavier crown ring, all in two draw calls
    const edges = new THREE.InstancedMesh(new THREE.CylinderGeometry(.014, .014, H, 6), roseClip, 6), em = new THREE.Matrix4();
    for (let k = 0; k < 6; k++){ const a = k / 6 * Math.PI * 2; em.makeTranslation(cx + Math.cos(a) * R * .99, base + H / 2, -Math.sin(a) * R * .99); edges.setMatrixAt(k, em); }
    S.add(edges);
    const ring = (r, t, y) => new THREE.TorusGeometry(r, t, 8, 6).rotateX(Math.PI / 2).translate(cx, y, 0);
    S.add(new THREE.Mesh(mergeGeometries([ring(R * 1.005, .02, base + .01), ring(R * 1.01, .034, base + H)]), roseClip));

    // the moving build edge: a hexagon of light that climbs with the clip plane
    this.buildEdge = new THREE.Mesh(new THREE.TorusGeometry(R * 1.02, .012, 6, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd6e6, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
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
    for (let k = 0; k < 5; k++){
      const y = base + .42 + k * (H - .84) / 4; this.ringYs.push(y);
      const t = new THREE.TorusGeometry(.48 + (k % 2) * .13, .011, 6, 128).rotateX(Math.PI / 2).translate(cx, y, 0);
      t.setAttribute('aRing', new THREE.BufferAttribute(new Float32Array(t.attributes.position.count).fill(k), 1)); rg.push(t);
    }
    this.ringU = { uOn: { value: 0 }, uBoost: U.boost, uSpin: { value: 0 }, uClipY: { value: base } };
    const rings = new THREE.Mesh(mergeGeometries(rg), new THREE.ShaderMaterial({ uniforms: this.ringU,
      vertexShader: `attribute float aRing; varying vec2 vUv; varying float vR; varying float vY;
        void main(){ vUv = uv; vR = aRing; vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform float uOn, uBoost, uSpin, uClipY; varying vec2 vUv; varying float vR; varying float vY;
        void main(){
          if (vY > uClipY - .02) discard;
          float dash = vR < .5 ? 24. : vR < 1.5 ? 40. : vR < 2.5 ? 16. : vR < 3.5 ? 32. : 20.;
          float sp = (mod(vR, 2.) < .5 ? 1. : -1.) * (.25 + vR * .07);
          if (fract(vUv.x * dash + uSpin * sp) < .35) discard;
          gl_FragColor = vec4(vec3(.95, .7, .84) * uOn * uBoost * .95, 1.); }` }));
    S.add(rings);
    const sp = [];
    this.ringYs.forEach((y, k) => { const r = .48 + (k % 2) * .13;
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
    const S = this.scene, U = this.U, c = this.coreC;
    seed = 23;
    const ends = [];
    const starts = this.stacks.map(s => new THREE.Vector3(s[0], .85 + rnd() * .3, s[1]));
    starts.push(new THREE.Vector3(-2.35, .7, 2.25));      // receipts
    const ledger = new THREE.Vector3(this.ledger.x, .95, this.ledger.z);
    this.curves = [];
    const all = [...starts.slice(0, 7), starts[7]];
    const order = all.map((p, k) => k).sort((a, b) => all[a].z - all[b].z);   // back to front
    const rank = []; order.forEach((k, i) => rank[k] = i);
    this.ports = [];
    all.forEach((p0, k) => {
      const i = rank[k], u = i / 7;
      const ang = Math.PI - (u - .5) * .9;                          // a 50 degree arc on the face toward the paper
      const y3 = this.coreBase + this.coreH - .5 - u * (this.coreH - 1);   // evenly spaced lanes, back ones highest
      // land exactly on the glass: distance to the hexagon's face in this direction, and that face's normal
      let dl = ((ang - Math.PI / 6) % (Math.PI / 3) + Math.PI / 3) % (Math.PI / 3); if (dl > Math.PI / 6) dl -= Math.PI / 3;
      const rh = this.coreR * Math.cos(Math.PI / 6) / Math.cos(dl) + .012, nrm = ang - dl;
      const p3 = new THREE.Vector3(c.x + Math.cos(ang) * rh, y3, Math.sin(ang) * rh);
      const p1 = new THREE.Vector3(p0.x + .25, Math.max(p0.y + 1.1, y3 + .5), p0.z);
      const p2 = new THREE.Vector3(c.x - this.coreR - 1.9, y3, p3.z * 1.35);
      this.curves.push(new THREE.CubicBezierCurve3(p0, p1, p2, p3));
      this.ports.push([p3, nrm]);
    });
    // the ledgers join the nearest conduit through their own short lead
    this.ledgerLead = new THREE.CubicBezierCurve3(ledger, ledger.clone().add(new THREE.Vector3(.2, .8, 0)), this.curves[2].v0.clone().add(new THREE.Vector3(-.4, .5, 0)), this.curves[2].v0.clone());
    const flat = [];
    this.curves.forEach(cv => flat.push(cv.v0, cv.v1, cv.v2, cv.v3));
    this.uC = { value: flat };
    this.tubes = [];
    // all conduits in one mesh (and their halos in a second, on tiers without bloom)
    [0, 1].forEach(halo => {
      if (halo && this.T.bloom) return;
      const geos = this.curves.map((cv, k) => { const g = new THREE.TubeGeometry(cv, 140, halo ? .05 : .011, halo ? 8 : 5, false);
        g.setAttribute('aOff', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(k * .17), 1)); return g; });
      const u = { uReveal: { value: 0 }, uTime: U.time, uOn: { value: 0 }, uBoost: U.boost, uHalo: { value: halo } };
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
    const per = T.parts, list = [];
    const v = new THREE.Vector3();
    this.sheets.forEach(s => {
      const n = s.w < .2 ? Math.max(3, Math.round(per * .35)) : per;
      for (let i = 0; i < n; i++){
        v.set(jit(s.w / 2), 0, jit(s.d / 2)).applyAxisAngle(new THREE.Vector3(0, 1, 0), s.ry);
        const liftY = .16 + s.seed * .22;
        const st = new THREE.Vector3(s.x + v.x, s.y + liftY * .7, s.z + v.z);
        const lf = st.clone().add(new THREE.Vector3(jit(.25), .45 + rnd() * .6, jit(.25)));
        list.push([st, lf, s.curve, s.delay + .03 + rnd() * .1, rnd(), jit(1), jit(1)]);
      }
    });
    // the ledgers: data drawn out of closed books, through their lead into conduit 2
    const nl = Math.round(420 * T.scale);
    for (let i = 0; i < nl; i++){
      const st = new THREE.Vector3(this.ledger.x + jit(.22), .36, this.ledger.z + jit(.3));
      list.push([st, st.clone().add(new THREE.Vector3(jit(.1), .5 + rnd() * .4, jit(.1))), 2, .12 + rnd() * .55, rnd(), jit(1), jit(1)]);
    }
    const n = list.length, g = new THREE.BufferGeometry();
    const aStart = new Float32Array(n * 3), aLift = new Float32Array(n * 3), aCurve = new Float32Array(n), aDelay = new Float32Array(n), aSeed = new Float32Array(n), aOff = new Float32Array(n * 2);
    list.forEach((p, i) => { p[0].toArray(aStart, i * 3); p[1].toArray(aLift, i * 3); aCurve[i] = p[2]; aDelay[i] = p[3]; aSeed[i] = p[4]; aOff[i * 2] = p[5]; aOff[i * 2 + 1] = p[6]; });
    g.setAttribute('position', new THREE.BufferAttribute(aStart, 3));
    g.setAttribute('aStart', new THREE.BufferAttribute(aStart, 3)); g.setAttribute('aLift', new THREE.BufferAttribute(aLift, 3));
    g.setAttribute('aCurve', new THREE.BufferAttribute(aCurve, 1)); g.setAttribute('aDelay', new THREE.BufferAttribute(aDelay, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1)); g.setAttribute('aOff', new THREE.BufferAttribute(aOff, 2));
    this.pr = { value: this.renderer.getPixelRatio() };
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uDis: U.dis, uSize: { value: 26 }, uPR: this.pr, uTime: U.time, uCore: { value: this.coreC }, uC: this.uC, uBoost: U.boost },
      vertexShader: PARTICLE_VS, fragmentShader: PARTICLE_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    pts.frustumCulled = false; S.add(pts);
    this.particleCount = n;

    const na = T.ambient, ga = new THREE.BufferGeometry();
    const bC = new Float32Array(na), bP = new Float32Array(na), bS = new Float32Array(na), bO = new Float32Array(na * 2);
    for (let i = 0; i < na; i++){ bC[i] = i % 8; bP[i] = rnd(); bS[i] = rnd(); bO[i * 2] = jit(1); bO[i * 2 + 1] = jit(1); }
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

  buildDust(){
    const n = this.T.dust, p = new Float32Array(n * 3);
    seed = 41;
    for (let i = 0; i < n; i++){ p[i * 3] = jit(9); p[i * 3 + 1] = .2 + rnd() * 5; p[i * 3 + 2] = jit(6); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.dust = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xd6a9c0, size: .018, transparent: true, opacity: .35, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.scene.add(this.dust);
  }

  // camera: one continuous path. Low and close to the paper, rising to show the conduits, then around the core.
  path(){
    const P = (x, y, z) => new THREE.Vector3(x, y, z);
    this.camKeys = [0, .1, .34, .56, .8, 1];
    this.camPos = new THREE.CatmullRomCurve3([P(-1.5, 6.5, 11), P(-7.3, 1.05, 3.7), P(-5.7, 1.35, 4.7), P(-1.2, 4.4, 12.6), P(3.4, 3.0, 10.2), P(8.2, 3.4, 7.6)], false, 'centripetal');
    this.camLook = new THREE.CatmullRomCurve3([P(-2.5, 0, 0), P(-4.7, .28, .1), P(-4.1, .35, 0), P(-.5, 1.0, 0), P(1.6, 1.5, 0), P(2.5, 1.75, 0)], false, 'centripetal');
  }
  camAt(s){
    const k = this.camKeys;
    let i = 0; while (i < k.length - 2 && s > k[i + 1]) i++;
    const f = ss(0, 1, (s - k[i]) / (k[i + 1] - k[i]));
    const u = (i + f) / (k.length - 1);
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
    this.canvas.addEventListener('pointerdown', (e) => { move(e); this.tapT = performance.now(); });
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
      const k = dis.toFixed(4) + settle.toFixed(4) + U.hov.value.toFixed(3) + U.ptr.value.x.toFixed(2) + U.ptr.value.z.toFixed(2);
      if (k !== this.shadowKey){ this.shadowKey = k; this.renderer.shadowMap.needsUpdate = true; }
    }
    this.clips.forEach(c => { const k = 1 - ss(c.delay - .01, c.delay + .06, dis); c.g.scale.setScalar(Math.max(k, 1e-4)); c.g.visible = k > .001; }); this.helix.rotation.y += dt * (.3 + this.hovS * 1.2);
    this.coreLight.intensity = charge * 7 + this.hovS * 2.5;
    this.amb.value = amb;
    this.dust.rotation.y += dt * .01;

    // pointer: in stage 01 nearby sheets lift; in stage 02 the core answers
    this.mouseS.lerp(this.mouse, 1 - Math.exp(-dt * 4));
    const stage1 = s > .06 && s < .36, stage2 = s > .86;
    let hovCore = false;
    if (this.ndc.x < 5){
      this.ray.setFromCamera(this.ndc, this.camera);
      if (stage1){ const hit = new THREE.Vector3(); if (this.ray.ray.intersectPlane(this.floorPlane, hit)) U.ptr.value.lerp(hit, 1 - Math.exp(-dt * 10)); }
      if (stage2){ hovCore = this.ray.intersectObject(this.glass, false).length > 0; }
    }
    U.hov.value += ((stage1 && this.ndc.x < 5 ? 1 : 0) - U.hov.value) * (1 - Math.exp(-dt * 5));
    this.hovS += ((hovCore ? 1 : 0) - this.hovS) * (1 - Math.exp(-dt * 6));
    this.showTip(stage2 && this.hovS > .5);

    // camera on its path, with a small turn toward the pointer (at most about 1.5 degrees)
    const [pos, look] = this.camAt(s);
    const cam = this.camera;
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

    this.text(s);
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, cam);
  }

  // before the section is on screen: compile every shader and upload every texture by drawing the key moments once,
  // so the first real frames do not stall
  warm(){
    const keep = this.cur;
    [.2, .5, .7, .95].forEach(s => { this.frameNo++; this.renderer.shadowMap.needsUpdate = true; this.draw(s, 0); });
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
      // beside the core, on the side the light comes from, and always inside the frame
      const w = this.pin.clientWidth, h = this.pin.clientHeight, tw = this.tip.offsetWidth || 260, th = this.tip.offsetHeight || 90;
      const p = this.coreC.clone().add(new THREE.Vector3(-this.coreR * 1.25, .2, 0)).project(this.camera);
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
