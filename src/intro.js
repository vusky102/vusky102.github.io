// Intro: one particle cloud says hello in Vietnamese, English and Korean, then
// spirals into the accretion disk as the black hole switches on.
// Glyph point clouds are baked by tools/bake_glyphs.py into src/hello-points.js.
import * as THREE from 'three';

const vert = /* glsl */ `
attribute vec2 aA;attribute vec2 aB;attribute vec2 aC;attribute vec3 aD;attribute vec4 aR;
uniform float uI,uT,uTime,uW,uPix,uFade;
varying float vA;varying vec3 vC;
vec3 shape(float k){
  if(k<.5) return (aR.xyz-.5)*vec3(34.,20.,14.)+vec3(0.,0.,-12.);
  if(k<1.5) return vec3(aA*uW,-10.+(aR.z-.5)*.3);
  if(k<2.5) return vec3(aB*uW,-10.+(aR.z-.5)*.3);
  if(k<3.5) return vec3(aC*uW,-10.+(aR.z-.5)*.3);
  return aD;
}
void main(){
  float l=clamp(uT*1.35-aR.w*.35,0.,1.);float e=l*l*(3.-2.*l);
  vec3 p=mix(shape(uI),shape(uI+1.),e);
  float k=sin(e*3.14159);
  p+=k*vec3(sin(aR.y*50.+uTime*2.),cos(aR.x*50.+uTime*1.7),sin(aR.z*40.+uTime))*(.5+aR.w*1.6);
  p.xy+=vec2(sin(uTime*1.3+aR.x*30.),cos(uTime*1.1+aR.y*30.))*.012;
  vec4 mv=modelViewMatrix*vec4(p,1.);
  gl_PointSize=max(1.,uPix*(.028+.03*aR.w)/-mv.z);
  gl_Position=projectionMatrix*mv;
  vA=uFade*(.22+.3*aR.z);
  vC=mix(vec3(.88,.92,1.),aR.x>.86?vec3(1.,.62,.3):vec3(.5,.76,1.),aR.y*.7);
}`;
const frag = /* glsl */ `
varying float vA;varying vec3 vC;
void main(){vec2 d=gl_PointCoord-.5;float a=smoothstep(.5,.1,length(d))*vA;if(a<.01)discard;gl_FragColor=vec4(vC*.9,a);}`;

// timeline in seconds: [start, end] of each of the four morphs
const MORPHS = [[0.2, 1.4], [2.2, 3.2], [4.0, 5.0], [5.8, 7.0]];
const MASS = [6.0, 7.9];
const END = 8.0;
// sound cues: [time, name, arg], fired once each as the timeline passes them
const CUES = [...MORPHS.map(([t0], i) => [t0, 'morph', i]), [MASS[0], 'ignite'], [MASS[1] - 0.15, 'bloom']].sort((a, b) => a[0] - b[0]);

export async function createIntro(camera, { count, onProgress, onCue = () => {} }) {
  const { N, SCALE, DATA } = await import('./hello-points.js');
  onProgress(0.6);
  const bin = atob(DATA), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const raw = new Int16Array(bytes.buffer);
  onProgress(1);

  const n = Math.min(count, N);
  const word = (w) => { const out = new Float32Array(n * 2); for (let i = 0; i < n * 2; i++) out[i] = raw[w * N * 2 + i] / SCALE; return out; };
  const disk = new Float32Array(n * 3), rand = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = 2.6 + Math.random() ** 1.6 * 7;
    disk.set([Math.cos(a) * r, -0.4, Math.sin(a) * r - 15.5], i * 3);
    rand.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('aA', new THREE.BufferAttribute(word(0), 2));
  geo.setAttribute('aB', new THREE.BufferAttribute(word(1), 2));
  geo.setAttribute('aC', new THREE.BufferAttribute(word(2), 2));
  geo.setAttribute('aD', new THREE.BufferAttribute(disk, 3));
  geo.setAttribute('aR', new THREE.BufferAttribute(rand, 4));
  const uniforms = { uI: { value: 0 }, uT: { value: 0 }, uTime: { value: 0 }, uW: { value: 10 }, uPix: { value: 600 }, uFade: { value: 0 } };
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
  points.frustumCulled = false;
  points.renderOrder = 10;
  camera.add(points);

  let t = 0, nextCue = 0;
  const ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
  const clamp01 = (x) => Math.min(1, Math.max(0, x));
  return {
    get done() { return t >= END; },
    skip() { t = END; nextCue = CUES.length; uniforms.uFade.value = 0; points.visible = false; },
    resize(drawingHeight) {
      const h = 2 * 10 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      uniforms.uW.value = Math.min(h * camera.aspect * 0.84, 12);
      uniforms.uPix.value = drawingHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    },
    // returns the black hole's mass (0 to 1) for this moment of the intro
    update(dt) {
      t += dt;
      while (nextCue < CUES.length && t >= CUES[nextCue][0]) { const [, name, arg] = CUES[nextCue++]; onCue(name, arg); }
      uniforms.uTime.value = t;
      let i = 0;
      while (i < MORPHS.length - 1 && t > MORPHS[i + 1][0]) i++;
      uniforms.uI.value = i;
      uniforms.uT.value = clamp01((t - MORPHS[i][0]) / (MORPHS[i][1] - MORPHS[i][0]));
      uniforms.uFade.value = Math.min(clamp01(t / 0.6), 1 - clamp01((t - 6.5) / 1.3));
      points.visible = t < END;
      return ease(clamp01((t - MASS[0]) / (MASS[1] - MASS[0])));
    },
  };
}
