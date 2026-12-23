import { bearing, lerp, step } from './courses.js';

// Both cameras and the painted chart draw the same travelling front.
// Keep it tied to the salvo clock so a pause freezes every strand.
const storms={eel:0x81caff,ghost:0x83ffd5,siren:0xe696ff};
const breakers={reef:0x78ece1,kraken:0x9f86ff,hydra:0xafff71,leviathan:0xff3158};
const shells={corsair:0xff803e,raider:0xffc475,ironclad:0xff431c,queen:0xb9ff56,admiral:0xdf76ff};
export function charged(p) {
  return p.windup?.ready && !p.chase && !p.stopped && !p.transition && !p.sunk?p.state.rival.kind:null;
}

// Each segment has a bright head, a tapering tail and heights above
// the local swell. At most seven segments use the shared battery pool.
export function strikeFront(kind,path,t,draw) {
  const {origin,target,hit}=path;
  const side=bearing(origin,target)+Math.PI/2;
  function point(u,width,rise) {
    const x=lerp(origin.x,target.x,u),z=lerp(origin.z,target.z,u);
    return {...step({x,z},side,width),rise};
  }
  const arc=u=>lerp(9,hit?8:0,u)+Math.sin(u*Math.PI)*26;
  if(storms[kind]) {
    let prev=point(0,0,9);
    for(let i=1;i<=7;i++) {
      const u=t*i/7;
      const zig=11*Math.sin(u*Math.PI)*(i%2?1:-1);
      const next=point(u,zig,arc(u)+.77*zig);
      draw(next,prev,storms[kind],1.6);
      prev=next;
    }
  } else if(breakers[kind]) {
    const size=kind==='leviathan'?1.8:kind==='reef'?.68:1;
    for(let i=-3;i<=3;i++) {
      const u=Math.max(0,t-.032*Math.abs(i));
      const y=(19-3*Math.abs(i)+4*Math.sin(12*t+i*4))*size;
      draw(point(u,9*i*size,y),point(Math.max(0,u-.08),11*i*size,0),breakers[kind],3.2*size);
    }
  } else {
    const span=6+15*Math.sin(t*Math.PI);
    const back=Math.max(0,t-.17);
    let prev;
    for(let i=-1;i<=1;i++) {
      const head=point(t,i*span,arc(t));
      draw(head,point(back,i*(6+15*Math.sin(back*Math.PI)),arc(back)),shells[kind],2.2);
      if(prev) draw(head,prev,shells[kind],.63);
      prev=head;
    }
  }
}
