import * as THREE from '../../vendor/three.module.min.js';

// Folded leaves tumble in the updraft. Each has a stem, two faces along
// the midrib and a different flight path. All share one draw and clock.
function makeLeaves({ time, wind, skyLight }) {
  const pos = [], flight = [], pigment = [], index = [];
  const colours = [[.95, .53, .16], [.79, .31, .10], [.99, .73, .29], [.65, .64, .21]];
  let seed = 3471;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let j = 0; j < 36; j++) {
    const near = j % 5 === 0;
    const track = [rand(), (near ? 7 : -7) + rand() * (near ? 3.2 : 13), .7 + rand() * 3.3, .6 + rand() * .7];
    const tint = colours[j % colours.length];
    const length = (near ? .18 : .088) + .102 * rand();
    const i = pos.length / 3;
    for (const [x, y, z, value] of [[-.5, 0, 0, .83], [-.13, .11, .26, .81], [.19, .07, .19, .86],
      [.59, .14, 0, 1.22], [.17, .13, -.16, .93], [-.16, .08, -.24, 1], [-.06, -.03, 0, .96],
      [-.69, -.07, 0, .55], [-.36, .01, .033, .64]]) {
      pos.push(x * length, y * length, z * length);
      flight.push(...track);
      pigment.push(...tint.map(v => v * value));
    }
    for (let k = 0; k < 6; k++) index.push(i + k, i + (k + 1) % 6, i + 6);
    index.push(i, i + 7, i + 8);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('flight', new THREE.Float32BufferAttribute(flight, 4));
  g.setAttribute('pigment', new THREE.Float32BufferAttribute(pigment, 3));
  g.setIndex(index);
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { time, wind, skyLight },
    vertexShader: `
      uniform float time;
      uniform vec2 wind;
      uniform vec3 skyLight;
      attribute vec4 flight;
      attribute vec3 pigment;
      varying vec3 colour;
      mat2 rotate(float r){return mat2(cos(r),sin(r),-sin(r),cos(r));}
      void main() {
        float s=flight.x*100.;
        float age=fract(flight.x+(.027*time+.083*wind.y)*flight.w);
        float turn=time*(1.8+flight.w)+s;
        float gust=sin(.72*turn+s);
        float x=mix(-11.2,11.2,age)+.43*gust;
        float z=flight.y+cos(turn*.5)*.76;
        float y=flight.z+1.03-3.6*age+sin(turn*.49)*.46+wind.x*.27;
        // Lift over the central fire before falling beyond the parapet.
        y+=.91*exp(-.24*(x*x+z*z))+.19*cos(turn*1.1);
        float scale=smoothstep(0.,.1,min(age,1.-age))*smoothstep(-.43,.38,y);
        vec3 p=position*scale;
        p.yz=rotate(turn+.61*gust)*p.yz;
        p.xy=rotate(1.39*gust-.34)*p.xy;
        p.xz=rotate(.6*turn)*p.xz;
        colour=pigment*(.69+.44*abs(cos(turn)))*mix(skyLight,vec3(1.),.32);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p+vec3(x,y,z),1.);
      }`,
    fragmentShader: `
      varying vec3 colour;
      void main(){gl_FragColor=vec4(colour,1.);}
    `,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  return mesh;
}

export { makeLeaves };
