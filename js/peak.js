/* Opening scene for the home page.
 * A pinned, full-screen dusk landscape drawn in one WebGL fragment shader: ridges, clouds, a beam of
 * light rising from the peak, and a glowing disc. Scrolling through the section moves the camera up:
 * the headline blurs away, the clouds part, the disc rises and the second line appears inside it.
 * Without WebGL the same text sequence runs over a CSS gradient. */
(function(){
  'use strict';
  var REDUCE = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var live = null;

  function ss(a, b, x){ x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }

  var VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  var FS = [
    'precision highp float;',
    'uniform vec2 uR;uniform float uT,uP,uI,uA;',
    'float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'float n(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);',
    ' return mix(mix(h(i),h(i+vec2(1.,0.)),u.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),u.x),u.y);}',
    'float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<5;i++){v+=a*n(p);p=m*p;a*=.5;}return v;}',
    'float fbm3(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<3;i++){v+=a*n(p);p=m*p;a*=.5;}return v;}',
    'float ridge(float x,float s,float f){float v=0.,a=.5;x=x*f+s;for(int i=0;i<4;i++){v+=a*n(vec2(x,s));x*=2.1;a*=.5;}return v;}',
    'void main(){',
    ' vec2 uv=gl_FragCoord.xy/uR;float asp=uR.x/uR.y;',
    ' vec2 q=vec2((uv.x-.5)*asp,uv.y);',
    ' float p=uP,cam=smoothstep(0.,.9,p);',
    ' vec3 cTop=vec3(.055,.043,.051),cMid=vec3(.17,.08,.12),cWine=vec3(.49,.23,.37),cRose=vec3(.84,.6,.72),cGold=vec3(.96,.76,.56);',
    // sky
    ' float hz=.34-cam*.75;float d=q.y-hz;',
    ' vec3 col=mix(cWine*.95,cMid,smoothstep(0.,.32,d));col=mix(col,cTop,smoothstep(.28,.9,d));',
    ' col+=cRose*.42*exp(-max(d,0.)*5.5)+cGold*.30*exp(-max(d,0.)*16.);',
    // clouds: banks to the right and low, sliding outward and down as the camera rises
    ' float part=cam*.9*q.x/(abs(q.x)+.3);',
    ' vec2 cp=vec2(q.x-part,q.y+cam*1.05);',
    ' float c=fbm(cp*vec2(1.5,2.4)+vec2(uT*.010,uT*.004));',
    ' float c2=fbm3(cp*vec2(3.1,4.6)-vec2(uT*.016,0.));',
    ' float band=smoothstep(.36,.62,cp.y)*(1.-smoothstep(.98,1.28,cp.y));',
    ' float bias=smoothstep(-.7,.9,q.x)*.30-.06+(band-1.)*.55;',
    ' float dens=smoothstep(.40,.72,c+bias+c2*.14);',
    ' float lit=clamp((c-fbm3(cp*vec2(1.5,2.4)+vec2(uT*.010,uT*.004)+vec2(.0,-.06)))*6.+.5,0.,1.);',
    ' vec3 cc=mix(cMid*1.7,mix(cRose*1.1,cGold,.3),lit*(.6+.4*exp(-max(cp.y-.35,0.)*2.)));',
    ' dens*=1.-cam*.85*exp(-pow(q.x/(.12+cam*.25),2.));',
    ' col=mix(col,cc,dens*.95*(1.-cam*.3));',
    // three ridges, nearer ones move faster
    ' for(int i=0;i<3;i++){float fi=float(i);',
    '  float y=hz-.02-fi*.07+ridge(q.x,fi*7.3+1.,1.2+fi*.8)*(.16+fi*.06)-cam*fi*.35;',
    '  if(fi==1.){y+=.10*exp(-pow(q.x/.16,2.));}',
    '  vec3 rc=mix(mix(cWine*.75,cRose*.55,.35),vec3(.075,.045,.062),fi/2.);',
    '  rc+=cRose*.22*exp(-max(y-q.y,0.)*60.)*(1.-fi*.3);',
    '  col=mix(col,rc,1.-smoothstep(y-.0025,y+.0025,q.y));}',
    // beam from the peak: core, glow and a bright head that climbs
    ' float base=hz-.09+ridge(0.,8.3,2.)*.22+.10-cam*.35;',
    ' float head=mix(base,.80,uI)+cam*1.25;',
    ' {float t=clamp((q.y-base)/max(head-base,.001),0.,1.);',
    '  float m=smoothstep(base-.03,base+.005,q.y)*(1.-smoothstep(head-.12,head,q.y))*uI*(1.-uA*mix(.72,.82,step(asp,1.))*(1.-smoothstep(.66,.8,q.y)));',
    '  float w=mix(.012,.0022,t);',
    '  col+=mix(cGold,vec3(1.),.4)*exp(-pow(q.x/w,2.))*(.55+.5*(1.-t))*m;',
    '  col+=cRose*.32*exp(-abs(q.x)/(.035+.06*(1.-t)))*(1.-t*.6)*m;}',
    ' float hd=length(vec2(q.x,(q.y-head)*.6));col+=vec3(1.,.93,.85)*(exp(-hd*hd*9000.)+.35*exp(-hd*90.))*uI;',
    // the disc rises and grows
    ' float s=smoothstep(.36,.96,p);',
    ' if(s>0.){float k=clamp(asp*1.1,.6,1.);vec2 dc=vec2(0.,mix(-1.30,.30+(1.-k)*.22,s));float r=mix(.72,.94,s)*k;float dd=length(q-dc);',
    '  float e=dd/r;vec3 dcol=mix(cWine*.5,mix(cWine*1.05,cRose*1.08,smoothstep(.62,1.,e)),smoothstep(.15,.85,e));',
    '  dcol=mix(dcol,cGold,.28*smoothstep(.80,1.,e)*smoothstep(0.,.7,(dc.y-q.y)/r+.3));',
    '  dcol*=.95+.10*fbm(q*5.+vec2(uT*.02,0.));',
    '  col=mix(col,dcol,1.-smoothstep(.996,1.002,e));',
    '  col+=cRose*.38*exp(-max(dd-r,0.)*10.)*step(r,dd)*s;}',
    // vignette, fade-in and dither
    ' col*=1.-.38*pow(length((uv-.5)*vec2(1.,.9)),2.2);',
    ' col*=mix(.0,1.,smoothstep(0.,.35,uI));',
    ' col+=(h(gl_FragCoord.xy+uT)-.5)/255.*2.;',
    ' gl_FragColor=vec4(col,1.);}'
  ].join('\n');

  function Scene(root){
    var self = this;
    this.root = root;
    this.pin = root.querySelector('.peak-pin');
    this.copy = root.querySelector('.peak-copy');
    this.two = root.querySelector('.peak-two');
    this.hint = root.querySelector('.scrollhint');
    this.canvas = root.querySelector('.peak-sky');
    this.t0 = performance.now();
    this.quiet = document.body.classList.contains('q');
    this.on = true; this.raf = 0; this.lastP = -1;
    this.gl = null;
    try { this.gl = this.canvas.getContext('webgl', {antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance'}); } catch (e) {}
    if (this.gl && !this.build()) this.gl = null;
    if (!this.gl) root.classList.add('nogl');
    this.size();
    this.onResize = function(){ self.size(); self.kick(); };
    this.onScroll = function(){ self.kick(); };
    addEventListener('resize', this.onResize);
    addEventListener('scroll', this.onScroll, {passive: true});
    if ('IntersectionObserver' in window){
      this.io = new IntersectionObserver(function(es){ self.on = es[0].isIntersecting; if (self.on) self.kick(); });
      this.io.observe(root);
    }
    this.kick();
  }
  Scene.prototype.build = function(){
    var g = this.gl;
    function sh(t, s){ var o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); return g.getShaderParameter(o, g.COMPILE_STATUS) ? o : null; }
    var v = sh(g.VERTEX_SHADER, VS), f = sh(g.FRAGMENT_SHADER, FS);
    if (!v || !f) return false;
    var pr = g.createProgram(); g.attachShader(pr, v); g.attachShader(pr, f); g.linkProgram(pr);
    if (!g.getProgramParameter(pr, g.LINK_STATUS)) return false;
    g.useProgram(pr);
    var b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    var a = g.getAttribLocation(pr, 'a'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0);
    this.u = {R: g.getUniformLocation(pr, 'uR'), T: g.getUniformLocation(pr, 'uT'), P: g.getUniformLocation(pr, 'uP'), I: g.getUniformLocation(pr, 'uI'), A: g.getUniformLocation(pr, 'uA')};
    return true;
  };
  Scene.prototype.size = function(){
    if (!this.gl) return;
    var w = this.pin.clientWidth, h = this.pin.clientHeight, small = w < 760;
    // close to the screen's own resolution so ridges and the beam stay sharp, with a pixel budget for slower GPUs
    var k = Math.min(window.devicePixelRatio || 1, 2) * (small ? .85 : 1), cap = small ? 1.6e6 : 4.2e6;
    if (w * h * k * k > cap) k *= Math.sqrt(cap / (w * h * k * k));
    this.canvas.width = Math.max(2, Math.round(w * k)); this.canvas.height = Math.max(2, Math.round(h * k));
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.lastP = -1;
  };
  Scene.prototype.progress = function(){
    var r = this.root.getBoundingClientRect(), span = this.root.offsetHeight - this.pin.offsetHeight;
    return span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0;
  };
  Scene.prototype.kick = function(){
    var self = this;
    if (!this.raf) this.raf = requestAnimationFrame(function(t){ self.raf = 0; self.frame(t); });
  };
  Scene.prototype.frame = function(now){
    if (!this.root.isConnected){ this.destroy(); return; }
    var p = this.progress(), el = (now - this.t0) / 1000;
    var intro = this.quiet || REDUCE ? 1 : ss(.1, 2.6, el);
    // text: the headline blurs and lifts away, the second line settles into the disc
    var lt = this.pin.clientWidth < this.pin.clientHeight ? .09 : 0;   // portrait: the disc reaches the centre later
    var a = ss(.03, .34, p), b = ss(.62 + lt, .86 + lt * .8, p);
    if (p !== this.lastP){
      this.copy.style.opacity = (1 - a).toFixed(3);
      this.copy.style.filter = a > .001 ? 'blur(' + (a * 18).toFixed(1) + 'px)' : '';
      this.copy.style.transform = a > .001 ? 'translateY(' + (-a * 70).toFixed(1) + 'px) scale(' + (1 - a * .05).toFixed(3) + ')' : '';
      this.copy.style.visibility = a > .985 ? 'hidden' : '';
      if (this.two){
        this.two.style.opacity = b.toFixed(3);
        this.two.style.filter = b < .999 ? 'blur(' + ((1 - b) * 14).toFixed(1) + 'px)' : '';
        this.two.style.transform = b < .999 ? 'translateY(' + ((1 - b) * 40).toFixed(1) + 'px)' : '';
      }
      if (this.hint) this.hint.style.opacity = p > .02 ? '0' : '';
      // at the end of the scene the bottom of the picture fades into the page, so the next section follows without an edge
      this.pin.style.setProperty('--fade', (ss(.7, 1, p) * 30).toFixed(1) + '%');
    }
    // when nothing moves but the drifting clouds, 30 frames a second is plenty
    var idle = p === this.lastP && intro >= 1 && now - (this.lastDraw || 0) < 32;
    if (this.gl && !idle){
      this.lastDraw = now;
      var g = this.gl;
      g.uniform2f(this.u.R, this.canvas.width, this.canvas.height);
      g.uniform1f(this.u.T, REDUCE ? 0 : el);
      g.uniform1f(this.u.P, p);
      g.uniform1f(this.u.I, intro);
      g.uniform1f(this.u.A, 1 - a);
      g.drawArrays(g.TRIANGLES, 0, 3);
    }
    this.lastP = p;
    // keep drawing while the scene is on screen (clouds drift); with reduced motion only when scrolling
    if (this.on && !REDUCE && !document.hidden) this.kick();
    else if (intro < 1) this.kick();
  };
  Scene.prototype.destroy = function(){
    removeEventListener('resize', this.onResize);
    removeEventListener('scroll', this.onScroll);
    if (this.io) this.io.disconnect();
    if (this.raf) cancelAnimationFrame(this.raf);
    if (this.gl){ var x = this.gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
    if (live === this) live = null;
  };

  document.addEventListener('visibilitychange', function(){ if (!document.hidden && live) live.kick(); });

  window.PEAK = {mount: function(root){
    if (!root || (live && live.root === root)) return;
    if (live) live.destroy();
    live = new Scene(root);
  }};
  if (window._peak){ var r = window._peak; window._peak = null; window.PEAK.mount(r); }
})();
