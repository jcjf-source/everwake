import * as THREE from '../../vendor/three.module.min.js';
import { sites, at } from './plan.js';

/** The Company's split pennant, lashed to the east pier. Its mast and
 * fittings stay fixed as the gust travels from the hoist to the two tails.
 */
function makePennant({ wind, skyLight, rimLight, grain }, selection) {
  const xyz = [], uv = [], indices = [];
  // The tapered wooden mast, bronze collars and a small pommel. A negative
  // U distinguishes them from the fabric in the same mesh.
  const sections = [[-.13, .035], [.41, .032], [.43, .055], [.51, .055], [.53, .03], [1.24, .026],
    [1.26, .048], [1.3, .048], [1.33, .03], [1.39, .073], [1.47, .008]];
  for (const [i, [y, radius]] of sections.entries()) {
    for (let j = 0; j < 8; j++) {
      const a = Math.PI * j / 4;
      xyz.push(radius * Math.cos(a), y, radius * Math.sin(a));
      uv.push(-1, .63 + .32 * Math.sin(a - .54));
      if (i) {
        const u = 8 * i + j, v = 8 * i + (j + 1) % 8;
        indices.push(u - 8, v - 8, u, v - 8, v, u);
      }
    }
  }
  const hoist = xyz.length / 3;
  const rows = 10, columns = 32;
  for (let i = 0; i <= columns; i++) {
    for (let j = 0; j <= rows; j++) {
      const u = i / columns, v = j / rows;
      const split = 1 - Math.abs(2 * v - 1);
      const x = 1.82 * u - .5 * split * u ** 4;
      xyz.push(x, 1.21 - .62 * v + .036 * Math.sin(i * 2.56 + j) * u ** 5, 0);
      uv.push(u, v);
      if (i && j) {
        const k = xyz.length / 3 - 1, n = k - rows - 1;
        indices.push(n - 1, n, k, k, k - 1, n - 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  const position = new THREE.Float32BufferAttribute(xyz, 3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', position);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  // A small CPU mesh keeps taps on the cloth in step with the drawn folds.
  // Bend each horizontal thread, preserving the length from node to node.
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(.83, .71, 0), 1.54);
  function fly(t) {
    const tight = Math.min(1, wind.value.x * .89);
    for (let j = 0; j <= rows; j++) {
      let x = 0, dy = 0, z = 0;
      const v = j / rows;
      for (let i = 1; i <= columns; i++) {
        const k = hoist + i * (rows + 1) + j;
        const d = xyz[3 * k] - xyz[3 * (k - rows - 1)];
        const u = i / columns;
        const wave = 5.25 * xyz[3 * k] - 2.57 * t - 3.18 * wind.value.y + .62 * v;
        const flutter = 1.81 * wave + 1.16 * Math.sin(1.63 * t + v) - 2.74 * v;
        const yaw = .09 + (.42 + .14 * u) * Math.sin(wave) + .22 * Math.sin(flutter);
        const pitch = -.42 + .37 * tight + .31 * Math.cos(wave) + .48 * u * Math.sin(flutter);
        const span = d * Math.cos(pitch);
        x += span * Math.cos(yaw);
        dy += d * Math.sin(pitch);
        z += span * Math.sin(yaw);
        position.setXYZ(k, x, xyz[3 * k + 1] + dy, z);
      }
    }
    position.needsUpdate = true;
  }
  const material = new THREE.ShaderMaterial({
    uniforms: { skyLight, rimLight, grain, selection }, side: THREE.DoubleSide,
    extensions: { derivatives: true },
    vertexShader: `
      varying vec2 cloth;
      varying vec3 p;
      void main(){
        cloth=uv;
        p=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      uniform vec3 skyLight, rimLight;
      uniform sampler2D grain;
      uniform float selection;
      varying vec2 cloth;
      varying vec3 p;
      void main(){
        vec3 brass=vec3(.95,.67,.31);
        vec3 c=brass*.68;
        float shade=cloth.y;
        if(cloth.x>=0.){
          vec3 n=normalize(cross(dFdx(p),dFdy(p)));
          shade=.77+.38*dot(n,normalize(vec3(-.72,.52,.29)));
          float edge=min(cloth.y,1.-cloth.y);
          float trim=1.-smoothstep(.013,.045,abs(edge-.075));
          // Embroidered sun with the long, hollow rays of the sanctuary.
          vec2 q=(cloth-vec2(.224,.5))*vec2(2.8,1.);
          float radius=length(q);
          float star=pow(abs(cos(4.*atan(q.y,q.x))),8.);
          float sun=1.-smoothstep(.143,.183,radius-.185*star);
          sun*=smoothstep(.093,.117,radius);
          sun+=1.-smoothstep(.027,.061,radius);
          c=mix(vec3(.53,.105,.096),brass,max(trim,sun));
          vec4 wear=texture2D(grain,cloth*vec2(.89,.33));
          shade*=.78+.34*wear.r+.22*(wear.g-.5);
        }
        gl_FragColor=vec4(c*shade*(.62*skyLight+.38)+.067*rimLight*shade+.14*selection,1.);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'gate';
  mesh.position.set(...at(sites.gate, 1.31, 2.94, .05));
  return { mesh, fly };
}

export { makePennant };
