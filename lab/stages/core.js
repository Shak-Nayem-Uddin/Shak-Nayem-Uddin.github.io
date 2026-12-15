// Stage 02, Intelligence: the data core. A fluted glass column on a two-step plinth with six rings inside,
// one for each system. Pointing at a ring names it and lights its stream.
import { THREE, C, ss, clamp } from '../engine/util.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { blobTexture } from '../engine/textures.js';

export const SYSTEMS = ['Income', 'Expenses', 'KPIs', 'Inventory', 'Attendance', 'Tasks'];

export const core = {
  id: '02', name: 'Intelligence',
  build(E){
    const S = E.scene, T = E.T, U = E.U;
    const cx = 3.2, base = .34, H = 3.3, R = .8;
    E.coreC = new THREE.Vector3(cx, base + H / 2, 0);
    E.coreBase = base; E.coreH = H; E.coreR = R;
    E.clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), base);
    const clips = [E.clip];
    const rose = new THREE.MeshStandardMaterial({ color: 0xd9a08a, metalness: 1, roughness: .2, envMapIntensity: 1.5 });
    const roseClip = rose.clone(); roseClip.clippingPlanes = clips;
    const hex = (r, h, y) => new THREE.CylinderGeometry(r, r * 1.02, h, 72).translate(cx, y, 0);

    // plinth in two steps, dark plum metal; rose-gold edges; a hexagon inlay that lights as the core charges
    const plinth = new THREE.Mesh(mergeGeometries([hex(1.32, .16, .08), hex(1.02, .18, .25)]), new THREE.MeshStandardMaterial({ color: 0x21121a, metalness: .85, roughness: .26 }));
    plinth.castShadow = plinth.receiveShadow = !!T.shadow; S.add(plinth);
    const bandG = (r, y) => new THREE.CylinderGeometry(r, r, .022, 72, 1, true).translate(cx, y, 0);
    S.add(new THREE.Mesh(mergeGeometries([bandG(1.332, .15), bandG(1.032, .33)]), rose));
    E.inlay = new THREE.Mesh(new THREE.TorusGeometry(.9, .007, 4, 96).rotateX(Math.PI / 2).translate(cx, base + .002, 0), new THREE.MeshBasicMaterial({ color: 0xf2bcd6 }));
    S.add(E.inlay);
    E.contact(cx, 0, 3.8, 3.8);
    // a pool of pink light on the floor around the plinth
    E.floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 5.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
      map: blobTexture([[0, 'rgba(240,170,205,.9)'], [.3, 'rgba(214,140,180,.45)'], [1, 'rgba(126,58,94,0)']]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    E.floorGlow.position.set(cx, .006, 0); S.add(E.floorGlow);

    // the glass: a bevelled hexagonal prism. Tier A refracts (transmission) with a little dispersion at the edges.
    // (a fluted column: 28 shallow, rounded vertical flutes)
    const shp = new THREE.Shape(), rb = .035, NF = 28, NP = NF * 8;
    for (let k = 0; k < NP; k++){ const a = k / NP * Math.PI * 2, r = (R - rb) - .016 * (.5 - .5 * Math.cos(a * NF));
      const x = Math.cos(a) * r, y = Math.sin(a) * r; k ? shp.lineTo(x, y) : shp.moveTo(x, y); }
    const glassGeo = new THREE.ExtrudeGeometry(shp, { depth: H - rb * 2, bevelEnabled: true, bevelThickness: rb, bevelSize: rb, bevelSegments: 3, curveSegments: 1 })
      .rotateX(-Math.PI / 2).translate(0, rb, 0);
    const glassMat = T.glass
      ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: .045, transmission: 1, thickness: .85, ior: 1.5, dispersion: 0,
          attenuationColor: new THREE.Color(0xd9a2be), attenuationDistance: 2.4, specularIntensity: .6, clearcoat: .45, clearcoatRoughness: .1, envMapIntensity: .8 })
      : new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: .04, transparent: true, opacity: .16, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 2.6, depthWrite: false });
    glassMat.clippingPlanes = clips;
    if (T.glass){ E.glassCheap = new THREE.MeshPhysicalMaterial({ color: 0xf2d6e2, roughness: .05, transparent: true, opacity: .22, clearcoat: 1, envMapIntensity: 1.6, depthWrite: false }); E.glassCheap.clippingPlanes = clips; E.glassMat = glassMat; }
    const glass = E.glass = new THREE.Mesh(glassGeo, glassMat);
    glass.position.set(cx, base, 0); glass.renderOrder = 10; S.add(glass);
    // grazing-angle glow on the faces, brighter as the core charges
    E.fres = { uOn: { value: 0 }, uBoost: U.boost, uH: { value: H }, uK: { value: T.glass ? .5 : .85 } };
    const fres = new THREE.Mesh(glassGeo, new THREE.ShaderMaterial({ uniforms: E.fres, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, clipping: true,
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
    fres.position.copy(glass.position); fres.renderOrder = 11; S.add(fres); E.fresMesh = fres;

    E.ghost = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(R, R, H, 12, 1)), new THREE.LineBasicMaterial({ color: C.pink, transparent: true, opacity: .22, depthWrite: false }));
    E.ghost.position.set(cx, base + H / 2, 0); S.add(E.ghost);

    // rose-gold frame: six edges, a base ring and a heavier crown ring, all in two draw calls
    const edges = new THREE.InstancedMesh(new THREE.BoxGeometry(.024, H, .012), roseClip, 6), em = new THREE.Matrix4(), eq = new THREE.Quaternion();
    for (let k = 0; k < 6; k++){ const a = k / 6 * Math.PI * 2 + Math.PI / 6; eq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2);
      em.compose(new THREE.Vector3(cx + Math.cos(a) * (R - .026), base + H / 2, -Math.sin(a) * (R - .026)), eq, new THREE.Vector3(1, 1, 1)); edges.setMatrixAt(k, em); }
    S.add(edges);
    const ring = (r, t, y) => new THREE.TorusGeometry(r, t, 8, 96).rotateX(Math.PI / 2).translate(cx, y, 0);
    S.add(new THREE.Mesh(mergeGeometries([ring(R * 1.005, .02, base + .01), ring(R * 1.01, .034, base + H)]), roseClip));

    // the moving build edge: a hexagon of light that climbs with the clip plane
    E.buildEdge = new THREE.Mesh(new THREE.TorusGeometry(R * 1.02, .012, 6, 96).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd6e6, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    E.buildEdge.position.set(cx, base, 0); S.add(E.buildEdge);

    // inside (opaque, so it shows through the refracting glass): a column of light with bands rising through it,
    // five dashed data rings (one mesh), and a helix of points
    E.colU = { uOn: { value: 0 }, uTime: U.time, uBoost: U.boost };
    const col = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, H * .86, 12, 1, true), new THREE.ShaderMaterial({ uniforms: E.colU, side: THREE.DoubleSide, clipping: true,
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
    E.ringYs = [];
    // six rings, one for each system: income, expenses, KPIs, inventory, attendance, tasks (bottom to top)
    E.NR = 6;
    for (let k = 0; k < E.NR; k++){
      const y = base + .4 + k * (H - .8) / (E.NR - 1); E.ringYs.push(y);
      const t = new THREE.TorusGeometry(.4 + (k % 2) * .12, .011, 6, 128).rotateX(Math.PI / 2).translate(cx, y, 0);
      t.setAttribute('aRing', new THREE.BufferAttribute(new Float32Array(t.attributes.position.count).fill(k), 1)); rg.push(t);
    }
    E.ringU = { uOn: { value: 0 }, uBoost: U.boost, uSpin: { value: 0 }, uClipY: { value: base }, uHi: E.hiTier };
    const rings = new THREE.Mesh(mergeGeometries(rg), new THREE.ShaderMaterial({ uniforms: E.ringU,
      vertexShader: `attribute float aRing; varying vec2 vUv; varying float vR; varying float vY;
        void main(){ vUv = uv; vR = aRing; vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform float uOn, uBoost, uSpin, uClipY, uHi; varying vec2 vUv; varying float vR; varying float vY;
        void main(){
          if (vY > uClipY - .02) discard;
          float dash = 16. + mod(vR * 7., 5.) * 6.;
          float sp = (mod(vR, 2.) < .5 ? 1. : -1.) * (.25 + vR * .07);
          if (fract(vUv.x * dash + uSpin * sp) < .35) discard;
          float hi = step(abs(vR - uHi), .1);
          gl_FragColor = vec4(vec3(.95, .7, .84) * uOn * uBoost * (.85 + hi * .9), 1.); }` }));
    S.add(rings);
    const sp = [];
    E.ringYs.forEach((y, k) => { const r = .4 + (k % 2) * .12;
      for (let j = 0; j < 6; j++){ const a = j / 6 * Math.PI * 2 + (k % 2) * Math.PI / 6;
        sp.push(new THREE.BoxGeometry(r - .04, .006, .006).translate((r + .04) / 2, 0, 0).rotateY(a).translate(cx, y, 0)); } });
    E.spokes = new THREE.Mesh(mergeGeometries(sp), new THREE.MeshBasicMaterial({ color: 0x6e3552 }));
    E.spokes.material.clippingPlanes = clips; S.add(E.spokes);

    const hn = 420, hp = new Float32Array(hn * 3);
    for (let k = 0; k < hn; k++){ const t = k / hn, a = t * Math.PI * 14 + (k % 2) * Math.PI; hp[k * 3] = Math.cos(a) * .3; hp[k * 3 + 1] = t * (H - .5) + .25; hp[k * 3 + 2] = Math.sin(a) * .3; }
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(hp, 3));
    E.helix = new THREE.Points(hg, new THREE.PointsMaterial({ color: 0xf0bcd6, size: .045, map: blobTexture([[0, 'rgba(255,255,255,1)'], [.45, 'rgba(255,255,255,1)'], [.55, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,0)']]), alphaTest: .5 }));
    E.helix.material.clippingPlanes = clips;
    E.helix.position.set(cx, base, 0); S.add(E.helix);
  },

  // light through the fluted glass falls on the floor around the column as slowly moving caustics
  buildCaustics(E){
    if (!E.T.shadow) return;
    E.causU = { uOn: { value: 0 }, uTime: E.U.time, uBoost: E.U.boost };
    E.caus = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: E.causU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform float uOn, uTime, uBoost; varying vec2 vUv;
        void main(){
          vec2 p = vUv * 2. - 1.; float r = length(p);
          vec2 q = p * 5.; float v = 0.;
          for (int n = 0; n < 3; n++){ float fn = float(n);
            q += vec2(sin(q.y * 1.3 + uTime * .3 + fn), cos(q.x * 1.2 - uTime * .25 + fn * 1.7)) * .6;
            v += smoothstep(.9, 1., sin(q.x * 2.) * sin(q.y * 2.) * .5 + .5); }
          v = clamp(v / 2., 0., 1.);
          float m = smoothstep(.46, .6, r) * smoothstep(1., .62, r);
          gl_FragColor = vec4(vec3(.95, .62, .78) * v * m * uOn * .2 * uBoost, 1.); }` }));
    E.caus.position.set(E.coreC.x, .009, 0); E.scene.add(E.caus);
  },

  update(E, k, dt){
    const charge = k.charge, T = E.T;
    const clipY = E.coreBase + charge * E.coreH;
    E.clip.constant = clipY;
    E.buildEdge.position.y = clipY; E.buildEdge.visible = charge > .005 && charge < .995;
    E.buildEdge.material.opacity = Math.sin(charge * Math.PI) * 1.2;
    E.ringU.uOn.value = .6 + .4 * charge + E.hovS * .3; E.ringU.uClipY.value = clipY; E.ringU.uSpin.value += dt * (1 + E.hovS * 3) * .06;
    E.helix.material.color.set(0xf0bcd6).multiplyScalar(.2 + charge * (T.bloom ? 1.4 : 1));
    E.ghost.material.opacity = ss(.3, .45, k.s) * .28 * (1 - charge); E.fres.uOn.value = .25 + charge * .75 + E.hovS * .4;
    E.colU.uOn.value = charge * (1 + E.hovS * .5);
    E.inlay.material.color.set(0xf2bcd6).multiplyScalar(.15 + charge * (T.bloom ? 1.6 : 1));
    E.floorGlow.material.opacity = charge * .5 + E.hovS * .15;
    E.glass.visible = E.fresMesh.visible = charge > .002; E.port.material.color.set(0xf2bcd6).multiplyScalar(.1 + charge * (T.bloom ? 1.2 : .9));
    E.helix.rotation.y += dt * (.3 + E.hovS * 1.2);
    E.coreLight.intensity = charge * 7 + E.hovS * 2.5;
    if (E.causU) E.causU.uOn.value = charge * (.7 + E.hovS * .5);
  },

  active: (s) => s > .86,
  // the ray from the pointer: is it on the glass, and at which ring's height
  probe(E){
    const hs = E.ray.intersectObject(E.glass, false), on = hs.length > 0;
    let tier = -1;
    if (on){ const y = hs[0].point.y; let bd = .3; E.ringYs.forEach((ry, k) => { if (Math.abs(ry - y) < bd){ bd = Math.abs(ry - y); tier = k; } }); }
    return { on, tier };
  },
  respond(E, on, hit, dt){
    const tier = on && hit ? hit.tier : -1, hov = on && hit ? hit.on : false;
    E.hiTier.value = tier; E.tier = tier;
    E.hovS += ((hov ? 1 : 0) - E.hovS) * (1 - Math.exp(-dt * 6));
    core.showTip(E, on && E.hovS > .5);
    return on && hov;
  },
  showTip(E, on){
    if (!E.tip) return;
    if (on){
      if (!E.tipB){ E.tipB = E.tip.querySelector('b'); E.tipS = E.tip.querySelector('span'); E.tipDef = [E.tipB.textContent, E.tipS.textContent]; }
      const t = E.tier, key = String(t);
      if (key !== E.tipKey){ E.tipKey = key;
        E.tipB.textContent = t >= 0 ? SYSTEMS[t] : E.tipDef[0];
        E.tipS.textContent = t >= 0 ? 'One of the six connected systems, built in Google Sheets.' : E.tipDef[1]; }
      // beside the core (at the ring's height when one is named), and always inside the frame
      const w = E.pin.clientWidth, h = E.pin.clientHeight, tw = E.tip.offsetWidth || 260, th = E.tip.offsetHeight || 90;
      const p = new THREE.Vector3(E.coreC.x - E.coreR * 1.25, t >= 0 ? E.ringYs[t] : E.coreC.y + .2, 0).project(E.camera);
      const x = clamp((p.x * .5 + .5) * w, tw + 16, w - 16), y = clamp((-p.y * .5 + .5) * h, th / 2 + 16, h - th / 2 - 16);
      E.tip.style.left = x.toFixed(0) + 'px';
      E.tip.style.top = y.toFixed(0) + 'px';
    }
    if (on !== E.tipOn){ E.tip.classList.toggle('on', on); E.tipOn = on; }
  },
  // lab: put the clock-driven parts at an exact time
  setClock(E, t){ E.ringU.uSpin.value = t * .06; E.helix.rotation.y = t * .3; E.hovS = 0; },

  text: (s) => ss(.62, .72, s),
  railFrom: .5,
  warmAt: [.75, .95]
};
