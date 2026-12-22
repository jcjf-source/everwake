/** What the six chains kept down. Units are metres in the captain's
 * glass. The chart shows a scale model inside the impassable eye. */
import * as T from '../vendor/three.module.min.js';
import { ANCHOR_RUNES } from '../data/anchors.js';

const {PI,sin,cos}=Math;
const CENTRE=208;

// A distant, drowned stair receding through the stones. Parallax comes
// from the real steps and buttresses on this side of the gate.
function opening(clock) {
  const mat=new T.ShaderMaterial({
    uniforms:{clock},side:T.DoubleSide,
    vertexShader:`
      varying vec2 local;
      void main() {
        local=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 local;
      uniform float clock;
      void main(){
        vec2 p=local;
        float r=length(p), edge=pow(r,5.);
        float shimmer=sin(21.*p.x+2.*p.y+clock*.67)+.43*cos(45.*p.x-clock*.91);
        float veil=.67+.26*shimmer;
        float air=exp(-abs(p.y+.23)*3.);
        vec3 col=mix(vec3(.02,.038,.09),vec3(.08,.53,.56),.76*air+.57*edge);
        col+=vec3(.19,.96,1.)*edge*edge;
        col+=vec3(.1,.32,.46)*veil*air;
        float span=.06+max(0.,-p.y-.21)*.64;
        float path=1.-smoothstep(span-.015,span,abs(p.x));
        float tread=smoothstep(.53,.92,fract(1.62/max(span,.05)));
        col=mix(col,vec3(.018,.047,.079)+vec3(.14,.24,.23)*tread,path*step(p.y,-.21));
        float thread=exp(-abs(p.x)*125.)*smoothstep(-.28,-.14,p.y)*(1.-smoothstep(-.18,.57,p.y));
        float lamp=exp(-length(p+vec2(0.,.15))*14.);
        col+=vec3(1.,.87,.58)*(thread+lamp*2.1);
        gl_FragColor=vec4(col,1.);
      }`,
  });
  const window=new T.Mesh(new T.CircleGeometry(1,64),mat);
  window.scale.setScalar(196);
  window.position.y=CENTRE;
  return window;
}

export function deepGate(clock) {
  const group=new T.Group();
  group.add(opening(clock));
  const blocks=[],inlays=[];
  const stone=0x37334a,iron=0x211c2c,bronze=0x97623f,gold=0xffc475,light=0xc5ffff;
  const piece=new T.Object3D();
  function block(x,y,z,width,height,depth,colour,a=0,lit=false) {
    piece.scale.set(width,height,depth);
    piece.position.set(x,y,z);
    piece.rotation.z=-a;
    piece.updateMatrix();
    (lit?inlays:blocks).push({matrix:piece.matrix.clone(),colour});
  }
  const arch=(a,r,z,w,h,d,colour,lit)=>block(sin(a)*r,CENTRE+cos(a)*r,z,w,h,d,colour,a,lit);
  // Jointed outer ring, gold fillets and square perforations. Six
  // diamonds echo the pairs of inscriptions on the pillars.
  for(let i=-22;i<=22;i++) {
    const a=i*PI/29;
    arch(a,217,0,24.2,55,78,i%2?iron:stone);
    arch(a,243,3,26.8,11,89,i%3?bronze:iron);
    arch(a,197,0,21.8,13,95,bronze);
    arch(a,192,49,21.5,3.3,4,light,true);
    arch(a,220,41,4,i%3?13:20,7,i%3?bronze:gold,i%3===0);
  }
  for(let i=0;i<6;i++) {
    const a=(i-2.5)*PI/5.75;
    const x=sin(a)*223,y=CENTRE+cos(a)*223;
    arch(a,242,37,27,103,31,iron);
    block(x,y,56,33,33,22,bronze,a+PI/4);
    block(x,y,70,18,18,7,gold,a+PI/4,true);
    arch(a,279,56,4,29,5,gold,true);
  }
  for(const side of [-1,1]) {
    for(let i=0;i<5;i++) {
      const x=side*(231+i*32);
      const height=[295,377,245,183,97][i];
      const z=42+i*21;
      block(x,height*.5-24,z,39,height+25,110,i%2?stone:iron);
      block(x,height-47,z,44,20,118,bronze);
      block(x,height-89,z+57,3,57,4,gold,0,true);
      block(x,height-4,z,21,21,61,bronze,PI/4);
      block(x,height+21,z,6,69,39,iron);
    }
    for(let i=0;i<6;i++) {
      const z=92+i*61;
      block(side*(76+i*9),59-i*14,z,23,75,25,stone);
      block(side*(76+i*9),95-i*14,z,15,15,13,light,PI/4,true);
    }
  }
  for(let i=0;i<22;i++) {
    block(0,23-i*3.9,57+i*16,158+i*5,91,19,stone);
    block(0,69-i*3.9,57+i*16,158+i*5,1.6,19,bronze);
  }
  block(0,470,0,63,63,96,iron,PI/4);
  block(0,470,47,55,55,10,bronze,PI/4);
  block(0,470,54,47,47,8,stone,PI/4);
  for(const [x,y,u,v] of ANCHOR_RUNES[2]) {
    block((x+u)*21,470+(y+v)*21,59,4,Math.hypot(x-u,y-v)*42+1,4,light,Math.atan2(u-x,v-y),true);
  }
  // One draw per material for the hundreds of stones and scored faces.
  const cube=new T.BoxGeometry(1,1,1);
  for(const batch of [blocks,inlays]) {
    const mat=batch===inlays?new T.MeshBasicMaterial():new T.MeshPhongMaterial({flatShading:true,shininess:23});
    const mesh=new T.InstancedMesh(cube,mat,batch.length);
    batch.forEach(({matrix,colour},i)=>{
      mesh.setMatrixAt(i,matrix);
      mesh.setColorAt(i,new T.Color(colour).convertSRGBToLinear());
    });
    group.add(mesh);
  }
  return group;
}
