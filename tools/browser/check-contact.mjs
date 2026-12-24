/** Exercise the actual combat stage at specific visual times. A dedicated
 * page supplies its frame clock. The game and the order system stay live. */
import assert from 'node:assert/strict';
import { startSession } from './cdp.mjs';

const s=await startSession();
try {
  await s.setViewport({w:1130,h:520,dpr:1,mobile:false});
  await s.send('Page.navigate',{url:s.appUrl+'src/render/voyageSea.js'});
  await s.until(()=>s.ev("!!document.body && location.pathname.endsWith('Sea.js')"),15000);
  assert.equal(await s.ev(`(async()=>{
    document.body.innerHTML='<style>*{margin:0} canvas,section{width:100%;height:100%;position:absolute;inset:0}</style><section><canvas id="water"></canvas><canvas id="ink"></canvas><div class="sea-deck"></div></section>';
    const {voyageView}=await import('/src/render/voyageView.js');
    const {engageFleet,issue,maxHull}=await import('/src/systems/naval.js');
    const {boundary}=await import('/src/systems/navalIntents.js');
    const {SYSTEMS}=await import('/src/data/shipyard.js');
    const ship={hullId:6,ranks:Object.fromEntries(Object.keys(SYSTEMS).map(k=>[k,6])),
      slots:['mist','ink','spark','mirror','reload','sun','mortar','hook'],damage:[false,false,false],
      shore:null,wake:0,chains:6,heading:1,at:{q:8,r:0}};
    const world={chart:{},distanceFromShore:()=>16,islands:[{centre:ship.at,id:'harbour',landing:{water:ship.at}}]};
    ship.hull=maxHull(ship);
    let draw,clock=500;
    window.requestAnimationFrame=f=>{draw=f;return 1;};
    window.cancelAnimationFrame=()=>{};
    performance.now=()=>clock;
    const view=voyageView(water,ink,ship,world);
    window.advance=(ms,action)=>{
      if(action?.startsWith('enter.')) {
        const b=engageFleet(ship,action.slice(6),231,6,true);
        b.pos=b.enemy=3;
        b.weak=4;
        b.targets=[2,4];
        ship.wake=0;
        ship.damage.fill(false);
        ship.hull=maxHull(ship);
      } else if(action==='drown') {
        const b=ship.battle;
        b.hp=boundary(b)+1;
        view.order('spear');
        if(!issue(ship,'spear')) throw Error('Missed the weak point');
      } else if(action) {
        view.order(action);
        if (!issue(ship,action)) throw Error(action);
      }
      clock+=ms;
      draw(clock);
      return [ship.battle.phase,ship.battle.hp];
    };
    return 'ready';
  })().catch(e=>String(e.stack))`),'ready');
  const missing=s.logs.findIndex(l=>l.includes('404 (Not Found)'));
  if(missing>=0) s.logs.splice(missing,1);
  const pose=async(ms,label,action)=>{
    const state=await s.ev(`(()=>{try{return advance(${ms},${JSON.stringify(action)})}catch(e){return String(e.stack)}})()`);
    assert.ok(Array.isArray(state),label+' '+action+' · '+state);
    if(label && process.argv[2]) await s.screenshot(process.argv[2]+'/contact-'+label+'.png');
    return state;
  };
  await pose(100,'deep','enter.leviathan');
  await pose(560,'rise');
  await pose(1090,'surface');
  const [,hp]=await pose(80,'bolt','drown');
  assert.deepEqual(await pose(645,'sink'),[0,hp]);
  assert.deepEqual(await pose(825,'below'),[0,hp]);
  await pose(45,null,'end');
  assert.deepEqual(await pose(700,'armour'),[1,hp]);
  await pose(1200,'armoured');
  await pose(130,null,'enter.ironclad');
  await pose(700,'dreadnought');
  await pose(800,'furnace');
  await pose(65,null,'guns');
  await pose(116,'salvo');
  await pose(264,'broken');
  await pose(650,null);
  await pose(36,null,'spear');
  await pose(156,'harpoon');
  await pose(136,'pierced');
  for(const [name,order] of [
    ['grapplers','chain'],['eclipse','sun'],['mortar','mortar'],['brace','guard'],
    ['smoke','mist'],['grave','mirror'],['embers','spark'],
  ]) {
    await pose(1500,null,'enter.corsair');
    await pose(56,null,order);
    await pose(order==='spark'?581:185,name);
  }
  for(const kind of ['hydra','eel','kraken','ghost','siren','leviathan']) {
    await pose(1460,null,'enter.'+kind);
    await pose(75,null,'end');
    await pose(225,'incoming-'+kind);
  }
  await s.send('Emulation.setDeviceMetricsOverride',{width:340,height:284,deviceScaleFactor:1,mobile:true});
  await pose(1350,null,'enter.kraken');
  await pose(620,'tentacles');
  await pose(1090,'phone');
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
  console.log('Leviathan rise, dive, armoured return, fleet and beast entrances passed.');
} finally {
  console.log(s.logs.slice(-6));
  await s.close();
}
