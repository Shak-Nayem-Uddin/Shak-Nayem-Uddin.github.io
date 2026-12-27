// The thread of light that runs through the whole story: from the data core's conduits into the plaza (03),
// out as four streams to the lanes of work (04), and on as four channels into the terraces (05).
// One shader for every piece of it. Each curve has its own reveal (how far it has drawn), its own pulse (a
// single travelling event, not a crawl) and its own highlight; light fades with the scene's fog.
import { THREE } from './util.js';

const MAX = 24;
// aH marks the soft shell of light drawn around each line (0 the line itself, 1 its glow)
const VS = `attribute float aK; attribute float aH; varying vec2 vUv; varying float vK; varying float vD; varying float vH; varying float vF;
  void main(){ vUv = uv; vK = aK; vH = aH; vec4 mv = modelViewMatrix * vec4(position, 1.); vD = -mv.z;
    vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`;
const FS = `#define MAX ${MAX}
  uniform float uOn, uBoost, uBase, uW, uFog;
  uniform float uRev[MAX]; uniform float uPul[MAX]; uniform float uHi[MAX];
  uniform vec3 uCol;
  varying vec2 vUv; varying float vK; varying float vD; varying float vH; varying float vF;
  void main(){
    int k = int(vK + .5);
    float x = vUv.x;
    if (x > uRev[k]) discard;
    float p = uPul[k];
    float pulse = p < -.5 ? 0. : exp(-pow((x - p) / uW, 2.)) * 1.7 + exp(-pow((x - p + uW * 1.6) / (uW * 3.), 2.)) * .35;
    float head = smoothstep(uRev[k] - .03, uRev[k], x) * step(uRev[k], .995) * .9;
    float a = (uBase + pulse + head + uHi[k] * .9) * uOn;
    a *= exp(-pow(uFog * vD, 2.));
    a *= mix(1., .3 * vF * vF * vF, step(.5, vH));   // the glow fades out towards its own edge
    gl_FragColor = vec4(uCol * a * uBoost, 1.); }`;

// curves: [{ curve, k }] (k: the curve's slot, 0 to 23); radius in metres
export function makeThread(E, curves, { radius = .012, base = .18, width = .04, color = 0xf2bcd6, segments = 96 } = {}){
  const geos = curves.flatMap(({ curve, k, r }) => [0, 1].map((h) => {
    const g = new THREE.TubeGeometry(curve, segments, (r || radius) * (h ? 5 : 1), h ? 8 : 6, false), n = g.attributes.position.count;
    g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(n).fill(k), 1));
    g.setAttribute('aH', new THREE.BufferAttribute(new Float32Array(n).fill(h), 1));
    return g;
  }));
  const U = {
    uOn: { value: 0 }, uBoost: E.U.boost, uBase: { value: base }, uW: { value: width }, uFog: { value: .026 },
    uRev: { value: new Array(MAX).fill(0) }, uPul: { value: new Array(MAX).fill(-1) }, uHi: { value: new Array(MAX).fill(0) },
    uCol: { value: new THREE.Color(color) }
  };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  return { geos, U, mat };
}

// a timeline helper: a value that rises from 0 to 1 over [t0, t0 + d] seconds
export const ramp = (t, t0, d) => Math.min(1, Math.max(0, (t - t0) / d));
export const smoother = (x) => x * x * x * (x * (x * 6 - 15) + 10);
