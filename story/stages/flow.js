// The transformation between stages 01 and 02: every sheet burns into points of light that rise, run along
// six conduits (one per street, one per system) and build the core. Ambient points keep flowing afterwards.
import { THREE, ss } from '../engine/util.js';
import { rnd, jit, setSeed } from '../engine/util.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { PARTICLE_VS, PARTICLE_FS, AMBIENT_VS, AMBIENT_FS, TUBE2_VS, TUBE_FS } from '../engine/shaders.js';

export const flow = {
  id: '01-02',
  buildConduits(E){
    const S = E.scene, U = E.U, c = E.coreC, R = E.coreR, NC = E.streets.length;
    E.curves = []; E.ports = [];
    // street k (back to front) feeds ring NC-1-k (top to bottom), so no two streams cross on the way in
    E.streets.forEach((z, k) => {
      const tier = NC - 1 - k, y3 = E.ringYs[tier], u = k / (NC - 1);
      const ang = Math.PI - (u - .5) * .9, rh = R - .035 + .014;
      const p3 = new THREE.Vector3(c.x + Math.cos(ang) * rh, y3, Math.sin(ang) * rh);
      const p0 = new THREE.Vector3(-7.5, .045, z), p1 = new THREE.Vector3(-2.1, .045, z);
      const p2 = new THREE.Vector3(c.x - R - 2.3, y3, p3.z * 1.25);
      const cv = new THREE.CubicBezierCurve3(p0, p1, p2, p3); cv.tier = tier;
      E.curves.push(cv); E.ports.push([p3, ang]);
    });
    E.curvePts = E.curves.map(cv => cv.getPoints(80));
    const flat = [];
    E.curves.forEach(cv => flat.push(cv.v0, cv.v1, cv.v2, cv.v3));
    while (flat.length < 32) flat.push(new THREE.Vector3());   // the shader array has room for eight streams
    E.uC = { value: flat };
    E.tubes = [];
    // all conduits in one mesh (and their halos in a second, on tiers without bloom)
    [0, 1].forEach(halo => {
      if (halo && E.T.bloom) return;
      const geos = E.curves.map((cv, k) => { const g = new THREE.TubeGeometry(cv, 170, halo ? .05 : .011, halo ? 8 : 5, false);
        g.setAttribute('aOff', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(k * .17), 1));
        g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(cv.tier), 1)); return g; });
      const u = { uReveal: { value: 0 }, uTime: U.time, uOn: { value: 0 }, uBoost: U.boost, uHalo: { value: halo }, uHi: E.hiTier };
      S.add(new THREE.Mesh(mergeGeometries(geos), new THREE.ShaderMaterial({ uniforms: u, vertexShader: TUBE2_VS, fragmentShader: TUBE_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
      E.tubes.push(u);
    });
    const port = new THREE.InstancedMesh(new THREE.TorusGeometry(.04, .009, 6, 16), new THREE.MeshBasicMaterial({ color: 0xf2bcd6 }), E.ports.length), pm = new THREE.Matrix4(), pq = new THREE.Quaternion();
    E.ports.forEach(([p, a], i) => { pq.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(Math.cos(a), 0, Math.sin(a))); pm.compose(p, pq, new THREE.Vector3(1, 1, 1)); port.setMatrixAt(i, pm); });
    port.material.clippingPlanes = [E.clip]; E.port = port; S.add(port);
  },

  buildParticles(E){
    const S = E.scene, T = E.T, U = E.U;
    setSeed(31);
    const per = Math.max(2, Math.round(T.parts * .36)), list = [];
    const v = new THREE.Vector3();
    E.sheets.forEach(s => {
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
      const st = new THREE.Vector3(E.ledger.x + jit(.22), .36, E.ledger.z + jit(.3));
      list.push([st, st.clone().add(new THREE.Vector3(jit(.1), .5 + rnd() * .4, jit(.1))), rnd() < .5 ? 2 : 3, .12 + rnd() * .45, rnd(), jit(1), jit(1)]);
    }
    const joins = list.map(q => { const pts = E.curvePts[q[2]]; let bi = 0, bd = 1e9;
      for (let j = 0; j <= 56; j++){ const d = (pts[j].x - q[1].x) ** 2 + (pts[j].z - q[1].z) ** 2; if (d < bd){ bd = d; bi = j; } } return bi / 80; });
    const n = list.length, g = new THREE.BufferGeometry();
    const aStart = new Float32Array(n * 3), aLift = new Float32Array(n * 3), aCurve = new Float32Array(n), aDelay = new Float32Array(n), aSeed = new Float32Array(n), aOff = new Float32Array(n * 2);
    list.forEach((p, i) => { p[0].toArray(aStart, i * 3); p[1].toArray(aLift, i * 3); aCurve[i] = p[2]; aDelay[i] = p[3]; aSeed[i] = p[4]; aOff[i * 2] = p[5]; aOff[i * 2 + 1] = p[6]; });
    g.setAttribute('position', new THREE.BufferAttribute(aStart, 3));
    g.setAttribute('aStart', new THREE.BufferAttribute(aStart, 3)); g.setAttribute('aLift', new THREE.BufferAttribute(aLift, 3));
    g.setAttribute('aCurve', new THREE.BufferAttribute(aCurve, 1)); g.setAttribute('aDelay', new THREE.BufferAttribute(aDelay, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1)); g.setAttribute('aOff', new THREE.BufferAttribute(aOff, 2));
    g.setAttribute('aJoin', new THREE.BufferAttribute(new Float32Array(joins), 1));
    E.pr = { value: E.renderer.getPixelRatio() };
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uDis: U.dis, uSize: { value: 26 }, uPR: E.pr, uTime: U.time, uCore: { value: E.coreC }, uC: E.uC, uBoost: U.boost },
      vertexShader: PARTICLE_VS, fragmentShader: PARTICLE_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    pts.frustumCulled = false; S.add(pts);
    E.particleCount = n;

    const na = T.ambient, ga = new THREE.BufferGeometry();
    const bC = new Float32Array(na), bP = new Float32Array(na), bS = new Float32Array(na), bO = new Float32Array(na * 2);
    for (let i = 0; i < na; i++){ bC[i] = i % E.curves.length; bP[i] = rnd(); bS[i] = rnd(); bO[i * 2] = jit(1); bO[i * 2 + 1] = jit(1); }
    ga.setAttribute('position', new THREE.BufferAttribute(new Float32Array(na * 3), 3));
    ga.setAttribute('aCurve', new THREE.BufferAttribute(bC, 1)); ga.setAttribute('aPhase', new THREE.BufferAttribute(bP, 1));
    ga.setAttribute('aSeed', new THREE.BufferAttribute(bS, 1)); ga.setAttribute('aOff', new THREE.BufferAttribute(bO, 2));
    E.amb = { value: 0 };
    const ap = new THREE.Points(ga, new THREE.ShaderMaterial({
      uniforms: { uTime: U.time, uAmb: E.amb, uSize: { value: 18 }, uPR: E.pr, uC: E.uC, uBoost: U.boost },
      vertexShader: AMBIENT_VS, fragmentShader: AMBIENT_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    ap.frustumCulled = false; S.add(ap);
  },

  update(E, k){
    E.tubes.forEach(u => { u.uReveal.value = k.reveal; u.uOn.value = ss(.45, .7, k.s); });
    E.amb.value = k.amb;
  },

  range: [0, .62],
  warmAt: [.192, .24]
};
