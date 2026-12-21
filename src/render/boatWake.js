import { hash01 } from '../core/hash.js';
import { drawSoftDisc, softGradient } from './softDisc.js';

// Sample the keel at equal intervals in water coordinates. A fast display
// must not produce denser foam or erase a turn sooner than a slow display.
const spacing=.11, maxLength=18, lifetimeMs=1550;
const dropsPerSample=9;
export function createBoatWake() {
  const trail=[];
  let last=null,serial=0,distance=0,carry=0;
  // Packed x, z, radius, opacity. Both renderers use the same short trail.
  const foam={data:new Float32Array(4*dropsPerSample*(2+Math.ceil(maxLength/spacing))),count:0};
  function spray(x,z,r,alpha) {
    if (alpha<.006) return;
    const i=4*foam.count++;
    foam.data[i]=x;
    foam.data[i+1]=z;
    foam.data[i+2]=r;
    foam.data[i+3]=alpha;
  }
  function clear() {
    trail.length=0;
    last=null;
    carry=distance=serial=0;
  }
  return function wake(boat,now,motion) {
    foam.count=0;
    if (!motion || !boat?.aboard) { clear();return null; }
    const {x,z,turn,scale,thrust}=boat;
    const ax=Math.cos(turn),az=-Math.sin(turn);
    const jump=last?Math.hypot(x-last.x,z-last.z):0;
    if (last && (jump>2 || now-last.t>600 || now<last.t)) clear();
    if (last && jump>0) {
      // Keep the fraction of a sample left over between frames.
      let offset=carry;
      while (thrust>0 && offset<jump) {
        const f=offset/jump;
        trail.push({x:last.x+(x-last.x)*f,z:last.z+(z-last.z)*f,
          dx:last.ax+(ax-last.ax)*f,dz:last.az+(az-last.az)*f,
          t:last.t+(now-last.t)*f,n:serial++,thrust,d:distance+offset});
        offset+=spacing;
      }
      carry=thrust>0?offset-jump:0;
      distance+=jump;
    }
    last={x,z,ax,az,t:now};
    while (trail.length && (now-trail[0].t>=lifetimeMs || distance-trail[0].d>=maxLength)) trail.shift();
    for(const p of trail) {
      const age=(now-p.t)/lifetimeMs;
      const behind=distance-p.d;
      const energy=p.thrust*(1-age)**1.65*(1-(behind/maxLength)**2);
      const sternX=p.x-p.dx*.73*scale,sternZ=p.z-p.dz*.73*scale;
      const seed=p.n*11;
      // Churn down the centre, with two crests that spread out and break
      // up in the water. No simulation randomness or camera coordinates.
      const churn=(hash01(seed)-.5)*(.25+.35*age);
      spray(sternX-p.dz*churn,sternZ+p.dx*churn,(.21+.31*age)*scale,.14*energy);
      for (const side of [-1,1]) {
        const k=seed+(side<0?1:6);
        const r=hash01(k),b=hash01(k+1);
        const spread=(.51*scale+.16*behind+.37*age)*(.65+.35*p.thrust);
        const width=side*(spread+(r-.5)*(.09+.33*age));
        const cx=sternX-p.dz*width,cz=sternZ+p.dx*width;
        spray(cx,cz,(.187+.24*age+.08*r)*scale,energy*(.13+.13*b));
        spray(cx,cz,(.05+.075*b)*scale,energy*(.27+.62*r));
        for (let i=2;i<=3;i++) {
          const drift=(hash01(k+i)-.53)*(.42+age*.93);
          const along=(hash01(k+i+1)-.5)*.23;
          spray(cx+p.dx*along-p.dz*drift,cz+p.dz*along+p.dx*drift,(.024+.037*r)*scale,energy*.91);
        }
      }
    }
    return foam.count?foam:null;
  };
}

const brushes=new WeakMap();
export function drawBoatWake(ctx,foam,project,size) {
  if (!foam) return;
  if (!brushes.has(ctx)) brushes.set(ctx,[
    softGradient(ctx,'#f6fffc','#eaffff00'),softGradient(ctx,'#a2efed','#75c4cd00'),
  ]);
  const pens=brushes.get(ctx);
  for (let i=0;i<foam.count*4;i+=4) {
    const p=project(foam.data[i],foam.data[i+1]);
    const r=foam.data[i+2];
    const px=Math.max(1,r*size);
    drawSoftDisc(ctx,pens[Number(r>.16)],p.x,p.y,px,px*.76,foam.data[i+3]);
  }
}

/** Canvas fallback for the flat map and devices without a GL context.
 * Project each local point in the boat's basis so a sail stays upright. */
export function drawSailboat(ctx,project,boat,size,time,hullId) {
  const {x,z,turn,scale}=boat;
  const ax=Math.cos(turn),az=-Math.sin(turn);
  const bob=Math.sin(time*1.6)*.032, heel=Math.sin(time*1.25)*.04+(boat.damaged?.16:0);
  const point=([a,y,b=0])=>project(x+scale*(a*ax-(b+y*heel)*az),z+scale*(a*az+(b+y*heel)*ax),scale*(y+bob));
  ctx.save();
  ctx.lineWidth=Math.max(.85,size*.03);
  ctx.lineJoin='round';
  function paint(colour,points,edge='#442e21') {
    ctx.beginPath();
    for (const [i,p] of points.entries()) {
      const v=point(p);
      if (i) ctx.lineTo(v.x,v.y);
      else ctx.moveTo(v.x,v.y);
    }
    if (colour) {ctx.closePath();ctx.fillStyle=colour;ctx.fill();}
    ctx.strokeStyle=edge;
    ctx.stroke();
  }
  const deck=[[-.88,.28,-.29],[.4,.27,-.36],[.98,.43],[.4,.27,.36],[-.88,.28,.29]];
  for(let i=0;i<deck.length;i++) {
    const a=deck[i],b=deck[(i+1)%deck.length];
    const keel=([x,y,z=0])=>[.85*x,0,z*.74];
    paint('#7a4232',[a,b,keel(b),keel(a)]);
  }
  paint('#c58e4d',deck,'#f2c267');
  const trim=['#b64326','#39898b','#376598','#8a2634','#394452','#208573','#293770'][hullId];
  const mast=(a,h)=>{
    paint(null,[[a,.28],[a,h]]);
    paint(trim,[[a,h],[a-.52,h-.08],[a,h-.15]]);
    paint('#ffe3a1',[[a+.15,h-.42],[a+.78,.57],[a+.17,.46]]);
    paint('#ffefbe',[[a-.42,h-.23,-.41],[a+.36,h-.21,.44],[a+.54,.88,.49],[a+.4,.50,.45],[a-.40,.49,-.46],[a-.25,.9,-.44]]);
    paint(null,[[a-.41,.57,-.45],[a+.43,.58,.46]],trim);
  };
  mast(-.2,1.87);
  if (hullId>=3) mast(.44,1.34);
  ctx.restore();
}
