/** Fight the six island captains, answer a watch and reload during a phase change. */
import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { launchFixture, issueOrder } from '../sim/shoreFixtures.mjs';
import { serializeGame, parseSave } from '../../src/systems/persistence.js';

import { createTurnSystem } from '../../src/core/game.js';
import { battleChoice } from '../sim/policy.mjs';
import { landingTitle } from '../../src/ui/landingTitle.js';
import { COMPANIES } from '../../src/data/enemies/shoreTypes.js';
const {shore}=launchFixture();
const snapshot=g=>{
  const bytes=JSON.stringify(serializeGame(g));
  const res=parseSave(bytes);
  assert.ok(res.ok,res.error);
  return bytes;
};

const s=await startSession();
const {server,url}=await startReachPreview();
const wait=async expr=>assert.ok(await s.until(()=>s.ev(expr),24000),expr);
const ship=()=>s.ev("JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship");
const element=sel=>'document.querySelector('+JSON.stringify(sel)+')';
const shot=async label=>{
  await s.wait(340);
  if(process.argv[2]) await s.screenshot(process.argv[2]+'/crew-'+label+'.png');
};
async function tap(sel,touch=false) {
  await s.ev(`${element(sel)}?.scrollIntoView({block:'nearest'})`);
  await s.frame();
  const point=await s.ev(`(()=>{
    const e=${element(sel)};
    if(!e || e.disabled) return null;
    const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    return [x,y,e.contains(document.elementFromPoint(x,y)),r.width,r.height];
  })()`);
  assert.ok(point?.[2] && point[3]>=34 && point[4]>=34,sel+' '+JSON.stringify(point));
  await s.tap(point[0],point[1],touch);
  await s.frame();
}
async function fight(sea,index=3,name,phase=0,flat=false) {
  const g=shore(sea,index);
  // The fixture's captain has the sanctuary's starter deck, which today's captains outlast: enough health to see each act.
  g.player.maxHealth=g.player.health=160;
  issueOrder(g,'site.'+index);
  const d=COMPANIES[sea][[0,1,0,2][index]];
  const turns=createTurnSystem();
  for(let i=0;i<120 && phase && landingTitle(g.ship,g.battle).share<phase/3;i++) {
    const r=turns.perform(g,battleChoice(g,{spend:'free'}));
    assert.ok(r.ok,r.reason);
    assert.ok(g.battle);
  }
  const title=landingTitle(g.ship,g.battle);
  if (phase) assert.equal(title.share,phase/3);
  await s.ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(snapshot(g))+")");
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Page.navigate',{url:url+(flat?'?view=flat':'')});
  await wait("!!document.querySelector('#battle-dialog[open] [data-kind=endTurn]')");
  await s.settleDialog('#battle-dialog');
  await wait("!!document.querySelector('#battle-dialog [data-enemy="+d.id+"]')");
  assert.equal((await ship()).raid,g.ship.raid);
  await s.wait(650);
  assert.equal(await s.ev("document.querySelector('.landing-title').getAttribute('aria-label')"),title.label);
  await shot(name??d.id);
}
try {
  await s.setViewport(VIEWPORTS[0]);
  await s.send('Page.navigate',{url});
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await s.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  for(const i of [5,0,4,2,1,3]) await fight(i);
  await fight(2,1);
  await s.setViewport({...VIEWPORTS[2],w:320,h:640,dpr:1});
  await fight(5,3,'phone');
  await s.setViewport({...VIEWPORTS[2],dpr:1});
  await shot('portrait');
  await s.setViewport({...VIEWPORTS[3],dpr:1});
  await shot('landscape');
  assert.ok(await s.ev("document.querySelector('#battle-terms').getBoundingClientRect().right<document.querySelector('[data-kind=flee]').getBoundingClientRect().left"));
  await tap('.battle-act--guard',true);
  await wait("document.querySelector('[data-enemy=pallbearer]').textContent.includes('▸ Guard')");
  await shot('guard');
  await s.setViewport(VIEWPORTS[0]);
  await fight(5,3,'burial',2);
  await s.send('Page.addScriptToEvaluateOnNewDocument',{source:`
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args) {
      return kind.startsWith('webgl')?null:get.call(this,kind,...args);
    };
  `});
  await fight(5,3,'final',3,true);
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
  console.log('Six captains and a Glass Sound sentry on desktop and a mobile landing passed.');
} catch(e) {
  await shot('error');
  throw e;
} finally {
  console.log(s.logs.slice(-8));
  await s.close();
  server.close();
}
