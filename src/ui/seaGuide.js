import { whereKept } from './voyageSave.js';
import { crossingAdvice } from '../bells/crossing.js';
import { SEA_RULES } from '../data/seaRules.js';
import { SEAS, docksNeeded, inWords } from '../data/archipelago.js';
import { WATERS } from '../data/seaWaters.js';
import { practiceBoard, tryHeading } from './helmPractice.js';
import { objective } from '../systems/fleet.js';
import { BEACON_HUSH, beaconRange } from '../world/seaWeather.js';
import { THROAT_DAMAGE, POOL_WAKE, WASH_DAMAGE, BOLT_DAMAGE } from '../world/seaHazards.js';
import { LIFT_AIR, LIFT_WAKE } from '../data/sunkenGear.js';
import { RESONANCE } from '../systems/fallingChain.js';
import { SURFACING } from '../systems/surfacing.js';

const part=(name,words)=>'<h4>'+name+'</h4><p>'+words+'</p>';

export function readingWater() {
  return part('After the first outpost','The helm stops before a damaging mile. Red numbers show hull loss. Bypass plots around danger. Break away steers to clear water and keeps your destination. Watch turns the Waterline camera toward a hazard or a chase.')+
    part('Green arrows',`Sail with the current for speed and lower Wake. Sailing against it slows the ship and raises Wake. Ride the rim of a whirlpool. Entering the dark throat costs ${THROAT_DAMAGE} hull and adds ${POOL_WAKE} Wake.`)+
    part('Lightning',`Lightning costs ${BOLT_DAMAGE} hull on entering a thunderhead. At full sail it strikes again at each multiple of six miles sailed while inside. Run quiet to halve entry damage from storms and whirlpools and prevent repeat strikes. Every three Planking ranks absorb one more point of sailing damage. Lit beacons shelter the ship.`)+
    part('Distress flares','Tap a cutter or select Save to plot an interception. Reach the beast before the flare dies and win to earn silver. Run quiet and keep Wake below 70 to choose whether to fight. Only miles sailed advance the chase.')+
    part('A shadow under the waves',`After the first chain breaks, the Leviathan circles the pillars. Crossing its wake costs ${WASH_DAMAGE} hull. The wake reaches 3 nm, 4 nm once three chains are gone and 5 nm once five are. Run quiet to slip through unharmed.`)+
    part('When it surfaces',`On the first cast-off after the third chain the Leviathan comes up beside you. It stays for a few turns. It cannot sink you and you cannot sink it. Break its first phase to leave a scar: ${SURFACING.scar}% less hull when you fight it at the red eye, after all six chains.`)+
    part('Six seas',WATERS.map((r,i)=>'<b>'+SEAS[i].name+'</b> · '+r.line).join('<br>')+'<br>Run quiet and no patrol hears you below 70 Wake.');
}

export function guidePages(s,fleet) {
  const pages={};
  const page=(id,label,title,body)=>{pages[id]={label,title,body};};
  if(fleet) {
    page('voyage','Voyage','The six chains',
      part('Your orders',objective(s))+
      part('First crossing',s.bells?'Choose a free hull. Cast off & plot sets a course you can inspect, change or sail. Scout Gull Rock or pick a different beach. The Skiff boosts hits with a free Rally. The Cutter has a bigger hold. Follow the missing keepers in the captain’s log.':'Set sail at Lantern Isle. Tap the compass to plot Gull Rock. Scout its blockade before committing. The skiff can come about once for free each round.')+
      part('Hold a stretch of coast','Take '+inWords(docksNeeded(Math.min(5,s.chains)))+' islands in one sea. That opens its fortress. Beat the captain ashore, then challenge the guardian from the dock to break a chain.')+
      part('Keep the voyage',whereKept()+' Export campaign at a dock or in Log for a copy to keep. Menu → Import save carries on from it, here or on another device.'));
    page('helm','Sailing','Read the water',
      part('Set a course','Tap nearby water to move. Tap farther water, an island or the compass to plot, then tap again to sail. Under way, tap water to steer or the ship to stop. Chart reaches distant ports.')+
      part('At the waterline','Open Waterline and select Steer. Tap the sea, a visible tower or the dial to plot. Choose Sail. Once moving, each new heading takes effect straight away. Stop sailing keeps the course.')+
      part('Read the dial','North is up. The rim spans 12 miles from the ship. Red triangles mark threats, pale diamonds mark supplies or dives, and green dots mark berths. Tap the centre to stop. Tap it again to clear.')+
      (s.bells?part('Gold lights','On a plotted course choose Sail &amp; hail to pause by a light and keep your destination. Sail stops for the first light you meet, and goes straight past the rest. Hail within 4 nm or return later under Leads → Lights. A secure dock charts all lights in its sea. Answer three to learn a rare local card or receive silver. A guide can bypass one ordinary sentry at a beach in that sea before an oath. An extra hand is spent after one fight, even in retreat.'):'')+
      part('Slip the nets','Red rings show patrol reach. Run quiet to shrink them and shed Wake. Red stops on the course warn of interceptions. A blockade still guards its berth.')+
      readingWater()+
      SEA_RULES.map((r,i)=>part(SEAS[i].name+' · '+r.name,s.bells?crossingAdvice(i,s.quiet?'quiet':'full',true):r.tactic+' '+r.approach)).join(''));
  } else {
    page('voyage','Voyage','The Sunken Crown',
      part('Bring it home','Bring the Crown back to Lantern Isle. Each landfall offers treasure or repairs. Only cargo brought home scores.')+
      part('The skiff','Spend crew on movement, attacks or defence. Shift and turn to bring the bow onto the gold diamond. End the round when you are ready to take fire.'));
  }
  if(s.bells) crewPages(page,s);
  else {
    page('fight','Sea fight','Hold the line',
      part('Aim the bow','The enemy spans three lanes. Put your bow on ◆ for a direct harpoon. A broadside hits each lane where your ships overlap. Each weapon normally fires once per round.')+
      part('Read the forecast','Port and starboard slide the whole ship. Turn swaps helm and bow. Take shows hull loss if you move and end the round. Red fire hits when you end the round. Brace absorbs it from the helm forward.')+
      part('Keep her afloat','A snared helm makes shifts expensive. Flooding costs one hull each round and can silence guns. A broken bow stops the harpoon. Tap a fault to mend it, or use Damage control to fix all three and recover hull. Break off costs four crew and your cargo.')+
      (fleet?part('Crack the armour','A direct harpoon pierces plating. A full three-lane broadside breaks it after the hit. Look for Break and follow up before the round ends.'):''));
    page('wake','Wake','Quiet iron or powder',
      part('Read the orange range','Harpoons are quiet. Powder raises Wake by the range on the gun. Rough water carries the report farther. Chain shot cancels red fire.'+(fleet?' Baffles lower gun noise. A muffled salvo keeps the next broadside quiet this round.':''))+
      (s.finished?part('The first morning','The abyss now lowers Wake by three per mile. Gunfire still alerts marked patrols. Pursuit, breaches and falling chains are over for this tide.'):
        part('At 70 Wake',fleet?'Patrols hear you farther away and a long crossing can draw a pursuit. Run quiet or find shelter.':'You are close to a breach. Think twice before firing powder.')+
        part('At 100 Wake','The Leviathan can swallow your prize even on a killing blow. Cut loose your cargo or take six hull damage to escape.'+(fleet?' Against the Leviathan itself, a breach costs ten hull. Watch for ! on risky weapons.':''))));
    if(!fleet) return pages;
    page('danger','Threats','What breaks through',
      part('White · Breaker','Shift clear, brace or meet the crest with an intact bow. A ride avoids drag, hides 8 Wake and adds one crew next round. Guardian currents pull even outside the lane. Spare guard absorbs drag, which grows after round ten.')+
      part('Amber · Manoeuvre','A marked special attack can pass through guard. Slide clear or drive a harpoon into ◆ to interrupt. Guardians change formation twice.')+
      part('Violet · Falling chain',`Move all three stations clear or brace. The first loud shot adds ${RESONANCE} force to the chain this round. Fog and chain shot only stop red fire.`)+
      part('Under the pillars','The Leviathan dives each time it loses a quarter of its health. Use that pause to repair before ending the round. Aim for the heart in its final stage.'));
    page('yard','Shipyard','Spend the haul',
      part('Three tiers','Choose a free Lantern Skiff or Reef Cutter at the dock. Break two chains for the Whaler and Storm Brig, four for the three flagships. Buy any unlocked ship under Hulls. Switch for free at a secure dock. Each berth remembers its fittings and station techniques.')+
      part('Unload & repair','Bank cargo for silver at a secure dock. Hulls each have a perk. Refit one to gain seven hull and a fitting slot. Systems improve every ship. Planking ranks soften breakers and Bulkheads improve Brace.')+
      part('Fittings','Active cards and passive parts share slots. Hand previews your cards and their effects. The gold row plays a card immediately. Play up to two per round. Charges refill each fight.')+
      part('Station techniques','Train a technique under Systems or Crew and assign it to a hull. Tap the underlined technique on a working station to preview it. Make one call per round, once per station per fight. This leaves both card plays free.')+
      part('After a loss','Look in Log for the last watch and a route back to your cargo. Check Scout before trying that fight again.'));
  }
  page('shore','Ashore','Take the island',
    part('Make landfall','Go ashore after the blockade. Search the supply site for a repair kit, health and a dive chart. Look over the sentries and the last guard under Island. Walk to them to fight with your deck. Beat one sentry and the last guard will fight. At a fortress, beat both. If a pair of last guards beats you, only one is there when you come back.')+
    part('Ruins and dungeons','Look under Leads → Island stories. Each sea pairs a ruin with a dungeon. Follow the trail from either beach. Complete one promise and recover the relic for a benefit that lasts this tide. A dungeon uses the ship’s lamp oil. Leave or restart to refill it at the cost of unbanked finds.')+
    part('Deeds','Some islands have something to do beside the first sentry. Its cost and its gain are on the Island page. Do it and you need not fight a sentry before the last guard. It waits until you have opened your first dock.')+
    part('Wanderers','Others tried the descent before you. Some lost their lantern’s glow. Look for a cold lantern on shore or a distress flare at sea. Secure an officer’s island to bring them aboard. Read their words in the Log.')+
    part('Pick a party','Build the launch under Crew. Shields turn Guard into protection, Hooks reward basic attacks and Lamp divers feed weapon skills. Change parties on the beach. Choose a first mate at a secure dock for bonuses at sea and ashore.')+
    part('Spend your drills','Each outpost and every fourth sea victory earns a drill. Spend them on launch levels, honing or cutting cards. Your launch limits the company rank you can bring ashore.')+
    part('Keep an oath','Swear at the supply site before defeating or bypassing any sentry. An oath requires both sentries and the last guard. The dock you win gives your own crew a safe place to repair and refit. Follow the ship marker back to your boat.'));
  page('wrecks','Diving','Below the keel',
    part('Plan your ascent','Lower the bell at a marked wreck. Each row down costs air. Changing lane costs one extra. Leave one air per row for the ascent. Spend a repair kit to pump five air once per dive.')+
    part('A fitting for each sea',`Pass through both gold seals and reach bottom with a rated bell. Lifting the fitting costs ${LIFT_AIR} extra air and adds ${LIFT_WAKE} Wake. Surface alone takes the ordinary haul. Cut free leaves the wreck open to retry.`)+
    part('Spend the pearls','Inlay active fittings for one extra charge each fight. The yard can rebuild a missed fitting once you have cleared every wreck in its sea.'));
  page('pilots','Convoys','Keep the tender safe',
    part('Join an escort','Open Work → Convoys at a dock once a guardian falls. Follow the tender’s course. The first delivery in a sea earns a figurehead and every delivery lights a beacon.')+
    part('Tender',s.bells?'Leave a crew member free at IV or raise 3 guard. If the enemy fires and you do neither, the tender takes damage. Losing it ends the route.':'Cover the blue lane with any station or spend one crew to signal the tender. Stopping the enemy salvo still leaves the tender exposed.')+
    part('Beacon roads',`Within ${beaconRange(s)} miles of a lit berth, each mile sheds ${BEACON_HUSH} Wake. Squalls and pursuit stop there. Marked patrols and the cost of firing powder remain. Leads shows the lit routes.`));
  return pages;
}

function crewPages(page,s) {
  page('fight','Sea fight','Four Bells',
    part('Command the crew','Each turn, choose up to four cards. The numbers in gold show how many crew you need. Your crew returns each turn. The ship sails itself and every weapon connects.')+
    part('Build a sequence','Tap to play a card in the next free slot, or drag it to a bell. The cards play from I to IV. Try Rally before a weapon to boost its damage. Tap a queued card to take it back.')+
    part('Protect a station','Check the enemy’s target and damage. Guard absorbs that damage at the end of the turn. If any gets through, the targeted station breaks. Take shelter is always aboard.')+
    part('Play the hand','Ship cards return every turn. Trade one drawn card for a new one and keep one for the next turn. An assist saves a sailor on the next paid card. Patch damaged stations before using them.')+
    part('Commit','Hover or hold to preview a card. Resolve turn commits your plan. Trades also commit immediately. Pause on the map to return later. Withdrawing forfeits cargo.'));
  page('wake','Wake','Quiet iron or powder',
    part('Read the forecast','Powder raises Wake. Bow shots are usually quiet. The ship’s Wake carries between fights. Run quiet to lose Wake on passage and reduce patrol range. A quiet approach starts with one fewer sailor on the first turn.')+
    (s.finished?part('First morning','The deep is quiet for this tide. Gunfire can still alert marked patrols.'):
      part('At 70 Wake','Hunters can pick up your trail during a crossing. Seek shelter or a beacon.')+
      part('At 100 Wake','A breach costs 9 hull through guard, even on a killing shot. Wake falls back to 28. Check your forecast before committing.')));
  page('danger','Threats','Know the enemy',
    part('Scout before sailing','See the opening attacks, armour and suggested systems. The warning is advice. You can take the risk.')+
    part('Interrupt a strike','The strip names the strike, the turn it falls and what stops it. Meet the condition on that turn to stop all enemy fire. Nothing you play during the warning counts, so keep a card.')+
    part('Alternate weapons','The last weapon hit leaves a mark for one turn. A bow hit leaves the enemy Hooked for +5 on your next gun hit. A gun hit leaves them Exposed for +5 and −8 Wake on your next bow hit.')+
    part('Send boarders','Choose Board once per fight against a ship. Land a weapon hit first, or board immediately if the enemy is Hooked or you have a Deck hand or grapnel. The bow crew can silence the enemy. Gunners can burn the magazine. Fire that station before sending its crew away.')+
    part('Break armour','A boost adds damage to your next weapon hit this turn and pierces armour. An unboosted hit breaks armour for the next shots that turn, except against a Furnace ship.')+
    part('Guardians','When you break a phase, both sides stop firing until the next turn. Use spare bells to repair or bank bonuses for next turn. Each phase adds 2 attack. The Leviathan has four phases.')+
    part('Deep water','After turn twelve, the current takes one hull, then two, then three and so on. Bring a stronger weapon if you cannot finish the fight.'));
  page('yard','Shipyard','Build your deck',
    part('Mend Lantern Isle','Break a chain, then sail home. Tap a building to see what mending it gives you and what it costs. Each of the five has two repairs, and they last for good. They change how you sail, not how strong the ship is. A hammer marks what you can pay for now.')+
    part('Your ship','The Skiff and Cutter are free. Break two chains for the Whaler and Storm Brig, four for the three flagships. Switch at a secure dock. Each hull remembers its deck and fittings.')+
    part('Captain’s deck','Your hull, weapon and deck gear each supply two cards. Pick six orders, up to two copies each. Choose whether ship cards or your orders lead the hand. You may add one signature and one single-use legendary card.')+
    part('Tune a hull card','Win a dock on any island. In Ship & gear, tune either of your hull cards for free. Save the deck. With Ship first, your tuned card opens each fight alongside any prize or signature. The second hull card follows your gear when there’s room. Each hull remembers its choice.')+
    part('Armoury','Spend banked silver on weapons, deck gear, better grades and treasures. A purchase belongs to the fleet immediately. Save deck to keep the equipment on this ship. Rare gear opens after the first chain.')+
    part('Victory','Choose one local card, salvage or silver. Bring aboard also puts a bonus copy in the next hand. Learn only leaves your current deck alone. Win one and three fights on the same hull to learn more signatures. Each guardian also drops a relic.')+
    part('Fittings and training','Dock fittings trigger automatically, separate from the pairs in your deck. Charges refill every fight. Systems improve every ship, and some ranks teach the crew a technique for free. A hull refit adds 7 hull and a fitting slot. Every two fitting slots make one treasure place, up to four.')+
    part('After a loss','Check Log for the last watch and a route back to your cargo. A wreck can hold half the lost cargo.'));
}

export function guideStart(s,page) {
  if(s.battle) return s.battle.breach?'wake':'fight';
  if(s.dive || page==='dives') return 'wrecks';
  if(['island','launch','crew','banners','hone','cut'].includes(page)) return 'shore';
  if(['systems','stations','ships','locker','prizes'].includes(page)) return 'yard';
  if(['pilots','escorts','prows'].includes(page)) return 'pilots';
  if(page==='signals' || ['deck','ports','view'].includes(page) && !s.shore) return 'helm';
  return 'voyage';
}

export function createGuide(dialog,s,fleet) {
  const book=dialog.querySelector('.captains-guide');
  const close=book.querySelector('[data-help]');
  const index=book.querySelector('nav'),sheet=book.querySelector('article');
  let pages,steps;
  function openPage(id) {
    steps=[];
    const {title,body}=pages[id];
    for(const item of index.children) item.setAttribute('aria-pressed',String(id===item.dataset.topic));
    const drill=id==='fight' && !s.bells && s.battle && !s.battle.breach;
    sheet.innerHTML=`<h3>${title}</h3>${drill?'<div data-board>'+practiceBoard(s)+'</div>':''}${body}`;
    sheet.scrollTop=0;
  }
  book.addEventListener('click',e=>{
    const el=e.target.closest('button');
    if(el?.dataset.topic) openPage(el.dataset.topic);
    if(el?.dataset.practice) tryHeading(sheet.querySelector('[data-board]'),s,steps,el.dataset.practice,e.detail===0);
  });
  function toggle() {
    const up=book.hidden;
    book.hidden=!up;
    for(const node of dialog.children) if(node!==book) node.inert=up;
    if(up) {
      pages=guidePages(s,fleet);
      index.innerHTML=Object.entries(pages).map(([id,p])=>
        `<button type="button" data-topic="${id}">${p.label}</button>`).join('');
      const first=guideStart(s,dialog.dataset.page);
      openPage(pages[first]?first:'voyage');
      index.scrollTop=0;
      index.querySelector('[aria-pressed="true"]').scrollIntoView({block:'nearest'});
    }
    (up?close:dialog.querySelector('header [data-help]')).focus({preventScroll:true});
  }
  return toggle;
}
