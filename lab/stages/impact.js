// Stage 05, Impact: systems, people and work add up to an institution that serves. Four stepped terraces wrap
// an open pavilion standing in a pool (twelve slender columns, a flat ring roof open at the centre: no dome).
// The four lanes of work arrive as four channels of light, one onto each terrace; as each channel draws along
// its terrace it lights the lanterns beside it, one lantern for each programme and session the Trust has held.
// Then the light gathers across the water to the pavilion and rises from its open centre into the night,
// echoing the rocket of the opening. The totals are the Trust's own results, read from its programme records
// (data.json, "programmes"); the lanterns stand for programmes and sessions, never for attendees.
import { THREE, ss, clamp } from '../engine/util.js';
import { rnd, setSeed } from '../engine/util.js';
import { makeThread } from '../engine/thread.js';
import { materialTextures, rep } from '../engine/textures.js';
import { Reflector } from '../vendor/Reflector.js';
import { mergeGeometries as mergeRaw } from '../vendor/BufferGeometryUtils.js';
const mergeGeometries = (list) => mergeRaw(list.some(g => !g.index) ? list.map(g => g.index ? g.toNonIndexed() : g) : list);

export const IC = new THREE.Vector3(46, 0, 0);   // the terraces' centre
// inner radius, outer radius, top height of each terrace (steps of 18 cm)
const LEVELS = [[3.75, 4.95, .18], [4.95, 6.15, .36], [6.15, 7.35, .54], [7.35, 8.45, .72]];
const A0 = -.32, A1 = Math.PI + .32;   // the terraces wrap the back and sides; the front stays open
const POOL = 3.3, PLAT = 2.15, PAV = 1.75, COLH = 2.8, ROOF0 = .65, ROOF1 = 2.1, BEAM = 20;
// the four channels: lane i of stage 04 feeds terrace 3 - i (so the paths never cross)
export const terraceStart = (li) => { const [r0, r1, h] = LEVELS[li], r = (r0 + r1) / 2; return new THREE.Vector3(IC.x + Math.cos(A1) * r, h + .012, IC.z - Math.sin(A1) * r); };

// the pool's water: the mirror image, shifted by two layers of slow ripples, a little darker than the world
const WATER = {
  name: 'PoolWater',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tNormal: { value: null }, uTime: { value: 0 } },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec2 vU2;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main(){ vUv = textureMatrix * vec4(position, 1.); vU2 = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    #include <logdepthbuf_vertex>
    }`,
  fragmentShader: `uniform vec3 color; uniform sampler2D tDiffuse; uniform sampler2D tNormal; uniform float uTime; varying vec4 vUv; varying vec2 vU2;
    #include <logdepthbuf_pars_fragment>
    void main(){
    #include <logdepthbuf_fragment>
      vec2 q = vU2 * 4.;
      vec2 d = (texture2D(tNormal, q + vec2(uTime * .012, uTime * .008)).xy + texture2D(tNormal, q * 1.7 - vec2(uTime * .009, -uTime * .011)).xy) - 1.;
      vec4 p = vUv; p.xy += d * .04 * p.w;
      vec3 refl = texture2DProj(tDiffuse, p).rgb;
      float edge = smoothstep(.5, .44, length(vU2 - .5));
      gl_FragColor = vec4(refl * color * (.55 + .2 * edge) + vec3(.01, .007, .009), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`
};
const fmt = (n) => Number(n).toLocaleString('en-US');
const month = (ym) => { const [y, m] = String(ym || '').split('-'); const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m - 1]; return M ? M + ' ' + y : ''; };
// a turned column: base, slightly tapering shaft, capital (height 1, scaled per use)
function columnProfile(h, r){
  const p = [[0, 0], [r * 1.8, 0], [r * 1.8, h * .035], [r * 1.25, h * .05], [r * 1.05, h * .07], [r, h * .5], [r * .92, h * .93], [r * 1.5, h * .955], [r * 1.65, h * .975], [r * 1.65, h], [0, h]];
  return p.map(([x, y]) => new THREE.Vector2(x, y));
}

export const impact = {
  id: '05', name: 'Impact',
  build(E){
    const S = E.scene, T = E.T, U = E.U, P = E.prog, lite = T.scale < .5;
    setSeed(71);
    // materials with real surface detail: honed stone (mottling, grain, worn spots), brushed bronze with patina
    const MT = materialTextures(lite);
    const stoneSet = (k) => ({ map: rep(MT.stone.map, k), bumpMap: rep(MT.stone.bump, k), roughnessMap: rep(MT.stone.rough, k) });
    const stone = new THREE.MeshStandardMaterial({ color: 0x6a5560, metalness: .06, roughness: .95, bumpScale: 1.4, envMapIntensity: 1.5, ...stoneSet(.35) });
    const stoneLight = new THREE.MeshStandardMaterial({ color: 0x8c737b, metalness: .05, roughness: .9, bumpScale: 1.2, envMapIntensity: 1.4, ...stoneSet(1.6) });
    const brushed = (k) => ({ map: rep(MT.metal.map, 1, k), roughnessMap: rep(MT.metal.rough, 1, 1) });
    const bronze = new THREE.MeshStandardMaterial({ color: 0xd99a7e, metalness: .92, roughness: .55, envMapIntensity: 1.9, ...brushed(2) });
    const bronzeDark = new THREE.MeshStandardMaterial({ color: 0x9a6552, metalness: .9, roughness: .62, envMapIntensity: 1.6, ...brushed(1) });

    // terraces: annular sectors stepping up and back, with bronze nosings; a paved approach from the front
    const ter = [], nos = [], pave = [];
    const sector = (r0, r1, h) => {
      const sh = new THREE.Shape();
      sh.absarc(0, 0, r1, A0, A1, false); sh.absarc(0, 0, r0, A1, A0, true);
      return new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 72 }).rotateX(-Math.PI / 2).translate(IC.x, 0, IC.z);
    };
    LEVELS.forEach(([r0, r1, h]) => {
      ter.push(sector(r0, r1, h));
      const c = new THREE.EllipseCurve(0, 0, r0, r0, A0, A1, false), pts = c.getPoints(90).map(p => new THREE.Vector3(IC.x + p.x, h + .006, IC.z - p.y));
      nos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 140, .016, 5, false));
    });
    const terM = new THREE.Mesh(mergeGeometries(ter), stone);
    terM.castShadow = terM.receiveShadow = !!T.shadow; S.add(terM);
    // the approach: a pale stone walk from the front to the pool's edge, with bronze edges
    pave.push(new THREE.BoxGeometry(1.4, .04, 4.2).translate(IC.x, .02, IC.z + POOL + 2.1));
    nos.push(new THREE.BoxGeometry(.03, .05, 4.2).translate(IC.x - .72, .025, IC.z + POOL + 2.1), new THREE.BoxGeometry(.03, .05, 4.2).translate(IC.x + .72, .025, IC.z + POOL + 2.1));
    S.add(new THREE.Mesh(mergeGeometries(pave), stoneLight));

    // the pool (dark water) and the pavilion's stone platform, with bronze rims
    // the pool: on capable machines a true mirror of the pavilion, terraces and light, broken by slow ripples;
    // elsewhere dark water with a moving ripple normal map
    E.poolNorm = rep(MT.water, 3);
    let pool;
    if (T.mirror){
      const w = Math.min(1600, innerWidth * Math.min(devicePixelRatio, T.dpr) * .5);
      pool = new Reflector(new THREE.CircleGeometry(POOL, 120), { textureWidth: w, textureHeight: w * innerHeight / innerWidth, color: 0x8a7a82, shader: WATER, multisample: 0 });
      pool.material.uniforms.tNormal.value = E.poolNorm; pool.material.uniforms.uTime = U.time;
      pool.rotation.x = -Math.PI / 2; pool.position.set(IC.x, .02, IC.z);
    } else {
      pool = new THREE.Mesh(new THREE.CircleGeometry(POOL, 120).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0a070b, metalness: .9, roughness: .12, envMapIntensity: 1.4, normalMap: E.poolNorm, normalScale: new THREE.Vector2(.35, .35) }));
      pool.position.set(IC.x, .02, IC.z);
    }
    S.add(pool);
    nos.push(new THREE.TorusGeometry(POOL, .024, 8, 180).rotateX(Math.PI / 2).translate(IC.x, .03, IC.z), new THREE.TorusGeometry(PLAT, .022, 8, 140).rotateX(Math.PI / 2).translate(IC.x, .16, IC.z));
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(PLAT, PLAT + .06, .16, 96).translate(IC.x, .08, IC.z), stoneLight); plat.receiveShadow = plat.castShadow = !!T.shadow; S.add(plat);
    S.add(new THREE.Mesh(mergeGeometries(nos), bronze));

    // the pavilion: twelve turned bronze columns, a thick flat ring roof with a fascia, open at the centre
    const colG = new THREE.LatheGeometry(columnProfile(COLH, .058), 14);
    const cols = [];
    for (let i = 0; i < 12; i++){ const a = i / 12 * Math.PI * 2 + Math.PI / 12; cols.push(colG.clone().translate(IC.x + Math.cos(a) * PAV, .16, IC.z + Math.sin(a) * PAV)); }
    const rs = new THREE.Shape(); rs.absarc(0, 0, ROOF1, 0, Math.PI * 2, false); const hole = new THREE.Path(); hole.absarc(0, 0, ROOF0, 0, Math.PI * 2, true); rs.holes.push(hole);
    const roofG = new THREE.ExtrudeGeometry(rs, { depth: .12, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 2, curveSegments: 96 }).rotateX(-Math.PI / 2).translate(IC.x, .16 + COLH, IC.z);
    const pav = new THREE.Mesh(mergeGeometries([...cols]), bronze);
    const roof = new THREE.Mesh(roofG, bronzeDark);
    const fascia = new THREE.Mesh(new THREE.TorusGeometry(ROOF1 + .01, .02, 6, 140).rotateX(Math.PI / 2).translate(IC.x, .16 + COLH + .06, IC.z), bronze);
    [pav, roof, fascia].forEach(m => { m.castShadow = !!T.shadow; m.receiveShadow = !!T.shadow; S.add(m); });
    E.contact(IC.x, IC.z, 4.6, 4.6);

    // rows of slender turned columns along the back of each terrace, a little taller on each higher terrace
    const tcol = new THREE.LatheGeometry(columnProfile(1, .03), 8);
    const spots = [];
    LEVELS.forEach(([r0, r1, h], li) => {
      const n = Math.round((lite ? 8 : 12) + li * (lite ? 2 : 4)), r = r1 - .2;
      for (let i = 0; i <= n; i++){ const a = A0 + .06 + (A1 - A0 - .12) * i / n; spots.push([IC.x + Math.cos(a) * r, h, IC.z - Math.sin(a) * r, 1.35 + li * .22]); }
    });
    const colM = new THREE.InstancedMesh(tcol, bronze, spots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
    spots.forEach(([x, y, z, h], i) => { m4.compose(ps.set(x, y, z), q, sc.set(1 + h * .12, h, 1 + h * .12)); colM.setMatrixAt(i, m4); });
    colM.castShadow = !!T.shadow; S.add(colM);

    // the lanterns: one for each programme and session, set along the terraces beside each terrace's channel.
    // Each is a small object: a bronze foot and stem carrying a frosted-glass light; a warm pool of light below.
    const total = (P && +P.count) || 0;
    E.lantN = total;
    const mids = LEVELS.map(([r0, r1]) => (r0 + r1) / 2), sum = mids.reduce((a, b) => a + b, 0);
    const per = mids.map(m => Math.floor(total * m / sum)); per[3] += total - per.reduce((a, b) => a + b, 0);
    E.lantPos = [];   // [x, y, z, level, progress along the terrace 0..1]
    LEVELS.forEach(([r0, r1, h], li) => {
      const n = per[li], rows = 2, cols = Math.ceil(n / rows);
      for (let j = 0; j < n; j++){
        const row = j % rows, c = Math.floor(j / rows), u = (c + .5 + row * .5) / (cols + .5);
        const a = A1 - .1 - (A1 - A0 - .2) * u, r = r0 + .28 + row * .52;
        E.lantPos.push([IC.x + Math.cos(a) * r, h, IC.z - Math.sin(a) * r, li, u]);
      }
    });
    const N = Math.max(1, total);
    const foot = mergeGeometries([new THREE.CylinderGeometry(.06, .072, .026, 16).translate(0, .013, 0), new THREE.CylinderGeometry(.045, .06, .012, 16).translate(0, .032, 0), new THREE.CylinderGeometry(.01, .01, .1, 8).translate(0, .085, 0), new THREE.CylinderGeometry(.045, .032, .02, 16).translate(0, .14, 0)]);
    E.lantFoot = new THREE.InstancedMesh(foot, bronze, N);
    E.lantHead = new THREE.InstancedMesh(new THREE.SphereGeometry(.055, 16, 12).scale(1, 1.25, 1).translate(0, .2, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), N);
    E.lantPool = new THREE.InstancedMesh(new THREE.PlaneGeometry(.8, .8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: E.blob2 || (E.blob2 = E.glowTex()), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff }), N);
    E.lantPos.forEach(([x, y, z], i) => {
      m4.makeTranslation(x, y, z); E.lantFoot.setMatrixAt(i, m4); E.lantHead.setMatrixAt(i, m4);
      m4.makeTranslation(x, y + .006, z); E.lantPool.setMatrixAt(i, m4);
    });
    E.lantHead.setColorAt(0, new THREE.Color()); E.lantPool.setColorAt(0, new THREE.Color());
    [E.lantFoot, E.lantHead, E.lantPool].forEach(m => { m.frustumCulled = false; S.add(m); });
    E.lantFoot.castShadow = !!T.shadow;

    // the four channels along the terraces: each draws from the left end of its terrace to the right,
    // lighting the lanterns it passes (slots 0-3); and a ring of light that gathers across the water (slot 4)
    const chans = LEVELS.map(([r0, r1, h], li) => {
      const c = new THREE.EllipseCurve(0, 0, (r0 + r1) / 2, (r0 + r1) / 2, A1, A0, true);
      return { curve: new THREE.CatmullRomCurve3(c.getPoints(120).map(p => new THREE.Vector3(IC.x + p.x, h + .012, IC.z - p.y))), k: li };
    });
    // the channels arriving from the four decks of stage 04 (slots 4-7): deck i's end to the start of terrace 3 - i
    [[2.5, .42], [.85, .95], [-.85, 1.48], [-2.5, 2.0]].forEach(([z, y], li) => {
      const ts = terraceStart(3 - li), X1 = 36.4;
      chans.push({ k: 4 + li, r: .016, curve: new THREE.CatmullRomCurve3([
        new THREE.Vector3(X1 + .02, y - .06, z), new THREE.Vector3(X1 + .55, y * .3, z), new THREE.Vector3(X1 + 1.3, .014, z * .85 + ts.z * .15),
        new THREE.Vector3(ts.x - 1.6, .014, ts.z + .2), new THREE.Vector3(ts.x - .45, ts.y * .7, ts.z + .05), ts], false, 'centripetal') });
    });
    const th = makeThread(E, chans, { radius: .014, base: .16, width: .03, color: 0xffcbb4, segments: 200 });
    E.chanU = th.U;
    E.chan = new THREE.Mesh(mergeGeometries(th.geos), th.mat); E.chan.renderOrder = 6; S.add(E.chan);

    // the water: slow rings, the light gathering towards the pavilion, and the rising light's reflection
    E.poolU = { uTime: U.time, uBoost: U.boost, uOn: { value: 0 }, uConv: { value: 0 }, uBeam: { value: 0 } };
    E.water = new THREE.Mesh(new THREE.CircleGeometry(POOL - .02, 120).rotateX(-Math.PI / 2).translate(IC.x, .028, IC.z), new THREE.ShaderMaterial({
      uniforms: E.poolU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vP; void main(){ vP = (uv - .5) * ${(2 * (POOL - .02)).toFixed(3)}; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform float uTime, uBoost, uOn, uConv, uBeam; varying vec2 vP;
        void main(){
          float r = length(vP);
          float edge = smoothstep(${POOL.toFixed(2)}, ${(POOL - .25).toFixed(2)}, r) * smoothstep(${PLAT.toFixed(2)}, ${(PLAT + .25).toFixed(2)}, r);
          float rings = pow(.5 + .5 * sin(r * 6.5 - uTime * .55), 10.) * .038;
          float rc = mix(${POOL.toFixed(2)}, ${PLAT.toFixed(2)}, uConv), conv = exp(-pow((r - rc) / .09, 2.)) * step(.001, uConv) * step(uConv, .999) * 1.4;
          float wob = .1 + .05 * sin(vP.y * 2.6 + uTime * .9);
          float streak = exp(-pow((vP.x + .04 * sin(vP.y * 5. + uTime * 1.3)) / wob, 2.)) * smoothstep(-${PLAT.toFixed(2)}, -${POOL.toFixed(2)}, vP.y) * uBeam * .55;
          float a = (rings * uOn + conv + streak) * edge;
          gl_FragColor = vec4(vec3(1., .82, .74) * a * uBoost, 1.); }` }));
    E.water.renderOrder = 5; S.add(E.water);

    // the rising light: a narrow bright core inside a tapered, translucent volume that breathes, with dust
    E.beamU = { uTop: { value: 0 }, uBoost: U.boost, uTime: U.time, uB: { value: 1 } };
    const y0 = .16 + COLH * .25;
    const beamMat = (core) => new THREE.ShaderMaterial({ uniforms: E.beamU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vA; void main(){ vUv = uv; vA = atan(position.z, position.x - ${IC.x.toFixed(1)}); vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uTop, uBoost, uTime, uB; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vA;
        void main(){ float y = vUv.y; if (y > uTop) discard;
          float face = abs(dot(normalize(vN), normalize(vV)));
          float head = smoothstep(uTop - .05, uTop, y) * step(uTop, .995);
          float fade = pow(1. - y, ${core ? '1.1' : '1.8'}) * smoothstep(0., .02, y);
          float breathe = .92 + .08 * sin(uTime * 1.25);
          ${core
            ? 'float a = pow(face, 2.2) * fade * (1. + head * 1.5) * breathe * .3;'
            : 'float bands = .82 + .18 * sin(y * 46. - uTime * 1.1 + sin(vA * 3. + uTime * .4) * 1.5); float a = pow(face, 2.2) * fade * bands * (1. + head) * breathe * .16;'}
          gl_FragColor = vec4(vec3(1., .8, .68) * a * uB * uBoost, 1.); }` });
    E.beam = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, BEAM, 12, 1, true).translate(IC.x, y0 + BEAM / 2, IC.z), beamMat(true));
    E.glow = new THREE.Mesh(new THREE.CylinderGeometry(.1, .36, BEAM, 32, 1, true).translate(IC.x, y0 + BEAM / 2, IC.z), beamMat(false));
    [E.beam, E.glow].forEach(m => { m.frustumCulled = false; m.renderOrder = 12; S.add(m); });
    // dust rising slowly through the light: soft round points
    const nd = lite ? 60 : 160, dp = new Float32Array(nd * 3), ds = new Float32Array(nd);
    for (let i = 0; i < nd; i++){ const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * .28; dp.set([IC.x + Math.cos(a) * r, rnd() * 9, IC.z + Math.sin(a) * r], i * 3); ds[i] = rnd(); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dg.setAttribute('aS', new THREE.BufferAttribute(ds, 1));
    E.dust5 = new THREE.Points(dg, new THREE.ShaderMaterial({ uniforms: { uTime: U.time, uBoost: U.boost, uTop: E.beamU.uTop, uPr: E.pr }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aS; uniform float uTime, uTop, uPr; varying float vA;
        void main(){ vec3 p = position; float h = mod(p.y + uTime * (.12 + aS * .18), 9.); p.y = ${y0.toFixed(2)} + h; p.x += sin(uTime * .3 + aS * 20.) * .04;
          vA = smoothstep(9., 4., h) * smoothstep(0., .4, h) * step(h / ${BEAM}.0, uTop) * (.4 + .6 * aS);
          vec4 mv = modelViewMatrix * vec4(p, 1.); gl_PointSize = (2. + aS * 3.) * uPr * (6. / -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uBoost; varying float vA; void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, .1, d) * vA * .7; gl_FragColor = vec4(vec3(1., .88, .8) * a * uBoost, 1.); }` }));
    E.dust5.frustumCulled = false; E.dust5.renderOrder = 13; S.add(E.dust5);
    // a soft glow where the light leaves the pavilion's open centre
    E.beamFoot = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6).rotateX(-Math.PI / 2).translate(IC.x, .17, IC.z), new THREE.MeshBasicMaterial({ map: E.blob2, color: 0xffc9b0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    S.add(E.beamFoot);
    E.lantLit = -1; E.chanT = 0;
  },

  update(E, k, dt){
    const S = k.S, t = E.U.time.value, B = E.T.bloom ? 1.6 : 1.15;
    if (E.poolNorm) E.poolNorm.offset.set(t * .006, t * .004);
    // the light arrives: each terrace's channel draws along it (staggered), lighting the lanterns it passes
    const prog = [0, 1, 2, 3].map(li => ss(.875 + (3 - li) * .008, .925 + (3 - li) * .008, S));
    const U = E.chanU;
    U.uOn.value = ss(.78, .82, S);
    // an event every 7 s once everything is lit: a pulse travels each channel in turn
    const cyc = (t % 7.2) / 7.2;
    for (let li = 0; li < 4; li++){
      U.uRev.value[li] = prog[li] > 0 ? Math.max(.002, prog[li]) : 0;
      const p = prog[li] < 1 ? prog[li] : (cyc * 2.6 - li * .12);
      U.uPul.value[li] = (p > 0 && p < 1.05) ? p : -1;
      U.uHi.value[li] = E.hov5 || 0;
      U.uHi.value[4 + li] = -.16 * ss(.915, .94, S);   // the arriving channels step back once they have delivered
    }
    const inc = ss(.79, .865, S);
    for (let li = 0; li < 4; li++){
      U.uRev.value[4 + li] = inc > 0 ? Math.max(.002, inc) : 0;
      if (S > .875){ const p = cyc * 2.6 - li * .12 + .45; U.uPul.value[4 + li] = (inc < 1 && inc > 0) ? inc : (p > 0 && p < 1.05 ? p : -1); }
      else if (inc < 1) U.uPul.value[4 + li] = inc > 0 ? inc : -1;
    }
    // the lanterns: lit as their channel passes; then a slow wave of brightness and a lift as each pulse passes
    const head = E.lantHead, pool = E.lantPool, col = E.coli || (E.coli = new THREE.Color()), dark = new THREE.Color(0x2a1820);
    E.lantPos.forEach(([x, y, z, li, u], i) => {
      const on = ss(u - .02, u + .01, prog[li]);
      const pul = U.uPul.value[li], lift = pul > -.5 ? Math.exp(-Math.pow((u - pul) / .06, 2)) * .25 : 0;
      const wave = 1 + .045 * Math.sin(t * .8 - u * 7 - li * .9) + (E.hov5 || 0) * .2;
      col.set(0xffa585).multiplyScalar(B * .8 * wave * (1 + lift)).lerp(dark, 1 - on);
      head.setColorAt(i, col);
      pool.setColorAt(i, col.set(0xff9f86).multiplyScalar(on * .36 * wave * (1 + lift)));
    });
    if (head.instanceColor) head.instanceColor.needsUpdate = true; if (pool.instanceColor) pool.instanceColor.needsUpdate = true;
    // then the light gathers across the water to the pavilion, and rises
    E.poolU.uOn.value = ss(.86, .9, S);
    E.poolU.uConv.value = ss(.928, .95, S);
    const rise = ss(.945, .985, S);
    E.beamU.uTop.value = rise;
    E.poolU.uBeam.value = rise;
    E.beamU.uB.value = 1 + (E.hov5 || 0) * .25;
    E.beamFoot.material.opacity = ss(.93, .96, S) * .55;
    // the pavilion is lit from within by the rising light (the core's point light, moved here once stage 02 is gone)
    if (S > .76){
      const L = E.coreLight;
      L.position.set(IC.x, .16 + COLH * .55, IC.z); L.color.setHex(0xffc4a6); L.distance = 9; L.decay = 1.6;
      L.intensity = (ss(.93, .97, S) * 6 + ss(.88, .93, S) * 1.5) * (.94 + .06 * Math.sin(t * 1.25));
    }
  },

  active: (k) => k.S > .9,
  probe(E){ return E.ray.ray.distanceSqToPoint(E.pavTop || (E.pavTop = new THREE.Vector3(IC.x, 1.6, IC.z))) < 2.6 ? 1 : null; },
  respond(E, on, hit, dt){
    const P = E.prog, want = on && hit && P ? 1 : 0;
    E.hov5 = (E.hov5 || 0) + (want - (E.hov5 || 0)) * (1 - Math.exp(-(dt || .016) * 6));
    if (want){
      E.wantTip('Imam Bukhari Trust, Nov 2023 to ' + month(P.through),
        fmt(P.count) + ' programmes and sessions, ' + fmt(P.attendance) + ' recorded attendances: ' + fmt(P.inperson) + ' in person, ' + fmt(P.online) + ' online. The Trust\'s results, coordinated within my operations role. One lantern for each programme or session.',
        null, true);
      return true;
    }
    return false;
  },

  text: (k) => ss(.835, .87, k.S),
  railFrom: .84,
  range: [.76, 1.01],
  warmAt: [.92, 1]
};
