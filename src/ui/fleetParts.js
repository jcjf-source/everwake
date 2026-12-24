/** The small pieces every page of the ship's dialog is made of (ui/fleet.js). */
import { seaPrize } from '../systems/seaPrizes.js';
import { prizeHeld } from '../systems/firstChain.js';
export const buttons = (rows,lit='') => rows.map(o=>`<button ${o.id===lit?'class="coast-course" ':''}data-order="${o.id}" ${o.disabled?'disabled':''}><strong>${o.label}</strong>
  <small>${o.hint}</small></button>`).join('');
export const tab = (id,name)=>`<button data-tab="${id}">${name}</button>`;
/** A prize waits at the head of the dock and the chart, whatever else is there. */
export function prizeRow(s) {
  const prize=!prizeHeld(s) && seaPrize(s);
  return prize?`<button class="prize-row" data-tab="prizes"><strong>${prize.count===1?'A prize is':prize.count+' prizes are'} waiting</strong><small>Choose a fitting or take the silver</small></button>`:'';
}
export const text = str => String(str).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export const face = (o,sub,desc,cls='')=>`<button data-order="${o.id}" class="fitting ${cls}" ${o.disabled?'disabled':''}>
  <small>${sub}</small><strong>${o.label}</strong><span>${desc}</span><b>${o.hint}</b></button>`;
