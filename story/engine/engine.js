// The shared engine. It owns the renderer, the scene, lights, camera path, scroll, pointer, post-processing,
// adaptive quality, the HUD and the progressive warm-up. Stages plug in: each one builds its own objects,
// updates them from the scroll position, answers the pointer while it is on screen, owns its text window
// and names the moments that must be warmed before the reader gets there.
import { THREE, Q, DEBUG, C, TIERS, pickTier, gpuName, clamp, ss } from './util.js';

// the share of the scroll that stages 01 and 02 take; stages 03 to 05 follow in the rest
export const SPLIT = .4;
import { studioEnv } from './textures.js';
import { EffectComposer } from '../vendor/EffectComposer.js';
import { RenderPass } from '../vendor/RenderPass.js';
import { UnrealBloomPass } from '../vendor/UnrealBloomPass.js';
import { OutputPass } from '../vendor/OutputPass.js';

const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
// run the next build step when the browser has a quiet moment (but never wait more than 300 ms for one)
const idle = () => new Promise(r => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 300 }) : setTimeout(r, 16)));

export class Engine {
  // plan: the build steps in order (each runs in its own slice of time); stages: the scroll stages, in story order
  constructor(root, { plan, stages, parts }){
    this.root = root;
    this.pin = root.querySelector('.story-pin');
    this.canvas = root.querySelector('.story-gl');
    this.steps = [...root.querySelectorAll('.story-step')];
    this.rail = [...root.querySelectorAll('.story-rail li')];
    this.tip = root.querySelector('.story-tip');
    this.end = root.querySelector('.story-end');
    this.t0 = performance.now();
    this.tierName = pickTier();
    root.dataset.tier = this.tierName;
    if (this.tierName === 'D'){ root.classList.add('still'); return; }
    this.T = TIERS[this.tierName];
    this.plan = plan; this.stages = stages; this.parts = parts;
    this.U = {
      dis: { value: 0 }, settle: { value: 0 }, hov: { value: 0 }, ptr: { value: new THREE.Vector3(-4, 0, 0) },
      time: { value: 0 }, boost: { value: this.T.bloom ? 1.9 : 1.05 }, pick: { value: 0 }, pickC: { value: new THREE.Vector3(99, 0, 99) }
    };
    this.hiTier = { value: -1 };
    this.cur = 0; this.target = 0; this.mouse = new THREE.Vector2(); this.mouseS = new THREE.Vector2();
    this.hovS = 0; this.tipOn = false; this.last = performance.now(); this.frames = []; this.visible = false;
    this.shownFrames = 0; this.early = []; this.buildLog = [];
    this.loop = this.loop.bind(this);
    this.ready = this.start();
  }

  // Progressive start: build one step per idle slice, compile every shader in parallel, then draw each key
  // moment once, one per animation frame, all before the section is on screen.
  async start(){
    this.setup();
    this.bind();
    const heap = () => (window.gc && gc(), performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0);
    this.heapLog = [];
    for (const [part, step] of this.plan){
      await idle();
      const n0 = this.scene.children.length;
      const h0 = Q.has('heaplog') ? heap() : 0, raw0 = performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0;
      const t = performance.now(), r = step(this); if (r && r.then) await r; this.buildLog.push(performance.now() - t);
      if (part && part.range){   // a stage that is only on screen for part of the story gets its own group
        const added = this.scene.children.slice(n0);
        if (!part.group){ part.group = new THREE.Group(); part.group.name = part.id; }
        added.forEach(o => part.group.add(o));
        if (!part.group.parent) this.scene.add(part.group);
      }
      if (Q.has('heaplog')){ const raw1 = performance.memory.usedJSHeapSize / 1048576, h1 = heap(); this.heapLog.push([raw1 - raw0, h1 - h0]); }
    }
    this.finish();
    this.path();
    this.resize();
    await nextFrame();
    if (!Q.has('nowarm')) await this.warm();
    this.warmed = true;
    this.last = performance.now();   // the first frame's time counts from here, not from the page's start
    requestAnimationFrame(this.loop);
  }

  setup(){
    const T = this.T;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !T.bloom, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, T.dpr));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .95;
    r.localClippingEnabled = true; r.info.autoReset = false;
    if (T.shadow){ r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = true; }
    this.frameNo = 0;
    this.pr = { value: r.getPixelRatio() };

    const S = this.scene = new THREE.Scene();
    S.background = new THREE.Color(C.fog);
    S.fog = new THREE.FogExp2(C.fog, .032);
    S.environment = studioEnv(r);
    S.environmentIntensity = .34;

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
    const pool = new THREE.SpotLight(0xffe3d3, 10, 16, .5, .75, 1.4);
    this.shaftFrom = new THREE.Vector3(-7.4, 6.4, 3.8); this.shaftTo = new THREE.Vector3(-5.1, 0, -.3);
    pool.position.copy(this.shaftFrom); pool.target.position.copy(this.shaftTo); S.add(pool, pool.target);
    this.coreLight = new THREE.PointLight(0xe7a6c6, 0, 11, 1.8); this.coreLight.position.set(3.2, 1.9, 0); S.add(this.coreLight);
  }

  // after every stage is built: the floor mirror's per-frame rules, and post-processing
  finish(){
    const T = this.T, r = this.renderer, S = this.scene;
    if (this.mirror){
      const m = this.mirror;
      m.skip = () => { if (m.frame === this.frameNo) return true; m.frame = this.frameNo; return false; };
      const hide = () => [this.dust, this.shaft, this.caus].filter(Boolean);
      m.onMirrorStart = () => { if (this.glassCheap) this.glass.material = this.glassCheap; hide().forEach(o => { o.userData.v = o.visible; o.visible = false; }); };
      m.onMirrorEnd = () => { if (this.glassCheap) this.glass.material = this.glassMat; hide().forEach(o => { o.visible = o.userData.v; }); };
    }
    if (T.bloom){
      this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 }));
      this.composer.addPass(new RenderPass(S, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .42, .5, .92);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }
  }

  // a soft round glow texture for pools of light on the floor
  glowTex(){
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  // soft contact shadows, so every object sits on the floor even without a shadow map (one instanced mesh)
  contact(x, z, w, d){ (this.contacts || (this.contacts = [])).push([x, z, w, d]); }
  flushContacts(){
    const list = this.contacts || []; this.contacts = [];
    if (!list.length) return;
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: this.blob, transparent: true, depthWrite: false, opacity: .58 }), list.length), m4 = new THREE.Matrix4();
    list.forEach((c, i) => { m4.makeScale(c[2], 1, c[3]).setPosition(c[0], .004, c[1]); m.setMatrixAt(i, m4); });
    m.frustumCulled = false; this.scene.add(m);
    return m;
  }
  // the later stages' contact shadows: a second instanced mesh, culled when the camera is elsewhere
  flushContacts2(){ const m = this.flushContacts(); if (m){ m.frustumCulled = true; m.computeBoundingSphere(); } }


  // camera: one continuous path. Low and close to the paper, rising to show the conduits, then around the core.
  path(){
    const P = (x, y, z) => new THREE.Vector3(x, y, z);
    this.camKeys = [0, .1, .34, .56, .8, 1];
    this.fovKeys = [36, 38, 37, 34, 32, 31];
    this.camPos = new THREE.CatmullRomCurve3([P(-1.5, 6.5, 11), P(-8.1, 1.15, 4.4), P(-6.3, 1.45, 5.4), P(-1.2, 4.4, 12.6), P(3.4, 3.0, 10.2), P(8.2, 3.4, 7.6)], false, 'centripetal');
    this.camLook = new THREE.CatmullRomCurve3([P(-2.5, 0, 0), P(-4.9, .3, .1), P(-4.4, .35, 0), P(-.5, 1.0, 0), P(1.6, 1.5, 0), P(2.5, 1.75, 0)], false, 'centripetal');
  }
  // after stage 02: along the light lines to the plaza (03), up over the path network (04), down to the terraces (05)
  path2(){
    const P = (x, y, z) => new THREE.Vector3(x, y, z);
    // low into the plaza among the columns (03), a slow turn as the exchanges start, a rise to show the four
    // streams leaving; tracking beside the decks (04); a low approach to the terraces, a pause as the light
    // gathers, then a crane up as it rises (05)
    this.camKeys2 = [SPLIT, .46, .52, .60, .66, .74, .82, .88, .94, .975, 1];
    this.fovKeys2 = [31, 36, 36, 37, 38, 36, 38, 36, 34, 36, 38];
    this.camPos2 = new THREE.CatmullRomCurve3([P(8.2, 3.4, 7.6), P(11.4, 4.3, 11.6), P(12.6, 4.6, 10.9), P(18.0, 5.4, 11.4), P(24.6, 6.4, 10.2), P(28.6, 5.4, 9.4), P(34.4, 5.8, 10.4), P(41.0, 3.2, 12.0), P(46.0, 2.7, 9.8), P(46.0, 3.0, 11.0), P(46.0, 5.3, 15.6)], false, 'centripetal');
    this.camLook2 = new THREE.CatmullRomCurve3([P(2.5, 1.75, 0), P(15.2, 1.0, 0), P(15.6, 1.05, 0), P(16.4, .8, 0), P(31.6, .6, 0), P(33.4, .85, 0), P(36.6, 1.0, 0), P(46.0, 1.2, 0), P(46.0, 2.0, 0), P(46.0, 2.6, 0), P(46.0, 3.1, 0)], false, 'centripetal');
  }
  camAt(S){
    if (S > SPLIT){
      if (!this.camPos2) this.path2();
      const k = this.camKeys2;
      let i = 0; while (i < k.length - 2 && S > k[i + 1]) i++;
      const f = ss(0, 1, (S - k[i]) / (k[i + 1] - k[i]));
      const u = (i + f) / (k.length - 1);
      this.fovNow = this.fovKeys2[i] + (this.fovKeys2[i + 1] - this.fovKeys2[i]) * f;
      return [this.camPos2.getPoint(u), this.camLook2.getPoint(u)];
    }
    const s = S / SPLIT;
    const k = this.camKeys;
    let i = 0; while (i < k.length - 2 && s > k[i + 1]) i++;
    const f = ss(0, 1, (s - k[i]) / (k[i + 1] - k[i]));
    const u = (i + f) / (k.length - 1);
    this.fovNow = this.fovKeys[i] + (this.fovKeys[i + 1] - this.fovKeys[i]) * f;
    return [this.camPos.getPoint(u), this.camLook.getPoint(u)];
  }

  bind(){
    this.onScroll = () => {
      const r = this.root.getBoundingClientRect(), span = this.root.offsetHeight - this.pin.offsetHeight;
      this.target = span > 0 ? clamp(-r.top / span) : 0;
      if (Q.has('at')) this.target = parseFloat(Q.get('at'));   // lab: hold the story at one point
    };
    this.onResize = () => { if (this.warmed) this.resize(); };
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
    this.canvas.addEventListener('pointerdown', (e) => { move(e); this.tapT = performance.now(); this.wantPick = true; });
    if ('IntersectionObserver' in window){
      // drawing starts half a screen before the section appears, so its first frames are never the first ones seen
      (this.io1 = new IntersectionObserver(es => { this.visible = es[0].isIntersecting; if (this.visible){ this.last = performance.now(); this.fitSize(); } }, { rootMargin: '50% 0px' })).observe(this.root);
      (this.io2 = new IntersectionObserver(es => { this.onScreen = es[0].isIntersecting; if (this.onScreen && !this.visibleT) this.visibleT = performance.now();
        // lab (#reentry): measure every entry, not only the first
        if (this.onScreen && Q.has('reentry') && this.firstT){ this.firstT = 0; this.early = []; this.worstMs = 0; this.entries = (this.entries || 0) + 1; } })).observe(this.root);
    } else this.visible = this.onScreen = true;
    this.onScroll();
    this.cur = this.target;
  }

  // the section can be mounted while its page is hidden (a single-page site); fix the size when it shows
  fitSize(){
    if (!this.warmed || !this.renderer) return;
    const w = this.pin.clientWidth, h = this.pin.clientHeight;
    if (w && h && (w !== this.sizeW || h !== this.sizeH)) this.resize();
  }
  // stop and free everything (the site replaced this section)
  destroy(){
    this.dead = true;
    removeEventListener('scroll', this.onScroll); removeEventListener('resize', this.onResize);
    if (this.io1) this.io1.disconnect(); if (this.io2) this.io2.disconnect();
    if (this.renderer){ this.renderer.dispose(); this.renderer.forceContextLoss(); }
  }

  resize(){
    const w = this.pin.clientWidth, h = this.pin.clientHeight;
    this.sizeW = w; this.sizeH = h;
    this.renderer.setSize(w, h, false);
    const cam = this.camera;
    cam.aspect = w / h;
    this.portrait = w < h * .9;
    cam.fov = this.portrait ? 44 : 32;
    // the subject sits right of the text column on wide screens and above the text panel on phones;
    // done by aiming the camera (see draw), not with a view offset, which the floor mirror cannot follow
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
    if (this.dead) return;
    requestAnimationFrame(this.loop);
    if (this.frozen) return;
    const dt = Math.min(.1, (now - this.last) / 1000); this.last = now;
    if (!this.visible || document.hidden) return;
    this.adapt(dt * 1000);
    this.renderer.info.reset();
    this.U.time.value += dt;
    // scroll is smoothed so the camera glides and stops softly
    this.cur += (this.target - this.cur) * (1 - Math.exp(-dt * 5.5));
    this.frameNo++;
    const progs = this.renderer.info.programs.length, c0 = performance.now();
    this.draw(this.cur, dt);
    const cpu = performance.now() - c0;
    if (!this.shown){
      this.shown = true; this.root.classList.add('live');
      // once the canvas has faded in, drop the fallback picture behind it: the browser would otherwise decode that
      // 1600 px image the moment the section first comes on screen, a 30-60 ms stall on a Mac, for a picture nobody sees
      // (straight away when the section is still off screen; after the fade when the reader is already looking at it)
      if (this.onScreen) setTimeout(() => this.root.classList.add('gl-ready'), 700); else this.root.classList.add('gl-ready');
    }
    if (this.onScreen && !this.firstT) this.firstT = now;
    // the first four seconds on screen: keep every frame's time, scroll point, CPU cost and new shader programs
    if (this.firstT && now - this.firstT < 4000){
      this.worstMs = Math.max(this.worstMs || 0, dt * 1000);   // every on-screen frame counts, none skipped
      this.early.push([dt * 1000, this.cur, cpu, this.renderer.info.programs.length - progs, now - this.firstT, performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0]);
    }
    if (DEBUG) this.hud(now, dt);
  }

  // one frame of the story at scroll position s
  draw(s, dt){ this.prepare(s, dt); this.render(); }
  render(){ if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera); }

  // everything a frame needs before drawing: stage updates, pointer, camera and text
  // S is the whole story, 0 to 1. Stages 01 and 02 keep their own timeline s inside its first part (0 to SPLIT).
  prepare(S, dt){
    const U = this.U, s = clamp(S / SPLIT);
    const k = { S, s, rim: ss(0, .08, s), settle: ss(.015, .14, s), reveal: ss(.33, .5, s) };
    k.dis = clamp((s - .38) / .44); k.charge = ss(.12, .95, k.dis); k.amb = ss(.8, .92, s);
    U.settle.value = k.settle; U.dis.value = k.dis;
    for (const p of this.parts){
      if (p.group) p.group.visible = S >= p.range[0] && S <= p.range[1];
      if (p.update && (!p.group || p.group.visible)) p.update(this, k, dt);
    }
    // the key light and its shadow follow the stage the camera is on
    const cx = 15 * ss(.43, .5, S) + 15 * ss(.62, .67, S) + 16 * ss(.83, .89, S);
    this.key.intensity = 1.35 + .4 * ss(.41, .47, S);   // stages 03-05: a little more key light, for midtones on stone and metal
    if (cx !== this.keyX){ this.keyX = cx; this.key.position.set(-4 + cx, 10, 6); this.key.target.position.set(-1 + cx, 0, 0); this.key.target.updateMatrixWorld(); }
    if (this.T.shadow){
      const key = cx.toFixed(2) + k.dis.toFixed(4) + k.settle.toFixed(4) + U.hov.value.toFixed(3) + U.ptr.value.x.toFixed(2) + U.ptr.value.z.toFixed(2) + U.pick.value.toFixed(3);
      if (key !== this.shadowKey){ this.shadowKey = key; this.renderer.shadowMap.needsUpdate = true; }
    }

    // pointer: each stage answers it while it is on screen (the archive lifts and fans sheets, the core names rings)
    this.mouseS.lerp(this.mouse, 1 - Math.exp(-dt * 4));
    const live = this.stages.map(st => !!(st.active && (!st.group || st.group.visible) && st.active(k)));
    this.tipReq = null;
    const hits = this.stages.map(() => null);
    if (this.ndc.x < 5){
      this.ray.setFromCamera(this.ndc, this.camera);
      this.stages.forEach((st, i) => { if (live[i] && st.probe) hits[i] = st.probe(this, dt); });
    }
    let pointer = false;
    this.stages.forEach((st, i) => { if (st.respond && st.respond(this, live[i], hits[i], dt)) pointer = true; });
    this.canvas.style.cursor = pointer ? 'pointer' : '';
    this.showTip(this.tipReq);

    // camera on its path, with a small turn toward the pointer (at most about 1.5 degrees)
    const [pos, look] = this.camAt(S);
    const cam = this.camera;
    const fv = this.fovNow + (this.portrait ? 12 : 0);
    if (Math.abs(cam.fov - fv) > .01){ cam.fov = fv; cam.updateProjectionMatrix(); }
    cam.position.copy(pos);
    if (this.portrait){ const px = 1.4 * ss(.4, .75, s) * (1 - ss(SPLIT, .46, S)) + 1.2 * ss(.43, .5, S) * (1 - ss(.6, .66, S)); look.x += px; cam.position.x += px;
      // on phones the climax comes closer and looks a little higher, so the pavilion and the rising light share the frame
      const up = ss(.88, .95, S); look.y += 1.6 * up; cam.position.y += .4 * up;
      cam.position.sub(look).multiplyScalar(1.3 - .12 * up).add(look); }
    if (this.shiftX || this.shiftY){
      const fwd = this.v1 || (this.v1 = new THREE.Vector3()), right = this.v2 || (this.v2 = new THREE.Vector3()), up = this.v3 || (this.v3 = new THREE.Vector3());
      fwd.subVectors(look, cam.position); const dist = fwd.length(); fwd.normalize();
      right.crossVectors(fwd, cam.up).normalize(); up.crossVectors(right, fwd);
      const half = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * dist;
      look.addScaledVector(right, -half * cam.aspect * this.shiftX).addScaledVector(up, -half * this.shiftY);
    }
    cam.lookAt(look);
    cam.rotateY(-this.mouseS.x * .026); cam.rotateX(this.mouseS.y * .016);
    this.sky.position.copy(cam.position);

    this.text(k);
  }

  // the floating label: stages ask for it while they are pointed at; the engine shows one, beside a point in the scene
  // dock: a panel set in the scene's lower right corner (top on phones), clear of the subject, instead of a label beside it
  wantTip(title, text, at, dock){ this.tipReq = { title, text, at, dock: !!dock }; }
  showTip(req){
    const tip = this.tip; if (!tip) return;
    const on = !!req;
    if (on){
      if (!this.tipB){ this.tipB = tip.querySelector('b'); this.tipS = tip.querySelector('span'); }
      const key = req.title + '|' + req.text;
      if (key !== this.tipKey){ this.tipKey = key; this.tipB.textContent = req.title; this.tipS.textContent = req.text; }
      if (req.dock !== this.tipDock){ this.tipDock = req.dock; tip.classList.toggle('dock', req.dock); if (req.dock) tip.style.left = tip.style.top = ''; }
      if (!req.dock){
        const w = this.pin.clientWidth, h = this.pin.clientHeight, tw = tip.offsetWidth || 260, th = tip.offsetHeight || 90;
        const p = (this.v4 || (this.v4 = new THREE.Vector3())).copy(req.at).project(this.camera);
        const x = clamp((p.x * .5 + .5) * w, tw + 16, w - 16), y = clamp((-p.y * .5 + .5) * h, th / 2 + 16, h - th / 2 - 16);
        tip.style.left = x.toFixed(0) + 'px'; tip.style.top = y.toFixed(0) + 'px';
      }
    }
    if (on !== this.tipOn){ tip.classList.toggle('on', on); this.tipOn = on; }
  }

  // Warm-up, spread out so no single frame carries it:
  // 1. compile every material for the target the scene is really drawn into (the bloom buffer on tier A),
  //    in parallel where the browser allows it (KHR_parallel_shader_compile), without blocking the page;
  // 2. upload every texture;
  // 3. draw each stage's key moments once, one per animation frame, so shadow, mirror, refraction and bloom
  //    buffers are allocated and their pipelines built before the reader arrives.
  async warm(){
    const r = this.renderer, t0 = performance.now();
    const target = this.composer ? this.composer.renderTarget1 : null;
    try {
      r.setRenderTarget(target);
      const p = r.compileAsync ? r.compileAsync(this.scene, this.camera) : null;
      r.setRenderTarget(null);
      if (p) await p;
    } catch (e) { r.setRenderTarget(null); }
    this.warmLog = { compile: performance.now() - t0 };
    await nextFrame();
    this.scene.traverse(o => { const m = o.material; if (!m) return;
      [].concat(m).forEach(mm => ['map', 'roughnessMap', 'bumpMap', 'envMap'].forEach(k => { if (mm[k] && mm[k].isTexture) r.initTexture(mm[k]); })); });
    // 3. each key moment: first its not-yet-seen objects a few at a time (so each frame compiles only a few
    //    programs, in every pass they appear in: main, shadow, mirror, refraction), then the whole frame once
    const keep = this.cur, at = [...new Set(this.parts.flatMap(p => p.warmAt || []))].sort((a, b) => a - b);
    const frames = [], seen = new Set(), CH = 2, all = [];
    this.scene.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o !== this.mirror && o !== this.sky) all.push(o); });
    const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    const step = async (only) => {
      await nextFrame();
      const t = performance.now(), pg = r.info.programs.length, vis = all.map(o => o.visible);
      if (only) all.forEach(o => { if (!only.has(o)) o.visible = false; });
      this.frameNo++; if (this.T.shadow) r.shadowMap.needsUpdate = true;
      r.info.reset(); this.render();
      if (only) all.forEach((o, i) => { o.visible = vis[i]; });
      frames.push((performance.now() - t).toFixed(0) + (r.info.programs.length > pg ? '+' + (r.info.programs.length - pg) : ''));
    };
    this.prepare(at[0], 0); await step(new Set());   // render targets, shadow map and bloom chain allocated with nothing to draw
    for (const s of at){
      this.frameNo++; this.prepare(s, 0);
      const fresh = all.filter(o => shown(o) && !seen.has(o));
      for (let i = 0; i < fresh.length; i += CH){
        this.prepare(s, 0);
        const only = new Set(fresh.slice(i, i + CH)); only.forEach(o => seen.add(o));
        await step(only);
      }
      this.prepare(s, 0); await step(null);
    }
    // 4. the browser also pays a one-time cost the first time it paints this section's layers (text, rail, scrim,
    //    grain, canvas). Pay it now, out of sight: show the section for a few frames at 0.2 % opacity, then put it back.
    //    The fallback picture is dropped first, so this never decodes it.
    this.root.classList.add('gl-ready');
    const st = this.pin.style, before = st.cssText;
    st.cssText = before + ';position:fixed;left:0;right:0;top:0;opacity:.002;pointer-events:none;z-index:2147483000';
    // each stage's text, rail and canvas state at least once (stage 01 at its start, stage 02 at its end)
    for (const s of [0, .38, .55, .74, 1]){   // each stage's text, rail and scene state at least once
      this.prepare(s, 0);
      for (let i = 0; i < 2; i++){ await nextFrame(); const t = performance.now(); this.frameNo++; this.render(); frames.push('p' + (performance.now() - t).toFixed(0)); }
    }
    await nextFrame();
    st.cssText = before;
    this.root.classList.remove('gl-ready');
    this.warmLog.frames = frames; this.warmLog.total = performance.now() - t0; this.warmEndT = performance.now();
    this.pickT0 = undefined;
    this.cur = keep; this.shadowKey = null;
  }

  text(k){
    const S = k.S;
    this.stages.forEach((st, i) => {
      const el = this.steps[i]; if (!el || !st.text) return;
      const a = st.text(k);
      el.style.opacity = a.toFixed(3);
      const dy = Math.round((1 - a) * 18); el.style.transform = dy ? `translateY(${dy}px)` : 'none';   // whole pixels: crisp text
      el.style.visibility = a < .01 ? 'hidden' : 'visible';
    });
    let on = 0; this.stages.forEach((st, i) => { if (S >= st.railFrom) on = i; });
    this.rail.forEach((li, i) => li.classList.toggle('on', i === on));
    if (this.end) this.end.style.opacity = ss(.97, 1, S).toFixed(3);
  }

  // lab test hook: freeze the loop and draw one exact frame (scroll s, clock t) for pixel comparisons
  snap(s, t = 3){
    this.frozen = true; const U = this.U;
    U.time.value = t; this.parts.forEach(p => p.setClock && p.setClock(this, t));
    this.mouse.set(0, 0); this.mouseS.set(0, 0); this.ndc.set(9, 9); this.hovS = 0; U.hov.value = 0; this.pickT0 = undefined;
    this.cur = this.target = s; this.frameNo++; if (this.T.shadow) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.info.reset(); this.draw(s, 0);
    const i = this.renderer.info.render; return { calls: i.calls, tris: i.triangles };
  }

  hud(now, dt){
    if (!this.hudEl){ this.hudEl = document.createElement('pre'); this.hudEl.className = 'story-hud'; this.pin.appendChild(this.hudEl); this.fps = []; this.gpu = gpuName(); }
    this.fps.push(dt); if (this.fps.length > 60) this.fps.shift();
    if (now - (this.hudT || 0) < 250) return; this.hudT = now;
    const ms = this.fps.reduce((a, b) => a + b, 0) / this.fps.length * 1000, info = this.renderer.info.render;
    const ev = this.early, worst = ev.reduce((w, f) => (f[0] > w[0] ? f : w), [0, 0, 0, 0]);
    const lt = (window.__lt || []).filter(e => e.startTime < (this.firstT || 1e12)), ltMax = lt.reduce((m, e) => Math.max(m, e.duration), 0);
    const b = this.buildLog.reduce((a, x) => a + x, 0), bMax = Math.max(0, ...this.buildLog), w = this.warmLog || {};
    this.hudEl.textContent = `${this.entries ? 'entry ' + (this.entries + 1) + '  ' : ''}tier ${this.tierName}${this.downgraded ? ' (' + this.downgraded + ')' : ''}\n${(1000 / ms).toFixed(0)} fps  ${ms.toFixed(1)} ms\ndraw calls ${info.calls}\ntriangles ${(info.triangles / 1000).toFixed(1)}k\npoints ${this.particleCount}\npixel ratio ${this.renderer.getPixelRatio()}\n` +
      `worst early frame ${(this.worstMs || 0).toFixed(0)} ms (at ${worst[1].toFixed(3)}, cpu ${worst[2].toFixed(1)}, +${worst[3]} prog)\n` +
      `early frames >20 ms: ${ev.filter(f => f[0] > 20).length} of ${ev.length}\n` +
      `build ${b.toFixed(0)} ms (max step ${bMax.toFixed(0)}), compile ${(w.compile || 0).toFixed(0)} ms, warm ${(w.frames || []).join('/')}\n` +
      `first frames ${this.early.slice(0, 14).map(f => f[0].toFixed(0)).join(' ')}\n` +
      `slow at ${ev.filter(f => f[0] > 20).map(f => f[4].toFixed(0) + 'ms/' + f[1].toFixed(3)).join(' ')}\n` +
      `heap MB ${ev.slice(0, 14).map(f => f[5].toFixed(0)).join(' ')}\n` +
      ((window.__loaf || []).filter(e => this.firstT && e.t > this.firstT - 400 && e.t < this.firstT + 2000).map(e => `loaf +${(e.t - this.firstT).toFixed(0)} ${e.d.toFixed(0)}ms js ${e.script.toFixed(0)} style ${e.style.toFixed(0)} render ${e.render.toFixed(0)} ${e.top}`).join('\n') || 'no long frames near entry') + '\n' +
      `visible after warm ${((this.visibleT || 0) - (this.warmEndT || 0)).toFixed(0)} ms\n` +
      `long tasks before entry ${lt.length} (max ${ltMax.toFixed(0)} ms)\nscroll ${this.cur.toFixed(3)}\n${this.gpu || ''}`;
  }
}
