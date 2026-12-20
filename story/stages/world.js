// The shared world every stage stands in: stone floor to the horizon, its rim of light, the sky and ridges,
// the light shaft over the archive and the dust inside it.
import { THREE, C, ss } from '../engine/util.js';
import { rnd, jit, setSeed } from '../engine/util.js';
import { Reflector } from '../vendor/Reflector.js';
import { stoneTextures, blobTexture } from '../engine/textures.js';
import { NOISE, TUBE_VS } from '../engine/shaders.js';

export const world = {
  id: 'world',
  buildFloor(E){
    const S = E.scene, T = E.T, U = E.U;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x120a0f, roughness: .6, metalness: .2 }));
    ground.position.y = -.03; S.add(ground);
    if (T.mirror){
      const w = innerWidth * Math.min(devicePixelRatio, T.dpr) * .5;
      const m = E.mirror = new Reflector(new THREE.PlaneGeometry(16, 10.2), { textureWidth: w, textureHeight: w * .62, color: 0x8a7480 });
      m.rotation.x = -Math.PI / 2; m.position.y = -.02; S.add(m);
    }
    const stone = stoneTextures();
    const topMat = new THREE.MeshStandardMaterial({ map: stone.map, roughnessMap: stone.rough, roughness: T.mirror ? .9 : 1.15, metalness: .25, transparent: T.mirror });
    if (T.mirror){
      // see-through over the mirror in the middle, solid stone towards the mirror's edges, so its rectangle never shows
      topMat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
          .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a = mix(.8, 1., max(smoothstep(5.8, 7.8, abs(vWP.x)), smoothstep(3.3, 4.9, abs(vWP.z))));');
      };
    }
    { const prev = topMat.onBeforeCompile;
      topMat.onBeforeCompile = (sh, r) => {
        if (prev) prev(sh, r);
        sh.uniforms.uLift = E.floorLift || (E.floorLift = { value: 0 });
        if (!sh.vertexShader.includes('varying vec3 vWP;')){
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.)).xyz;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;');
        }
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLift;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(1., 1.55, smoothstep(9., 13., vWP.x) * uLift);')
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= mix(1., .72, smoothstep(9., 13., vWP.x) * uLift);');
      };
    }
    const top = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), topMat);
    top.renderOrder = -5;   // the see-through floor is drawn before the light trails, never over them
    top.rotation.x = -Math.PI / 2; top.position.y = .0015; top.receiveShadow = !!T.shadow; S.add(top);

    // rim of light around the floor, drawn in from the front as the stage opens
    const hw = 8.05, hd = 5.15, rr = .35, pts = [];
    const corner = (cx, cz, a0) => { for (let i = 0; i <= 8; i++){ const a = a0 + i / 8 * Math.PI / 2; pts.push(new THREE.Vector3(cx + Math.cos(a) * rr, .012, cz + Math.sin(a) * rr)); } };
    corner(hw - rr, hd - rr, 0); corner(-hw + rr, hd - rr, Math.PI / 2); corner(-hw + rr, -hd + rr, Math.PI); corner(hw - rr, -hd + rr, Math.PI * 1.5);
    const loop = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', .1);
    E.rimU = { uReveal: { value: 0 }, uTime: U.time, uOn: { value: 1 }, uBoost: U.boost, uHalo: { value: 0 }, uOff: { value: 0 } };
    const rimMat = new THREE.ShaderMaterial({ uniforms: E.rimU, vertexShader: TUBE_VS, fragmentShader: `
      uniform float uReveal, uBoost; varying vec2 vUv;
      void main(){ float x = abs(fract(vUv.x + .125) - .5) * 2.; if (x > uReveal) discard;
        float head = smoothstep(uReveal - .05, uReveal, x) * step(uReveal, .999);
        gl_FragColor = vec4(vec3(.86, .58, .74) * (.3 + head * 2.) * uBoost, 1.); }`, fog: false });
    S.add(new THREE.Mesh(new THREE.TubeGeometry(loop, 240, .014, 6, true), rimMat));

    // the disc from the opening scene settles onto the floor and becomes this rim
    E.disc = new THREE.Sprite(new THREE.SpriteMaterial({ map: blobTexture([[0, 'rgba(255,238,230,1)'], [.25, 'rgba(240,190,210,.6)'], [1, 'rgba(214,169,192,0)']]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    E.disc.scale.set(3, 3, 1); S.add(E.disc);

    // soft contact shadows, so every object sits on the floor even without a shadow map
    E.blob = blobTexture([[0, 'rgba(0,0,0,.75)'], [1, 'rgba(0,0,0,0)']]);
  },

  // a sky that meets the fogged floor at the horizon, with low ridges like the opening's hills
  buildSky(E){
    const col = (h) => new THREE.Color(h);
    E.sky = new THREE.Mesh(new THREE.SphereGeometry(60, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uFog: { value: col(C.fog) }, uInk: { value: col(C.ink) }, uGlow: { value: col(C.plum) }, uRidge: { value: col(C.ridge) }, uNight: { value: 0 } },
      vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform vec3 uFog, uInk, uGlow, uRidge; uniform float uNight; varying vec3 vP;` + NOISE + `
        void main(){
          float e = vP.y; vec2 d = normalize(vP.xz + 1e-5);
          vec3 col = mix(uFog, uInk, smoothstep(0., .3, e));
          col += uGlow * .2 * exp(-max(e, 0.) * 16.);
          float h = .016 + .042 * vn(d * 2.4 + 3.) + .016 * vn(d * 8.5 + 7.);
          float ridge = 1. - smoothstep(h - .003, h + .003, e);
          col = mix(col, uRidge, ridge);
          col += uGlow * .06 * smoothstep(.008, 0., abs(e - h)) * step(-.02, e);
          // the last stage: evening turns to night and a few stars come out above the ridges
          col = mix(col, col * vec3(.55, .5, .62), uNight * smoothstep(.0, .25, e));
          vec3 sp = floor(vP * 260.); float st = fract(sin(dot(sp, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          col += vec3(1., .9, .95) * step(.9975, st) * smoothstep(.06, .3, e) * uNight * .7;
          gl_FragColor = vec4(col, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    E.sky.renderOrder = -10; E.sky.frustumCulled = false; E.scene.add(E.sky);
  },

  // the pool light made visible: a soft cone of warm light over the archive, fading as the archive burns
  buildShaft(E){
    if (!E.T.shadow) return;
    const from = E.shaftFrom, dir = E.shaftTo.clone().sub(from), L = dir.length();
    const g = new THREE.CylinderGeometry(.3, 2.3, L, 40, 1, true).translate(0, -L / 2, 0);
    E.shaftU = { uK: { value: 0 }, uTime: E.U.time, uL: { value: L } };
    E.shaft = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: E.shaftU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: `uniform float uL; varying vec3 vN; varying vec3 vV; varying float vH; varying vec2 vUv;
        void main(){ vUv = uv; vH = -position.y / uL; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uK, uTime; varying vec3 vN; varying vec3 vV; varying float vH; varying vec2 vUv;` + NOISE + `
        void main(){
          float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.4);
          float n = .55 + .45 * vn(vec2(vUv.x * 22., vH * 3. - uTime * .05));
          float a = f * n * smoothstep(0., .15, vH) * smoothstep(1., .7, vH) * uK;
          gl_FragColor = vec4(vec3(1., .86, .8), a); }` }));
    E.shaft.position.copy(from); E.shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
    E.shaft.frustumCulled = false; E.scene.add(E.shaft);
  },

  buildDust(E){
    const n = E.T.dust, p = new Float32Array(n * 3);
    setSeed(41);
    const q = E.shaftTo ? new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), E.shaftTo.clone().sub(E.shaftFrom).normalize()) : null;
    const L = E.shaftTo ? E.shaftTo.distanceTo(E.shaftFrom) : 0, v = new THREE.Vector3();
    for (let i = 0; i < n; i++){
      if (q && i % 2){ const t = .15 + rnd() * .75, rr = (.3 + 2. * t) * Math.sqrt(rnd()), a = rnd() * 6.283;
        v.set(Math.cos(a) * rr, -t * L, Math.sin(a) * rr).applyQuaternion(q).add(E.shaftFrom); p[i * 3] = v.x; p[i * 3 + 1] = v.y; p[i * 3 + 2] = v.z; continue; }
      p[i * 3] = jit(9); p[i * 3 + 1] = .2 + rnd() * 5; p[i * 3 + 2] = jit(6); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    E.dust = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xd6a9c0, size: .018, transparent: true, opacity: .35, depthWrite: false, blending: THREE.AdditiveBlending }));
    E.scene.add(E.dust);
  },

  update(E, k){
    if (E.floorLift) E.floorLift.value = ss(.41, .47, k.S);   // the floor beyond stage 02 lifts only once the story is there
    E.rimU.uReveal.value = k.rim;
    E.disc.position.set(-2.2, 4.2 - k.rim * 4.1, 0); E.disc.material.opacity = (1 - k.rim) * .95; E.disc.visible = k.rim < .999;
    E.disc.scale.setScalar(1.4 + k.rim * 7);
    E.dust.rotation.y = 0; E.dust.visible = k.S < .5;
    E.sky.material.uniforms.uNight.value = ss(.84, 1, k.S);
    if (E.shaftU) E.shaftU.uK.value = .075 * (1 - ss(.3, .44, k.s)) * ss(.02, .1, k.s);
  },

  // the moments whose shaders and buffers are prepared before the section is reached
  warmAt: [0]
};
