import { bellStatus, airSupply } from '../systems/diving.js';
import { availableMarks } from '../world/seaChart.js';
import { portName } from '../data/archipelago.js';
import { hexDistance } from '../world/hex.js';

export function diveList(game,menu,buttons) {
  const {world:w,ship:s}=game;
  const sites=availableMarks(w,s).filter(m=>m.type==='dive').sort((a,b)=>hexDistance(s.at,a.at)-hexDistance(s.at,b.at));
  const bell=menu.find(o=>o.id==='bell');
  return `<h3>Diving bell · ${airSupply(s)} air</h3>
    <p>Search supply sites ashore to chart submerged wrecks. Follow a blue triangle, then lower the bell. Inlay active fittings at a dock to add one charge per fight.</p>
    ${bell?buttons([bell]):''}
    <div class="sea-title">${sites.length} soundings · ${s.taken.filter(k=>k.startsWith('dive-')).length}/42 recovered</div>
    <div class="fleet-grid">${sites.map(m=>`<button data-lead="${m.id}"><strong>${portName(m.port)}</strong><small>${s.shore?'Cast off':'Plot course'} · ${hexDistance(s.at,m.at)} hexes</small></button>`).join('')}</div>
    <div class="sea-title">${s.pearls??0} pearls in reserve</div>
    ${bell?'<div class="fleet-grid">'+buttons(menu.filter(o=>o.id.startsWith('etch.')))+'</div>':'<p>Return to a secure dock for upgrades.</p>'}`;
}

const X=lane=>150+lane*150;
const Y=d=>45+d*68;
function diagram({rows,lane,level,path,air,paths}) {
  const height=Y(rows.length)+52;
  const route=[1,...path].map((l,d)=>X(l)+','+Y(d)).join(' ');
  const currents=Array.from({length:24},(_,i)=>{
    const x=(i*153)%595,y=height*((i*81)%157)/157;
    return `<circle cx="${x}" cy="${y}" r="${i%4+1}" stroke="#9ce4e6" stroke-opacity=".28" fill="none"/>`;
  }).join('');
  const bottom=height-5;
  return `<svg viewBox="0 0 600 ${height}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Dive route. Bright nodes are within reach.">
    <path d="M16 0L101 0L408 ${height}H220Z M134 0H171L564 ${height}H480Z" fill="#a2ebf3" opacity=".065"/>
    <path d="M0 0L60 110L31 173L78 321L49 ${bottom-110}L94 ${bottom}L0 ${height}Z M600 0L558 80L575 190L513 270L548 ${bottom-120}L514 ${height}H600Z" fill="#01111c" opacity=".65"/>
    <g transform="translate(300 ${bottom+20}) rotate(-11)" fill="#000e17" stroke="#193846" stroke-width="2">
      <path d="M-180 -50Q-98 -26 166 -63L120 14H-140Z M-113 -47L-118 -101L-75 -101L-68 -39Z M47 -44L38 -165L51 -166L57 -45Z"/>
      <path d="M-38 -128L133 -148M-140 -33L45 -151L176 -64" stroke="#06121e" stroke-width="6" fill="none"/>
    </g>
    ${currents}
    ${rows.map((row,d)=>row.map(t=>[0,1,2].filter(l=>Math.abs(l-t.lane)<=1 && (d>0||l===1)).map(l=>
      `<line x1="${X(l)}" y1="${Y(d)}" x2="${X(t.lane)}" y2="${Y(d+1)}" stroke="#87d7e0" stroke-opacity=".26" stroke-width="1.8"/>`).join('')).join('')).join('')}
    <polyline points="${route}" stroke="#ffdc81" fill="none" stroke-width="4"/>
    ${rows.map((row,d)=>row.map(t=>{
      const lit=d===level && paths.some(p=>p.lane===t.lane && p.cost<=air);
      return `<g transform="translate(${X(t.lane)},${Y(d+1)})" opacity="${lit?1:d>=level?.68:.23}">
        <circle r="23" fill="#061d2d" stroke="${t.colour}" stroke-width="${lit?4:1.6}"/>
        <text y="9" font-size="27" font-weight="bold" text-anchor="middle" fill="${t.colour}">${t.sign}</text>
        ${lit?'<circle class="dive-hit" r="32" data-order="dive.'+t.lane+'" fill="transparent"/>':''}
      </g>`;
    }).join('')).join('')}
    <g transform="translate(${X(lane)},${Y(level)})" stroke="#ffda8e" stroke-width="3">
      <path d="M-19 15L-16 -5C-13 -25 13 -25 16 -5L19 15Z" fill="#895329"/>
      <circle cy="-1" r="7" fill="#8ae0de"/><path d="M-25 16H25M0 -17V-25"/>
    </g>
  </svg>`;
}

export function showDive(game,dialog,menu,buttons) {
  const {world:w,ship:s}=game;
  const stats=bellStatus(w,s);
  const {air,level,rows,pearls,silver,noise,mark}=stats;
  dialog.querySelector('.bell-map').innerHTML=diagram({...stats,path:s.dive.path});
  dialog.querySelector('.fleet-pages').innerHTML=`<h3>${portName(mark.port)} · ${level*10} fathoms</h3>
    <p class="fleet-summary">${pearls} pearls · ${silver} silver · +${noise} Wake</p>
    <div class="fleet-grid">${buttons(menu)}</div>
    <p>Move down one row. Moving sideways costs one more air, included above. Surface once to bank the haul and close this site. Reach the bottom for a strongbox.</p>
    <p>◆ Pearls · O Air · + Silver · # Nets · ≈ Current · ! Noisy vault</p>`;
  dialog.querySelector('.sea-context').innerHTML=`<strong class="${air<level?'alert':''}">${air} air · Need ${level} to rise</strong><span>Row ${level}/${rows.length}</span>`;
  dialog.querySelector('.sea-orders').innerHTML='';
}
