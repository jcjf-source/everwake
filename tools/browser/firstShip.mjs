/** The start of a voyage, for the browser checks: the first ship, and the first light on the water. */
import assert from 'node:assert/strict';

const press=async (s,sel,touch)=>{
  const p=await s.ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}),r=e?.getBoundingClientRect();
    return r && [r.x+r.width/2,r.y+r.height/2,e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))];})()`);
  assert.ok(p?.[2],sel+' '+JSON.stringify(p));
  await s.tap(p[0],p[1],touch);
};
const until=async (s,expr,ms)=>assert.ok(await s.until(()=>s.ev(expr),ms),expr);

/** From the quay with no ship: open the dock by its lit order, take the Skiff, and come back to the map. */
export async function takeShip(s,{touch=false,ms=60000}={}) {
  await until(s,"!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')",ms);
  await s.settleDialog('#start-dialog');
  assert.equal(await s.ev("!!document.querySelector('.hud-button--cast')"),false,'nothing to cast off in yet');
  await press(s,'.hud-button--sail',touch);
  await until(s,"!!document.querySelector('#voyage[open] .yard-pick')",ms);
  await s.settleDialog('#voyage');
  await press(s,'#voyage header [data-close]',touch);
  await until(s,"!document.querySelector('dialog[open]') && !!document.querySelector('.hud-button--cast')",ms);
}

/** The first course stops at the first light by itself. Answer it and sail on. */
export async function answerLight(s,choice='guide',ms=60000) {
  await until(s,"!!document.querySelector('#voyage[open] [data-order^=\"answer.\"]')",ms);
  assert.match(await s.ev("document.querySelector('#voyage [role=status]').textContent"),/^A light on the water\./);
  assert.ok(await s.click('#voyage [data-order$=".'+choice+'"]'));
  await until(s,"!!document.querySelector('#voyage[open] [data-sail]')",ms);
  assert.ok(await s.click('#voyage [data-sail]'));
}
