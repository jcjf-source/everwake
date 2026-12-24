import { portName } from '../data/archipelago.js';

// Two real discoveries in each sea. No new map pins or quest flags.
// The chart is the supply site (including when you swear its oath).
export const LOST_GEAR=[
  {id:'grapple',name:'Drowned grapnel',icon:'chain',chart:'steps.0',wreck:'moss-3',
    story:'A rope leads down the salt stair. The hook at the other end still holds a ship.',
    effect:'Board immediately, even before a weapon hit. Gain 5 guard when you board.'},
  {id:'plating',name:'Raft scales',icon:'brace',chart:'tar.0',wreck:'knot-3',
    story:'Hang a raft plank the wrong way round and the splinters fly outwards.',
    effect:'Gain 2 guard per point of damage lost to armour or a raft.'},
  {id:'hush',name:'Frosted fuse',icon:'harpoon',chart:'snow.0',wreck:'gale-3',
    story:'The braid of ice on the fuse swallows the sound of the guns.',
    effect:'Each bow hit silences one loud order later this turn.'},
  {id:'vent',name:'Boiler heart',icon:'pump',chart:'anvil.0',wreck:'flint-3',
    story:'A copper valve pulses under the skin of the ship.',
    effect:'Once per turn, repair after firing side guns to shed 12 Wake and add 10 to your next hit this turn.'},
  {id:'splice',name:'Living splice',icon:'repair',chart:'fang.0',wreck:'copper-3',
    story:'The vine creeps to each wound as if it can taste the salt.',
    effect:'Spend Hooked or Exposed to clear one fault immediately and restore 4 hull at turn end.'},
  {id:'dirge',name:'Widow’s drum',icon:'bell',chart:'vigil.0',wreck:'march-3',
    story:'When the enemy falls silent, the dead take up the beat.',
    effect:'Interrupt an enemy wind-up or strike to bank +8 damage and a crew assist for next turn.'},
].map((item,sea)=>({...item,sea}));

export const gearFound=(s,item)=>s.sites.includes(item.chart) && s.taken.includes(item.wreck);
export function gearLeads(s,item) {
  return [
    {id:item.chart,done:s.sites.includes(item.chart),label:'Supplies · '+portName(item.chart.split('.')[0])},
    {id:item.wreck,done:s.taken.includes(item.wreck),label:'Wreck · '+portName(item.wreck.split('-')[0])},
  ];
}

export function recoverGear(s,discovery) {
  if(!s.bells) return;
  for(const item of LOST_GEAR) {
    if(discovery && discovery!==item.chart && discovery!==item.wreck || s.bells.mods.includes(item.id)) continue;
    if(gearFound(s,item)) {
      s.bells.mods.push(item.id);
      s.note+=' Recovered '+item.name+'. Fit it at the dock under Treasures.';
    } else if(discovery) {
      const next=gearLeads(s,item).find(step=>!step.done);
      s.note+=' '+item.name+' (1/2) · '+next.label+' next.';
    }
  }
}
