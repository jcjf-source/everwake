import * as THREE from '../../vendor/three.module.min.js';

// A few crows lift out of the valley between showers. They are beyond the
// trees, so they can vanish behind the gate and be seen through its arch.
function makeFlock({ time, wind, mist }) {
  const points = [], ids = [];
  function face(id, a, b, c) {
    points.push(...a, ...b, ...c);
    ids.push(id, id, id);
  }
  for (let i = 0; i < 5; i++) {
    const chest = [.16, -.057, 0], back = [-.13, .05, 0];
    for (const side of [-1, 1]) {
      const shoulder = [.06, 0, side * .062];
      const wrist = [.098, 0, side * .256];
      const elbow = [-.117, 0, side * .23];
      face(i, chest, shoulder, [.264, .017, 0]);
      face(i, back, chest, shoulder);
      face(i, back, chest, [-.288, .02, side * .073]);
      face(i, back, shoulder, elbow);
      face(i, elbow, shoulder, wrist);
      face(i, wrist, elbow, [-.109, 0, side * .486]);
      face(i, wrist, [-.109, 0, side * .486], [.006, 0, side * .465]);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('bird', new THREE.Float32BufferAttribute(ids, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { time, wind, mist }, side: THREE.DoubleSide,
    vertexShader: `
      uniform float time;
      uniform vec2 wind;
      attribute float bird;
      mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
      void main(){
        float s=bird*8.6;
        float path=mod(1.43*time+.47*wind.y+17.4,48.)-24.;
        float x=path-.87*bird;
        float curve=.295*(x+5.)+.064*bird;
        float z=-12.5+3.6*sin(curve)+.98*cos(s);
        float y=2.45+.36*sin(.43*x+s)+.52*sin(s)+.19*wind.x+.23*(z+12.5);
        vec3 p=position;
        // Alternate a handful of wingbeats with a glide. The primaries
        // trail the shoulder through the stroke.
        float flap=smoothstep(-.19,.36,sin(1.71*time+s));
        float stroke=time*(15.6+.84*cos(s))+s;
        float span=abs(p.z);
        float a=.27+.93*flap*sin(stroke-1.92*span);
        p.y+=span*sin(a);
        p.z*=cos(a);
        p.yz=turn(.39*sin(curve)+.16*sin(s)) * p.yz;
        p.xz=turn(atan(1.062*cos(curve))) * p.xz;
        p*=(.72+.1*sin(s))*(1.-smoothstep(16.,24.,abs(path)));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p+vec3(x,y,z),1.);
      }`,
    fragmentShader: `
      uniform vec3 mist;
      void main(){gl_FragColor=vec4(.24*mist,1.);}
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

export { makeFlock };
