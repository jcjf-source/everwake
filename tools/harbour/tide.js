import * as T from '../../src/vendor/three.module.min.js';
import {waveTile,foamTile,seaWaves} from '../../src/render/seaDetail.js';

// Surface detail comes from the same wave and foam fields as open water.
// The moorings are sheltered. Crests die down in the lee of the island.
const vertex=`
  uniform float time;
  uniform sampler2D waves;
  uniform mat4 reflected;
  varying vec3 world;
  varying vec4 mirror,clip;
  void main(){
    vec3 p=position;
    p.y=.066*sin(dot(p.xz,vec2(-.55,1.68))-time*1.34)
        +.031*sin(dot(p.xz,vec2(1.8,1.17))-time*1.75)
        +.12*(texture2D(waves,(p.xz-vec2(0.,time*.452))/8.).z-.5);
    world=p;
    mirror=reflected*vec4(p.x,0.,p.z,1.);
    clip=projectionMatrix*viewMatrix*vec4(p,1.);
    gl_Position=clip;
  }`;
const fragment=`
  uniform float time,yaw,eclipse,horizon;
  uniform vec4 stacks[5],boat;
  uniform sampler2D waves,foam,reflection;
  uniform vec3 dock;
  varying vec3 world;
  varying vec4 mirror,clip;
  ${seaWaves}
  float edgeOf(vec2 p,vec2 r){
    return (length(p/r)-1.)*min(r.x,r.y);
  }
  float glimmer(vec2 q,float radius,float boost) {
    return boost/(1.+dot(q,q)/(radius*radius));
  }
  void main() {
    vec2 p=world.xz;
    vec2 screen=clip.xy/clip.w*.5+.5;
    float edge=10.;
    for(int i=0;i<5;i++) {
      vec4 rock=stacks[i];
      edge=min(edge,edgeOf(p-rock.xy,rock.zw));
    }
    vec2 wake=p-boat.xy;
    wake=mat2(cos(boat.z),sin(boat.z),-sin(boat.z),cos(boat.z))*wake;
    float hull=edgeOf(wake/boat.w,vec2(1.042,.347));
    vec4 swell=seaWaves(waves,p,.13,10.,.494,.105,time);
    swell+=seaWaves(waves,p,-.93,4.39,.31,.071,time);
    vec2 slope=swell.xy+vec2(-.04,.113)*cos(dot(p,vec2(-.55,1.68))-time*1.34)
                        +vec2(.051,.035)*cos(dot(p,vec2(1.8,1.17))-time*1.75);
    vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
    vec3 V=normalize(cameraPosition-world);
    vec2 light=vec2(sin(yaw),cos(yaw));
    float side=dot(vec2(light.y,-light.x),slope);
    float ridge=dot(slope,light);
    float away=1.-screen.y;
    float red=1.-smoothstep(eclipse-.09,eclipse+.36,screen.x);
    float river=exp(-abs(screen.x-eclipse+side*.22)*14.);
    float sun=pow(max(.0,.79-.7*ridge),4.)*river;
    vec3 base=mix(vec3(.021,.096,.129),vec3(.266,.053,.066),red);
    vec3 high=mix(vec3(.32,.463,.563),vec3(.805,.341,.233),red);
    float rim=seaFresnel(clamp(dot(N,V),0.,1.),.033);
    float shine=smoothstep(-.042,.39,-ridge);
    float deep=smoothstep(.09,1.44,edge);
    vec3 c=mix(base,high,clamp(.111+.084*swell.z+rim*.952+.21*shine,.0,.96));
    c+=vec3(.89,.42,.14)*sun*(.161+shine*.79);
    c+=vec3(.047,.084,.122)*exp(-abs(edge-.288))*.84;
    // A small reflection of the miniature, rippled independently of the sky.
    vec2 uv=mirror.xy/mirror.w*.5+.5+vec2(side*.123,ridge*.28);
    vec4 image=texture2D(reflection,clamp(uv,.001,.999));
    vec3 mirrored=image.rgb*vec3(.751,.767,.826)+vec3(.017,.023,.04);
    c=mix(c,mirrored,image.a*(.306+.402*rim+.186*(1.-deep)));
    c*=.72+.28*deep;
    vec2 boatlight=(wake-boat.w*vec2(-.461,.025));
    c+=vec3(1.,.431,.094)*(.20+shine)*(
      glimmer(boatlight+vec2(side*.84,-.59),.53,.978)
      +glimmer(p-dock.xz+vec2(side*.448,-.273),.531,.829));
    vec4 lace=texture2D(foam,p*.291+vec2(.025,-.079)*time+.071*slope);
    float broken=.241*sin(edge*8.-time*2.+slope.x*4.);
    float fringe=(1.-smoothstep(.07,.99,edge+.136*swell.z))*(.821+broken);
    float white=max((1.-smoothstep(.018,.32,hull))*.655,fringe);
    white=max(white,smoothstep(.157,.295,world.y+.052*swell.z)*.67);
    vec3 crest=mix(vec3(.649,.791,.795),vec3(.98,.723,.594),red);
    c=mix(c,crest,seaFoam(lace,white)*.865);
    float distanceFade=smoothstep(horizon-.027,horizon+.296,away);
    float shore=1.-smoothstep(1.1,4.14,min(edge,hull));
    // Feather into the far, painted water. Leave no hard tile boundary
    // when looking across the quay from very low down.
    float extent=1.-smoothstep(20.,26.,max(abs(p.x),abs(p.y)));
    gl_FragColor=vec4(c,max(distanceFade*.974,shore)*extent);
  }`;

export function ocean(time) {
  const mirror=new T.WebGLRenderTarget(432,288);
  const below=new T.PerspectiveCamera();
  const stacks=Array.from({length:5},()=>new T.Vector4());
  const uniforms={
    time,waves:{value:waveTile()},foam:{value:foamTile()},
    reflected:{value:new T.Matrix4()},reflection:{value:mirror.texture},
    eclipse:{value:.12},horizon:{value:.39},yaw:{value:0},
    stacks:{value:stacks},boat:{value:new T.Vector4()},dock:{value:new T.Vector3()},
  };
  const mat=new T.ShaderMaterial({
    uniforms,vertexShader:vertex,fragmentShader:fragment,
    transparent:true,depthWrite:true,side:T.FrontSide,
  });
  const water=new T.Mesh(new T.PlaneGeometry(54,54,243,243).rotateX(-Math.PI/2),mat);
  water.renderOrder=-2;
  function set(plan) {
    stacks.forEach((s,i)=>{
      const [x,z,,w,d]=plan.rocks[i]||[80,80,0,1,1];
      s.set(x,z,w+.233,d+.211);
    });
    const boat=plan.sites.boat;
    uniforms.boat.value.set(boat.at[0],boat.at[2],boat.yaw,boat.s);
    uniforms.dock.value.fromArray(plan.jetty);
    uniforms.dock.value.x-=.34;
  }
  // Reflect around the mean waterline. Only update when the viewpoint
  // changes or enough time has passed for the boat to bob visibly.
  let last=-100;
  function reflect(renderer,scene,camera,target,yaw,changed,sky) {
    uniforms.yaw.value=yaw;
    uniforms.eclipse.value=sky.sun;
    uniforms.horizon.value=sky.line;
    if(!changed && time.value-last<.145)return;
    last=time.value;
    below.copy(camera);
    below.position.y*=-1;
    below.up.set(0,-1,0);
    below.lookAt(target.x,-target.y,target.z);
    below.updateMatrixWorld();
    uniforms.reflected.value.multiplyMatrices(below.projectionMatrix,below.matrixWorldInverse);
    water.visible=false;
    renderer.setRenderTarget(mirror);
    renderer.render(scene,below);
    renderer.setRenderTarget(null);
    water.visible=true;
  }
  return {water,set,reflect};
}
