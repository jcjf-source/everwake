import * as THREE from '../../vendor/three.module.min.js';
import { riverX, riverWidth, waterY, ledge } from './plan.js';

/**
 * One continuous strip around the two steps in the bed and over the lip.
 * The drop accelerates along a parabola. Distances follow the water so
 * the highlights can run from the mill pool all the way into the mist.
 */
function makeStream({ grain, time, wake, wind }) {
  const position = [], uv = [], fall = [], indices = [];
  const lanes = 24, rows = 166, end = rows + 48;
  let distance = 0, prior;
  for (let i = 0; i <= end; i++) {
    const drop = Math.max(0, (i - rows) / (end - rows));
    const z = i <= rows ? -2.55 + (ledge + 2.55) * i / rows : ledge + .82 * drop;
    const y = waterY(Math.min(ledge, z)) - 2.67 * drop * drop;
    const x = riverX(Math.min(ledge, z)) + .24 * drop;
    const w = riverWidth(Math.min(z, ledge)) * (1 - .18 * drop + .29 * drop ** 4);
    if (prior) distance += Math.hypot(x - prior[0], y - prior[1], z - prior[2]);
    prior = [x, y, z];
    const rapid = Math.max(Math.exp(-(((z + .689) / .42) ** 2)), Math.exp(-(((z - 1.49) / .23) ** 2)));
    for (let j = 0; j <= lanes; j++) {
      const u = 2 * j / lanes - 1;
      position.push(x + w * u, y, z + .059 * drop * Math.sin(u * 11));
      uv.push(u, distance);
      fall.push(drop, rapid);
      if (i && j) {
        const k = i * (lanes + 1) + j;
        indices.push(k - lanes - 2, k - 1, k, k - lanes - 2, k, k - lanes - 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('flow', new THREE.Float32BufferAttribute(fall, 2));
  geometry.setIndex(indices);
  const material = new THREE.ShaderMaterial({
    uniforms: { grain, time, wake, wind }, side: THREE.DoubleSide, transparent: true,
    vertexShader: `
      uniform float time;
      uniform vec2 wind;
      attribute vec2 flow;
      varying vec2 track,speed;
      varying vec3 place;
      void main(){
        track=uv; speed=flow;
        vec3 p=position;
        float w=sin(uv.x*13.+uv.y*5.-time*4.)*.012+sin(uv.y*14.-time*5.)*.006;
        p.y+=w*(.7+speed.y*2.);
        p.z+=w*4.*speed.x;
        p.x+=sin(uv.x*7.+uv.y*3.-time*3.)*.05*speed.x;
        p.x+=wind.x*.185*speed.x*speed.x*speed.x;
        place=p;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      uniform float time,wake;
      uniform sampler2D grain;
      varying vec2 track,speed;
      varying vec3 place;
      void main(){
        float y=speed.x;
        float fall=smoothstep(6.76,7.14,place.z);
        float edge=abs(track.x);
        float t=time*.68;
        vec2 q=vec2(track.x*.5,track.y*.43-t*.35);
        vec4 f=texture2D(grain,q*.61+vec2(.17,t*.13));
        vec4 d=texture2D(grain,q*.87+vec2(f.r*.19,-t*.16));
        float ripple=smoothstep(.54,.77,d.r+.36*(f.g-.5));
        float froth=clamp(speed.y*.74+smoothstep(.63,1.,edge)*.61+fall*.44,0.,1.);
        vec3 color=mix(vec3(.086,.229,.254),vec3(.251,.514,.533),f.r+.3*(d.g-.5));
        float light=1.-.53*exp(-pow(abs(place.z-3.72)*2.,2.));
        color=mix(color,vec3(.61,.805,.817),ripple*.87);
        float vein=abs(d.r-.53+.13*(f.g-.5));
        color+=vec3(.55,.72,.71)*(1.-smoothstep(.006,.028,vein))*.6*ripple;
        color=mix(color,vec3(.825,.918,.929),smoothstep(.475,.748,froth*.36+.48*f.g+.35*d.r));
        color*=light;
        // Darker water under a few fast foamy ribbons. The vertical texture
        // follows the time of flight so its streaks stretch on the way down.
        vec2 v=vec2(track.x*.54+.012*sin(track.y*2.-t*2.),y*.29-t*.56);
        vec4 longFoam=texture2D(grain,v);
        float line=texture2D(grain,v*vec2(1.64,.56)+vec2(.43,-t*.34)).g;
        float strands=texture2D(grain,vec2(v.x*1.8,v.y*.16)).r;
        float feathers=longFoam.r*.34+longFoam.g*.22+line*.17+strands*.27;
        vec3 spray=mix(vec3(.14,.31,.344),vec3(.8,.906,.926),smoothstep(.35,.609,feathers));
        spray+=.131*smoothstep(.57,.68,line);
        color=mix(color,spray,fall);
        float alpha=mix(1.,.34+.64*smoothstep(.34,.55,feathers),fall);
        alpha*=1.-smoothstep(.62,1.,y+.17*line-.053);
        alpha*=1.-smoothstep(.9,1.18,edge+.24*(.6-line));
        if(alpha<.02)discard;
        gl_FragColor=vec4(color*(1.-.24*wake),alpha);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 1;
  return mesh;
}

export { makeStream };
