import {createGame} from '../src/core/game.js';
import {createWorld} from '../src/world/world.js';
import {gearKey,itemDef} from '../src/data/items.js';
import {battleCardDef} from '../src/data/battleCards.js';
import {equip,unequip} from '../src/systems/inventory.js';
import {inventoryView} from '../src/systems/items.js';
import {gainRelic,slotRelic} from '../src/systems/relics.js';
import {createInventoryPanel} from '../src/ui/inventoryPanel.js';
import {describeRules,SLOT_NAMES,weaponBar} from '../src/ui/itemText.js';
import {trophyRows} from '../src/ui/spoils.js';

const source=new DOMParser().parseFromString(await (await fetch('index.html')).text(),'text/html');
for(const link of source.querySelectorAll('link[rel=stylesheet]')) document.head.append(link);
document.body.append(source.querySelector('#pack-dialog'));
const el={};
for(const node of document.querySelectorAll('[id^=pack-]')){
  el[node.id.slice(5).replace(/-(.)/g,(_,c)=>c.toUpperCase())]=node;
}
const game=createGame(createWorld('everwake',40));
game.player.deck.techniques=['kindledBulwark','watchSign','siphon'];
const inv=game.player.inventory;
const axe=gearKey('hatchet',['serrated']);
const stone=gearKey('emberStone',['hallowed','wick']);
const shield=gearKey('kiteShield',['ashen','lamplit']);
inv.equipped={weapon:axe,offhand:stone,armor:'paddedJerkin',charm:null};
inv.items={huntingKnife:1,[shield]:1,rations:2,herbs:5,wood:3};
for(const id of ['twinFang','windVane','whettedShard'])gainRelic(game,id);
const panel=createInventoryPanel(el,{
  view:()=>({...inventoryView(game),asidePlace:null}),
  trophies:()=>trophyRows(['greymane']),
  onAction(a){
    if(a.type==='unequip')unequip(inv,a.slot);
    else if(a.type==='slotRelic')slotRelic(game,a.index,a.slotted);
    else return 'Only equipment and relic changes are simulated.';
    return '';
  }
});
function rules(id){
  if(!id)return '';
  const def=itemDef(id),bar=weaponBar(id);
  const lines=describeRules(def.rules);
  if(bar)lines.push(bar.skill+' ('+bar.glow+' Glow) · '+bar.about);
  for(const key of Object.keys(def.battleCards??{})){
    const c=battleCardDef(key);
    lines.push(c.name+' · '+c.cost+' energy · '+c.about);
  }
  return '<p><b>'+def.name+'</b><br>'+lines.join('<br>')+'</p>';
}
export {el,inv,game,panel,equip,itemDef,battleCardDef,SLOT_NAMES,rules,shield,stone,axe};
