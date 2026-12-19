// Stage 05, Impact: systems, people and work add up to an institution that serves. Stepped terraces open
// towards the viewer, rows of slender columns, an open pavilion standing in a still pool (a flat roof with an
// open centre, no dome), and a line of light rising from its centre into the night, echoing the opening's
// rocket. One lantern for each of the Trust's programmes and sessions. The totals are the Trust's own results,
// read from its programme records (data.json, "programmes"), never written into this file.
import { THREE, ss, clamp } from '../engine/util.js';
import { rnd, jit, setSeed } from '../engine/util.js';
import { mergeGeometries as mergeRaw } from '../vendor/BufferGeometryUtils.js';
// merge shapes of mixed kinds (some indexed, some not) into one geometry
const mergeGeometries = (list) => mergeRaw(list.some(g => !g.index) ? list.map(g => g.index ? g.toNonIndexed() : g) : list);

export const IC = new THREE.Vector3(46, 0, 0);   // the terraces' centre
const LEVELS = [[3.4, 4.6, .28], [4.6, 5.8, .56], [5.8, 7.0, .84], [7.0, 8.1, 1.12]];   // inner radius, outer radius, height
const A0 = -.35, A1 = Math.PI + .35;   // the terraces wrap the back and sides; the front stays open

const fmt = (n) => Number(n).toLocaleString('en-US');
const month = (ym) => { const [y, m] = String(ym || '').split('-'); const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m - 1]; return M ? M + ' ' + y : ''; };

export const impact = {
  id: '05', name: 'Impact',
  build(E){
    const S = E.scene, T = E.T, U = E.U, P = E.prog;
    setSeed(71);
    const stone = new THREE.MeshStandardMaterial({ color: 0x33202a, metalness: .4, roughness: .5, envMapIntensity: 1.3 });
    const rose = new THREE.MeshStandardMaterial({ color: 0xd9a08a, metalness: 1, roughness: .22, envMapIntensity: 1.4 });
    const bronze = new THREE.MeshStandardMaterial({ color: 0xc98d72, metalness: .75, roughness: .3, envMapIntensity: 1.8 });

    // terraces: annular sectors stepping up and back, each with a rose-gold nosing on its front edge
    const ter = [], nos = [];
    const sector = (r0, r1, h) => {
      const sh = new THREE.Shape();
      sh.absarc(0, 0, r1, A0, A1, false); sh.absarc(0, 0, r0, A1, A0, true);
      return new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 64 }).rotateX(-Math.PI / 2).translate(IC.x, 0, IC.z);
    };
    LEVELS.forEach(([r0, r1, h]) => {
      ter.push(sector(r0, r1, h));
      const c = new THREE.EllipseCurve(0, 0, r0, r0, A0, A1, false), pts = c.getPoints(80).map(p => new THREE.Vector3(IC.x + p.x, h + .004, IC.z - p.y));
      nos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, .01, 4, false));
    });
    const terM = new THREE.Mesh(mergeGeometries(ter), stone);
    terM.castShadow = terM.receiveShadow = !!T.shadow; S.add(terM);

    // the pool and the pavilion's platform, with rose-gold rims
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.9, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x07040a, metalness: 1, roughness: .07, envMapIntensity: 1.3 }));
    pool.position.set(IC.x, .02, IC.z); S.add(pool);
    nos.push(new THREE.TorusGeometry(2.9, .02, 6, 160).rotateX(Math.PI / 2).translate(IC.x, .025, IC.z), new THREE.TorusGeometry(1.42, .016, 6, 120).rotateX(Math.PI / 2).translate(IC.x, .1, IC.z));
    S.add(new THREE.Mesh(mergeGeometries(nos), rose));
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.48, .1, 72).translate(IC.x, .05, IC.z), stone); plat.receiveShadow = !!T.shadow; S.add(plat);

    // the open pavilion: twelve slender columns, a thin flat roof with an open centre for the light
    const cols = [];
    for (let i = 0; i < 12; i++){ const a = i / 12 * Math.PI * 2; cols.push(new THREE.CylinderGeometry(.035, .04, 2.0, 10).translate(IC.x + Math.cos(a) * 1.18, 1.1, IC.z + Math.sin(a) * 1.18)); }
    const roof = new THREE.Mesh(new THREE.RingGeometry(.42, 1.42, 72, 1).rotateX(-Math.PI / 2), bronze);
    roof.position.set(IC.x, 2.1, IC.z);
    const roofUnder = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.42, .06, 72, 1, true).translate(IC.x, 2.07, IC.z), bronze);
    const pav = new THREE.Mesh(mergeGeometries(cols), bronze);
    [pav, roof, roofUnder].forEach(m => { m.castShadow = !!T.shadow; S.add(m); });
    E.contact(IC.x, IC.z, 3.4, 3.4);

    // rows of slender columns along the back of each terrace
    const spots = [];
    LEVELS.forEach(([r0, r1, h], li) => {
      const n = Math.round((T.scale < .5 ? 14 : 22) + li * 4), r = r1 - .22;
      for (let i = 0; i <= n; i++){ const a = A0 + .08 + (A1 - A0 - .16) * i / n; spots.push([IC.x + Math.cos(a) * r, h, IC.z - Math.sin(a) * r, 1.3 + li * .25]); }
    });
    const colM = new THREE.InstancedMesh(new THREE.CylinderGeometry(.028, .034, 1, 8).translate(0, .5, 0), bronze, spots.length);
    const m4 = new THREE.Matrix4();
    spots.forEach(([x, y, z, h], i) => { m4.makeScale(1, h, 1).setPosition(x, y, z); colM.setMatrixAt(i, m4); });
    colM.castShadow = !!T.shadow; S.add(colM);

    // one lantern for each programme and session the Trust has held, set out along the terraces
    const total = (P && +P.count) || 0;
    E.lantN = total;
    E.lant = new THREE.InstancedMesh(new THREE.CylinderGeometry(.028, .028, .07, 8).translate(0, .035, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), Math.max(1, total));
    E.lantPos = [];
    const per = LEVELS.map(([r0, r1]) => (r1 - r0) > 0 ? 1 : 0);
    let i = 0;
    for (let li = 0; li < LEVELS.length && i < total; li++){
      const [r0, r1, h] = LEVELS[li], rows = 2, cap = Math.ceil(total / LEVELS.length);
      for (let j = 0; j < cap && i < total; j++, i++){
        const row = j % rows, a = A0 + .06 + (A1 - A0 - .12) * (Math.floor(j / rows) + .5 * row) / Math.ceil(cap / rows);
        const r = r0 + .3 + row * .35;
        E.lantPos.push([IC.x + Math.cos(a) * r, h + .002, IC.z - Math.sin(a) * r]);
      }
    }
    E.lant.frustumCulled = false; S.add(E.lant);
    E.lantLit = -1;

    // the rising light: a bright core and a soft glow, from the pavilion's open centre up into the sky
    E.beamU = { uTop: { value: 0 }, uBoost: U.boost, uTime: U.time };
    const beamMat = (w, k) => new THREE.ShaderMaterial({ uniforms: E.beamU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `#define K ${k}
        uniform float uTop, uBoost, uTime; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){ float y = vUv.y; if (y > uTop) discard;
          float edge = pow(abs(dot(normalize(vN), normalize(vV))), ${w});
          float head = smoothstep(uTop - .04, uTop, y) * step(uTop, .999);
          float a = edge * (1. - y * .6) * (1. + head * 2.) * (.9 + .1 * sin(uTime * 2. + y * 40.)) * K;
          gl_FragColor = vec4(vec3(1., .86, .92) * a * uBoost, 1.); }` });
    const H = 46;
    E.beam = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, H, 12, 1, true).translate(IC.x, H / 2 + .1, IC.z), beamMat('1.5', '.9'));
    E.glow = new THREE.Mesh(new THREE.CylinderGeometry(.2, .12, H, 24, 1, true).translate(IC.x, H / 2 + .1, IC.z), beamMat('5.0', '.22'));
    [E.beam, E.glow].forEach(m => { m.frustumCulled = false; m.renderOrder = 12; S.add(m); });
    // its reflection: a soft streak across the pool towards the viewer
    E.streak = new THREE.Mesh(new THREE.PlaneGeometry(.5, 2.8).rotateX(-Math.PI / 2).translate(IC.x, .03, IC.z + 1.5), new THREE.ShaderMaterial({ uniforms: E.beamU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform float uTop, uBoost; varying vec2 vUv; void main(){ float a = smoothstep(.5, 0., abs(vUv.x - .5)) * smoothstep(0., .9, vUv.y) * smoothstep(0., .1, uTop) * .22; gl_FragColor = vec4(vec3(1., .84, .9) * a * uBoost, 1.); }` }));
    S.add(E.streak);
  },

  update(E, k){
    const S = k.S;
    E.beamU.uTop.value = ss(.86, .95, S);
    // the lanterns light one by one as the camera arrives
    const lit = Math.round(E.lantN * ss(.85, .95, S));
    if (lit !== E.lantLit){
      E.lantLit = lit;
      const m4 = E.m4i || (E.m4i = new THREE.Matrix4()), col = E.coli || (E.coli = new THREE.Color());
      E.lantPos.forEach(([x, y, z], i) => { const on = i < lit; m4.makeScale(on ? 1 : .001, on ? 1 : .001, on ? 1 : .001).setPosition(x, y, z); E.lant.setMatrixAt(i, m4); E.lant.setColorAt(i, col.set(0xffd6e6).multiplyScalar(E.T.bloom ? 1.8 : 1.2)); });
      E.lant.instanceMatrix.needsUpdate = true; if (E.lant.instanceColor) E.lant.instanceColor.needsUpdate = true;
    }
  },

  active: (k) => k.S > .89,
  probe(E){ return E.ray.ray.distanceSqToPoint(E.pavTop || (E.pavTop = new THREE.Vector3(IC.x, 1.2, IC.z))) < 1.7 ? 1 : null; },
  respond(E, on, hit){
    const P = E.prog;
    if (on && hit && P){
      E.wantTip('Imam Bukhari Trust, Nov 2023 to ' + month(P.through),
        fmt(P.count) + ' programmes and sessions, ' + fmt(P.attendance) + ' recorded attendances: ' + fmt(P.inperson) + ' in person, ' + fmt(P.online) + ' online. The Trust\'s results, coordinated within my operations role.',
        (E.tipAt5 || (E.tipAt5 = new THREE.Vector3())).set(IC.x - 1.6, 1.4, IC.z));
      return true;
    }
    return false;
  },

  text: (k) => ss(.89, .93, k.S),
  railFrom: .84,
  range: [.76, 1.01],
  warmAt: [.9, 1]
};
