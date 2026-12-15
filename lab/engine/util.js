// Shared engine: switches, design tokens, device tiers and small helpers used by every stage.
import * as THREE from '../../js/three.module.min.js';
export { THREE };
// switches come from the query (?tier=A&debug) or, where only a plain hash can pass, from #tier-a-debug
export const Q = new URLSearchParams(location.search);
{ const h = location.hash.slice(1).toLowerCase(), m = h.match(/tier-([abcd])/);
  if (m && !Q.has('tier')) Q.set('tier', m[1]);
  if (h.includes('debug')) Q.set('debug', '');
  if (h.includes('nowarm')) Q.set('nowarm', '');
  if (h.includes('reentry')) Q.set('reentry', '');
  if (h.includes('heaplog')) Q.set('heaplog', '');
  const at = h.match(/at-(\d+)/); if (at && !Q.has('at')) Q.set('at', String(+at[1] / 100)); }
export const DEBUG = Q.has('debug');

// ---------- design tokens (the same values as the CSS) -------------------------------------------
export const C = {
  ink: 0x0e0b0d, floor: 0x1b1016, plum: 0x7e3a5e, plumDeep: 0x3a1d2d, pink: 0xd6a9c0,
  rose: 0xd9a58f, paper: 0xf1e6ea, key: 0xffd9c4, hemiSky: 0x5a3346, fog: 0x150b11, ridge: 0x0d060a
};

// ---------- device tiers --------------------------------------------------------------------------
let gpuCache;
export function gpuName(){
  if (gpuCache !== undefined) return gpuCache;
  return (gpuCache = gpuName0());
}
function gpuName0(){
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return null;
    const e = gl.getExtension('WEBGL_debug_renderer_info');
    return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown';
  } catch (e) { return null; }
}
export function pickTier(){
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
export const TIERS = {
  A: { seg: 6, dpr: 1.75, scale: 1, parts: 22, shadow: 2048, mirror: true, glass: true, bloom: true, ambient: 1400, dust: 420 },
  B: { seg: 5, dpr: 1.25, scale: .75, parts: 15, shadow: 1024, mirror: false, glass: false, bloom: false, ambient: 900, dust: 240 },
  C: { seg: 2, dpr: 1.5, scale: .4, parts: 11, shadow: 0, mirror: false, glass: false, bloom: false, ambient: 500, dust: 120 }
};

// ---------- small helpers -------------------------------------------------------------------------
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
let seed = 7;
export const setSeed = (v) => { seed = v; };
export const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
export const jit = (s) => (rnd() - .5) * 2 * s;
