/** A wake lives in water coordinates. A turn leaves its old track behind
 * and a camera move simply reprojects it. Nothing is added to the save. */
const tau=Math.PI*2;
export function createBoatWake() {
  let trail=[],last,serial=0;
  return function drawWake(ctx,boat,project,size,now,motion) {
    if (!motion || !boat?.aboard) {trail=[];last=null;return false;}
    const {x,z,turn,scale,thrust}=boat;
    const ax=Math.cos(turn),az=-Math.sin(turn);
    const jump=last?Math.hypot(x-last.x,z-last.z):0;
    if (jump>2 || (last && now-last.t>600)) trail=[];
    if (last && thrust && jump>0 && jump<=2) {
      const count=Math.ceil(jump/.12);
      for(let i=0;i<count;i++) {
        const f=i/count;
        trail.push({x:last.x+(x-last.x)*f,z:last.z+(z-last.z)*f,
          dx:last.ax+(ax-last.ax)*f,dz:last.az+(az-last.az)*f,
          t:last.t+(now-last.t)*f,n:serial++,thrust});
      }
    }
    last={x,z,ax,az,t:now};
    const life=1420;
    while (trail.length && (now-trail[0].t>life || trail.length>180)) trail.shift();
    if (!trail.length) return false;
    ctx.save();
    ctx.lineCap='round';
    ctx.lineJoin='round';
    for(const side of [-1,1]) {
      let prev;
      for(const p of trail) {
        const age=(now-p.t)/life;
        const r=.5+.5*Math.sin(p.n*82.13+side*2.6);
        const swash=(.31+age*(1.31+.34*r)*p.thrust+.04*Math.sin(p.n*.57+age*7))*scale;
        const v=project(p.x-p.dx*.54*scale-side*p.dz*swash,p.z-p.dz*.54*scale+side*p.dx*swash);
        const alpha=(1-age)**1.6*p.thrust;
        if (prev) {
          ctx.beginPath();
          ctx.moveTo(prev.x,prev.y);
          ctx.lineTo(v.x,v.y);
          ctx.globalAlpha=alpha*.20;
          ctx.strokeStyle='#8ef2e6';
          ctx.lineWidth=size*(.18+.29*age);
          ctx.stroke();
          ctx.globalAlpha=alpha*(.27+.52*r);
          ctx.lineWidth=Math.max(1,size*(.026+.05*r));
          ctx.strokeStyle='#f3fff7';
          ctx.stroke();
        }
        ctx.globalAlpha=alpha*.87;
        ctx.fillStyle='#e9fffc';
        ctx.beginPath();
        ctx.arc(v.x+Math.sin(13*p.n)*size*.15,v.y+(r-.5)*size*.34,Math.max(.6,size*.031*r),0,tau);
        ctx.fill();
        prev=v;
      }
    }
    ctx.restore();
    return true;
  };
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
