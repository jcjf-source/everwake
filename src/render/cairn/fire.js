import * as THREE from '../../vendor/three.module.min.js';
import { sites, at } from './plan.js';

// Tapered, curling tongues around actual logs. The forge is in a much
// shallower bowl than the central brazier.
function makeFire({ time, ember, fireSize, forge, wind }) {
  const xyz = [], form = [], uv = [], index = [];
  function bowl(loc, count, r, h, isForge) {
    for (let i = 0; i < count; i++) {
      const base = xyz.length / 3, t = i * 2.4;
      const d = Math.sqrt(i / count) * r;
      for (let j = 0; j <= 10; j++) {
        const a = j / 10;
        for (let k = 0; k < 6; k++) {
          const theta = k * Math.PI / 3;
          xyz.push(...loc);
          form.push(Math.cos(t) * d + Math.cos(theta) * r * .416 * (1 - a),
            h * a * (1.15 - .51 * d / r), Math.sin(t) * d + Math.sin(theta) * r * .411 * (1 - a), t);
          uv.push(a, isForge);
          if (j) {
            const m = base + j * 6 + k, n = base + j * 6 + (k + 1) % 6;
            index.push(m - 6, m, n, n, n - 6, m - 6);
          }
        }
      }
    }
  }
  bowl([.4, .224, -.23], 15, .398, 1.28, 0);
  bowl(at(sites.armoury, .46, .713, .45), 9, .239, .502, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  g.setAttribute('form', new THREE.Float32BufferAttribute(form, 4));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { time, ember, fireSize, forge, wind },
    vertexShader: `
      attribute vec4 form;
      uniform float time,fireSize,forge;
      uniform vec2 wind;
      varying float y,phase,alpha;
      void main(){
        float t=time*6.+form.w;
        float u=uv.x;
        vec3 p=form.xyz;
        p.xz*=1.-u*.86;
        p.x+=p.y*(.14*sin(t-u*6.7)+.093*sin(.43*t-u*4.9)+.035+.32*wind.x*u);
        p.z+=p.y*.18*cos(t-u*5.9);
        p.y*=.94+.21*sin(t*.81)+.094*cos(t*1.51)-.11*wind.x*u;
        float s=mix(fireSize,forge,uv.y);
        p.y*=s;
        p.xz*=min(1.,s+.1);
        y=u;phase=form.w;alpha=s;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position+p,1.);
      }`,
    fragmentShader: `
      varying float y,phase,alpha;
      uniform float ember;
      void main(){
        vec3 warm=mix(vec3(1.,.52,.09),vec3(1.,.14,.006),smoothstep(.12,.78,y));
        gl_FragColor=vec4(warm*ember,min(1.,alpha)*(.26+.09*cos(phase))*(1.-smoothstep(.64,1.,y)));
      }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.renderOrder = 3;
  return mesh;
}

export { makeFire };
