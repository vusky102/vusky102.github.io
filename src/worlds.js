// The worlds the camera visits, one per chapter, and the camera stops between them.
// Light comes from the black hole's disk at the origin, so every world is lit
// from the direction of "home".
import * as THREE from 'three';

const NOISE = /* glsl */ `
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*noise(p);p*=2.03;a*=.5;}return s;}
`;

const PLANET_VERT = /* glsl */ `
varying vec3 vWorld;varying vec3 vNormal;varying vec3 vObj;
void main(){vObj=position;vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;
  vNormal=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`;

const LIGHT = /* glsl */ `
vec3 N=normalize(vNormal);vec3 L=normalize(-vWorld);vec3 V=normalize(cameraPosition-vWorld);
float wrap=smoothstep(-.25,1.,dot(N,L));
float rim=pow(1.-max(dot(N,V),0.),3.);
`;

function planet(radius, frag, uniforms) {
  return new THREE.Mesh(
    new THREE.SphereGeometry(radius, 128, 64),
    new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uR: { value: radius }, ...uniforms }, vertexShader: PLANET_VERT, fragmentShader: frag })
  );
}

// Chapter I, finance: a banded gold giant with a ring.
function ledger() {
  const g = new THREE.Group();
  const body = planet(6, /* glsl */ `
    uniform float uTime;uniform float uR;varying vec3 vWorld;varying vec3 vNormal;varying vec3 vObj;${NOISE}
    void main(){${LIGHT}
      vec3 o=vObj/uR;
      float w=fbm(o*2.2+vec3(uTime*.015,0.,0.));
      float bands=sin(o.y*22.+w*5.)*.5+.5;
      vec3 c=mix(vec3(.42,.24,.1),vec3(.93,.76,.47),bands);
      c=mix(c,vec3(.98,.9,.72),smoothstep(.62,.8,fbm(o*5.+w*2.)));
      float storm=smoothstep(.16,.0,length(vec2(atan(o.z,o.x)-1.1,o.y*2.+.5)));
      c=mix(c,vec3(.75,.3,.12),storm);
      vec3 col=c*(.03+1.2*wrap)+vec3(1.,.78,.48)*rim*(.15+wrap*1.4);
      gl_FragColor=vec4(col,1.);}`);
  g.add(body);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(8, 14, 256, 1),
    new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: false,
      uniforms: {},
      vertexShader: 'varying vec3 vP;varying vec3 vW;void main(){vP=position;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `varying vec3 vP;varying vec3 vW;${NOISE}
        void main(){float r=length(vP.xy);float x=(r-8.)/6.;
          float b=noise(vec3(r*3.,0.,0.))*.7+noise(vec3(r*11.,1.,0.))*.3;
          float gap=smoothstep(.02,.0,abs(x-.62));
          float a=smoothstep(0.,.05,x)*smoothstep(1.,.85,x)*b*(1.-gap)*.85;
          float lit=.35+.65*smoothstep(-.3,.6,dot(normalize(-vW),vec3(0.,0.,1.)));
          gl_FragColor=vec4(vec3(.95,.82,.6)*lit*1.1,a);}`,
    })
  );
  ring.rotation.set(-1.25, 0.18, 0);
  g.add(ring);
  return { group: g, update: (t) => { body.material.uniforms.uTime.value = t; body.rotation.y = t * 0.04; } };
}

// Chapter II, travel tech: an ice world wrapped in live flight routes.
function routes() {
  const g = new THREE.Group();
  const R = 5;
  const body = planet(R, /* glsl */ `
    uniform float uTime;uniform float uR;varying vec3 vWorld;varying vec3 vNormal;varying vec3 vObj;${NOISE}
    void main(){${LIGHT}
      vec3 o=vObj/uR;
      float land=smoothstep(.5,.56,fbm(o*2.6+2.));
      float crack=smoothstep(.03,.0,abs(fbm(o*9.)-.5));
      vec3 sea=vec3(.03,.12,.32);vec3 ice=vec3(.78,.9,1.);
      vec3 c=mix(sea,ice,land);c=mix(c,vec3(.35,.65,1.),crack*land*.6);
      float night=1.-smoothstep(-.1,.15,dot(N,L));
      float cities=step(.985,hash(floor(o*60.)))*land*night;
      vec3 col=c*(.03+1.15*wrap)+vec3(.45,.75,1.)*rim*(.25+wrap*1.3)+vec3(1.,.75,.4)*cities*1.6;
      gl_FragColor=vec4(col,1.);}`);
  g.add(body);
  const toV = (lat, lon, r) => {
    const p = THREE.MathUtils.degToRad(lat), l = THREE.MathUtils.degToRad(-lon);
    return new THREE.Vector3(Math.cos(p) * Math.cos(l) * r, Math.sin(p) * r, Math.cos(p) * Math.sin(l) * r);
  };
  // Real routes from the work: Hanoi, Ho Chi Minh City, Seoul, Daejeon, plus the long-haul ones agents sell.
  const pairs = [[[21.03, 105.85], [37.57, 126.98]], [[10.82, 106.63], [37.57, 126.98]], [[37.57, 126.98], [36.35, 127.38]],
    [[37.57, 126.98], [35.68, 139.69]], [[37.57, 126.98], [1.35, 103.82]], [[37.57, 126.98], [51.47, -0.45]],
    [[37.57, 126.98], [40.64, -73.78]], [[21.03, 105.85], [48.86, 2.35]], [[37.57, 126.98], [-33.94, 151.18]]];
  const arcMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: 'attribute float aOff;varying float vU;varying float vO;void main(){vU=uv.x;vO=aOff;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uTime;varying float vU;varying float vO;
      void main(){float h=fract(vU-uTime*.22-vO);float head=pow(h,14.)*3.;float tail=pow(h,3.)*.5;
        gl_FragColor=vec4(mix(vec3(.4,.7,1.),vec3(1.,.85,.6),head)*(head+tail+.08),1.);}`,
  });
  pairs.forEach(([a, b], i) => {
    const A = toV(...a, R), B = toV(...b, R), pts = [];
    const lift = 0.12 + A.distanceTo(B) / R * 0.22;
    for (let k = 0; k <= 64; k++) {
      const u = k / 64;
      pts.push(A.clone().lerp(B, u).normalize().multiplyScalar(R * (1.01 + Math.sin(u * Math.PI) * lift)));
    }
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, 0.03, 6);
    geo.setAttribute('aOff', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(i * 0.37), 1));
    g.add(new THREE.Mesh(geo, arcMat));
  });
  g.rotation.set(0.35, 2.3, 0);
  return { group: g, update: (t) => { body.material.uniforms.uTime.value = t; arcMat.uniforms.uTime.value = t; g.rotation.y = 2.3 + t * 0.03; } };
}

// Chapter III, agentic AI: a glass crystal holding a live graph of agents.
function mind(env, tier) {
  const g = new THREE.Group();
  const crystalMat = tier === 'high'
    ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, transmission: 1, thickness: 2.4, ior: 1.5, dispersion: 3,
      iridescence: 1, iridescenceIOR: 1.3, iridescenceThicknessRange: [180, 520], clearcoat: 1, clearcoatRoughness: 0.04,
      attenuationColor: new THREE.Color('#bfe4ff'), attenuationDistance: 7, envMap: env, envMapIntensity: 1.3, flatShading: true })
    : new THREE.MeshPhysicalMaterial({ color: 0xcfe6ff, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.28,
      iridescence: 1, envMap: env, envMapIntensity: 1.6, flatShading: true, depthWrite: false });
  const crystal = new THREE.Mesh(new THREE.IcosahedronGeometry(3.4, 0), crystalMat);
  g.add(crystal);
  const shell = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(5, 1)),
    new THREE.LineBasicMaterial({ color: 0x7cc4ff, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.add(shell);
  // agent graph: nodes linked to their nearest neighbours
  let s = 11;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const nodes = [];
  while (nodes.length < 34) {
    const v = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1);
    if (v.length() < 1) nodes.push(v.multiplyScalar(2.1));
  }
  const nodeMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.6, 3) }), nodes.length);
  const mx = new THREE.Matrix4();
  nodes.forEach((n, i) => { mx.makeTranslation(n.x, n.y, n.z); nodeMesh.setMatrixAt(i, mx); });
  g.add(nodeMesh);
  const edges = [];
  nodes.forEach((n, i) => {
    nodes.map((m, j) => [j, n.distanceTo(m)]).filter(([j]) => j > i).sort((a, b) => a[1] - b[1]).slice(0, 2)
      .forEach(([j]) => edges.push([i, j]));
  });
  const ep = new Float32Array(edges.length * 6);
  edges.forEach(([i, j], k) => { ep.set([...nodes[i].toArray(), ...nodes[j].toArray()], k * 6); });
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
  g.add(new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0x7cc4ff, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })));
  const P = 48, pp = new Float32Array(P * 3), pulses = Array.from({ length: P }, () => ({ e: Math.floor(rnd() * edges.length), u: rnd(), v: 0.4 + rnd() * 0.8 }));
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  g.add(new THREE.Points(pg, new THREE.PointsMaterial({ color: new THREE.Color(3, 2.1, 1.2), size: 0.16, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  const tmp = new THREE.Vector3();
  return {
    group: g,
    update: (t, dt) => {
      crystal.rotation.set(t * 0.11, t * 0.17, 0);
      shell.rotation.set(-t * 0.05, -t * 0.08, 0);
      pulses.forEach((p, k) => {
        p.u += p.v * dt;
        if (p.u > 1) { p.u = 0; p.e = Math.floor(rnd() * edges.length); }
        const [i, j] = edges[p.e];
        tmp.lerpVectors(nodes[i], nodes[j], p.u);
        pp.set([tmp.x, tmp.y, tmp.z], k * 3);
      });
      pg.attributes.position.needsUpdate = true;
      g.children[2].rotation.copy(crystal.rotation);
      g.children[3].rotation.copy(crystal.rotation);
      g.children[4].rotation.copy(crystal.rotation);
    },
  };
}

// Deep field: drifting iridescent shards, one cluster per project.
function field(env, count) {
  const g = new THREE.Group();
  const geo = new THREE.OctahedronGeometry(1, 0);
  const mat = new THREE.MeshPhysicalMaterial({ color: 0x5d7bb8, roughness: 0.22, metalness: 0.35, iridescence: 1, iridescenceIOR: 1.4,
    envMap: env, envMapIntensity: 0.55, flatShading: true });
  const im = new THREE.InstancedMesh(geo, mat, count);
  let s = 5;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const items = Array.from({ length: count }, () => {
    const a = rnd() * Math.PI * 2, r = 9 + rnd() ** 0.7 * 34;
    return { p: new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r * 0.6, -rnd() * 66), sc: new THREE.Vector3(0.25, 0.9, 0.25).multiplyScalar(0.4 + rnd() * 1.4),
      q: new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6), w: (rnd() - 0.5) * 0.6 };
  });
  const mx = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler();
  g.add(im);
  return {
    group: g,
    update: (t) => {
      items.forEach((it, i) => {
        e.set(it.q.x + t * it.w, it.q.y + t * it.w * 0.7, it.q.z);
        qt.setFromEuler(e);
        mx.compose(it.p, qt, it.sc);
        im.setMatrixAt(i, mx);
      });
      im.instanceMatrix.needsUpdate = true;
    },
  };
}

// Signal: a pale blue dot sending rings back toward home.
function signal() {
  const g = new THREE.Group();
  const body = planet(1.5, /* glsl */ `
    uniform float uTime;uniform float uR;varying vec3 vWorld;varying vec3 vNormal;varying vec3 vObj;${NOISE}
    void main(){${LIGHT}
      vec3 o=vObj/uR;float land=smoothstep(.52,.58,fbm(o*3.+7.));float cloud=smoothstep(.55,.75,fbm(o*4.+vec3(uTime*.03,0.,0.)));
      vec3 c=mix(vec3(.05,.2,.5),vec3(.25,.45,.3),land);c=mix(c,vec3(1.),cloud*.8);
      float night=1.-smoothstep(-.1,.2,dot(N,L));
      float cities=step(.975,hash(floor(o*48.)))*land*night;
      gl_FragColor=vec4(c*(.1+1.2*wrap)+vec3(.5,.75,1.)*rim*(.9+wrap)+vec3(1.,.8,.45)*cities*2.,1.);}`);
  g.add(body);
  const ringMat = () => new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.1, 2.2), transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  const rings = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(1, 1.03, 128), ringMat()); g.add(m); return m; });
  const beamGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 1)]);
  const beam = new THREE.Line(beamGeo, new THREE.LineBasicMaterial({ color: 0x7cc4ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending }));
  g.add(beam);
  return {
    group: g,
    update: (t) => {
      body.material.uniforms.uTime.value = t;
      body.rotation.y = t * 0.1;
      const home = g.worldToLocal(new THREE.Vector3(0, 0, 0));
      beamGeo.attributes.position.setXYZ(1, home.x, home.y, home.z); beamGeo.attributes.position.needsUpdate = true;
      rings.forEach((r, i) => {
        const u = (t * 0.28 + i / 3) % 1;
        r.lookAt(0, 0, 0);
        r.scale.setScalar(1.7 + u * 6.5);
        r.material.opacity = (1 - u) ** 2 * 0.8;
      });
    },
  };
}

// Dust everywhere along the route: it streaks past and sells the speed.
function dust(count) {
  const p = new Float32Array(count * 3);
  let s = 3;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < count; i++) p.set([(rnd() - 0.5) * 140, (rnd() - 0.5) * 70, 40 - rnd() * 330], i * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0x9fb8ff, size: 0.09, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
}

export function createWorlds(scene, { env, tier }) {
  const place = (w, x, y, z) => { w.group.position.set(x, y, z); scene.add(w.group); return w; };
  const worlds = [
    place(ledger(), -66, -4, -46),
    place(routes(), 82, 6, -92),
    place(mind(env, tier), -9, -1, -132),
    place(field(env, tier === 'high' ? 200 : 110), 0, 0, -160),
    place(signal(), 5, 1, -292),
  ];
  scene.add(dust(tier === 'high' ? 7000 : 3000));
  // The shadow hides whatever is behind it: an invisible sphere that only writes depth.
  const occluder = new THREE.Mesh(new THREE.SphereGeometry(3.3, 48, 32), new THREE.MeshBasicMaterial({ colorWrite: false }));
  occluder.renderOrder = -500;
  scene.add(occluder);
  const light = new THREE.PointLight(0xffd8b0, 3, 0, 0);
  scene.add(light, new THREE.AmbientLight(0x6070a0, 0.25));

  // Camera stops, one per page section, in order. look = what to frame;
  // shift = how far to push the subject right on wide screens (text sits left).
  const stops = [
    { pos: [0, 1.5, 15.5], look: [0, -0.4, 0], shift: 0 },
    { pos: [-46, 1.5, -26], look: [-66, -4, -46], shift: 0.2 },
    { pos: [66, 3, -74], look: [82, 6, -92], shift: 0.2 },
    { pos: [-1, 0.5, -120], look: [-9, -1, -132], shift: 0.2 },
    { pos: [3, 1.5, -158], look: [0, 0, -190], shift: 0 },
    { pos: [-4, -1, -196], look: [2, -2, -225], shift: 0 },
    { pos: [11, 2.5, -306], look: [5, 1, -292], shift: 0.24 },
  ];
  return {
    stops,
    // mass: the black hole's size (0 to 1); the shadow occluder grows with it
    update(t, dt, mass = 1) {
      worlds.forEach((w) => w.update(t, dt));
      occluder.visible = mass > 0.01;
      occluder.scale.setScalar(Math.max(mass, 0.01));
    },
  };
}
