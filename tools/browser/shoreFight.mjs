import assert from 'node:assert/strict';
import { parseSave } from '../../src/systems/persistence.js';
import { battleChoice } from '../sim/policy.mjs';

// The normal land UI owns its cooldowns, targeting and card animation.
// Drive it with the same choices as the campaign simulation and check
// the real save changes after each press. The first sentry fights alone.
export async function winShore(s,{data,wait,shot,click}) {
  let played=0,opts;
  // Focus an order with a real key to resume audio after the reload.
  await s.send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65});
  await s.send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65});
  for (let i=0;i<60;i++) {
    const loaded=parseSave(await s.ev("sessionStorage.getItem('everwake.save')"),opts);
    assert.ok(loaded.ok,loaded.error);
    const g=loaded.game;
    if (!g.battle) break;
    opts??={makeWorld:()=>g.world,inactiveZone:g.inactiveZone};
    const a=battleChoice(g,{spend:'free'});
    const sel=a.type==='battlePlay'?'#battle-hand [data-key=card'+a.card+']':
      a.kind==='endTurn'?'#battle-dialog [data-kind=endTurn]':'#battle-bar .battle-act--'+a.kind;
    if (a.type==='battlePlay') played++;
    const pressed=await s.until(()=>s.ev(`(() => {
      const el=document.querySelector(${JSON.stringify(sel)});
      const before=sessionStorage.getItem('everwake.save');
      el?.click();
      return sessionStorage.getItem('everwake.save')!==before;
    })()`),4500);
    assert.ok(pressed,JSON.stringify(a));
  }
  assert.ok(played>0 && (await data()).ship.sites.includes('gulls.1'));
  await wait("!!document.querySelector('#event-dialog[open] #event-options button')");
  await shot('spoils');
  await click('#event-options button[data-option="0"]');
  await wait("!document.querySelector('dialog[open]')");
}
