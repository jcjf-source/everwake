/** The beam from Lantern Isle's mended lighthouse: a ribbon of added light
 * that always faces us, or two for the great lamp, turned in the vertex
 * shader. It moves with the map's own ambient frames, so it costs no
 * repaint, follows the quality setting and stands still when motion is
 * reduced. */
import * as T from '../vendor/three.module.min.js';

export const LENS=1.7;
const REACH=[0,0,9,13];
const STEPS=8;
export function createIsleBeam(scene,U) {
  let mesh;
  function make() {
    // x runs along the beam, y across it, and z says which of the two it is.
    const at=[],index=[];
    for(const back of [0,1]) for(let i=0;i<=STEPS;i++) {
      const n=at.length/3;
      at.push(i/STEPS,-1,back,i/STEPS,0,back,i/STEPS,1,back);
      if(i<STEPS) for(const k of [n,n+1]) index.push(k,k+3,k+1,k+1,k+3,k+4);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(at,3));
    geo.setIndex(index);
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
      uniforms:{uTime:U.uTime,uWind:U.uWind,uNight:U.uNight,reach:{value:9},twin:{value:0}},
      vertexShader:`
        uniform float uTime,uWind,reach,twin; varying vec2 along; varying float on;
        void main(){
          float a=.62+uTime*.42*uWind+position.z*3.14159;
          // Tipped down a little, so that it sweeps the water.
          vec3 way=vec3(cos(a),-.105,-sin(a))*reach;
          mat4 view=projectionMatrix*modelViewMatrix;
          vec4 lens=view*vec4(0.,0.,0.,1.),tip=view*vec4(way,1.),here=view*vec4(way*position.x,1.);
          vec2 unit=vec2(length(vec3(view[0].x,view[1].x,view[2].x)),length(vec3(view[0].y,view[1].y,view[2].y)));
          vec2 run=(tip.xy/tip.w-lens.xy/lens.w)/unit;
          vec2 side=vec2(-run.y,run.x)/max(length(run),.001);
          here.xy+=side*unit*position.y*(.07+position.x*reach*.1);
          along=position.xy;
          on=1.-position.z*(1.-twin);
          gl_Position=here;
        }`,
      fragmentShader:`
        uniform float uNight; varying vec2 along; varying float on;
        void main(){
          float across=1.-abs(along.y);
          float bright=across*across*(3.-2.*across)*pow(1.-along.x,1.3)*on;
          gl_FragColor=vec4(1.,.8,.46,bright*mix(.42,.6,uNight));
        }`,
    });
    mesh=new T.Mesh(geo,material);
    mesh.frustumCulled=false;
    mesh.renderOrder=30;
    scene.add(mesh);
  }
  return ({beam})=>{
    if(mesh) mesh.visible=!!beam;
    if(!beam) return;
    if(!mesh) make();
    mesh.position.set(beam.x,beam.y+LENS,beam.z);
    mesh.material.uniforms.reach.value=REACH[beam.level];
    mesh.material.uniforms.twin.value=Number(beam.level>2);
  };
}
