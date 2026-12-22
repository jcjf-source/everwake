/** A route chart inside the moving scene. Only the next row has touch
 * targets. All orders are duplicated by labelled buttons at the controls. */
import { sunkenRuins } from './sunkenRuins.js';

const plots={
  water:'M-15 0 Q-11 -6 -6 0T4 0T14 0 M-14 8Q-11 3 -6 8T4 8T14 8',
  pearl:'M-14 5Q-13 16 0 15Q14 15 14 5Q2 9 -14 5ZM-12 3Q-19 -12 -8 -12L0 -16L8 -12Q19 -12 12 3M-6 0A6 6 0 1 0 6 0A6 6 0 1 0 -6 0',
  net:'M-12 -12L12 12 M-12 0L0 12 M0 -12L12 0 M12 -12L-12 12 M12 0L0 12 M-12 0L0 -12 M-13 13L-13 -13H13V13Z',
  valve:'M0 -7A10 10 0 1 0 .1 -7M-8 1Q-6 -5 0 -4 M5 -10A4 4 0 1 0 13 -10A4 4 0 1 0 5 -10 M-9 -12H-11',
  tide:'M-16 -7H12L7 -12M-11 1H16L11 -4 M16 9H-13L-8 4',
  chest:'M-14 10V-4Q-14 -11 -6 -11H8Q14 -11 14 -4V10ZM-14 -3H14M-8 -11V10M8 -11V10M0 -3V3',
  skull:'M-7 13L-7 7L-13 4V-5Q-13 -15 0 -15Q13 -15 13 -4V4L7 7V13ZM-7 -4L-4 -2M7 -4L4 -2M-3 13V8M3 13V8',
};
export const iconOf=key=>`<path d="${plots[key]}" stroke="currentColor" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
const X=l=>111+l*154;

function divingBell() {
  return `<g stroke="#46201b" stroke-width="2">
    <circle cy="-24" r="8" fill="none" stroke="#ffcf7c" stroke-width="5"/>
    <path d="M-25 20L-20 -5Q-17 -23 0 -23Q17 -23 20 -5L25 20Z" fill="url(#bell-copper)"/>
    <path d="M-18 10L-14 -5Q-13 -17 0 -18M21 11L16 -5" stroke="#ffe3a2" fill="none"/>
    <rect x="-28" y="14" width="56" height="8" rx="3" fill="#c68346"/>
    <path d="M-28 16H28M-17 -10H17" stroke="#fed48c"/>
    <circle cy="0" r="13" fill="#b76a30"/>
    <circle cy="0" r="9" fill="#74edec"/>
    <path d="M-5 1Q-4 -6 2 -5" stroke="white" fill="none"/>
    <path d="M-24 26L-123 171H123L24 26" fill="url(#bell-beam)" stroke="none" opacity=".41"/>
    <circle r="50" fill="url(#bell-lamp)" stroke="none"/>
    <path d="M-17 20V25M0 20V25M17 20V25" stroke="#ffe3a2" stroke-width="3"/>
  </g>`;
}

export function bellLines(stats,status,ship) {
  const {mark,rows,lane,level,paths,air,seals}=stats;
  const {owned}=status;
  const {path}=ship.dive;
  const dy=rows.length<6?96:rows.length===6?85:rows.length===7?76:70;
  const y=n=>65+dy*n;
  const ground=y(rows.length)+56;
  const point=(l,n)=>X(l)+','+y(n);
  const cord=[1,...path].map(point).join(' ');
  const reach=l=>paths.find(p=>p.lane===l);
  const lines=rows.map((row,d)=>row.map(t=>[0,1,2].filter(l=>Math.abs(l-t.lane)<=1 && (d>0||l===1)).map(l=>{
    const lit=d===level && lane===l && reach(t.lane)?.cost<=air;
    return `<path d="M${point(l,d)}L${point(t.lane,d+1)}" class="${lit?'dive-next':'dive-web'}"/>`;
  }).join('')).join('')).join('');
  const cells=rows.map((row,d)=>{
    const depth=`<text x="31" y="${y(d+1)+6}" text-anchor="middle" font-size="19" font-family="var(--font-ui)" fill="${d+1===level?'#ffd17a':'#fff0cd99'}">${(d+1)*10}</text>`;
    return depth+row.map(t=>{
      const visited=d<level && path[d]===t.lane;
      const lit=d===level && reach(t.lane)?.cost<=air;
      const sealed=seals[d]===t.lane && !owned;
      const colour=t.colour;
      const radius=lit?26:21;
      return `<g transform="translate(${point(t.lane,d+1)})" style="color:${colour}" opacity="${lit||visited||sealed?1:d>=level?.77:.29}">
        ${lit?'<circle r="39" fill="url(#bell-lamp)"/>':''}
        ${sealed?`<path d="M0 -34L34 0L0 34L-34 0Z" stroke="${d<level&&!visited?'#db594b':'#ffce71'}" stroke-width="3.7" fill="#3e2b26"/>
          <path d="M35 -9V9H49V-9ZM39 -9V-13Q42 -20 46 -13V-9" fill="${visited?'#72ddc5':'#b97f3e'}" stroke="#ffdf9b" stroke-width="2.3"/>`:''}
        <circle r="${radius}" fill="#0c0a17" stroke="${visited?'#f8bb70':colour}" stroke-width="${lit?3.5:1.9}"/>
        ${visited?'<path d="M-10 0L-2 8L13 -8" stroke="#ffdd9a" stroke-width="4" fill="none"/>':iconOf(t.key)}
      </g>`;
    }).join('');
  }).join('');
  const hits=paths.filter(p=>p.cost<=air).map(t=>
    `<circle class="dive-hit" cx="${X(t.lane)}" cy="${y(level+1)}" r="68" fill="transparent" data-order="dive.${t.lane}"><title>${t.title}</title></circle>`).join('');
  return sunkenRuins(mark,level/rows.length,ship.finished)+`<svg class="bell-lines" viewBox="0 0 530 ${ground}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Bell at ${level*10} fathoms. Gold diamonds mark the seals.">
    <defs>
      <linearGradient id="bell-copper"><stop stop-color="#a0572e"/><stop offset=".23" stop-color="#fbc576"/><stop offset=".54" stop-color="#cc803f"/><stop offset=".84" stop-color="#7e3d34"/><stop offset="1" stop-color="#d98340"/></linearGradient>
      <linearGradient id="bell-beam" x2="0" y2="1"><stop stop-color="#ffce79"/><stop offset="1" stop-color="#ffe6aa" stop-opacity="0"/></linearGradient>
      <radialGradient id="bell-lamp"><stop stop-color="#fff6bb" stop-opacity=".66"/><stop offset="1" stop-color="#ffb856" stop-opacity="0"/></radialGradient>
    </defs>
    <g fill="none">${lines}</g>
    <polyline points="265,-5 ${cord}" stroke="#31151e" fill="none" stroke-width="9"/>
    <polyline points="265,-5 ${cord}" stroke="#ffce78" fill="none" stroke-width="5" stroke-dasharray="9 2"/>
    ${cells}
    <g transform="translate(${point(lane,level)})">
      <g class="bell-lantern">${divingBell()}</g>
    </g>
    ${hits}
  </svg>`;
}
