// Final lens pass: chromatic fringing that grows with scroll speed, vignette and film grain.
export const FinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uAberr: { value: 0.002 },
    uGrain: { value: 0.045 },
    uVignette: { value: 0.55 },
  },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;uniform float uTime,uAberr,uGrain,uVignette;varying vec2 vUv;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){
      vec2 d=vUv-.5;float r2=dot(d,d);
      vec2 off=d*uAberr*(.6+r2*4.);
      vec3 c=vec3(texture2D(tDiffuse,vUv+off).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-off).b);
      c*=1.-uVignette*smoothstep(.1,.75,r2*2.);
      c+=(h(vUv*1024.+fract(uTime*7.)*100.)-.5)*uGrain;
      gl_FragColor=vec4(c,1.);
    }`,
};
