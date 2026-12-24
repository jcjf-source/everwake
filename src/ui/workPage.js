/** Hunting contracts: one at a time, the nearest first, sea by sea. */
import { SEAS, inText } from '../data/archipelago.js';
import { hexDistance } from '../world/hex.js';
import { FOES } from '../systems/naval.js';
import { seaOf } from './leads.js';

const NEAR=5;
export function contractsPage(game,menu) {
  const {world:w,ship:s}=game;
  const marks=new Map(w.chart.marks.map(m=>[m.id,m])),here=seaOf(game);
  const mine=s.bounty && marks.get(s.bounty);
  const offers=menu.filter(o=>o.id.startsWith('bounty.')).map(o=>{
    const m=marks.get(o.id.slice(7));
    return {o,sea:m.sea,miles:hexDistance(s.at,m.at),n:1};
  }).sort((a,b)=>a.miles-b.miles);
  // Two alike off the same island are one row, and the order takes the nearer.
  const rows=[];
  for(const offer of offers) {
    const same=rows.find(r=>r.o.label===offer.o.label && r.o.hint===offer.o.hint);
    if(same) same.n++;
    else rows.push(offer);
  }
  const row=({o,miles,n})=>`<button data-order="${o.id}" ${o.disabled?'disabled':''}><strong>${o.label}${n>1?' ×'+n:''}</strong><small>${o.hint} · ~${miles} nm</small></button>`;
  const grid=list=>'<div class="fleet-grid">'+list.map(row).join('')+'</div>';
  const near=rows.filter(r=>r.sea===here),more=near.slice(NEAR);
  const fold=(name,list)=>list.length?`<details class="legend"><summary>${name} · ${list.length}</summary>${grid(list)}</details>`:'';
  return `<h3>Contracts</h3>
    ${mine?`<p>Your contract is still out there.</p><div class="fleet-grid"><button data-lead="${mine.id}"><strong>${FOES[mine.kind].name}</strong>
      <small>Cast off &amp; plot · ~${hexDistance(s.at,mine.at)} nm</small></button></div><p>Take another and it replaces this one.</p>`:
      '<p>Take one at a time. Your quarry is marked on the chart, and pays when it sinks.</p>'}
    <div class="sea-title">${SEAS[here].name}</div>
    ${near.length?grid(near.slice(0,NEAR)):'<p>No patrols left in this sea.</p>'}
    ${fold('More in '+inText(SEAS[here].name),more)}
    ${SEAS.map((sea,i)=>i===here?'':fold(sea.name,rows.filter(r=>r.sea===i))).join('')}`;
}
