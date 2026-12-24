/** Lantern Isle in ruins, mended and lit, from its own shore on a phone.
 *   node tools/browser/check-isle.mjs [folder for screenshots] */
import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { startAtHarbour } from '../previewReach.js';
import { createTurnSystem } from '../../src/core/game.js';
import { serializeGame } from '../../src/systems/persistence.js';

const game=startAtHarbour('everwake'),turns=createTurnSystem();
for(const id of ['commission','bells.join']) assert.ok(turns.perform(game,{type:'fleet',id}).ok,id);
// A later tide has no chain gates. The outposts pay for the cottages.
Object.assign(game.ship,{season:1,priorPorts:20});
// Paid already for the tide before, or the homecoming's notice opens on loading.
game.progress.reach={chains:6,leviathan:true};
for(const l of game.world.landmarks) game.memory.observe(l.at,8);
const stages=[
  ['ruin',null,/Ruined lighthouse[^]*Abandoned cottages|Abandoned cottages[^]*Ruined lighthouse/],
  ['mended',{refuge:1,beacon:1},/Lighthouse[^]*Keepers’ cottages|Keepers’ cottages[^]*Lighthouse/],
  ['lit',{refuge:2,beacon:2},/Lighthouse[^]*Keepers’ cottages|Keepers’ cottages[^]*Lighthouse/],
  ['lamp',{refuge:2,forge:2,beacon:2,chart:2,yard:2,lamp:true},/The great lamp/],
];
const shots=process.argv[2];
const s=await startSession();
const {server,url}=await startReachPreview();
const wait=async expr=>assert.ok(await s.until(()=>s.ev(expr),24000),expr);
const picture=async()=>(await s.send('Page.captureScreenshot',{format:'png',clip:{x:0,y:90,width:300,height:400,scale:1}})).result.data;
try {
  // Reduced motion holds the sea and the beam still, so a picture only changes with the island.
  await s.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  for(const [size,settings] of [[VIEWPORTS[2],''],[VIEWPORTS[2],'?quality=low'],[VIEWPORTS[2],'?view=flat'],[VIEWPORTS[3],'']]) {
    const seen=new Set();
    await s.setViewport(size);
    for(const [name,harbour,names] of stages) {
      if(harbour) game.ship.harbour=harbour; else delete game.ship.harbour;
      await s.send('Page.navigate',{url});
      await wait("!!document.querySelector('.hud-button--sail')");
      await s.ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(JSON.stringify(serializeGame(game)))+")");
      await s.send('Page.navigate',{url:'about:blank'});
      await s.send('Page.navigate',{url:url+settings});
      await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
      await s.wait(1500);
      const kept=await s.ev("JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship.harbour??null");
      assert.deepEqual(kept,harbour);
      if(size===VIEWPORTS[2]) {
        // A late repaint may still settle the fog. A turning beam never would.
        let still,later=await picture();
        for(let i=0;i<6 && still!==later;i++) {
          still=later;
          await s.wait(700);
          later=await picture();
        }
        assert.ok(later===still,name+settings+' turns with reduced motion');
        assert.ok(!seen.has(still),name+settings+' looks like the stage before');
        // The flat map draws the great lamp as it does the beam.
        if(!settings.includes('flat') || name!=='lit') seen.add(still);
      }
      if(shots) await s.screenshot(`${shots}/isle-${size.w}-${name}${settings.replace(/\W/g,'-')}.png`);
      if(settings || size!==VIEWPORTS[2]) continue;
      await s.ev("document.querySelector('#map-button').click()");
      await wait("!!document.querySelector('#map-dialog[open]')");
      await s.ev("document.querySelector('#atlas-tab-sites').click()");
      assert.match(await s.ev("document.querySelector('#atlas-list').textContent"),names);
    }
  }
  assert.deepEqual(s.logs.filter(line=>/^(EXC|error|LOG error)/.test(line)),[]);
  console.log('Lantern Isle: ruin, mended, lit and lamp passed on two phones, low quality and the flat map');
} finally {
  server.close?.();
  server.kill?.();
  await s.close();
}
process.exit(0);
