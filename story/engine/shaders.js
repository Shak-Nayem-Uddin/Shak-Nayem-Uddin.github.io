// GLSL shared by the stages: noise, the paper burn, particles on Bezier streams, light trails.
import { THREE } from './util.js';

export const NOISE = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1., 0.)), u.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), u.x), u.y); }
`;

// Paper: each sheet lifts, then burns away from one edge with a glowing rim. The same code runs in
// the shadow pass so a sheet that has gone casts no shadow.
export function patchPaper(material, U, depth){
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uDis: U.dis, uSettle: U.settle, uHov: U.hov, uPtr: U.ptr, uTime: U.time, uPick: U.pick, uPickC: U.pickC });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aDelay; attribute float aSeed; attribute float aVar; attribute float aCurl; attribute float aTint; attribute float aAO; attribute vec2 aN; attribute float aRank;
        uniform float uDis, uSettle, uHov, uTime, uPick; uniform vec3 uPtr, uPickC;
        varying float vD; varying float vSeed; varying vec2 vLUv; varying vec2 vPUv; varying float vTint; varying float vAO;`)
      .replace('#include <project_vertex>', `
        vLUv = uv; vSeed = aSeed; vTint = aTint; vAO = aAO;
        vPUv = vec2((uv.x + mod(aVar, 4.)) * .25, (uv.y + floor(aVar / 4.)) * .5);
        transformed.y += aCurl * (aN.x * aN.x * .65 + aN.y * aN.y * .35 + aN.x * aN.y * .3);
        vec3 ic = (instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
        float d = clamp((uDis - aDelay) / .16, 0., 1.); vD = d;
        float st = smoothstep(ic.y * 1.6 + aSeed * .08, ic.y * 1.6 + aSeed * .08 + .3, uSettle);
        float lift = smoothstep(0., .6, d) * (.16 + aSeed * .22);
        float hov = uHov * (1. - smoothstep(.2, 1.15, length(ic.xz - uPtr.xz))) * (.015 + ic.y * .45);
        float pk = uPick * step(length(ic.xz - uPickC.xz), .3) * step(aRank, 7.5);
        float fan = pk * (.16 + (7. - aRank) * .06);
        vec3 off = vec3(sin(uTime * 1.3 + aSeed * 30.) * .025 * d + pk * (aSeed - .5) * .12, lift + hov + fan + (1. - st) * (1.1 + aSeed * .3), cos(uTime * 1.1 + aSeed * 20.) * .025 * d + pk * (3.5 - aRank) * .035);
        if (pk > 0.){ float ang = pk * (aSeed - .5) * .5, ca = cos(ang), sa = sin(ang); vec3 tr = transformed;
          transformed.x = tr.x * ca - tr.y * sa; transformed.y = tr.x * sa + tr.y * ca + sin(uTime * 1.7 + aSeed * 9.) * .004 * pk; }
        vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        mvPosition.xyz += off;
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`);
    const cut = `
        float nz = vn(vLUv * vec2(7., 10.) + vSeed * 17.) * .55 + vn(vLUv * 29. + vSeed * 3.) * .2 + vLUv.y * .25;
        float th = vD * 1.06 - .03;
        if (nz < th) discard;
        float edge = (1. - smoothstep(th, th + .07, nz)) * step(.001, vD);`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying float vD; varying float vSeed; varying vec2 vLUv; varying vec2 vPUv; varying float vTint; varying float vAO;` + NOISE);
    if (depth){
      sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', cut + '\n#include <clipping_planes_fragment>');
    } else {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <map_fragment>', cut + `
          diffuseColor *= texture2D(map, vPUv);
          diffuseColor.rgb *= mix(vec3(1.), vec3(1.02, .97, .9), vTint) * vAO * (.97 + .06 * vSeed);
          diffuseColor.rgb *= 1. - edge * .6;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += vec3(1., .58, .76) * edge * 1.7;`);
    }
  };
  material.customProgramCacheKey = () => depth ? 'paper-depth' : 'paper';
}

export const BEZ = `
uniform vec3 uC[32];
vec3 bez(int i, float t){ vec3 a = uC[i * 4], b = uC[i * 4 + 1], c = uC[i * 4 + 2], d = uC[i * 4 + 3]; float u = 1. - t;
  return u * u * u * a + 3. * u * u * t * b + 3. * u * t * t * c + t * t * t * d; }
vec3 bezT(int i, float t){ vec3 a = uC[i * 4], b = uC[i * 4 + 1], c = uC[i * 4 + 2], d = uC[i * 4 + 3]; float u = 1. - t;
  return 3. * u * u * (b - a) + 6. * u * t * (c - b) + 3. * t * t * (d - c); }
`;

// Points of light: born on a sheet as it burns, they lift, join a conduit, follow it and spiral into the core.
export const PARTICLE_VS = BEZ + `
uniform float uDis, uSize, uPR, uTime;
uniform vec3 uCore;
attribute vec3 aStart; attribute vec3 aLift; attribute float aCurve, aDelay, aSeed, aJoin; attribute vec2 aOff;
varying float vA; varying float vHot;
void main(){
  float lp = clamp((uDis - aDelay) / .42, 0., 1.);
  int ci = int(aCurve + .5);
  vec3 p; float hot = 0.;
  if (lp < .22){
    float a = lp / .22, e = 1. - pow(1. - a, 3.);
    p = mix(aStart, aLift, e);
    p.x += sin(a * 6. + aSeed * 20.) * .06 * a; p.z += cos(a * 5. + aSeed * 13.) * .06 * a;
    hot = 1. - a * .6;
  } else if (lp < .34){
    float a = (lp - .22) / .12; vec3 c0 = bez(ci, aJoin);
    vec3 m = mix(aLift, c0, .5) + vec3(0., .3, 0.); float u = 1. - a;
    p = u * u * aLift + 2. * u * a * m + a * a * c0;
  } else if (lp < .86){
    float a = mix(aJoin, 1., (lp - .34) / .52);
    p = bez(ci, a);
    vec3 T = normalize(bezT(ci, a)); vec3 N = normalize(cross(T, vec3(0., 1., 0.)) + 1e-4); vec3 B = cross(T, N);
    p += (N * aOff.x + B * aOff.y) * .05;
  } else {
    float a = (lp - .86) / .14; vec3 e = bez(ci, 1.);
    vec3 c = vec3(uCore.x, e.y + (aSeed - .5) * .5, uCore.z);
    vec2 d = e.xz - c.xz; float r = length(d) * (1. - a), ang = a * 2.6 + aSeed;
    vec2 dir = normalize(d + 1e-4); float ca = cos(ang), sa = sin(ang);
    vec2 rd = vec2(dir.x * ca - dir.y * sa, dir.x * sa + dir.y * ca);
    p = vec3(c.x + rd.x * r, mix(e.y, c.y, a), c.z + rd.y * r);
  }
  float alpha = smoothstep(0., .02, lp) * (1. - smoothstep(.94, 1., lp));
  vA = alpha; vHot = hot;
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = alpha <= 0. ? 0. : uSize * uPR * (.55 + .9 * fract(aSeed * 7.13)) * (1. + hot * .5) / -mv.z;
}`;
export const PARTICLE_FS = `
uniform float uBoost;
varying float vA; varying float vHot;
void main(){
  float d = length(gl_PointCoord - .5);
  float a = smoothstep(.5, .0, d); a *= a;
  vec3 col = mix(vec3(.84, .5, .68), vec3(1., .9, .86), vHot * .7 + smoothstep(.25, 0., d) * .5);
  gl_FragColor = vec4(col * uBoost, a * vA);
}`;

// The data that keeps flowing once the core is built.
export const AMBIENT_VS = BEZ + `
uniform float uTime, uAmb, uSize, uPR;
attribute float aCurve, aPhase, aSeed; attribute vec2 aOff;
varying float vA;
void main(){
  int ci = int(aCurve + .5);
  float t = fract(aPhase + uTime * (.045 + aSeed * .03));
  vec3 p = bez(ci, t);
  vec3 T = normalize(bezT(ci, t)); vec3 N = normalize(cross(T, vec3(0., 1., 0.)) + 1e-4); vec3 B = cross(T, N);
  p += (N * aOff.x + B * aOff.y) * .04;
  vA = uAmb * smoothstep(0., .08, t) * (1. - smoothstep(.9, 1., t));
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = vA <= 0. ? 0. : uSize * uPR * (.5 + aSeed) / -mv.z;
}`;
export const AMBIENT_FS = `
uniform float uBoost; varying float vA;
void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, 0., d); gl_FragColor = vec4(vec3(.9, .62, .76) * uBoost, a * a * vA); }`;

// Conduits: thin lines of light drawn from the paper to the core, with pulses running along them.
export const TUBE_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
export const TUBE2_VS = `attribute float aOff; attribute float aK; varying vec2 vUv; varying float vOff; varying float vK; void main(){ vUv = uv; vOff = aOff; vK = aK; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
export const TUBE_FS = `
uniform float uReveal, uTime, uOn, uBoost, uHalo, uHi;
varying vec2 vUv; varying float vOff; varying float vK;
void main(){
  float x = vUv.x;
  if (x > uReveal) discard;
  float head = smoothstep(uReveal - .06, uReveal, x) * step(uReveal, .999);
  float f = fract(x * 6. - uTime * .55 + vOff);
  float pulse = smoothstep(0., .015, f) * (1. - smoothstep(.015, .07, f)) * smoothstep(.04, .2, x);
  float hi = step(abs(vK - uHi), .1);
  float b = (.2 + hi * .3 * uOn + pulse * .95 * uOn * (1. + hi * 1.5) + head * 1.6) * (1. - uHalo * .85);
  gl_FragColor = vec4(vec3(.86, .56, .72) * b * uBoost, (uHalo > .5 ? .16 : 1.) * smoothstep(0., .02, x));
}`;
