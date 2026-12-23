/** Floor plans are local hex maps. Only lit neighbours can be entered.
 * Every tap has an equivalent button with a cost and a spoken outcome. */
import { VAULTS } from '../data/islandVaults.js';
import { questAt, progressAt, cacheSilver } from '../data/islandQuests.js';
import { SEAS, portName } from '../data/archipelago.js';
import { vaultGoal, walkVault, vaultMoves } from '../systems/vaultWalk.js';

const signs={
  door:'M-14 12v-13a14 14 0 0 1 28 0v13M-8 12V-2a8 8 0 0 1 16 0v14M-17 12h34M0-14v6',
  relic:'M0-16 13 0 0 16-13 0Z M0-16-5 0 0 16 5 0ZM-13 0h26 M-17-9v-8m-4 4h8 M18 6v7m-4-3h8',
  coins:'M-13-3q0-7 13-7t13 7v12q0 6-13 6t-13-6ZM-13-3q13 9 26 0M-13 3q13 9 26 0 M-1-16h13',
  pearl:'M-17 0q17 8 34 0Q14 16 0 16T-17 0ZM-8 0a9 9 0 1 1 16 0M-3-7l3-2M14-13h7m-4-4v8',
  pipe:'M-14 10V-7h13v-7h9v14h-14v10M-18 10h16M-4-14h15 M12 7h7M15 4v6',
  gas:'M-14-9Q0-14 12-9 16-5 7-5H-7Q-13-4-8 0h18q9 1 3 6l-18 2q-7 3 5 6',
  saw:'M-17 9 10-16l7 7L-9 16l2-8-9 3 3-7M-2-6l8 7M6-12l7 7',
  board:'M-16-9H16L13 9H-13ZM-10-3H10M-8 3H-2M2 3H8',
  lift:'M0-17v5M-12 11V-5L0-12l12 7v16ZM-12-5h24M-4-5v16M4-5v16M-17 14h34',
  ice:'M-13-11 0-5 11-14-1 1 3 5-4 14M-1 1l-11 3M3 5l10 3',
  fire:'M0 16Q-17 12-11-6Q-8 3-6-1L0-17Q0-8 8-4L11-9Q20 10 0 16ZM0 16Q-5 10 1 3 7 12 0 16',
  cool:'M-16 4q4-5 8 0t8 0 8 0 8 0M-16 11q4-5 8 0t8 0 8 0 8 0M0-16Q-10-5 0-3 10-5 0-16Z',
  leaf:'M-11 9Q-15-13 13-14 15 12-11 9ZM-16 14 6-8M0-2v-5M-6 4h9',
  knot:'M-13-8 9 11Q20 17 14-1L1-13Q-6-17-7-4L-10 10Q-8 20 2 13L14-10Q10-17-5-10Z',
  shade:'M-13 4Q-18-14 0-15 17-12 12 5L7 7 5 14H-5L-7 7ZM-8-4l5 3M8-4 3-1M0 9v5',
  bowl:'M-16 0h32Q12 14 0 13-12 14-16 0ZM-4-5q4-2 0-8M5-5q4-2 0-8M-8 15H8',
  done:'M-11 0-3 9 12-9',
  floor:'M0-3 3 0 0 3-3 0Z',
};
const decor={
  pines:{a:'pipe',b:'pipe',x:'gas',y:'gas'},
  log:{a:'board',b:'board',c:'lift',x:'saw'},
  rink:{a:'I',b:'II',c:'III'},
  anvil:{h:'fire',w:'cool'},
  copper:{a:'leaf',b:'leaf',k:'knot',r:'door',g:'door'},
  keel:{a:'shade',b:'shade',c:'shade',p:'bowl','!':'shade'},
};
const floor='M0-51 44-25 44 25 0 51-44 25-44-25Z';
const xy=t=>[56+t.col*94+(t.r%2)*47,60+t.r*82];
const paths=(mark,ink)=>`<path d="${signs[mark]}" stroke="${ink}" stroke-linejoin="round" stroke-width="2.5" stroke-linecap="round" fill="none"/>`;

function roomArt(q,v,room,move,haul) {
  const {mark:m,id,name}=room;
  const [x,y]=xy(room);
  const here=id===v.at,visited=v.visited.includes(id);
  const broken=visited && v.id==='rink' && !here;
  const cache=m==='1'||m==='2';
  const seen=cache?((v.loot|haul)&Number(m)):v.found.includes(m)||v.carrying===m||m==='p'&&visited;
  const sign=broken?'ice':seen?'done':({S:'door',V:'relic',1:'coins',2:'pearl'})[m]??decor[v.id][m]??'floor';
  const open=!!move?.next;
  const usable=m==='V'||cache&&!seen;
  const ink=here?'#ffe1a2':broken?'#8f95af':usable?'#ffc77a':move?.why?'#ee9981':'var(--tint)';
  const edge=here?'#ffd188':open?'var(--tint)':broken?'#4a485b':'#706374';
  const label=cache?(seen?'Taken':m==='1'?'Silver':'Pearls'):m==='V'?'Relic':
    ({'Bone pipe':'Bone','Brass pipe':'Brass','Bowl shrine':'Bowl','Quench pool':'Pool','Hot mould':'Mould',
      'Turn knot':'Knot','Hungry shade':'Shade','First reflection':'','Second reflection':'','Third reflection':'','Gallery':'',
      'Bow board':'Bow','Stern board':'Stern','Leaf gate':'Leaf','Rust gate':'Rust','The admiral':'Admiral','The child':'Child','The cook':'Cook'})[name]??name;
  const hint=broken?'Broken ice':m==='1'?cacheSilver(q)+' silver':m==='2'?'2 pearls':m==='V'?q.relic:name;
  const inspect=move?.why || (here?'You are here':seen?'Already taken':'Move to a neighbouring room first');
  const order=open?`data-order="below.${id}"`:`data-room="${hint} · ${inspect}"`;
  const rune=signs[sign]?paths(sign,ink):`<text fill="${ink}" font-family="serif" font-size="25" y="8">${sign}</text>`;
  return `<g transform="translate(${x},${y})" class="vault-hit${open?' lit':''}" ${order}>
    <title>${hint} · ${open?move.cost+' oil':inspect}</title>
    <path d="${floor}" transform="translate(0,8)" fill="#080711" stroke="#433544" stroke-width="2"/>
    <path d="${floor}" fill="${broken?'#0b0c17':here?'url(#lamp-floor)':open?'url(#walk-floor)':'url(#stone-floor)'}" stroke="${edge}" stroke-width="${open||here?3:1.4}"/>
    <path d="${floor}" transform="scale(.87)" fill="none" stroke="${edge}" opacity=".36" stroke-dasharray="27 3 9 5"/>
    ${here?`<ellipse rx="54" ry="54" fill="url(#lamp-light)"/>
      <path d="M-8-8 -12 13H12L8-8Z M-9-9Q0-28 9-9ZM-15 16H15" fill="#241422" stroke="#ffcf7f" stroke-width="2"/>
      <path d="M0-8Q-10 6 0 9 9 6 0-8" fill="#fff1be"/>`:
      `<g transform="translate(0,${label?-9:0})">${rune}</g>`}
    <text y="${here?30:21}" font-size="${label.length>8?13:15}" fill="${ink}">${here?'You':broken?'':label}</text>
    ${open?`<circle cy="-36" r="10" fill="#101e23" stroke="var(--tint)"/><text y="-31" font-size="14" fill="#fff7e0">${move.cost}</text>`:''}
  </g>`;
}

function floorMap(q,v,moves,haul) {
  const map=VAULTS[v.id];
  return `<svg viewBox="0 0 534 392" text-anchor="middle" aria-hidden="true">
    <defs>
      <linearGradient id="stone-floor" x2=".3" y2="1"><stop stop-color="#383041"/><stop offset="1" stop-color="#191725"/></linearGradient>
      <linearGradient id="walk-floor" x2=".3" y2="1"><stop stop-color="var(--tint)" stop-opacity=".32"/><stop offset="1" stop-color="#181b2c"/></linearGradient>
      <linearGradient id="lamp-floor" x2=".2" y2="1"><stop stop-color="#65322c"/><stop offset="1" stop-color="#251520"/></linearGradient>
      <radialGradient id="lamp-light"><stop stop-color="#ffc16c" stop-opacity=".64"/><stop offset="1" stop-color="#ec6a3c" stop-opacity="0"/></radialGradient>
    </defs>
    ${map.rooms.map(r=>roomArt(q,v,r,moves.find(m=>m.room===r),haul)).join('')}
  </svg>`;
}

function bearing(from,to) {
  const dir=(to.r-from.r)*3+to.q-from.q;
  return ({'-3':'↖','-2':'↗','-1':'←',1:'→',2:'↙',3:'↘'})[dir];
}

export function vaultView(s,orders,ask) {
  const q=questAt(s.shore),map=VAULTS[s.shore],{haul}=progressAt(s,q);
  const v=walkVault(s.shore,s.below),moves=vaultMoves(v),here=map.rooms[v.at];
  const trapped=!moves.some(t=>t.next);
  const readout=trapped?'No way forward. Refill the lamp and start over.':here.name+' · '+vaultGoal(v);
  const coins=haul&1?'Banked':v.loot&1?'Carrying':cacheSilver(q)+' silver';
  const pearl=haul&2?'Banked':v.loot&2?'Carrying':'2 pearls';
  const cells=moves.map(({room,why,cost,next})=>{
    const effect=next && vaultGoal(next)!==vaultGoal(v)?vaultGoal(next):'';
    return `<button data-order="below.${room.id}" ${why?'disabled':''}>
      <span>${bearing(here,room)} ${room.name}</span><small>${why||cost+' oil'+(effect?' · '+effect:'')}</small>
    </button>`;
  }).join('');
  return `<div class="vault-layout" style="--tint:${SEAS[q.region].colour}" data-vault="${s.shore}">
    <div class="vault-title">
      <div><small>${portName(s.shore)} · ${q.relic}</small><h2>${q.dungeon}</h2></div>
      <div class="vault-light">${v.light} / ${map.light} lamp oil
        <div>${Array.from({length:map.light},(_,i)=>`<i class="${i<v.light?'burning':''}"></i>`).join('')}</div>
      </div>
    </div>
    <div class="vault-floor">${floorMap(q,v,moves,haul)}</div>
    <div class="vault-paths">
      <p tabindex="-1" class="vault-readout" role="status">${readout}</p>
      ${ask?`<h3>Leave this attempt?</h3><p>You lose what you’re carrying. Previously banked finds are safe.</p>
        <div class="vault-tools"><button data-confirm>${ask==='below.restart'?'Start again':'Leave'}</button><button data-cancel>Keep exploring</button></div>`:
      `<p>${map.rule}</p><div class="vault-actions">${cells}</div>
        <p class="vault-money">Cache · ${coins}<br>Pearls · ${pearl}</p>
        <small>Tap a lit neighbour or choose a direction. Numbers show oil spent. Reach the relic to keep your finds.</small>`}
    </div>
    <div class="vault-tools">${ask?'':orders.filter(o=>!/^below\.\d+$/.test(o.id)).map(o=>`<button data-order="${o.id}">${o.label}</button>`).join('')}</div>
  </div>`;
}
