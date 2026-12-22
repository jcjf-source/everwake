import { shipPlan } from '../../../../src/render/shipPlans.js';

// The campaign skiff uses an external model. The standalone file uses a
// short gaff-rigged boat so all seven silhouettes work without a server.
export function flagship(id) {
  const plan=shipPlan(null,{hullId:id||1});
  if(!id) Object.assign(plan,{key:'skiff',length:84,beam:24,deck:22,rig:[[-6,124,48,'gaff']],jib:0,
    paint:0x673128,hem:0xcb4f33,device:'moon',lantern:0xffbd5f});
  return plan;
}

const hex=colour=>'#'+colour.toString(16).padStart(6,'0');
function mast([at,rise,size,type]) {
  const x=68+at*.44,y=76-rise*.33,w=size*.48,h=64-y;
  const line=`<path d="M0 0V${h+8}M0 1l-13 2 13 2" stroke="#e2ac69" fill="#de5d39"/>`;
  const sail=type==='gaff'?`M-2 8l-${w} 7 3 ${h-16}L-2 ${h}Z`:
    type==='lateen'?`M-12 6L${w} ${h+2}L-${w} ${h-4}Z`:
    type==='wing'?`M0 6q${w*1.3} 3 ${w} ${h-6}L0 ${h-6}l-${w} 6Q-${w} 19 0 6Z`:
    type==='tower'?`M-3 8h6l5 ${h-8}H-8ZM-9 13h18l-3 4H-6Z`:
    [0,1,2].map(i=>{
      const b=w*(.62+i*.19),t=(h-8)/3;
      return `M-${b} ${6+i*t}h${2*b}q-3 ${t*.5} 0 ${t-1}q-${b} -3 -${2*b} 0q3 -${t*.5} 0 -${t-1}Z`;
    }).join('');
  return `<g transform="translate(${x} ${y})">${line}<path d="${sail}" stroke="#301926" stroke-width=".7"/></g>`;
}

// These little cuts use the same mast count, rig, height and colours
// as the full-size ship. They also appear on the locked berths.
export function portrait(id) {
  const {length,canvas,paint,rig,stern,jib,guns}=flagship(id);
  const x=length*.43;
  return `<svg viewBox="0 0 146 88" aria-hidden="true" fill="${hex(canvas)}">
    <circle cx="88" cy="44" r="35" fill="#f87c4b" opacity=".17"/>
    <circle cx="88" cy="44" r="29" stroke="#e0a764" stroke-width=".65" fill="#ffd999" fill-opacity=".13"/>
    <path d="M14 67L68 12 133 66" stroke="#f1c48e" stroke-width=".6" fill="none" opacity=".6"/>
    ${rig.map(mast).join('')}
    ${jib?`<path d="M${72+rig.at(-1)[0]*.44} 31L126 61 104 61Z" stroke="#361828"/>`:''}
    <g transform="translate(69 68)" stroke="#e7b87a" stroke-linejoin="round">
      <path d="M-${x} -${stern*.45}Q-12 4 ${x} -4L${x-13} 11H-${x-9}Z" fill="${hex(paint)}"/>
      <path d="M${x-8} -1l21 -8M-${x+5} 11h${2*x+2}M-28 14h45M23 14h17" fill="none"/>
    </g>
    <path d="M36 73h${12+guns*8}" stroke="#ffce81" stroke-dasharray="3 5" stroke-width="2"/>
  </svg>`;
}
