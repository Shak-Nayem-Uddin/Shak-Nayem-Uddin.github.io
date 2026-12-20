// Page worlds: one continuous, realistic 3D scene per page, drawn in a sticky stage beside the text.
// As the reader moves through the page, the camera travels from station to station: each section (or each
// role, project or item inside it) has its own place in the world, so the scene follows the page in order.
//
// index.html marks a page as a world page and gives it a stage (<div class="wpin">). This file owns the
// renderer (one, reused across pages), the camera path, the lighting and the frame loop; each page's scene
// lives in its own module (experience.js, ...), which returns its objects and its camera beats.
//
// Everything shown comes from the page itself: titles, organisations, dates and lists are read from the
// data the page was built from, and drawn onto the objects as labels, so every object says what it is.
import * as THREE from '../js/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

const Q = new URLSearchParams(location.search);
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const COARSE = matchMedia('(pointer: coarse)').matches;
const SMALL = Math.min(screen.width, screen.height) < 820;
const LOW = Q.get('tier') === 'C' || (COARSE && SMALL);
const DPR = Math.min(devicePixelRatio || 1, LOW ? 1.5 : 2);

let R, env, canvas, cur = null, raf = 0, dirty = true, W = 0, H = 0;
const worlds = {};                         // page id -> built world
const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
const MODULES = { experience: './experience.js' };

function renderer(){
  if (R) return R;
  canvas = document.createElement('canvas'); canvas.className = 'wgl'; canvas.setAttribute('aria-hidden', 'true');
  R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  R.setPixelRatio(DPR);
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
  R.outputColorSpace = THREE.SRGBColorSpace;
  R.shadowMap.enabled = !LOW; R.shadowMap.type = THREE.PCFSoftShadowMap;
  const pm = new THREE.PMREMGenerator(R);
  env = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose();
  addEventListener('pointermove', (e) => { mouse.tx = e.clientX / innerWidth - .5; mouse.ty = e.clientY / innerHeight - .5; dirty = true; }, { passive: true });
  addEventListener('scroll', () => { dirty = true; }, { passive: true });
  addEventListener('resize', () => { dirty = true; });
  return R;
}

// ---------------------------------------------------------------- camera beats
// A beat is a place for the camera, tied to an element of the page. The reading line sits a little above
// the middle of the screen; the camera is between the two beats whose elements straddle it.
function anchors(w){
  return w.beats.map((b) => { const r = b.el.getBoundingClientRect(); return r.top + Math.min(r.height, innerHeight) * .2; });
}
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
function target(w){
  const a = anchors(w); let line = innerHeight * .5;
  // near the end of the page the last items can no longer reach the reading line: carry it down to them
  const left = document.documentElement.scrollHeight - (scrollY + innerHeight), zone = innerHeight * .7, last = a[a.length - 1];
  if (left < zone && last > line) line += (1 - left / zone) * (last - line + 1);
  let i = 0; while (i < a.length - 1 && a[i + 1] <= line) i++;
  let f = 0;
  if (i < a.length - 1){ f = (line - a[i]) / Math.max(1, a[i + 1] - a[i]); f = Math.min(1, Math.max(0, f)); }
  f = f * f * (3 - 2 * f);
  // keep each beat for the first part of its element, then travel to the next
  const g = Math.min(1, Math.max(0, (f - .35) / .65)); const k = g * g * (3 - 2 * g);
  const A = w.beats[i], B = w.beats[Math.min(i + 1, w.beats.length - 1)];
  w.at = i + k;
  return {
    pos: tmpA.fromArray(A.cam).lerp(tmpB.fromArray(B.cam), k).clone(),
    look: tmpA.fromArray(A.look).lerp(tmpB.fromArray(B.look), k).clone(),
    fov: A.fov + ((B.fov || A.fov) - A.fov) * k, wide: (A.wide || 0) + ((B.wide || 0) - (A.wide || 0)) * k, i, k
  };
}

// ---------------------------------------------------------------- mount and frame loop
async function build(page){
  if (worlds[page]) return worlds[page];
  const mod = await import(MODULES[page]);
  const scene = new THREE.Scene(); scene.environment = env;
  const w = { page, scene, cam: new THREE.PerspectiveCamera(40, 1, .05, 200), pos: null, look: null, fov: 40, t0: performance.now() / 1000 };
  await mod.build(w, { THREE, R, LOW, REDUCE, view: document.getElementById('v-' + page) });
  worlds[page] = w;
  return w;
}
async function mount(page){
  if (!MODULES[page]) { cur = null; return; }
  const view = document.getElementById('v-' + page), pin = view && view.querySelector('.wpin');
  if (!pin) return;
  renderer();
  if (canvas.parentNode !== pin) pin.appendChild(canvas);
  const w = await build(page);
  w.view = view; w.pin = pin; cur = w; dirty = true;
  view.classList.add('wready');
  if (!raf) raf = requestAnimationFrame(frame);
}
function frame(){
  raf = requestAnimationFrame(frame);
  const w = cur;
  if (!w || document.hidden || !w.view || w.view.hidden) return;
  const pr = w.pin.getBoundingClientRect();
  if (pr.bottom < 0 || pr.top > innerHeight || pr.width < 10) return;
  const cw = Math.round(pr.width), ch = Math.round(pr.height);
  if (cw !== W || ch !== H){ W = cw; H = ch; R.setSize(W, H, false); canvas.style.width = '100%'; canvas.style.height = '100%'; dirty = true; }
  const T = target(w);
  // a beat can ask for a width to stay in view (a wall, a row of plaques): step back along the view when the
  // stage is narrow
  if (T.wide > 0){
    const hf = Math.atan(Math.tan(THREE.MathUtils.degToRad(T.fov) / 2) * (W / H)), need = (T.wide / 2) / Math.tan(hf) * 1.06;
    const dir = T.pos.clone().sub(T.look), d0 = dir.length(); if (need > d0) T.pos.copy(T.look).add(dir.multiplyScalar(need / d0));
  }
  if (!w.pos){ w.pos = T.pos.clone(); w.look = T.look.clone(); w.fov = T.fov; }
  const d = REDUCE || Q.has('snap') ? 1 : .085;
  w.pos.lerp(T.pos, d); w.look.lerp(T.look, d); w.fov += (T.fov - w.fov) * d;
  mouse.x += (mouse.tx - mouse.x) * .08; mouse.y += (mouse.ty - mouse.y) * .08;
  const moving = w.pos.distanceTo(T.pos) > .002 || w.look.distanceTo(T.look) > .002 || Math.abs(mouse.tx - mouse.x) > .001 || Math.abs(mouse.ty - mouse.y) > .001;
  const t = performance.now() / 1000 - w.t0;
  const busy = w.update ? w.update(t, w.at || 0) : false;
  if (!dirty && !moving && !busy) return;
  dirty = false;
  const c = w.cam;
  c.position.copy(w.pos);
  if (!REDUCE && !COARSE){ c.position.x += mouse.x * .35; c.position.y -= mouse.y * .18; }
  c.fov = w.fov; c.aspect = W / H; c.updateProjectionMatrix(); c.lookAt(w.look);
  if (w.key){ w.key.position.copy(w.look).add(w.keyOff); w.key.target.position.copy(w.look); w.key.target.updateMatrixWorld(); }
  R.render(w.scene, c);
}

window.WORLD = { mount };
const first = document.querySelector('#app .view.world:not([hidden])');
if (first) mount(first.id.slice(2));
