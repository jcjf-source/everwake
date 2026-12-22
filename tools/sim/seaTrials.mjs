/** Repeatable bench for comparing naval encounters, independent of saves.
 * npm run sim:sea -- 12
 * Add --quiet for no powder, --squall for storms, --wake for Close Wake.
 * Add --bells for the campaign's card rules. There --quiet sets the sailing approach.
 * Tests start from full hull. Each captain sees only this round's forecast.
 * For progression through actual purchases and islands use sim:fleet. */
import { SEAS, REGIONS } from '../../src/data/archipelago.js';
import { HULLS, SYSTEMS } from '../../src/data/shipyard.js';
import { maxHull, issue, engageFleet } from '../../src/systems/naval.js';
import { trial } from './crewOrders.mjs';
import { watch, unnecessaryRepair } from './fleetPilot.mjs';

const args=process.argv.slice(2);
const count=Number(args.find(x=>!x.startsWith('--'))??6);
if (!Number.isSafeInteger(count) || count<1 || count>300) throw Error('Expected 1 to 300 encounters per cell');
const bells=args.includes('--bells');
const style=args.includes('--quiet')?'quiet':'mixed';
const storm=args.includes('--squall');
const wake=args.includes('--wake')?78:0;
const ranks=n=>Object.fromEntries(Object.keys(SYSTEMS).map(k=>[k,n]));

// The changing fleet represents a completed circuit of the available
// islands. The other crews carry exactly the same equipment to every sea.
function outfitted(sea) {
  const hullId=sea;  // Exercise both starters, both hunters and each flagship.
  const slots=['mist','barb','patch'];
  if (sea>=2) slots.push('lens','salt');
  if (sea>=4) slots.push('ink');
  if (sea>=5) slots.push('star');
  if (sea===6) slots.splice(0,slots.length,'mist','lens','salt','ink','star','sun','siphon','coral');
  const n=Math.min(sea+2,6);
  return {
    hullId,slots,ranks:{...ranks(sea),point:n,struts:n},mate:'bryn',banner:0,
    refits:HULLS.map((_,i)=>i===hullId?[1,2,3,2,1,1,0][sea]:0),
    honours:REGIONS.slice(0,sea+1).flat(),prow:sea?sea-1:null,
    carvings:SEAS.map((_,i)=>i<sea?3:0),etched:sea>=4?['mist','patch','ink']:['mist','patch'],
  };
}
const profiles={
  Stock:()=>({hullId:0,slots:['oak','mist'],mate:'bryn'}),
  Hunter:()=>({hullId:0,slots:['barb','mist'],mate:'edda'}),
  Whaler:()=>({hullId:2,slots:['barb','mist','lens','double'],mate:'edda',ranks:{...ranks(0),point:4,struts:3}}),
  Powder:()=>({hullId:3,slots:['salt','ink','mist','reload','star'],mate:'asha',ranks:{...ranks(0),guns:5,felt:4,keel:3}}),
  Fleet:outfitted,
};
function fight(name,sea,boss,i) {
  const s={wake,storm,damage:[false,false,false],ranks:ranks(0),chains:sea,
    quarry:boss?(sea===6?'abyss':'guardian'):'hunt',...profiles[name](sea)};
  s.hull=maxHull(s);
  const start=s.hull;
  const row=SEAS[sea];
  const kind=sea===6?'leviathan':boss?row.guardian:row.foes[i%row.foes.length];
  const seed=1011+i*3131;
  if(bells) {
    s.quiet=style==='quiet';
    return trial(s,{kind,sea,type:sea===6?'abyss':boss?'boss':'hunt'},seed,name);
  }
  engageFleet(s,kind,seed,sea,boss,sea);
  let win=false,rounds=0,damage=0;
  for(;s.battle && rounds<30;rounds++) {
    for(const id of watch(s,style)) {
      if (unnecessaryRepair(s,id)) continue;
      const before=s.hull;
      const result=issue(s,id);
      if (!result) throw Error('Invalid order '+id+' against '+kind);
      damage+=Math.max(0,before-s.hull);
      if (!s.battle) {
        win=result.outcome==='won';
        break;
      }
    }
  }
  return {win,full:win && start===s.hull,damage,rounds,stalled:!!s.battle};
}

if(bells) console.log('Four Bells · '+(style==='quiet'?'run quiet':'full sail')+' · five-card hand, four bells');
const names=Object.keys(profiles).filter(k=>!args.some(a=>a.startsWith('--only=')) || args.includes('--only='+k));
if (!names.length) throw Error('Choose a profile from '+Object.keys(profiles).join(', '));
console.log(count+' fights per sea, '+(bells?'card':style)+' orders, '+(storm?'storm':'fair')+', '+wake+' starting Wake.');
console.log('Wins / wins at full hull · average damage taken · average rounds (a * marks a 30-round timeout)');
const line=cols=>console.log(cols.map((c,i)=>c.padEnd(i?17:16)).join(' '));
line(['Captain','I','II','III','IV','V','VI','Leviathan']);
for (const name of names) for (const boss of [false,true]) {
  const results=[name+(boss?' guardian':' patrol')];
  for(let sea=0;sea<=5+Number(boss);sea++) {
    const rows=Array.from({length:count},(_,i)=>fight(name,sea,boss,i));
    const mean=k=>rows.reduce((a,r)=>a+r[k],0)/count;
    results.push(rows.filter(r=>r.win).length+'/'+rows.filter(r=>r.full).length+' · '
      +Math.round(mean('damage'))+' · '+mean('rounds').toFixed(1)+(rows.some(r=>r.stalled)?'*':''));
  }
  line(results);
}
