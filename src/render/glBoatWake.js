import * as THREE from '../vendor/three.module.min.js';
import { poolShape } from './whirlpool.js';

/** One draw of small patches lying flat on the water. The depth buffer
 * keeps them behind the hull, rigging and shore, including on a turn. */
export function createGlBoatWake(scene,shared) {
  const geo=new THREE.InstancedBufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute([-1,0,-1,-1,0,1,1,0,1,1,0,-1],3));
  geo.setIndex([0,1,2,0,2,3]);
  const material=new THREE.ShaderMaterial({
    uniforms:{uNight:shared.uNight,uStorm:shared.uStorm,uPools:shared.uPools,uPixel:{value:0}},
    transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec4 aFoam;
      uniform float uPixel;
      varying vec2 vDisc;
      varying vec2 vSpray;
      ${poolShape}
      void main() {
        vDisc=position.xz;
        vSpray=aFoam.zw;
        vec2 p=aFoam.xy+vDisc*max(aFoam.z,uPixel);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p.x,.016+.03*step(.001,poolPull(p).x)-poolPull(p).x,p.y,1.);
      }`,
    fragmentShader:`
      uniform float uNight;
      uniform float uStorm;
      varying vec2 vDisc;
      varying vec2 vSpray;
      void main() {
        float d=dot(vDisc,vDisc);
        float soft=smoothstep(.075,.21,vSpray.x);
        float a=1.-smoothstep(.32*(1.-soft),1.,d);
        vec3 c=mix(vec3(.96,1.,.98),vec3(.54,.87,.88),soft);
        c*=1.-.21*uStorm-.36*uNight;
        gl_FragColor=vec4(c,a*vSpray.y);
      }`,
  });
  const mesh=new THREE.Mesh(geo,material);
  mesh.frustumCulled=false;
  scene.add(mesh);
  return (foam,size)=>{
    mesh.visible=!!foam;
    if (!foam) return;
    let attr=geo.attributes.aFoam;
    if (attr?.array!==foam.data) {
      attr=new THREE.InstancedBufferAttribute(foam.data,4).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aFoam',attr);
    }
    material.uniforms.uPixel.value=1/size;
    geo.instanceCount=foam.count;
    attr.updateRange.offset=0;
    attr.updateRange.count=4*foam.count;
    attr.needsUpdate=true;
  };
}
