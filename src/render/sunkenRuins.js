/** The world behind the sounding lines. The wreck keeps its skyline
 * throughout the dive and on reload. Only the bell and the light change. */
import { createRng, hashInts } from '../core/rng.js';
import { ANCHOR_RUNES } from '../data/anchors.js';

const list=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
const colours=[
  ['#ff663c','#9f2a32','#3b1830','#f78f53'],
  ['#ffa250','#83413b','#322033','#e99158'],
  ['#cbfaff','#317798','#1b214a','#81ebff'],
  ['#ffbc52','#b43228','#501529','#ff6d34'],
  ['#b4ef92','#266656','#112d34','#7ee7bb'],
  ['#e3ceff','#653dac','#26194e','#ca85ed'],
];

function drownedHull(x,y,size,turn) {
  return `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})" fill="#07091a">
    <path d="M-248 -56L-177 -62L-139 -28L93 -21L191 -65L228 -60L180 -12Q150 55 66 57L-160 50Z"/>
    <path d="M-212 -42L-248 -124L-143 -120L-101 -47M130 -22L116 -73L180 -92L209 -41"/>
    <path d="M-183 -11L-136 -267L-109 -277L-81 -19M24 -23L31 -229L44 -224L47 -21" fill="#0d0c20"/>
    <path d="M-222 -56L186 -36M-210 -17L162 2M-245 -180L-3 -207M-87 -144L204 -178M-235 -77L-112 -231L34 -194L179 -55"
      stroke="#170f27" stroke-width="6" fill="none"/>
    <path d="M-67 -144L179 -174Q208 -125 148 -85L141 -107L117 -64L96 -93L41 -72L38 -112L-47 -86Z" fill="#1a142d"/>
    <path d="M-233 -179L-3 -206L-22 -149L-31 -176L-65 -112L-117 -149L-169 -104L-195 -151L-219 -132Z" fill="#20162f"/>
    ${list(9,i=>`<rect x="${-154+i*35}" y="-12" width="19" height="16" fill="var(--abyss-glow)" opacity="${i%4===2?.58:.12}"/>`)}
    <path d="M-134 -281L-213 -307L-196 -282L-245 -252L-125 -256Z" fill="#871f35"/>
  </g>`;
}

function pillars(sea) {
  const rune=ANCHOR_RUNES[Math.floor(sea/2)].map(([x,y,u,v])=>`M${x*84} ${-y*87} L${u*84} ${-v*87}`).join('');
  return list(2,i=>`<g transform="translate(${i?918:95} ${i?185:134}) rotate(${i?13:-10}) scale(${i?-1:1} 1)">
    <path d="M-108 -355L53 -322L79 856H-136Z" fill="#100f25"/>
    <path d="M-66 -381L46 -371L33 843H-50L-61 152L-36 99L-65 83Z" fill="#1e152d"/>
    <path d="M54 -353L57 135L49 252L65 436" stroke="var(--abyss-glow)" stroke-width="6" fill="none" opacity=".68"/>
    <path d="${rune}" transform="translate(-8 -5)" stroke-width="5" stroke-linecap="round" stroke="var(--abyss-glow)" fill="none"/>
    <path d="M-109 68L80 61V143L-115 152Z" fill="#0e0c1b" stroke="#4f293a" stroke-width="9"/>
    <circle cx="40" cy="98" r="19" fill="none" stroke="#63353c" stroke-width="9"/>
    ${list(15,j=>`<rect x="-19" y="-33" width="38" height="66" rx="19" ry="16" transform="translate(${51+13*j} ${122+43*j}) rotate(${j%2?-26:-11}) scale(${j%2?.55:1} 1)" stroke="#090819" stroke-width="12" fill="none"/>`)}
  </g>`);
}

function spires(sea,roll) {
  const shards=sea===2,flames=sea===3;
  return list(27,i=>{
    const x=i*43-54;
    const y=272+roll()*470;
    const width=23+roll()*72;
    const cap=shards?.6:flames?.29:.18;
    return `<g transform="translate(${x} ${y}) rotate(${-9+18*roll()}) scale(${width/100} 1)">
      <path d="M-43 760L-38 54L14 -46L58 96L41 760Z" fill="#100e24"/>
      <path d="M-38 59L14 -46L-3 104L-18 714Z" fill="var(--abyss-glow)" opacity="${cap}"/>
      ${shards?'':`<path d="M-53 81H62L69 118H-64ZM-51 158H61V179H-66Z" fill="#0e0a1d"/>
        <path d="M-17 55V37L-5 22L7 37V58Z M5 151V122H24V152Z" fill="var(--abyss-glow)" opacity=".75"/>`}
      ${flames?`<path d="M-28 50Q48 -92 -71 -199Q14 -197 54 -86Q-1 -115 14 -23Q41 13 21 53Z" fill="url(#wreck-plume)"/>`:''}
    </g>`;
  });
}

function tendrils(roll) {
  return list(17,i=>{
    const side=i%2;
    const x=roll()*343, y=roll()*460;
    return `<g transform="translate(${side?1000-x:x} ${y}) scale(${side?-1:1} 1)">
      <path d="M-136 896Q-198 584 78 321T47 36Q170 140 50 316T-68 873Z" fill="#0b1220"/>
      ${list(9,j=>`<ellipse cx="${93-j*j*2.58}" cy="${225+j*34}" rx="11" ry="5" fill="var(--abyss-glow)" opacity=".32"/>`)}
    </g>`;
  });
}

function cathedral() {
  return `<g fill="#0d0b1c">
    ${list(8,i=>`<path transform="translate(${i*141} ${130+(i%3)*60})"
      d="M-43 750V155L-69 142L-36 127L-30 50L-17 98L0 -53L30 117L42 79L57 147L40 166V750Z"/>`)}
    ${list(7,i=>`<g transform="translate(${i*141} 423)">
      <path d="M0 139V-63H140V102Q114 -16 68 -17Q22 -2 0 139Z"/>
      <path d="M65 -20V19M20 74Q32 62 34 48C37 8 98 10 98 48L113 74Z" stroke="#0c0b1d" stroke-width="8"/>
      <path d="M36 70H96" stroke="var(--abyss-glow)" stroke-width="4" opacity=".6"/>
    </g>`)}
  </g>`;
}

function leviathan(red) {
  // Its eye and the curve of a jaw are all that fit between the cliffs.
  return `<g opacity=".83">
    <path d="M1134 177Q949 356 775 424L879 401L779 470Q896 423 966 458Q789 431 684 550L640 564L611 625L643 674Q810 592 906 640Q793 728 642 723L702 776L1100 722Z" fill="#09081a"/>
    <path d="M639 658Q761 589 924 615Q736 536 639 658 M707 547Q834 438 984 521L858 488Q862 476 707 547" fill="#291729"/>
    ${list(15,i=>`<path transform="translate(${663+i*17} ${652-42*Math.sin(i*.19)}) rotate(${-19+i*2})" d="M0 1L12 -9L6 ${15+5*(i%4)}Z" fill="#4b3142"/>`)}
    <ellipse cx="879" cy="534" rx="124" ry="91" fill="url(#wreck-furnace)" opacity=".58"/>
    <path d="M815 527Q859 505 940 547Q856 584 815 527Z" fill="#050815"/>
    <path d="M827 528Q872 519 922 546Q851 570 827 528Z" fill="${red}"/>
    <ellipse cx="871" cy="540" rx="6.5" ry="22" transform="rotate(-12 871 540)" fill="#17081c"/>
    <circle cx="852" cy="533" r="4" fill="#fffce2"/>
  </g>`;
}

export function sunkenRuins(mark,depth,finished) {
  const sea=mark.sea;
  const next=createRng(hashInts(sea,mark.at.q,mark.at.r)).next;
  const [rim,upper,lower,glow]=colours[sea];
  const skyline=sea===0?pillars(sea):sea===1?drownedHull(162,379,.98,-27)+drownedHull(798,461,.88,35)
    :sea===4?tendrils(next):sea===5?cathedral():spires(sea,next);
  return `<svg class="bell-depths" viewBox="0 0 1000 800" preserveAspectRatio="none" aria-hidden="true" style="--abyss-glow:${glow}">
    <defs>
      <linearGradient id="wreck-water" x2="0" y2="1">
        <stop stop-color="${rim}"/><stop offset=".14" stop-color="${upper}"/>
        <stop offset=".54" stop-color="${lower}"/><stop offset="1" stop-color="#040510"/>
      </linearGradient>
      <linearGradient id="wreck-plume" x2="0" y2="1">
        <stop stop-color="${rim}" stop-opacity="0"/><stop offset="1" stop-color="${glow}"/>
      </linearGradient>
      <radialGradient id="wreck-furnace"><stop stop-color="${glow}"/><stop offset="1" stop-color="${upper}" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="1000" height="800" fill="url(#wreck-water)"/>
    <ellipse cx="382" cy="18" rx="428" ry="424" fill="url(#wreck-furnace)" opacity=".8"/>
    <g opacity=".55">${skyline}</g>
    ${list(46,i=>{
      const x=Math.floor(next()*1000),y=Math.floor(next()*37);
      return `<path d="M${x} ${y}l${(i%3+1)*36} ${3-i%7}l-${72+i%6*10} 9Z" fill="${rim}" opacity="${i%2?.43:.19}"/>`;
    })}
    <g class="depth-light">${list(21,i=>{
      const x=123+next()*586;
      return `<path d="M${x} 0l${7+next()*45} 0L${x+260} 800L${x+185} 800Z" fill="${rim}" opacity="${.017+next()*.045}"/>`;
    })}</g>
    <rect width="1000" height="800" fill="#050718" opacity="${depth*.36+.04}"/>
    ${finished?'':leviathan(glow)}
    ${drownedHull(188,698,1.07,-12)}
    <path d="M0 603L149 714L191 679L285 735L459 756L538 731L652 747L811 726L917 757L1000 656V800H0Z" fill="#050719"/>
    <g fill="#080919" class="bell-school">${list(22,i=>`<path transform="translate(${97+Math.floor(next()*235)} ${233+Math.floor(next()*97)}) rotate(-15) scale(${.4+next()*.47})" d="M17 1Q0 -9 -10 0L-21 -5L-18 5L-10 1Q5 9 17 1"/>`)}</g>
    <g class="bell-silt">${list(118,i=>`<circle cx="${Math.floor(next()*990)}" cy="${Math.floor(next()*790)}" r="${i%4+1}" fill="${i%6?'#ffdece':glow}" opacity="${i%4?.14:.53}"/>`)}</g>
  </svg>`;
}
