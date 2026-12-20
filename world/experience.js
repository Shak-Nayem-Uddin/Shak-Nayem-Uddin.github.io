// Experience page world: "career journey", a bright exhibition hall walked from station to station.
//   entrance        the title on the wall: Career Journey, first year to today
//   timeline wall   every role placed on a time axis by its real dates (career at a glance)
//   one station per role, each with the tools of that job, a museum label and a floor plaque:
//     Imam Bukhari Trust   a manager's desk: laptop with a task dashboard, labelled files, the scale model
//                          of the two buildings (seven and eleven storeys), a nameplate
//     TecTesla             an industrial automation panel: PLC, relays, terminal blocks, cable ducts
//     YouthBees            an IT workstation: monitor, keyboard and a network switch with patch cables
//     early career         a point-of-sale terminal with a receipt printer and scanner, and an MIS report
//   management scope  a meeting table for the team, and a wall panel listing the six areas of the role
//   affiliations      one engraved plaque for each organisation, with the role and the year it began
// Labels are drawn from the page's own data, so every object says what it is. No people are shown.
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';

let T;
const SANS = "'Inria Sans', 'Nunito', system-ui, sans-serif", SERIF = "'Newsreader', Georgia, serif";
const PAL = { plum: '#3f1b2e', plumDeep: '#3a1d2d', rose: '#d9a08a', roseHi: '#f1c7b3', pink: '#d6a9c0', cream: '#f4ece6', ink: '#2a1820' };

// ---------------------------------------------------------------- canvas helpers
function cv(w, h){ const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, rep){ const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (rep){ t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; }
function wrap(g, text, max){
  const out = []; let line = '';
  String(text || '').split(/\s+/).forEach((wd) => { const tt = line ? line + ' ' + wd : wd; if (g.measureText(tt).width > max && line){ out.push(line); line = wd; } else line = tt; });
  if (line) out.push(line); return out;
}
function noise(g, w, h, n, a, col){ for (let i = 0; i < n; i++){ g.fillStyle = col.replace('A', (Math.random() * a).toFixed(3)); g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } }

// a label: optional kicker (small caps), a title, and lines of body text
function label({ w = 1024, h = 512, bg = PAL.cream, fg = PAL.ink, accent = '#8a4a64', kicker = '', title = '', body = [], size = 64, pad = 56, serif = true, border = null }){
  const [c, g] = cv(w, h);
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  if (border){ g.strokeStyle = border; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28); }
  let y = pad;
  if (kicker){ g.fillStyle = accent; g.font = `700 ${Math.round(size * .42)}px ${SANS}`; g.textBaseline = 'top'; g.fillText(kicker.toUpperCase(), pad, y); y += size * .75; }
  g.fillStyle = fg; g.font = `${serif ? 500 : 700} ${size}px ${serif ? SERIF : SANS}`; g.textBaseline = 'top';
  wrap(g, title, w - pad * 2).forEach((l) => { g.fillText(l, pad, y); y += size * 1.12; });
  y += size * .2;
  g.font = `400 ${Math.round(size * .5)}px ${SANS}`; g.fillStyle = fg;
  body.forEach((b) => wrap(g, b, w - pad * 2).forEach((l) => { if (y < h - pad * .6){ g.fillText(l, pad, y); y += size * .66; } }));
  return tex(c);
}

// ---------------------------------------------------------------- materials
let M;
function materials(){
  const std = (o) => new T.MeshStandardMaterial(o);
  // pale honed stone floor in 1.2 m tiles with faint veins
  const [fc, fg] = cv(1024, 1024);
  fg.fillStyle = '#d9cec6'; fg.fillRect(0, 0, 1024, 1024);
  noise(fg, 1024, 1024, 26000, .05, 'rgba(90,60,70,A)');
  fg.strokeStyle = 'rgba(150,120,125,.25)'; fg.lineWidth = 1.2;
  for (let i = 0; i < 14; i++){ fg.beginPath(); let x = Math.random() * 1024, y = Math.random() * 1024; fg.moveTo(x, y); for (let k = 0; k < 8; k++){ x += (Math.random() - .5) * 160; y += Math.random() * 90; fg.lineTo(x, y); } fg.stroke(); }
  fg.strokeStyle = 'rgba(120,95,100,.55)'; fg.lineWidth = 3; fg.strokeRect(0, 0, 1024, 1024);
  // cream plinth stone
  const [sc, sg] = cv(512, 512); sg.fillStyle = '#ece2d9'; sg.fillRect(0, 0, 512, 512); noise(sg, 512, 512, 9000, .06, 'rgba(110,80,80,A)');
  // walnut
  const [wc, wg] = cv(1024, 256);
  const grd = wg.createLinearGradient(0, 0, 0, 256); grd.addColorStop(0, '#5a3524'); grd.addColorStop(1, '#4a2a1c'); wg.fillStyle = grd; wg.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 140; i++){ wg.strokeStyle = `rgba(${30 + Math.random() * 40},${15 + Math.random() * 20},10,${.15 + Math.random() * .25})`; wg.lineWidth = .6 + Math.random() * 2; wg.beginPath(); const y0 = Math.random() * 256; wg.moveTo(0, y0); for (let x = 0; x <= 1024; x += 64) wg.lineTo(x, y0 + Math.sin(x * .01 + i) * 6 + (Math.random() - .5) * 2); wg.stroke(); }
  // plum wall with faint vertical panel joints
  const [pc, pg] = cv(512, 512); pg.fillStyle = PAL.plum; pg.fillRect(0, 0, 512, 512); noise(pg, 512, 512, 6000, .05, 'rgba(0,0,0,A)');
  pg.fillStyle = 'rgba(0,0,0,.25)'; pg.fillRect(0, 0, 3, 512);
  M = {
    floor: std({ map: tex(fc, [60, 10]), roughness: .3, metalness: 0, envMapIntensity: .9 }),
    wall: std({ map: tex(pc, [24, 2]), roughness: .9, envMapIntensity: .35 }),
    ceiling: std({ color: 0x24121c, roughness: .9 }),
    stone: std({ map: tex(sc), roughness: .55, envMapIntensity: .8 }),
    rose: std({ color: 0xe0a68e, metalness: 1, roughness: .26, envMapIntensity: 1.3 }),
    roseSat: std({ color: 0xc98a76, metalness: 1, roughness: .38 }),
    strip: new T.MeshBasicMaterial({ color: 0xffd6c4, toneMapped: false }),
    walnut: std({ map: tex(wc), roughness: .42, envMapIntensity: .8 }),
    black: std({ color: 0x1c1a1e, roughness: .35, metalness: .25 }),
    matte: std({ color: 0x2a282c, roughness: .7, metalness: .1 }),
    alu: std({ color: 0xc8c4c6, metalness: .92, roughness: .3 }),
    panel: std({ color: 0xdedbd6, roughness: .5, metalness: .35 }),
    galv: std({ color: 0xb9b8b5, roughness: .42, metalness: .75 }),
    duct: std({ color: 0x8f8d8f, roughness: .6, metalness: .05 }),
    cream: std({ color: 0xf1ebe5, roughness: .55 }),
    white: std({ color: 0xf6f3f0, roughness: .5 }),
    glassDark: std({ color: 0x2a2630, roughness: .08, metalness: .6, envMapIntensity: 1.6 }),
    plum: std({ color: 0x6a2e4c, roughness: .45 }),
    pinkF: std({ color: 0xd6a9c0, roughness: .5 }),
    green: std({ color: 0x1d5a3a, emissive: 0x3ddc84, emissiveIntensity: 1.6 }),
    amber: std({ color: 0x6a4a10, emissive: 0xffb347, emissiveIntensity: 1.4 }),
    red: std({ color: 0x6a1a1a, emissive: 0xff5a4a, emissiveIntensity: .9 }),
    cable: std({ color: 0xc58aa2, roughness: .5 }),
    cableG: std({ color: 0x6d6a70, roughness: .5 }),
    paper: std({ color: 0xfbf8f4, roughness: .8 })
  };
}
const face = (map, o = {}) => new T.MeshStandardMaterial({ map, roughness: o.r != null ? o.r : .6, metalness: o.m || 0, color: 0xffffff, ...(o.emissive ? { emissive: 0xffffff, emissiveMap: map, emissiveIntensity: o.emissive } : {}) });

// ---------------------------------------------------------------- building blocks
let STATIC;
function add(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, keep = false){
  const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true;
  if (keep) m.userData.keep = true;
  parent.add(m); return m;
}
const B = (w, h, d) => new T.BoxGeometry(w, h, d);
const RB = (w, h, d, r = .02, s = 3) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
const CY = (rt, rb, h, s = 24) => new T.CylinderGeometry(rt, rb, h, s);
function quad(parent, w, h, mat, x, y, z, rx = 0, ry = 0, rz = 0){ const m = new T.Mesh(new T.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.receiveShadow = true; m.userData.keep = true; parent.add(m); return m; }

function plinth(g, w, h, d){
  add(g, RB(w, h, d, .03), M.stone, 0, h / 2, 0);
  add(g, B(w + .01, .04, d + .01), M.rose, 0, .02, 0);
  add(g, B(w + .005, .012, d + .005), M.rose, 0, h - .006, 0);
}
function floorPlaque(g, text, x, z){
  const m = new T.Group(); m.position.set(x, .004, z);
  add(m, B(.72, .008, .2), M.rose, 0, .004, 0);
  quad(m, .66, .15, face(label({ w: 512, h: 112, bg: '#c98a76', fg: '#2a1018', title: text, size: 52, pad: 26, serif: false })), 0, .0085, 0, -Math.PI / 2);
  g.add(m);
}
function museumLabel(g, kicker, title, body, x, z, ry = .35){
  const s = new T.Group(); s.position.set(x, 0, z); s.rotation.y = ry;
  add(s, CY(.018, .018, .92, 12), M.rose, 0, .46, 0);
  add(s, B(.24, .012, .16), M.rose, 0, .006, 0);
  const head = new T.Group(); head.position.set(0, .95, 0); head.rotation.x = -.6; s.add(head);
  add(head, RB(.46, .32, .02, .008), M.black, 0, 0, 0);
  quad(head, .43, .29, face(label({ w: 860, h: 580, kicker, title, body, size: 66, pad: 44 })), 0, 0, .0105);
  g.add(s);
}
function screen(map){ return new T.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .95, roughness: .25, metalness: 0 }); }

// UI mock-ups drawn onto screens: structure only, no invented figures
function ui(title, kind){
  const [c, g] = cv(1024, 640);
  g.fillStyle = '#fbf7f9'; g.fillRect(0, 0, 1024, 640);
  g.fillStyle = PAL.plum; g.fillRect(0, 0, 1024, 64);
  g.fillStyle = '#fff'; g.font = `700 30px ${SANS}`; g.textBaseline = 'middle'; g.fillText(title, 28, 33);
  g.fillStyle = 'rgba(255,255,255,.6)'; for (let i = 0; i < 3; i++) g.fillRect(820 + i * 60, 24, 40, 18);
  if (kind === 'tracker'){
    const cols = ['Task', 'Owner', 'Due', 'Status']; const xs = [28, 480, 660, 820];
    g.fillStyle = '#efe3ea'; g.fillRect(16, 84, 992, 44); g.fillStyle = PAL.ink; g.font = `700 22px ${SANS}`; cols.forEach((h, i) => g.fillText(h, xs[i], 106));
    const st = ['#3d9b6a', '#d9a03a', '#3d9b6a', '#b9566e', '#3d9b6a', '#d9a03a', '#3d9b6a', '#3d9b6a', '#d9a03a'];
    for (let r = 0; r < 9; r++){
      const y = 140 + r * 54; g.fillStyle = r % 2 ? '#fff' : '#faf4f7'; g.fillRect(16, y, 992, 50);
      g.fillStyle = '#cbb6c1'; g.fillRect(28, y + 18, 220 + (r * 53 % 180), 14); g.fillRect(480, y + 18, 110, 14); g.fillRect(660, y + 18, 90, 14);
      g.fillStyle = st[r]; g.beginPath(); g.roundRect(820, y + 12, 150, 26, 13); g.fill();
    }
  } else if (kind === 'report'){
    g.fillStyle = '#efe3ea'; g.fillRect(16, 84, 600, 40);
    for (let r = 0; r < 10; r++){ for (let k = 0; k < 5; k++){ g.strokeStyle = '#e1d3da'; g.strokeRect(16 + k * 120, 124 + r * 46, 120, 46); g.fillStyle = '#cbb6c1'; if (k) g.fillRect(36 + k * 120, 142 + r * 46, 60 + (r * k * 7 % 30), 10); else g.fillRect(30, 142 + r * 46, 80, 10); } }
    g.fillStyle = '#f6eef2'; g.fillRect(640, 84, 368, 540);
    const hts = [.45, .62, .38, .7, .55, .8, .66];
    hts.forEach((v, i) => { g.fillStyle = i === 5 ? PAL.plum : '#c98aa7'; g.fillRect(670 + i * 46, 590 - v * 420, 30, v * 420); });
    g.strokeStyle = PAL.ink; g.lineWidth = 2; g.beginPath(); g.moveTo(660, 592); g.lineTo(1000, 592); g.stroke();
  } else if (kind === 'tickets'){
    for (let r = 0; r < 8; r++){ const y = 90 + r * 66; g.fillStyle = '#fff'; g.fillRect(16, y, 992, 58); g.strokeStyle = '#eadde4'; g.strokeRect(16, y, 992, 58);
      g.fillStyle = ['#3d9b6a', '#d9a03a', '#b9566e'][r % 3]; g.beginPath(); g.arc(46, y + 29, 10, 0, 6.3); g.fill();
      g.fillStyle = '#cbb6c1'; g.fillRect(74, y + 16, 300 + (r * 41 % 200), 12); g.fillRect(74, y + 36, 180, 9); g.fillRect(860, y + 22, 120, 14); }
  } else if (kind === 'pos'){
    g.fillStyle = '#fff'; g.fillRect(16, 80, 620, 544);
    for (let r = 0; r < 8; r++){ g.fillStyle = '#cbb6c1'; g.fillRect(36, 104 + r * 58, 300, 14); g.fillRect(520, 104 + r * 58, 90, 14); g.fillStyle = '#efe3ea'; g.fillRect(36, 130 + r * 58, 580, 2); }
    for (let i = 0; i < 12; i++){ g.fillStyle = i === 11 ? PAL.plum : '#efe3ea'; g.beginPath(); g.roundRect(660 + (i % 3) * 116, 90 + Math.floor(i / 3) * 132, 104, 118, 12); g.fill(); }
  }
  return tex(c);
}

// ---------------------------------------------------------------- objects
function laptop(g, map, x, y, z, ry = 0){
  const L = new T.Group(); L.position.set(x, y, z); L.rotation.y = ry; g.add(L);
  add(L, RB(.36, .016, .25, .008), M.alu, 0, .008, 0);
  add(L, B(.3, .002, .11), M.matte, 0, .017, -.02);
  const lid = new T.Group(); lid.position.set(0, .016, -.125); lid.rotation.x = -.32; L.add(lid);
  add(lid, RB(.36, .24, .01, .006), M.alu, 0, .12, 0);
  quad(lid, .33, .205, screen(map), 0, .125, .0055);
}
function monitor(g, map, x, y, z, ry = 0, w = .62){
  const m = new T.Group(); m.position.set(x, y, z); m.rotation.y = ry; g.add(m);
  add(m, RB(.22, .012, .16, .006), M.black, 0, .006, 0);
  add(m, B(.04, .26, .025), M.black, 0, .14, -.03);
  const h = w * .6;
  add(m, RB(w, h, .03, .01), M.black, 0, .26 + h / 2 - .06, -.02);
  quad(m, w - .03, h - .03, screen(map), 0, .26 + h / 2 - .06, -.004);
}
function keyboard(g, x, y, z, ry = 0){
  const k = new T.Group(); k.position.set(x, y, z); k.rotation.y = ry; g.add(k);
  add(k, RB(.42, .018, .14, .006), M.black, 0, .009, 0);
  const [c, gg] = cv(512, 170); gg.fillStyle = '#1c1a1e'; gg.fillRect(0, 0, 512, 170); gg.fillStyle = '#38343b';
  for (let r = 0; r < 5; r++) for (let i = 0; i < 15; i++) gg.fillRect(8 + i * 33.5, 8 + r * 32, 28, 26);
  quad(k, .4, .13, face(tex(c), { r: .5 }), 0, .0185, 0, -Math.PI / 2);
  add(k, RB(.06, .02, .1, .01), M.black, .3, .01, .02);
}
function files(g, x, y, z, names, ry = 0){
  const f = new T.Group(); f.position.set(x, y, z); f.rotation.y = ry; g.add(f);
  const cols = [M.plum, M.pinkF, M.cream, M.plum, M.pinkF];
  names.forEach((n, i) => {
    add(f, RB(.24, .03, .32, .006), cols[i % cols.length], (i % 2) * .012, .015 + i * .032, -(i % 3) * .01, 0, (i - 1) * .05, 0);
    quad(f, .16, .07, face(label({ w: 512, h: 220, title: n, size: 58, pad: 26, serif: false, border: '#8a4a64' })), (i % 2) * .012, .0305 + i * .032, .07, -Math.PI / 2, 0, (i - 1) * .05);
  });
}
function buildingModel(g, x, y, z, ry = 0){
  const b = new T.Group(); b.position.set(x, y, z); b.rotation.y = ry; g.add(b);
  add(b, RB(.86, .03, .5, .008), M.white, 0, .015, 0);
  const tower = (n, ox, w, d) => {
    for (let i = 0; i < n; i++){
      const yy = .03 + i * .042;
      add(b, B(w, .01, d), M.white, ox, yy + .005, 0);
      add(b, B(w - .012, .032, d - .012), M.glassDark, ox, yy + .026, 0);
    }
    add(b, B(w, .012, d), M.white, ox, .03 + n * .042 + .006, 0);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach((c) => add(b, B(.012, n * .042, .012), M.white, ox + c[0] * (w / 2 - .006), .03 + n * .021, c[1] * (d / 2 - .006)));
  };
  tower(7, -.2, .3, .3); tower(11, .22, .26, .24);
  quad(b, .3, .07, face(label({ w: 768, h: 180, title: 'Scale model: seven and eleven storeys', size: 46, pad: 22, serif: false })), 0, .031, .2, -Math.PI / 2);
}
function nameplate(g, text, sub, x, y, z, ry = 0){
  const n = new T.Group(); n.position.set(x, y, z); n.rotation.y = ry; g.add(n);
  add(n, B(.34, .07, .05), M.walnut, 0, .035, 0, -.25);
  quad(n, .32, .06, face(label({ w: 900, h: 170, bg: '#c98a76', fg: '#2a1018', title: text, body: [sub], size: 54, pad: 18, serif: false }), { m: .6, r: .3 }), 0, .04, .026, -.25);
}
function desk(g){
  add(g, RB(1.7, .05, .8, .01), M.walnut, 0, .76, 0);
  [[-.78, -.32], [.78, -.32], [-.78, .32], [.78, .32]].forEach((c) => add(g, B(.04, .74, .04), M.black, c[0], .37, c[1]));
  add(g, B(1.56, .04, .02), M.black, 0, .6, -.36);
}
function automationPanel(g){
  const p = new T.Group(); p.position.set(0, .4, 0); g.add(p);
  const W = 1, H = 1.2, D = .3;
  add(p, B(W, H, .02), M.panel, 0, H / 2, -D / 2);
  add(p, B(.02, H, D), M.panel, -W / 2, H / 2, 0); add(p, B(.02, H, D), M.panel, W / 2, H / 2, 0);
  add(p, B(W, .02, D), M.panel, 0, H, 0); add(p, B(W, .02, D), M.panel, 0, 0, 0);
  add(p, B(W - .08, H - .08, .01), M.galv, 0, H / 2, -D / 2 + .015);
  const z0 = -D / 2 + .03;
  // cable ducts
  [.95, .63, .31].forEach((y) => add(p, B(W - .1, .05, .05), M.duct, 0, y + .085, z0 + .025));
  add(p, B(.05, H - .12, .05), M.duct, -W / 2 + .07, H / 2, z0 + .025); add(p, B(.05, H - .12, .05), M.duct, W / 2 - .07, H / 2, z0 + .025);
  // DIN rails with devices
  [.88, .56, .24].forEach((y, row) => {
    add(p, B(W - .2, .035, .008), M.alu, 0, y, z0 + .005);
    if (row === 0){
      // PLC: CPU and I/O modules with status lights
      add(p, RB(.12, .11, .08, .004), M.matte, -.3, y, z0 + .045);
      for (let i = 0; i < 6; i++){ add(p, RB(.045, .11, .08, .003), M.matte, -.2 + i * .05, y, z0 + .045); for (let l = 0; l < 4; l++) add(p, B(.008, .006, .004), l % 3 ? M.green : M.amber, -.21 + i * .05, y + .035 - l * .012, z0 + .086); }
      add(p, B(.035, .02, .004), M.green, -.3, y + .03, z0 + .086);
      const lab = face(label({ w: 320, h: 120, bg: '#2a282c', fg: '#e9e2e6', title: 'PLC', size: 64, pad: 22, serif: false }));
      quad(p, .08, .03, lab, -.3, y - .02, z0 + .086);
    } else if (row === 1){
      for (let i = 0; i < 8; i++){ add(p, RB(.03, .07, .06, .003), M.cream, -.32 + i * .04, y, z0 + .035); add(p, B(.02, .015, .01), M.roseSat, -.32 + i * .04, y + .042, z0 + .035); }
      for (let i = 0; i < 3; i++) add(p, RB(.06, .09, .07, .004), M.matte, .12 + i * .075, y, z0 + .04);
    } else {
      const im = new T.InstancedMesh(B(.012, .05, .045), M.cableG, 34); const mt = new T.Matrix4();
      for (let i = 0; i < 34; i++){ mt.makeTranslation(-.38 + i * .0145, y, z0 + .028); im.setMatrixAt(i, mt); }
      im.castShadow = im.receiveShadow = true; im.userData.keep = true; p.add(im);
    }
  });
  // wires from devices into the ducts
  for (let i = 0; i < 10; i++){ const x = -.3 + i * .06; add(p, CY(.003, .003, .1, 6), i % 3 ? M.cable : M.cableG, x, .72, z0 + .06); add(p, CY(.003, .003, .1, 6), M.cableG, x, .4, z0 + .06); }
  // open door with pilot lights and push buttons
  const door = new T.Group(); door.position.set(W / 2, H / 2, D / 2); door.rotation.y = -1.9; p.add(door);
  add(door, B(W, H, .025), M.panel, -W / 2, 0, 0);
  [M.green, M.amber, M.red].forEach((m, i) => { add(door, CY(.022, .022, .03, 20), m, -W / 2 - .2 + i * .1, .35, -.02, Math.PI / 2); });
  quad(door, .5, .12, face(label({ w: 900, h: 220, bg: '#f4f1ee', title: 'Industrial automation', body: ['Control panel'], size: 64, pad: 26, serif: false })), -W / 2, .15, -.014, 0, Math.PI);
  // a proximity sensor on a bracket, beside the panel
  add(g, B(.02, .3, .02), M.alu, -.72, .15, .15); add(g, CY(.03, .03, .16, 20), M.galv, -.72, .32, .15, 0, 0, Math.PI / 2);
}
function networkSwitch(g, x, y, z){
  const s = new T.Group(); s.position.set(x, y, z); g.add(s);
  add(s, RB(.48, .046, .22, .004), M.black, 0, .023, 0);
  const [c, gg] = cv(1024, 96); gg.fillStyle = '#1c1a1e'; gg.fillRect(0, 0, 1024, 96);
  for (let i = 0; i < 24; i++){ const px = 150 + (i % 12) * 64, py = i < 12 ? 10 : 50; gg.fillStyle = '#0b0a0c'; gg.fillRect(px, py, 50, 36); gg.fillStyle = i % 4 === 3 ? '#555' : '#3ddc84'; gg.fillRect(px + 4, py + 2, 8, 4); }
  gg.fillStyle = '#e9e2e6'; gg.font = `700 24px ${SANS}`; gg.fillText('SWITCH', 18, 56);
  quad(s, .47, .044, face(tex(c), { emissive: .35 }), 0, .023, .1105);
  for (let i = 0; i < 7; i++){
    const px = -.47 / 2 + (150 + i * 64 + 25) / 1024 * .47, py = .03;
    const curve = new T.CatmullRomCurve3([new T.Vector3(px, py, .12), new T.Vector3(px, py, .2), new T.Vector3(px + (i - 3) * .03, py - .03, .32), new T.Vector3(px + (i - 3) * .07, 0.002, .42)]);
    add(s, new T.TubeGeometry(curve, 16, .0035, 6), i % 2 ? M.cable : M.cableG);
  }
}
function posTerminal(g, map){
  const p = new T.Group(); g.add(p);
  add(p, RB(.3, .05, .24, .01), M.black, 0, .025, 0);
  add(p, B(.06, .16, .05), M.black, 0, .12, -.05, -.3);
  const sc = new T.Group(); sc.position.set(0, .22, -.02); sc.rotation.x = -.45; p.add(sc);
  add(sc, RB(.34, .24, .03, .01), M.black, 0, 0, 0);
  quad(sc, .31, .2, screen(map), 0, 0, .0155);
  // receipt printer with a curl of paper
  const pr = new T.Group(); pr.position.set(.34, 0, .02); p.add(pr);
  add(pr, RB(.16, .12, .2, .02), M.black, 0, .06, 0);
  const pts = []; for (let i = 0; i <= 12; i++){ const a = i / 12; pts.push(new T.Vector3(0, .12 + a * .1 + Math.sin(a * 2.4) * .03, .04 - a * .05 + a * a * .12)); }
  const paper = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 20, .001, 2), M.paper); paper.scale.set(55, 1, 1); paper.userData.keep = true; pr.add(paper);
  // hand-held scanner
  const sn = new T.Group(); sn.position.set(-.3, .05, .05); sn.rotation.set(0, .6, -1.1); p.add(sn);
  add(sn, RB(.05, .16, .04, .015), M.black, 0, 0, 0); add(sn, RB(.09, .06, .07, .015), M.black, .02, .09, 0);
  add(sn, B(.05, .004, .05), M.red, .05, .1, 0, 0, 0, Math.PI / 2);
}

// ---------------------------------------------------------------- the hall
function hall(scene, len){
  const g = new T.Group(); scene.add(g);
  const fl = new T.Mesh(new T.PlaneGeometry(len, 12), M.floor); fl.rotation.x = -Math.PI / 2; fl.position.set(len / 2 - 10, 0, 2.6); fl.receiveShadow = true; fl.userData.keep = true; g.add(fl);
  add(g, B(len, 5.2, .2), M.wall, len / 2 - 10, 2.6, -3.3);
  add(g, B(len, .12, .04), M.rose, len / 2 - 10, .06, -3.18);
  add(g, B(len, .2, 12), M.ceiling, len / 2 - 10, 5.2, 2.6);
  for (let x = -10; x < len - 10; x += 3.2){ add(g, B(.06, 4.6, .03), M.strip, x, 2.6, -3.19); add(g, B(.14, 4.6, .02), M.roseSat, x, 2.6, -3.2); }
  // two rose-gold inlay lines along the walk
  add(g, B(len, .003, .022), M.rose, len / 2 - 10, .0015, .55); add(g, B(len, .003, .022), M.rose, len / 2 - 10, .0015, .65);
  // track lighting rail
  add(g, B(len, .05, .05), M.black, len / 2 - 10, 4.85, .2);
  return g;
}
function spot(scene, x, z, aim, i){
  const s = new T.SpotLight(0xffe6d6, 38, 10, .62, .7, 1.5); s.position.set(x, 4.8, z); s.target.position.copy(aim); scene.add(s, s.target);
  const head = new T.Mesh(CY(.06, .09, .2, 16), M.black); head.position.set(x, 4.72, z); head.lookAt(aim); head.rotateX(Math.PI / 2); scene.add(head);
  return s;
}

// ---------------------------------------------------------------- data
function sec(id){ return ((window.F && F.sections) || []).filter((s) => s.id === id)[0]; }
function lines(t){ return String(t || '').split('\n').map((x) => x.trim()).filter(Boolean); }
const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
function careers(){
  const s = sec('exp-career'); const out = [];
  lines(s && s.items).forEach((l) => {
    const c = l.split('|').map((x) => x.trim()), p = (c[2] || '').toLowerCase();
    const m = p.match(/([a-z]{3})[a-z]*\s*(\d{4})?\s+to\s+(present|([a-z]{3})[a-z]*\s*(\d{4}))/); if (!m) return;
    const y2 = m[3] === 'present' ? null : +m[5], y1 = +(m[2] || m[5]); const now = new Date();
    out.push({ title: c[0], org: c[1], when: c[2], a: y1 + MON[m[1]] / 12, b: y2 == null ? now.getFullYear() + now.getMonth() / 12 : y2 + (MON[m[4]] + 1) / 12, cur: m[3] === 'present' });
  });
  return out.sort((x, y) => x.a - y.a);
}
function timelineTexture(C){
  const [c, g] = cv(2400, 640);
  g.fillStyle = '#f6eff1'; g.fillRect(0, 0, 2400, 640);
  g.fillStyle = PAL.plum; g.font = `500 64px ${SERIF}`; g.textBaseline = 'top'; g.fillText('Career at a glance', 70, 50);
  const a0 = Math.floor(C[0].a), a1 = Math.ceil(Math.max(...C.map((x) => x.b))), X = (y) => 90 + (y - a0) / (a1 - a0) * 2220;
  g.strokeStyle = '#b98a9f'; g.lineWidth = 3; g.beginPath(); g.moveTo(80, 470); g.lineTo(2330, 470); g.stroke();
  g.font = `700 34px ${SANS}`; g.fillStyle = PAL.ink;
  for (let y = a0; y <= a1; y++){ g.fillStyle = '#b98a9f'; g.fillRect(X(y) - 1.5, 456, 3, 28); g.fillStyle = PAL.ink; g.fillText(String(y), X(y) - 38, 500); }
  C.forEach((r, i) => {
    const x0 = X(r.a), x1 = Math.max(x0 + 26, X(r.b));
    g.fillStyle = r.cur ? PAL.plum : '#c98aa7'; g.beginPath(); g.roundRect(x0, 400, x1 - x0, 48, 10); g.fill();
    const up = 175 + (i % 3) * 72;
    g.strokeStyle = '#b98a9f'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0 + 13, 400); g.lineTo(x0 + 13, up + 56); g.stroke();
    g.fillStyle = PAL.ink; g.font = `700 32px ${SANS}`; g.fillText(r.title.replace(/\s*\(.*\)/, ''), x0, up);
    g.fillStyle = '#7a5a68'; g.font = `400 26px ${SANS}`; g.fillText(r.org + ' · ' + r.when, x0, up + 36);
  });
  return tex(c);
}

// ---------------------------------------------------------------- build
export async function build(w, ctx){
  T = ctx.THREE;
  try { await Promise.all(['500 64px Newsreader', '700 64px "Inria Sans"', '400 64px "Inria Sans"'].map((f) => document.fonts.load(f))); } catch (e) {}
  materials();
  const S = w.scene;
  S.background = new T.Color(0x1d0f17);
  S.fog = new T.Fog(0x1d0f17, 16, 34);
  S.environmentIntensity = .55;
  S.add(new T.HemisphereLight(0xfff1ea, 0x3a1d2d, .55));
  const key = new T.DirectionalLight(0xfff0e6, 1.5);
  key.castShadow = !ctx.LOW; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .02;
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: .5, far: 30 });
  S.add(key, key.target); w.key = key; w.keyOff = new T.Vector3(-3, 7, 6);

  const view = ctx.view, C = careers();
  const roles = [...view.querySelectorAll('#s-exp-jobs .role')];
  const side = [...view.querySelectorAll('#s-exp-side .role')];
  const scopeItems = lines((sec('exp-scope') || {}).items).map((l) => l.split('|').map((x) => x.trim()));
  const sideItems = lines((sec('exp-side') || {}).items).map((l) => l.split('|').map((x) => x.trim()));

  const GAP = 7.2; let X = 0; const beats = [];
  const stationCam = (x, o = {}) => ({ cam: [x - (o.dx != null ? o.dx : .25), o.cy || 1.6, o.cz || 1.7], look: [x + (o.lx || 0), o.ly || 1.3, o.lz != null ? o.lz : -1.9], fov: o.fov || 50, wide: o.wide || 2.6 });
  const total = 3 + roles.length + 1 + Math.max(1, side.length);
  hall(S, total * GAP + 26);

  // entrance: the title on the wall
  const firstYear = C.length ? Math.floor(C[0].a) : '';
  const sign = new T.Group(); sign.position.set(X, 0, -3.18); S.add(sign);
  quad(sign, 4.2, 1.5, face(label({ w: 2048, h: 732, bg: PAL.plum, fg: '#fbeee8', accent: PAL.roseHi, kicker: 'Sk Nayem Uddin', title: 'Career Journey', body: [firstYear + ' to today · ' + (C.length || roles.length) + ' roles'], size: 200, pad: 110 }), { emissive: .25 }), 0, 2.7, .01);
  add(sign, B(4.3, .04, .04), M.rose, 0, 1.93, .02); add(sign, B(4.3, .04, .04), M.rose, 0, 3.47, .02);
  spot(S, X, 1.4, new T.Vector3(X, 2.6, -3.2));
  beats.push({ el: view.querySelector('#s-exp-title'), cam: [X + 2.4, 2.3, 4.6], look: [X + .3, 2.3, -3.2], fov: 50, wide: 4.8 });
  X += GAP;

  // timeline wall
  if (C.length){
    const tw = new T.Group(); tw.position.set(X, 0, -3.18); S.add(tw);
    add(tw, RB(5.6, 1.6, .06, .02), M.rose, 0, 2.1, .02);
    quad(tw, 5.5, 1.48, face(timelineTexture(C), { r: .7 }), 0, 2.1, .056);
    spot(S, X - 1.4, 1.2, new T.Vector3(X - 1.4, 2.1, -3.2)); spot(S, X + 1.4, 1.2, new T.Vector3(X + 1.4, 2.1, -3.2));
    beats.push({ el: view.querySelector('#s-exp-career'), cam: [X, 2.05, 3.4], look: [X, 2.0, -3.2], fov: 44, wide: 5.9 });
    X += GAP;
  }

  // one station per role, in page order
  roles.forEach((el) => {
    const title = (el.querySelector('h3') || {}).textContent || '', org = ((el.querySelector('.org') || {}).textContent || '').trim(), when = ((el.querySelector('time') || {}).textContent || '').trim();
    const st = new T.Group(); st.position.set(X, 0, -1.6); S.add(st);
    const o = org.toLowerCase();
    if (/bukhari/.test(o)){
      desk(st);
      laptop(st, ui('IBT Task Tracker', 'tracker'), -.15, .785, .05, .1);
      files(st, .52, .785, .1, ['Procurement SOP', 'MC minutes', 'Comparative statement', 'Purchase orders'], -.2);
      buildingModel(st, -.5, .785, -.12, .25);
      nameplate(st, title, org.split(',')[0], .2, .785, .3);
      // a chair, pulled out
      const ch = new T.Group(); ch.position.set(.1, 0, .75); ch.rotation.y = Math.PI + .25; st.add(ch);
      add(ch, RB(.5, .07, .48, .03), M.matte, 0, .47, 0); add(ch, RB(.5, .55, .06, .03), M.matte, 0, .78, -.22, .12); add(ch, CY(.03, .03, .4, 12), M.alu, 0, .25, 0); add(ch, CY(.28, .28, .03, 24), M.alu, 0, .04, 0);
    } else if (/tectesla/.test(o)){
      plinth(st, 1.5, .38, .8); automationPanel(st);
    } else if (/youthbees/.test(o)){
      plinth(st, 1.6, .75, .8);
      monitor(st, ui('IT support', 'tickets'), -.15, .75, -.12, .12);
      keyboard(st, -.12, .75, .18, .1);
      networkSwitch(st, .5, .75, -.1);
    } else {
      const a = new T.Group(); a.position.set(-.8, 0, 0); st.add(a); plinth(a, 1.1, .75, .7);
      const pt = new T.Group(); pt.position.set(-.1, .75, 0); a.add(pt); posTerminal(pt, ui('Point of Sale', 'pos'));
      const b = new T.Group(); b.position.set(.85, 0, 0); st.add(b); plinth(b, 1, .75, .7);
      monitor(b, ui('MIS report', 'report'), 0, .75, -.08, -.1);
      add(b, RB(.3, .05, .22, .004), M.paper, .3, .775, .18, 0, .3);
      floorPlaque(S, 'Point of Sale', X - .8, -.6); floorPlaque(S, 'MIS', X + .85, -.6);
    }
    floorPlaque(S, when, X, .1);
    const cap = new T.Group(); cap.position.set(X, 0, -3.18); S.add(cap);
    add(cap, RB(2.5, .78, .05, .02), M.rose, 0, 2.55, .02);
    quad(cap, 2.42, .7, face(label({ w: 1600, h: 460, bg: PAL.plum, fg: '#fbeee8', accent: PAL.roseHi, kicker: when, title, body: [org], size: 92, pad: 60 }), { emissive: .22, r: .5 }), 0, 2.55, .048);
    spot(S, X, .6, new T.Vector3(X, .8, -1.6));
    beats.push({ el, ...stationCam(X, /bukhari/.test(o) ? { cy: 1.8, ly: 1.2 } : (/youthbees|tectesla/.test(o) ? {} : { wide: 3.2 })) });
    X += GAP;
  });

  // management scope: a table for the team, and the six areas on the wall
  {
    const st = new T.Group(); st.position.set(X, 0, -1.2); S.add(st);
    const top = new T.Mesh(CY(1, 1, .05, 64), M.walnut); top.scale.set(1.5, 1, .75); top.position.y = .75; top.castShadow = top.receiveShadow = true; st.add(top);
    add(st, CY(.18, .3, .72, 24), M.black, 0, .36, 0);
    const n = 10;
    for (let i = 0; i < n; i++){
      const a = i / n * Math.PI * 2, cx = Math.cos(a) * 1.85, cz = Math.sin(a) * 1.02;
      const ch = new T.Group(); ch.position.set(cx, 0, cz); ch.rotation.y = -a - Math.PI / 2; st.add(ch);
      add(ch, RB(.44, .06, .42, .02), M.plum, 0, .46, 0); add(ch, RB(.44, .42, .05, .02), M.plum, 0, .72, .2, -.1);
      [[-.18, -.17], [.18, -.17], [-.18, .17], [.18, .17]].forEach((c) => add(ch, CY(.012, .012, .44, 8), M.rose, c[0], .22, c[1]));
    }
    files(st, -.4, .775, 0, ['Report to the Management Committee'], .2);
    laptop(st, ui('IBT Task Tracker', 'tracker'), .45, .775, .05, -.4);
    const wp = new T.Group(); wp.position.set(X, 0, -3.18); S.add(wp);
    const [c, g] = cv(2400, 1100); g.fillStyle = '#f6eff1'; g.fillRect(0, 0, 2400, 1100);
    g.fillStyle = PAL.plum; g.font = `500 76px ${SERIF}`; g.textBaseline = 'top'; g.fillText('Management scope', 80, 60);
    scopeItems.slice(0, 6).forEach((it, i) => {
      const x = 80 + (i % 3) * 760, y = 230 + Math.floor(i / 3) * 420;
      g.fillStyle = '#efe0e7'; g.beginPath(); g.roundRect(x - 20, y - 20, 720, 380, 18); g.fill();
      g.fillStyle = PAL.ink; g.font = `700 44px ${SANS}`; g.fillText(it[0] || '', x + 10, y + 10);
      g.font = `400 34px ${SANS}`; g.fillStyle = '#5a3a4a'; let yy = y + 80; wrap(g, it[1] || '', 650).slice(0, 6).forEach((l) => { g.fillText(l, x + 10, yy); yy += 46; });
    });
    add(wp, RB(4.6, 2.12, .06, .02), M.rose, 0, 2.35, .02);
    quad(wp, 4.5, 2.04, face(tex(c), { r: .7 }), 0, 2.35, .056);
    spot(S, X - 1, 1.5, new T.Vector3(X, .8, -1.2)); spot(S, X + 1.2, 1.2, new T.Vector3(X + 1.2, 2.3, -3.2));
    beats.push({ el: view.querySelector('#s-exp-scope'), cam: [X - .4, 3.2, 3.6], look: [X, 1.15, -2], fov: 48, wide: 4.4 });
    X += GAP;
  }

  // affiliations: an engraved plaque for each organisation
  {
    const n = Math.max(1, sideItems.length), sp = 1.7;
    sideItems.forEach((it, i) => {
      const px = X + (i - (n - 1) / 2) * sp;
      const pl = new T.Group(); pl.position.set(px, 0, -3.18); S.add(pl);
      add(pl, RB(1.3, 1.6, .06, .02), M.rose, 0, 2.1, .02);
      quad(pl, 1.18, 1.48, face(label({ w: 700, h: 880, bg: PAL.plum, fg: '#fbeee8', accent: PAL.roseHi, kicker: it[0] || '', title: it[2] || '', body: [it[1] || ''], size: 70, pad: 52 }), { emissive: .18, r: .5 }), 0, 2.1, .056);
      spot(S, px, 1.2, new T.Vector3(px, 2.1, -3.2));
    });
    beats.push({ el: view.querySelector('#s-exp-side'), cam: [X, 2.1, 3.4], look: [X, 2.0, -3.2], fov: 46, wide: n * sp + .2 });
  }

  // fewer draw calls: merge everything that never moves, material by material
  merge(S);
  w.beats = beats.filter((b) => b.el);
}

function merge(scene){
  const groups = new Map(), drop = [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.keep || !o.parent) return;
    const k = o.material.uuid; if (!groups.has(k)) groups.set(k, { mat: o.material, geos: [] });
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    ['uv1', 'uv2', 'tangent', 'color'].forEach((a) => g.deleteAttribute(a));
    if (!g.attributes.uv) g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(o.matrixWorld); groups.get(k).geos.push(g); drop.push(o);
  });
  drop.forEach((o) => o.parent.remove(o));
  groups.forEach(({ mat, geos }) => {
    const m = new T.Mesh(mergeGeometries(geos, false), mat); m.castShadow = m.receiveShadow = true; scene.add(m);
  });
}
