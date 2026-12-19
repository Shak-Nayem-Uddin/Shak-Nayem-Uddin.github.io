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
