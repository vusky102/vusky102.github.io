// Full-screen sky: a ray-marched black hole at the world origin that bends the
// starfield around it, with a spinning, Doppler-brightened accretion disk.
// Drawn first, behind every other object, from the real camera matrices, so the
// lensing stays correct wherever the scroll journey takes the camera.
import * as THREE from 'three';

const frag = /* glsl */ `
precision highp float;
uniform vec3 uCamPos;
uniform mat4 uInvProj;
uniform mat4 uCamWorld;
uniform vec2 uRes;
uniform float uTime;
uniform float uMass;

float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*noise(p);p*=2.03;a*=.5;}return s;}

vec3 stars(vec3 d){
  vec3 col=vec3(0.);
  for(int L=0;L<3;L++){
    float sc=110.+float(L)*150.;
    vec3 q=d*sc,c=floor(q),f=fract(q)-.5;
    float h=hash(c+float(L)*17.31);
    if(h>.982){
      vec3 o=vec3(hash(c+1.3),hash(c+2.7),hash(c+4.1))-.5;
      float b=pow(max(0.,1.-length(f-o*.6)*2.3),14.)*(h-.982)/.018*2.4;
      vec3 tint=mix(vec3(.66,.78,1.),vec3(1.,.84,.68),hash(c+9.));
      col+=tint*b*(.7+.3*sin(uTime*1.7+h*91.));
    }
  }
  float band=exp(-pow(dot(d,normalize(vec3(.35,1.,.18)))*3.,2.));
  float n=fbm(d*4.+3.);
  col+=vec3(.20,.27,.52)*band*n*n*.42;
  col+=vec3(.42,.18,.55)*pow(fbm(d*2.4+11.),3.)*.16;
  return col;
}

vec4 disk(vec3 p,vec3 v,float m){
  float r=length(p.xz);
  float inner=2.6*m,outer=9.5*m;
  if(r<inner||r>outer) return vec4(0.);
  float x=(r-inner)/(outer-inner);
  float spin=uTime*1.1/pow(r/inner,1.5);
  float cs=cos(spin),sn=sin(spin);
  vec2 q=mat2(cs,-sn,sn,cs)*p.xz;
  float n=fbm(vec3(q*.55/m,r*1.6/m));
  float rings=fbm(vec3(r*7./m,q*.18/m));
  float dens=smoothstep(0.,.06,x)*smoothstep(1.,.3,x)*(.25+1.5*n*rings);
  vec3 hot=vec3(1.,.96,.9),warm=vec3(1.,.56,.22),cool=vec3(.5,.13,.05);
  vec3 c=x<.28?mix(hot,warm,x/.28):mix(warm,cool,(x-.28)/.72);
  vec3 tang=normalize(vec3(-p.z,0.,p.x));
  float dop=1.+.7*dot(tang,-normalize(v));
  c*=dop*dop*dop;
  return vec4(c*dens*1.25,clamp(dens*1.1,0.,1.));
}

void main(){
  vec2 ndc=gl_FragCoord.xy/uRes*2.-1.;
  vec4 vp=uInvProj*vec4(ndc,1.,1.);vp/=vp.w;
  vec3 v=normalize((uCamWorld*vec4(vp.xyz,0.)).xyz);
  vec3 p=uCamPos;
  vec3 col=vec3(0.);float a=0.;
  float m=uMass;
  bool captured=false;
  vec3 cr=cross(p,v);float h2=dot(cr,cr);
  float r0=length(p);
  float rmin=1e9;
  if(m>.002&&h2<196.*m*m){
    for(int i=0;i<STEPS;i++){
      float r=length(p);
      rmin=min(rmin,r);
      if(r<m){captured=true;break;}
      if(dot(p,v)>0.&&(r>40.*m||r>r0+1.)) break;
      float dt=clamp(.07*r,.025*m,6.);
      vec3 acc=-1.5*m*h2*p/pow(r,5.);
      vec3 pp=p;
      v=normalize(v+acc*dt);
      p+=v*dt;
      if(pp.y*p.y<0.){
        vec3 hit=mix(pp,p,pp.y/(pp.y-p.y));
        vec4 d=disk(hit,v,m);
        col+=(1.-a)*d.rgb;a+=(1.-a)*d.a;
        if(a>.985) break;
      }
    }
  }
  if(!captured) col+=(1.-a)*stars(v);
  // thin photon ring hugging the shadow
  if(rmin<1e8) col+=vec3(1.,.72,.45)*exp(-pow((rmin-1.55*m)/(.08*m),2.))*.6*(1.-a);
  gl_FragColor=vec4(col,1.);
}`;

export function createSky({ steps }) {
  const uniforms = {
    uCamPos: { value: new THREE.Vector3() },
    uInvProj: { value: new THREE.Matrix4() },
    uCamWorld: { value: new THREE.Matrix4() },
    uRes: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
    uMass: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'void main(){gl_Position=vec4(position.xy,.9999999,1.);}',
    fragmentShader: frag,
    defines: { STEPS: steps },
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  return {
    mesh,
    uniforms,
    update(camera, renderer, time) {
      uniforms.uCamPos.value.copy(camera.position);
      uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
      uniforms.uCamWorld.value.copy(camera.matrixWorld);
      renderer.getDrawingBufferSize(uniforms.uRes.value);
      uniforms.uTime.value = time;
    },
  };
}
