// Procedural textures: paper atlas, book edges, leather grain, stone floor, soft blobs and the reflection studio.
import { THREE, rnd, jit, setSeed } from './util.js';

// Eight kinds of page (letter, ledger, form, memo; the second row folded once). Fibre, soft edges,
// ink lines, a stamp, a signature stroke and punched holes, but no readable words.
export function paperAtlas(){
  const W = 512, H = 724, cv = document.createElement('canvas');
  cv.width = W * 4; cv.height = H * 2;
  const g = cv.getContext('2d');
  setSeed(5);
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
export function pageEdgeTexture(){
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256;
  const g = cv.getContext('2d'); g.fillStyle = '#EDE2E5'; g.fillRect(0, 0, 64, 256);
  setSeed(9); for (let y = 0; y < 256; y += 2){ g.fillStyle = 'rgba(90,60,75,' + (.06 + rnd() * .12).toFixed(3) + ')'; g.fillRect(0, y, 64, 1); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// leather grain for ledger covers (used as a bump map)
export function grainTexture(){
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
  setSeed(13); for (let i = 0; i < 9000; i++){ const c = 90 + rnd() * 80 | 0; g.fillStyle = `rgb(${c},${c},${c})`; g.beginPath(); g.arc(rnd() * S, rnd() * S, .6 + rnd() * 1.6, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 3); return t;
}
// a studio for reflections: a warm overhead softbox, pink and rose side strips, a thin line behind
export function studioEnv(renderer){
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
export function stoneTextures(){
  const S = 1024, cv = document.createElement('canvas'), rv = document.createElement('canvas');
  cv.width = cv.height = rv.width = rv.height = S;
  const g = cv.getContext('2d'), r = rv.getContext('2d');
  setSeed(17);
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
export function blobTexture(stops){
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), r = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  stops.forEach(s => r.addColorStop(s[0], s[1]));
  g.fillStyle = r; g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------- material detail for stages 03-05 (drawn once, in the browser; nothing downloaded) ----------
// value noise on a canvas, tileable, for grain and mottling
function noiseCanvas(S, cells, oct, seed, fn){
  setSeed(seed);
  const grid = (n) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; };
  const layers = []; for (let o = 0; o < oct; o++) layers.push([cells << o, grid(cells << o)]);
  const sm = (t) => t * t * (3 - 2 * t);
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), img = g.createImageData(S, S), d = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++){
    let v = 0, amp = 1, tot = 0;
    for (const [n, a] of layers){
      const fx = x / S * n, fy = y / S * n, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0);
      const A = a[(y0 % n) * n + x0 % n], B = a[(y0 % n) * n + (x0 + 1) % n], C = a[((y0 + 1) % n) * n + x0 % n], D = a[((y0 + 1) % n) * n + (x0 + 1) % n];
      v += ((A * (1 - tx) + B * tx) * (1 - ty) + (C * (1 - tx) + D * tx) * ty) * amp; tot += amp; amp *= .5;
    }
    const [r, gg, b] = fn(v / tot, x, y); const i = (y * S + x) * 4; d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); return cv;
}
const texOf = (cv, rep, srgb) => { const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; return t; };

// drawn one canvas per idle slice (each well under 100 ms), so building them never blocks the page
const JOBS = {
  stoneCol: (S) => noiseCanvas(S, 6, 4, 31, (v) => { const k = .82 + v * .3 + (rnd() - .5) * .06; return [255 * k * .96, 255 * k * .93, 255 * k]; }),
  stoneBump: (S) => noiseCanvas(S, 48, 2, 37, (v) => { const k = 128 + (v - .5) * 120 + (rnd() - .5) * 40; return [k, k, k]; }),
  stoneRough: (S) => noiseCanvas(S >> 1, 10, 3, 41, (v) => { const k = 150 + (v - .5) * 110; return [k, k, k]; }),
  brush: (S) => { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.fillStyle = 'rgb(92,92,92)'; g.fillRect(0, 0, S, S); setSeed(43);
    for (let i = 0; i < S * 3; i++){ const k = 60 + rnd() * 80 | 0; g.fillStyle = `rgba(${k},${k},${k},.35)`; g.fillRect(rnd() * S, 0, .6 + rnd() * 1.2, S); } return c; },
  patina: (S) => noiseCanvas(S >> 1, 5, 3, 47, (v) => { const k = .86 + v * .2, p = Math.max(0, .5 - v) * .25; return [255 * k * (1 - p * .4), 255 * k * (1 - p * .2), 255 * k * (1 - p * .25)]; }),
  concCol: (S) => noiseCanvas(S >> 1, 8, 3, 53, (v) => { const k = .78 + v * .32 - (rnd() < .012 ? .35 : 0); return [255 * k, 255 * k * .97, 255 * k * .98]; }),
  concBump: (S) => noiseCanvas(S >> 1, 64, 1, 59, (v) => { const k = 128 + (v - .5) * 90 - (rnd() < .015 ? 70 : 0); return [k, k, k]; }),
  water: (S) => {
    const W = S >> 2, hCv = noiseCanvas(W, 6, 3, 61, (v) => { const k = v * 255; return [k, k, k]; });
    const hd = hCv.getContext('2d').getImageData(0, 0, W, W).data, nCv = document.createElement('canvas'); nCv.width = nCv.height = W;
    const g = nCv.getContext('2d'), img = g.createImageData(W, W), d = img.data, h = (x, y) => hd[(((y + W) % W) * W + ((x + W) % W)) * 4] / 255;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++){ const dx = (h(x + 1, y) - h(x - 1, y)) * 2.2, dy = (h(x, y + 1) - h(x, y - 1)) * 2.2, l = Math.hypot(dx, dy, 1), i = (y * W + x) * 4;
      d[i] = (-dx / l * .5 + .5) * 255; d[i + 1] = (-dy / l * .5 + .5) * 255; d[i + 2] = (1 / l * .5 + .5) * 255; d[i + 3] = 255; }
    g.putImageData(img, 0, 0); return nCv; }
};
const CV = {};
// one build step: draw the next canvas that is not drawn yet
export function materialStep(lite){ const k = Object.keys(JOBS).find(n => !CV[n]); if (k) CV[k] = JOBS[k](lite ? 256 : 512); }
export const MATERIAL_STEPS = Object.keys(JOBS).length;
let MAT = null;
export function materialTextures(lite){
  if (MAT) return MAT;
  for (let i = 0; i < MATERIAL_STEPS; i++) materialStep(lite);
  MAT = {
    stone: { map: texOf(CV.stoneCol, 1, true), bump: texOf(CV.stoneBump, 1), rough: texOf(CV.stoneRough, 1) },
    metal: { map: texOf(CV.patina, 1, true), rough: texOf(CV.brush, 1) },
    concrete: { map: texOf(CV.concCol, 1, true), bump: texOf(CV.concBump, 1) },
    water: texOf(CV.water, 1)
  };
  return MAT;
}
// a copy of a texture set with its own repeat (the canvases are shared)
export function rep(t, x, y = x){ const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; }
