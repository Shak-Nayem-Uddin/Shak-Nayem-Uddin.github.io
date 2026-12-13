// Operations story, stages 01 (Information) and 02 (Intelligence): a real-time Three.js stage.
// Paper sheets, a receipt box and ledgers stand on a dark plum floor. As the reader scrolls, every
// sheet burns away into points of light; the points rise, travel along glowing conduits and build
// a glass data core. Everything is geometry and shaders: no models, no video, no image sequence.
//
// Drop-in shape: the same mount pattern as js/system3d.js — window.STORY3D.mount(sectionElement).
// Lab switches: ?tier=A|B|C|D forces a device tier, ?debug shows frame time and draw calls.
import * as THREE from '../js/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { Reflector } from './vendor/Reflector.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { EffectComposer } from './vendor/EffectComposer.js';
import { RenderPass } from './vendor/RenderPass.js';
import { UnrealBloomPass } from './vendor/UnrealBloomPass.js';
import { OutputPass } from './vendor/OutputPass.js';

// switches come from the query (?tier=A&debug) or, where only a plain hash can pass, from #tier-a-debug
const Q = new URLSearchParams(location.search);
{ const h = location.hash.slice(1).toLowerCase(), m = h.match(/tier-([abcd])/);
  if (m && !Q.has('tier')) Q.set('tier', m[1]);
  if (h.includes('debug')) Q.set('debug', ''); }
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
  A: { dpr: 1.75, scale: 1, parts: 22, shadow: 2048, mirror: true, glass: true, bloom: true, ambient: 1400, dust: 420 },
  B: { dpr: 1.25, scale: .75, parts: 15, shadow: 1024, mirror: false, glass: false, bloom: false, ambient: 900, dust: 240 },
  C: { dpr: 1.5, scale: .4, parts: 11, shadow: 0, mirror: false, glass: false, bloom: false, ambient: 500, dust: 120 }
};

// ---------- small helpers -------------------------------------------------------------------------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const jit = (s) => (rnd() - .5) * 2 * s;

// A4 pages with faint ruled lines, a header bar and, on two of the four, a table grid (no readable text).
function paperAtlas(){
  const W = 512, H = 724, cv = document.createElement('canvas');
  cv.width = W * 2; cv.height = H * 2;
  const g = cv.getContext('2d');
  for (let v = 0; v < 4; v++){
    const ox = (v % 2) * W, oy = Math.floor(v / 2) * H;
    const grad = g.createLinearGradient(ox, oy, ox + W, oy + H);
    grad.addColorStop(0, '#F6EEF1'); grad.addColorStop(1, '#E9DDE2');
    g.fillStyle = grad; g.fillRect(ox, oy, W, H);
    g.fillStyle = 'rgba(126,58,94,.55)'; g.fillRect(ox + 40, oy + 46, W * (.3 + v * .07), 14);
    g.fillStyle = 'rgba(80,60,70,.18)';
    for (let y = oy + 110; y < oy + H - 50; y += 22) g.fillRect(ox + 40, y, (W - 80) * (.55 + .45 * Math.abs(Math.sin(y * 1.7 + v))), 3);
    if (v % 2 === 1){
      g.strokeStyle = 'rgba(80,60,70,.22)'; g.lineWidth = 2;
      for (let i = 0; i <= 5; i++){ const x = ox + 40 + i * (W - 80) / 5; g.beginPath(); g.moveTo(x, oy + 300); g.lineTo(x, oy + 620); g.stroke(); }
      for (let y = oy + 300; y <= oy + 620; y += 32){ g.beginPath(); g.moveTo(ox + 40, y); g.lineTo(ox + W - 40, y); g.stroke(); }
    }
    if (v === 2){ g.fillStyle = 'rgba(126,58,94,.35)'; g.beginPath(); g.arc(ox + W - 90, oy + H - 100, 34, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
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
        attribute float aDelay; attribute float aSeed; attribute float aVar;
        uniform float uDis, uSettle, uHov, uTime; uniform vec3 uPtr;
        varying float vD; varying float vSeed; varying vec2 vLUv; varying vec2 vPUv;`)
      .replace('#include <project_vertex>', `
        vLUv = uv; vSeed = aSeed;
        vPUv = vec2((uv.x + mod(aVar, 2.)) * .5, (uv.y + floor(aVar / 2.)) * .5);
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
        varying float vD; varying float vSeed; varying vec2 vLUv; varying vec2 vPUv;` + NOISE);
    if (depth){
      sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', cut + '\n#include <clipping_planes_fragment>');
    } else {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <map_fragment>', cut + `
          diffuseColor *= texture2D(map, vPUv);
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
const TUBE_FS = `
uniform float uReveal, uTime, uOn, uBoost, uHalo, uOff;
varying vec2 vUv;
void main(){
  float x = vUv.x;
  if (x > uReveal) discard;
  float head = smoothstep(uReveal - .06, uReveal, x) * step(uReveal, .999);
  float f = fract(x * 2.2 - uTime * .32 + uOff);
  float pulse = smoothstep(0., .04, f) * (1. - smoothstep(.04, .22, f));
  float b = (.35 + pulse * 1.6 * uOn + head * 2.5) * (1. - uHalo * .85);
  gl_FragColor = vec4(vec3(.86, .56, .72) * b * uBoost, (uHalo > .5 ? .16 : 1.) * smoothstep(0., .02, x));
}`;

// Rings inside the core: dashed like a data track.
const RING_FS = `
uniform float uOn, uBoost, uDash; varying vec2 vUv;
void main(){
  float dash = step(.35, fract(vUv.x * uDash));
  gl_FragColor = vec4(vec3(.92, .66, .8) * uBoost * (.5 + dash), uOn * (.35 + .65 * dash));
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
    (this.renderer.compileAsync ? this.renderer.compileAsync(this.scene, this.camera).catch(() => {}) : Promise.resolve()).then(start);
  }

  build(){
    const T = this.T, U = this.U;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !T.bloom, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, T.dpr));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .95;
    r.localClippingEnabled = true; r.info.autoReset = false;
    if (T.shadow){ r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; }

    const S = this.scene = new THREE.Scene();
    S.background = new THREE.Color(C.ink);
    S.fog = new THREE.FogExp2(C.ink, .034);
    const pm = new THREE.PMREMGenerator(r);
    S.environment = pm.fromScene(new RoomEnvironment(), .03).texture;
    S.environmentIntensity = .32;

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
    this.buildConduits();
    this.buildParticles();
    this.buildDust();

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
  contact(x, z, w, d, o){
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: this.blob, transparent: true, depthWrite: false, opacity: o }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, .004, z); this.scene.add(m); return m;
  }

  buildPaper(){
    const S = this.scene, T = this.T, U = this.U;
    seed = 11;
    const PW = .34, PD = .48, PT = .0042;
    const stacks = [[-5.7, -1.5, 58, .3], [-4.65, -.35, 46, -.2], [-5.95, .8, 34, .5], [-3.75, -1.95, 50, .1], [-3.45, .95, 28, -.4], [-4.85, 1.95, 40, .25], [-2.75, -.45, 22, .6]];
    this.stacks = stacks;
    const sheets = [];   // {x,y,z,ry,delay,curve,size}
    stacks.forEach((s, k) => {
      const n = Math.max(6, Math.round(s[2] * T.scale)), h = PT * (s[2] / n);
      for (let i = 0; i < n; i++){
        const y = PT / 2 + i * h;
        sheets.push({ x: s[0] + jit(.025), y, z: s[1] + jit(.025), ry: s[3] + jit(.06), curve: k,
          delay: .1 + k * .035 + (1 - i / n) * .26 + rnd() * .03, w: PW, d: PD, top: y + h * (n - i) });
      }
      this.contact(s[0], s[1], PW * 2.4, PD * 2.2, .55);
    });
    const loose = Math.round(26 * T.scale);
    for (let i = 0; i < loose; i++){
      const st = stacks[i % stacks.length], a = rnd() * 6.283, rad = .3 + rnd() * .45;
      const x = st[0] + Math.cos(a) * rad, z = st[1] + Math.sin(a) * rad;
      let k = 0, best = 1e9; stacks.forEach((s, j) => { const dd = (s[0] - x) ** 2 + (s[1] - z) ** 2; if (dd < best){ best = dd; k = j; } });
      sheets.push({ x, y: .0035 + i * .00045, z, ry: rnd() * 6.283, curve: k, delay: .02 + rnd() * .1, w: PW, d: PD });
    }
    // receipt box: an open archive box of receipts at the front
    const bx = -2.35, bz = 2.25, bw = .62, bd = .44, bh = .22;
    const boxMat = new THREE.MeshStandardMaterial({ color: C.plumDeep, roughness: .62, metalness: .15 });
    const wall = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, .008), boxMat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = !!T.shadow; S.add(m); };
    wall(bw, .012, bd, bx, .006, bz); wall(bw, bh, .014, bx, bh / 2, bz - bd / 2); wall(bw, bh, .014, bx, bh / 2, bz + bd / 2);
    wall(.014, bh, bd, bx - bw / 2, bh / 2, bz); wall(.014, bh, bd, bx + bw / 2, bh / 2, bz);
    const lid = new THREE.Mesh(new RoundedBoxGeometry(bw + .03, .05, bd + .03, 2, .01), boxMat);
    lid.position.set(bx + .1, .05, bz + .52); lid.rotation.y = .35; lid.castShadow = !!T.shadow; S.add(lid);
    this.contact(bx, bz + .2, 1.5, 1.3, .5);
    const nr = Math.round(60 * T.scale);
    for (let i = 0; i < nr; i++){
      sheets.push({ x: bx + jit(.16), y: .02 + i * (.17 / nr), z: bz + jit(.08), ry: jit(.12), curve: 7, rx: -.35 + jit(.1),
        delay: .2 + rnd() * .3, w: .1, d: .2 });
    }
    // ledgers: bound books that stay, and give up their data as a stream of light
    const ledgerMat = new THREE.MeshStandardMaterial({ color: 0x5a2a44, roughness: .55, metalness: .1 });
    const pageMat = new THREE.MeshStandardMaterial({ color: 0xe8dade, roughness: .9 });
    const lx = -6.55, lz = -.4;
    this.ledgerTop = [];
    for (let i = 0; i < 4; i++){
      const g = new THREE.Group(); const ry = jit(.15);
      const cover = new THREE.Mesh(new RoundedBoxGeometry(.5, .085, .68, 2, .012), ledgerMat); cover.castShadow = cover.receiveShadow = !!T.shadow;
      const pages = new THREE.Mesh(new THREE.BoxGeometry(.47, .068, .655), pageMat); pages.position.x = .02;
      g.add(cover, pages); g.position.set(lx + jit(.03), .0425 + i * .088, lz + jit(.03)); g.rotation.y = ry; S.add(g);
    }
    this.ledger = new THREE.Vector3(lx, .36, lz);
    this.contact(lx, lz, 1.1, 1.4, .55);

    // two instanced meshes share one material: A4 sheets and receipts
    const atlas = paperAtlas();
    const mat = new THREE.MeshStandardMaterial({ map: atlas, color: 0xd9ccd2, roughness: .88, metalness: 0, emissive: 0x000000 });
    patchPaper(mat, U, false);
    const dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); patchPaper(dmat, U, true);
    const groups = [sheets.filter(s => s.w > .2), sheets.filter(s => s.w < .2)];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    this.sheets = sheets;
    groups.forEach((list, gi) => {
      const geo = new THREE.BoxGeometry(gi ? .1 : PW, PT, gi ? .2 : PD);
      const n = list.length, aD = new Float32Array(n), aS = new Float32Array(n), aV = new Float32Array(n);
      const mesh = new THREE.InstancedMesh(geo, mat, n);
      list.forEach((s, i) => {
        e.set(s.rx || 0, s.ry, 0); q.setFromEuler(e);
        m4.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(1, 1, 1));
        mesh.setMatrixAt(i, m4);
        s.seed = rnd(); aD[i] = s.delay; aS[i] = s.seed; aV[i] = Math.floor(rnd() * 4);
      });
      geo.setAttribute('aDelay', new THREE.InstancedBufferAttribute(aD, 1));
      geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aS, 1));
      geo.setAttribute('aVar', new THREE.InstancedBufferAttribute(aV, 1));
      mesh.customDepthMaterial = dmat; mesh.castShadow = mesh.receiveShadow = !!T.shadow;
      mesh.frustumCulled = false;
      S.add(mesh);
    });
    this.paperCentre = new THREE.Vector3(-4.5, .2, 0);
  }

  buildCore(){
    const S = this.scene, T = this.T, U = this.U;
    const cx = 3.2, base = .24, H = 3.3, R = .92;
    this.coreC = new THREE.Vector3(cx, base + H / 2, 0);
    this.coreBase = base; this.coreH = H; this.coreR = R;
    this.clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), base);
    const rose = new THREE.MeshStandardMaterial({ color: C.rose, metalness: 1, roughness: .26 });
    const roseClip = rose.clone(); roseClip.clippingPlanes = [this.clip];

    // plinth: dark plum metal with a rose-gold band; it waits on the floor from the start
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.38, base, 6), new THREE.MeshStandardMaterial({ color: 0x24131c, metalness: .7, roughness: .3 }));
    plinth.position.set(cx, base / 2, 0); plinth.rotation.y = Math.PI / 6; plinth.castShadow = plinth.receiveShadow = !!T.shadow; S.add(plinth);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.33, 1.33, .03, 6, 1, true), rose);
    band.position.set(cx, base - .02, 0); band.rotation.y = Math.PI / 6; S.add(band);
    this.contact(cx, 0, 3.6, 3.6, .6);

    // glass column, built upward by a clipping plane as the light arrives
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: .04, transparent: true, opacity: .16,
      clearcoat: 1, clearcoatRoughness: .04, iridescence: T.glass ? .35 : 0, iridescenceIOR: 1.3, envMapIntensity: 2.6, flatShading: true, depthWrite: false });
    glassMat.clippingPlanes = [this.clip];
    const glass = this.glass = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 6, 1), glassMat);
    glass.position.set(cx, base + H / 2, 0); glass.rotation.y = Math.PI / 6; glass.renderOrder = 10; S.add(glass);
    // the glass edges and faces catch light at grazing angles (fresnel), brighter as the core charges
    this.fres = { uOn: { value: 0 }, uBoost: U.boost };
    const fres = new THREE.Mesh(glass.geometry, new THREE.ShaderMaterial({ uniforms: this.fres, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, clipping: true,
      vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY;
        #include <clipping_planes_pars_vertex>
        void main(){ vec4 wp = modelMatrix * vec4(position, 1.); vec4 mvPosition = viewMatrix * wp; vN = normalize(normalMatrix * normal); vV = normalize(-mvPosition.xyz); vY = uv.y;
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
        }`,
      fragmentShader: `uniform float uOn, uBoost; varying vec3 vN; varying vec3 vV; varying float vY;
        #include <clipping_planes_pars_fragment>
        void main(){
        #include <clipping_planes_fragment>
        float f = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.2);
        float a = (f * .75 + .05 + (1. - vY) * .08) * uOn;
        gl_FragColor = vec4(vec3(.9, .6, .76) * uBoost * a, a); }` }));
    fres.material.clippingPlanes = [this.clip];
    fres.position.copy(glass.position); fres.rotation.y = glass.rotation.y; fres.renderOrder = 11; S.add(fres);

    this.ghost = new THREE.LineSegments(new THREE.EdgesGeometry(glass.geometry), new THREE.LineBasicMaterial({ color: C.pink, transparent: true, opacity: .22, depthWrite: false }));
    this.ghost.position.copy(glass.position); this.ghost.rotation.y = glass.rotation.y; S.add(this.ghost);

    // rose-gold frame: six edges and two hexagon rings
    const frame = new THREE.Group(); frame.position.set(cx, base, 0);
    const edges = new THREE.InstancedMesh(new THREE.CylinderGeometry(.016, .016, H, 6), roseClip, 6), em = new THREE.Matrix4();
    for (let i = 0; i < 6; i++){ const a = i / 6 * Math.PI * 2; em.makeTranslation(Math.cos(a) * R, H / 2, Math.sin(a) * R); edges.setMatrixAt(i, em); }
    frame.add(edges);
    const hexRing = (y) => { const g = new THREE.Mesh(new THREE.TorusGeometry(R, .022, 6, 6), roseClip); g.rotation.x = Math.PI / 2; g.position.y = y; return g; };
    frame.add(hexRing(.01), hexRing(H)); S.add(frame);

    // the moving build edge: a hexagon of light that climbs with the clip plane
    this.buildEdge = new THREE.Mesh(new THREE.TorusGeometry(R * 1.01, .012, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffd6e6, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.buildEdge.rotation.x = Math.PI / 2; this.buildEdge.position.set(cx, base, 0); S.add(this.buildEdge);

    // inside: a light spine, five dashed data rings, and a helix of points
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, H * .94, 8), new THREE.MeshBasicMaterial({ color: 0xf2c4da }));
    spine.material.clippingPlanes = [this.clip]; spine.position.set(cx, base + H / 2, 0); S.add(spine); this.spine = spine;
    this.rings = [];
    for (let i = 0; i < 5; i++){
      const y = base + .45 + i * (H - .9) / 4;
      const ru = { uOn: { value: 0 }, uBoost: U.boost, uDash: { value: [24, 40, 16, 32, 20][i] } };
      const m = new THREE.Mesh(new THREE.TorusGeometry(.5 + (i % 2) * .12, .009, 4, 160),
        new THREE.ShaderMaterial({ uniforms: ru, vertexShader: TUBE_VS, fragmentShader: RING_FS, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.rotation.x = Math.PI / 2; m.position.set(cx, y, 0); S.add(m);
      this.rings.push({ m, u: ru, y, sp: (i % 2 ? -1 : 1) * (.25 + i * .07) });
    }
    const hn = 360, hp = new Float32Array(hn * 3);
    for (let i = 0; i < hn; i++){ const t = i / hn, a = t * Math.PI * 14 + (i % 2) * Math.PI; hp[i * 3] = Math.cos(a) * .3; hp[i * 3 + 1] = t * (H - .5) + .25; hp[i * 3 + 2] = Math.sin(a) * .3; }
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(hp, 3));
    this.helix = new THREE.Points(hg, new THREE.PointsMaterial({ color: 0xf0bcd6, size: .035, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.helix.material.clippingPlanes = [this.clip];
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
    all.forEach((p0, k) => {
      const ang = Math.PI * (.68 + .64 * (k / 7));               // entry points around the side that faces the paper
      const y3 = this.coreBase + .55 + ((k * 3) % 8) / 7 * (this.coreH - 1.1);
      const p3 = new THREE.Vector3(c.x + Math.cos(ang) * this.coreR * .98, y3, Math.sin(ang) * this.coreR * .98);
      const p1 = new THREE.Vector3(p0.x + .7, p0.y + .9 + rnd() * .5, p0.z * .9);
      const p2 = new THREE.Vector3(p3.x + Math.cos(ang) * 1.6, y3 + .35 + rnd() * .3, p3.z + Math.sin(ang) * 1.6);
      this.curves.push(new THREE.CubicBezierCurve3(p0, p1, p2, p3));
    });
    // the ledgers join the nearest conduit through their own short lead
    this.ledgerLead = new THREE.CubicBezierCurve3(ledger, ledger.clone().add(new THREE.Vector3(.2, .8, 0)), this.curves[2].v0.clone().add(new THREE.Vector3(-.4, .5, 0)), this.curves[2].v0.clone());
    const flat = [];
    this.curves.forEach(cv => flat.push(cv.v0, cv.v1, cv.v2, cv.v3));
    this.uC = { value: flat };
    this.tubes = [];
    this.curves.forEach((cv, k) => {
      [0, 1].forEach(halo => {
        if (halo && this.T.bloom) return;   // bloom draws the halo on tier A
        const u = { uReveal: { value: 0 }, uTime: U.time, uOn: { value: 0 }, uBoost: U.boost, uHalo: { value: halo }, uOff: { value: k * .17 } };
        const m = new THREE.Mesh(new THREE.TubeGeometry(cv, 140, halo ? .05 : .011, halo ? 8 : 5, false),
          new THREE.ShaderMaterial({ uniforms: u, vertexShader: TUBE_VS, fragmentShader: TUBE_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        S.add(m); this.tubes.push(u);
      });
    });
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
    const U = this.U;
    this.renderer.info.reset();
    U.time.value += dt;
    // scroll is smoothed so the camera glides and stops softly
    this.cur += (this.target - this.cur) * (1 - Math.exp(-dt * 5.5));
    const s = this.cur;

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
    this.rings.forEach(r => { r.u.uOn.value = ss(r.y - .1, r.y + .25, clipY) * (.6 + .4 * charge); r.m.rotation.z += dt * r.sp * (1 + this.hovS * 3); });
    this.helix.material.opacity = charge * .8; this.ghost.material.opacity = ss(.3, .45, s) * .28 * (1 - charge); this.fres.uOn.value = .25 + charge * .75 + this.hovS * .4; this.helix.rotation.y += dt * (.3 + this.hovS * 1.2);
    this.spine.material.color.set(0xf2c4da).multiplyScalar(.25 + charge * .9 * (this.T.bloom ? 1.7 : 1));
    this.coreLight.intensity = charge * 9 + this.hovS * 3;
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
    if (!this.shown){ this.shown = true; this.root.classList.add('live'); }
    if (DEBUG) this.hud(now, dt);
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
    this.hudEl.textContent = `tier ${this.tierName}${this.downgraded ? ' (' + this.downgraded + ')' : ''}\n${(1000 / ms).toFixed(0)} fps  ${ms.toFixed(1)} ms\ndraw calls ${info.calls}\ntriangles ${(info.triangles / 1000).toFixed(1)}k\npoints ${this.particleCount}\npixel ratio ${this.renderer.getPixelRatio()}\nscroll ${this.cur.toFixed(3)}\n${this.gpu || ''}`;
  }
}

window.STORY3D = { mount(root){ if (!root.__story) root.__story = new Story(root); return root.__story; } };
if (window._story){ const r = window._story; window._story = null; window.STORY3D.mount(r); }
