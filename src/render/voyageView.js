import { sheltered } from '../world/seaWeather.js';
import { whitecap, breakSpray } from './breakerArt.js';
import { surfacing, trench, saltSpray } from './surfacing.js';
import { firePlan } from './firing.js';
import { volley } from './shotArt.js';
import { signalFire, deckEffect } from './deckEffects.js';
import { fallingChain } from './pillarChain.js';
import { chainAt } from '../systems/fallingChain.js';
import { breakerAt } from '../systems/breakers.js';
import { createSea, HORIZON, buoyancy } from './voyageSea.js';
import { shipArt, monsterArt, wash, cliffs, wreckArt, signalArt, smoke, strandArt } from './voyageArt.js';
import { drawSkiff, releaseSkiff } from './skiffStage.js';
import { drawVisitor, releaseVisitors } from './navalStage.js';
import { paintLandfall, paintGuest } from './paintedLandfall.js';
import { guestKey } from './coldLantern.js';
import { nellAboard } from '../data/wanderers.js';
import { shoreKey } from './islandModels.js';
import { paintPortrait } from './shoreSight.js';
import { LANES, lanes, maxHull } from '../systems/naval.js';
import { intentOf, submerged } from '../systems/navalIntents.js';
import { lightningAt, seaSkyline, skylineLayout, paintedSea } from './seaSkyline.js';
import { hexDistance } from '../world/hex.js';
import { waterAt } from '../world/seaRegions.js';

const { sin, cos, PI } = Math;
const cap = x => Math.max(0,Math.min(1,x));

function line(c,x,y,x2,y2,colour,size) {
  c.beginPath();
  c.moveTo(x,y);
  c.lineTo(x2,y2);
  c.strokeStyle = colour;
  c.lineWidth = size;
  c.stroke();
}

export function voyageView(water, art, s, world) {
  const command=s;
  let inspected=null;
  const effects=[];
  const c = art.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sea = createSea(water);
  const stage = art.parentNode;
  const contact=surfacing();
  let last = 0, t = 0, frame, scale = 1.35, travel = 0;
  let pos = s.battle?.pos ?? 3;
  let enemy = s.battle?.enemy ?? 3;
  let bow = (s.battle ? s.battle.facing : s.heading ?? 1) < 0 ? 1 : 0;
  let here,coast=0,inshore,coastTarget,approach=0;
  let resting=false;
  function draw(now) {
    if(resting) return;
    const s=inspected?.ship??command;
    const sight=inspected?.foe;
    frame = requestAnimationFrame(draw);
    const dt = now-last;
    if (dt < 30 || document.hidden || stage.closest('[data-orders-open]')) return;
    if (dt > 65 && last && dt < 500) scale = Math.max(.65,scale*.95);
    last = now;
    if (!reduce) t += Math.min(.08,dt*.001);
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(2,devicePixelRatio);
    if (art.width !== Math.round(w*ratio) || art.height !== Math.round(h*ratio)) {
      art.width = Math.round(w*ratio);
      art.height = Math.round(h*ratio);
      c.setTransform(ratio,0,0,ratio,0,0);
    }
    const b = s.battle?.bells ? null : s.battle;
    const rise=contact(b,now,reduce);
    if (s.at && here!==s.at && world?.chart) {
      here=s.at;
      const distance=world.distanceFromShore(here);
      coastTarget=1-Math.sqrt(cap((distance-1)/16));
      inshore??=coastTarget;
      coast=waterAt(world,s,here);
      const depth=hexDistance(here,{q:0,r:0});
      approach=cap((66-depth)/52);
      if (depth<17) coast=6;
    }
    const region=sight?.sea??(b?.kind==='leviathan' || b?.breach?6:b?.sea??coast);
    const dark = b?.breach ? 1 : sheltered(world,s,s.at) ? 0 : s.wake >= 70 ? .79 : s.wake >= 34 ? .36 : 0;
    const storm = s.storm ? 1 : dark;
    if (inshore!=null) inshore+=(coastTarget-inshore)*(reduce?1:1-Math.exp(-dt*.0024));
    const power = .82+storm*.61+(inshore==null?0:(1-inshore)*.18);
    const step = Math.min(w,1080,h*1.84)/LANES;
    const deck = stage.querySelector('.sea-deck');
    if (deck.style.width !== (step*LANES)+'px') deck.style.width = (step*LANES)+'px';
    const x = i => w*.5+(i-3)*step;
    while (effects.length && now-effects[0].at>1200) effects.shift();
    const fx=effects.findLast(effect=>effect.returning || effect.projectiles.length);
    const age = fx ? (now-fx.at)/1000 : 10;
    const active = b && !b.breach;
    const move = reduce ? 1 : 1-Math.exp(-dt*.014);
    const sailing = !inspected && (s.phase === 'passage' || (s.shore===null && !b));
    const offset = sailing || s.phase === 'walk' ? -.55 : 0;
    pos += ((active ? b.pos : 3+offset)-pos)*move;
    // Let the salvo leave the old position before the attacker changes lanes.
    const source=active && fx?.returning && age<.29 ? fx.enemy : active?b.enemy:3;
    enemy += (source-enemy)*move;
    const recoil=fx && age>.22 && age<.59 ? sin((age-.22)*PI/.37)**2 : 0;
    const keel = (px,v) => {
      const float = buoyancy(px/w,v,w/h,t,power,travel);
      return { y: h*(v+float.dy), roll: float.roll };
    };
    const drift = active ? b.pos-pos : 0;
    const pace = active ? cap(Math.abs(drift)*3) : sailing ? (s.quiet ? .56 : 1) : .075;
    const span = active ? step*2.91 : b?.breach ? Math.min(w*.23,h*.22) : Math.min(w*.55,h*.91);
    const waterline = active ? .816 : b?.breach ? .815 : inspected ? .732 : .76;
    if (!reduce && sailing) travel += Math.min(.08,dt*.001)*5*pace*(s.heading??1);
    const flash=lightningAt(t,storm)*(s.finished?storm*.43:1)+(rise?.crest??0)*.44;
    const layout=skylineLayout(w,h*HORIZON,region===6?1:approach);
    const reach=b?.breach?Math.min(w*.87,h*1.56,1150):step*(b?.kind==='leviathan'?4:b?.boss?3.02:2.84);
    const surface=rise && {...rise,x:b.breach?w*.5:x(enemy),v:b.breach?.535:.398,span:reach};
    if (sea) {
      const wake = [x(pos)/w,keel(x(pos),waterline).y/h,span/h,drift < 0 || (sailing && s.heading<0) ? -pace : pace];
      sea.draw(w,h,t,storm,power,dark,scale,travel,wake,region,(inshore??0)**2,flash,s.finished,layout,surface);
      c.clearRect(0,0,w,h);
    } else paintedSea(c,w,h,HORIZON,t,storm>.6,s.finished);
    cliffs(c,w,h*HORIZON,t,storm>.6,!!b || sailing,region,inshore);
    seaSkyline(c,w,h*HORIZON,t,flash,layout,s.chains,s.finished);
    const heading = inspected ? (inspected.turn>.5?-1:1) : active ? b.facing : s.heading ?? 1;
    bow += ((inspected?.turn??(heading < 0 ? 1 : 0))-bow)*(reduce ? 1 : 1-Math.exp(-dt*.0055));
    /** The skiff herself is a model. False if she has to be painted. */
    function skiff(px,v,span,pace) {
      const {y,roll:balance}=keel(px,v);
      const roll=balance+(fx?.lost?recoil*.046:0);
      const hurt = s.hull*3 < maxHull(s) || s.damage.some(Boolean);
      const unit = Math.min(span*.43,h*(active ? .163 : inspected ? .236 : .285));
      if (!drawSkiff(c,px,y,unit,{ t, ship:s, turn:bow, roll, pace, region, storm, dark, listing:Number(hurt),
        ...(active && { angle:.14 }) })) return false;
      if (hurt) {
        c.save();
        c.translate(px,y);
        c.scale((bow > .5 ? -1 : 1)*unit/140,unit/140);
        smoke(c,t);
        c.restore();
      }
      return true;
    }
    function vessel(px,v,span,kind,flip,pace,tender=false,surge=null) {
      const { y, roll } = keel(px,v);
      const struck=!!kind?!fx?.returning && b?.hp<fx?.hp:!tender && fx?.returning && fx.lost;
      const hit = struck?recoil:0;
      const model=tender ? {hullId:1,banner:2} : kind ? null : s;
      const hurt=tender ? s.convoy.hp<6 : kind ? b?.hp*3<b?.maxHp : s.hull*3<maxHull(s)||s.damage.some(Boolean);
      const height=sight?.kind ? .43 : kind ? (b.breach ? .34 : .219) : tender ? .14 : active ? .345 : inspected ? .48 : .55;
      const resolution=sight ? span : active ? step*(b.kind==='leviathan'?4:3) : b?.breach ? w*.87 : Math.min(w*.55,h*.91);
      if (sea && drawVisitor(c,px,y,span,h*height,
        {kind,t,phase:b?.breach?0:b?.phase??0,roll,flip,flash,hit,resolution,ship:model,pace,
          depth:surge?.depth,crest:surge?.crest,
          turn:sight?bow:kind?1:tender?Number(flip<0):bow,bearing:sight?(bow-.5)*1.44:0,
          angle:active?.18:.35,listing:Number(hurt),wind:.74+storm*.48+pace*.28})) return;
      c.save();
      c.translate(px,y);
      if(surge?.depth) {
        c.beginPath();
        c.rect(-span,-h,span*2,h+2);
        c.clip();
        c.translate(0,h*height*surge.depth);
      }
      c.rotate(roll);
      c.scale(flip*span/300,Math.min(span/300,h*(kind ? .00145 : active ? .00164 : .00235)));
      c.save();
      c.scale(1,.21);
      c.fillStyle = '#001626ac';
      c.beginPath();
      c.ellipse(0,0,139,49,0,0,PI*2);
      c.fill();
      c.restore();
      if (kind && !['corsair','ghost','ironclad','raider','queen','admiral'].includes(kind)) monsterArt(c,t,kind,b?.phase);
      else shipArt(c,t,kind,hurt,model);
      wash(c,t,pace);
      c.restore();
    }
    function challenger(px,v,span,kind) {
      const {y}=keel(px,v);
      if (rise && !sea) trench(c,px,y,span*.5,t,rise);
      if (!rise || rise.depth<1) vessel(px,v,span,kind,-1,0,false,rise);
      if (rise) saltSpray(c,px,y,span*.5,rise);
    }
    if (s.phase==='passage') {
      c.save();
      const px = w*(.63+.055*cos(t*.32));
      c.translate(px,keel(px,.425).y);
      const size = Math.min(w/860,h/490);
      c.scale(size,size);
      wreckArt(c,t);
      c.restore();
    }
    if (active) {
      const stripe=intentOf(b)?.lane;
      for (let i=0;i<LANES;i++) {
        const l = x(i)-step*.5;
        if (b.targets.includes(i)) {
          const g = c.createLinearGradient(0,h*.33,0,h);
          g.addColorStop(0,'#fd533109');
          g.addColorStop(.7,'#ff4b355e');
          g.addColorStop(1,'#ff462a99');
          c.fillStyle = g;
          c.fillRect(l,h*.33,step,h*.67);
        }
        if (stripe===i) {
          c.save();
          c.beginPath();
          c.rect(l,h*.35,step,h*.65);
          c.clip();
          c.fillStyle='#ffc24626';
          c.fillRect(l,h*.35,step,h*.65);
          for(let y=h*.35-step+(t*12)%20;y<h;y+=20) line(c,l,y+step,l+step,y,'#ffc45394',3);
          c.restore();
        }
        if (b.escortLane===i && s.convoy.hp) {
          c.fillStyle='#61d5ff2c';
          c.fillRect(l,h*.49,step,h*.51);
          line(c,l,h*.49,l,h,'#92e5ff',2);
          line(c,l+step,h*.49,l+step,h,'#92e5ff',2);
        }
        line(c,l,h*.35,l,h,'#cae6e761',1);
      }
      line(c,x(6)+step*.5,h*.35,x(6)+step*.5,h,'#cae6e761',1);
      if (!submerged(b)) {
        const tip = lanes(b)[2];
        c.setLineDash([6,6]);
        line(c,x(tip),h*.78,x(tip),h*.39,'#fff5be',2);
        c.setLineDash([]);
      }
      challenger(x(enemy),.398,reach,b.kind);
      if (!submerged(b)) signalFire(c,b,x,h,step,t);
      if (b.intent==='swarm' && !b.interrupted) {
        for (const side of [-1,1]) vessel(x(b.mark)+side*.31*step,.56,step*.66,'reef',-side,.1);
      }
      const px = x(b.weak), py = h*.37;
      c.save();
      if(submerged(b)) c.globalAlpha=0;
      c.translate(px,py);
      const marker = Math.min(1,Math.max(.72,step*.009));
      c.scale(marker,marker);
      c.rotate(PI/4);
      c.fillStyle = '#38261a';
      c.fillRect(-10,-10,20,20);
      c.strokeStyle = '#ffe294';
      c.lineWidth = 2;
      c.strokeRect(-10,-10,20,20);
      c.fillStyle = b.kind==='leviathan' && b.phase===3?'#ee5641':'#ffcc64';
      c.fillRect(-4,-4,8,8);
      c.restore();
    } else if (b?.breach) challenger(w*.5,.535,reach,'leviathan');
    const crest=active && breakerAt(s);
    const breaking=active && !reduce && fx?.crest && age<.79;
    if (crest && (!breaking || age>.39)) whitecap(c,x(crest.lane),h,step,t,crest);
    if (breaking && age<.34) whitecap(c,x(fx.crest.lane),h,step,t,fx.crest,age/.34);
    const chain=active && chainAt(b);
    const striking=active && !reduce && fx?.falling && age<.82;
    if(chain && (!striking || age>.41)) fallingChain(c,x(chain.lane),h,step,t,chain);
    if (!inspected && s.convoy?.hp && !b?.breach) {
      if (active && b.escortLane!=null) vessel(x(b.escortLane),.608,step*.95,null,1,.1,true);
      else if (!active) vessel(w*.805,.49,span*.43,null,s.heading??1,pace,true);
    }
    if (sight?.signal) {
      const {y,roll}=keel(w*.5,.738);
      if(!sea || !drawVisitor(c,w*.5,y,w*.85,h*.506,{signal:sight.signal,t,roll,flash})) {
        c.save();
        c.translate(w*.5,y);
        c.rotate(roll);
        const size=Math.min(w/420,h/326);
        c.scale(size,size);
        signalArt(c,t,sight.signal);
        c.restore();
      }
    } else if (sight?.guest) {
      const px=w*.5,py=h*.76,width=Math.min(w*.84,h*1.12);
      strandArt(c,px,py,Math.min(width/316,h*.56/195),t);
      if(!sea || !drawVisitor(c,px,py,width,h*.56,{portrait:guestKey(sight.sea),t,flash,bearing:.04})) {
        paintGuest(c,px,py,Math.min(width,h*.73),sight.sea);
      }
    } else if (sight?.place) {
      const px=w*.5,py=h*.782;
      const width=Math.min(w*.85,h*1.14);
      const {sea:region,place:{ruin}}=sight;
      if (!sea || !drawVisitor(c,px,py,width,h*.569,
        {portrait:shoreKey(region,ruin,nellAboard(s)),t,flash,bearing:.82})) {
        paintLandfall(c,px,py,Math.min(width,h*.71),region,ruin,s);
      }
    } else if (sight?.portrait) {
      const px=w*.5,py=h*.737;
      const width=Math.min(w*.84,h*.94);
      if (!sea || !drawVisitor(c,px,py,width,h*.551,
        {portrait:sight.portrait,t,flash,bearing:(bow-.5)*1.87})) {
        paintPortrait(c,sight.portrait,px,py,Math.min(width*.52,h*.36));
      }
    } else if (sight) {
      vessel(w*.5,.696,Math.min(w*.81,h*1.25),sight.kind,heading,0);
    } else if (s.hullId || !skiff(x(pos),waterline,span,pace)) vessel(x(pos),waterline,span,null,heading,pace);
    if(striking) fallingChain(c,x(fx.falling.lane),h,step,t,fx.falling,age);
    if (breaking && age>.21) breakSpray(c,x(fx.crest.lane),h,step,(age-.21)/.58,fx.crest.riding);
    if (active) for (const lane of b.targets) {
      for (let j=0;j<2;j++) {
        const y = h*(.461+.026*j+.006*sin(t*4));
        for (const k of [-1,1]) {
          const dx = k*Math.min(13,step*.16);
          line(c,x(lane)+dx,y,x(lane),y+5,'#631515',5);
          line(c,x(lane)+dx,y,x(lane),y+5,'#ffd6b8',2);
        }
      }
    }
    if (!inspected) for (const effect of effects) {
      const elapsed=Math.max(0,now-effect.at)*.001;
      if (elapsed<1) volley(c,effect,x,h,step,elapsed);
      if(active && effect===effects.at(-1)) deckEffect(c,effect,x,h,step,elapsed);
    }
    if (region===2 || region===3) {
      const snow=region===2;
      for(let i=0;i<w*(snow ? .15 : .06);i++) {
        const px=((i*.618-t*.043+.03*cos(i+t*.45))%1+1)%1*w;
        const py=((i*.38+t*(.09+i%4*.021))%1)*h;
        c.fillStyle=snow?'#ddf2ffac':'#ffbf656b';
        c.fillRect(px,py,.8+(i%3)*.62,2);
      }
    }
    if (storm > .7 && region!==2) {
      for (let i=0;i<Math.floor(w*.32);i++) {
        const px = ((i*.618033-t*.19)%1+1)%1*w, py = ((i*.313+t*(1+i%5*.17))%1)*h;
        line(c,px,py,px-4,py+13,'#ccedff53',1);
      }
    }
    if (reduce) cancelAnimationFrame(frame);
  }
  const invalidate = () => { cancelAnimationFrame(frame); last = 0; frame = requestAnimationFrame(draw); };
  const resize = new ResizeObserver(invalidate);
  resize.observe(stage);
  return {
    threeD:!!sea,
    /** Stop while something else stands in front (ui/isleHome.js), and give the close-up ships' pictures back. */
    rest(on) {
      if(resting===on) return;
      resting=on;
      if(on) { cancelAnimationFrame(frame);releaseSkiff();releaseVisitors(); }
      else invalidate();
    },
    inspect(ship,turn=0) { inspected=ship?{ship,turn}:null; if (reduce) invalidate(); },
    scout(foe,turn=.5) { inspected={foe,turn}; if (reduce) invalidate(); },
    invalidate(){if (reduce && !resting) invalidate();},
    order(id) {
      if (reduce) return invalidate();
      const salvo=firePlan(s,id,performance.now());
      if (salvo) {
        effects.push(salvo);
        if (effects.length>5) effects.shift();
      }
    },
    close() {
      resize.disconnect();
      cancelAnimationFrame(frame);
      sea?.dispose();
      releaseSkiff();
      releaseVisitors();
    },
  };
}
