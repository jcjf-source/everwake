import { SEA_RULES } from '../data/seaRules.js';
import { SEAS } from '../data/archipelago.js';
import { practiceBoard, tryHeading } from './helmPractice.js';
import { objective } from '../systems/fleet.js';
import { BEACON_HUSH, BEACON_RANGE } from '../world/seaWeather.js';
import { LIFT_AIR, LIFT_WAKE } from '../data/sunkenGear.js';
import { RESONANCE } from '../systems/fallingChain.js';

const part=(name,words)=>'<h4>'+name+'</h4><p>'+words+'</p>';

export function guidePages(s,fleet) {
  const pages={};
  const page=(id,label,title,body)=>{pages[id]={label,title,body};};
  if(fleet) {
    page('voyage','Voyage','The six chains',
      part('Your orders',objective(s))+
      part('First crossing','Set sail at Lantern Isle. Tap the compass to plot Gull Rock. Scout its blockade before committing. The skiff can come about once for free each round.')+
      part('Hold a stretch of coast','Take four islands in one sea. That opens its fortress. Beat the captain ashore, then challenge the guardian from the dock to break a chain.')+
      part('Keep the voyage','This playtest saves in the current tab. Export campaign at a dock or in Log before closing it. Open a new preview and use Menu → Import save to continue.'));
    page('helm','Sailing','Read the water',
      part('Set a course','Tap nearby water to move. Tap farther water, an island or the compass to plot, then tap again to sail. Under way, tap water to steer or the ship to stop. Chart reaches distant ports.')+
      part('At the waterline','Open Waterline and select Steer. Tap the sea, a visible tower or the dial to plot. Choose Sail. Once moving, each new heading takes effect straight away. Stop sailing keeps the course.')+
      part('Read the dial','North is up. The rim spans 12 miles from the ship. Red triangles mark threats, pale diamonds mark supplies or dives, and green dots mark berths. Tap the centre to stop. Tap it again to clear.')+
      part('Slip the nets','Red rings show patrol reach. Run quiet to shrink them and shed Wake. Red stops on the course warn of interceptions. A blockade still guards its berth.')+
      SEA_RULES.map((r,i)=>part(SEAS[i].name+' · '+r.name,r.tactic+' '+r.approach)).join(''));
  } else {
    page('voyage','Voyage','The Sunken Crown',
      part('Bring it home','Bring the Crown back to Lantern Isle. Each landfall offers treasure or repairs. Only cargo brought home scores.')+
      part('The skiff','Spend crew on movement, attacks or defence. Shift and turn to bring the bow onto the gold diamond. End the round when you are ready to take fire.'));
  }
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
    part('Three tiers','Choose a free Lantern Skiff or Reef Cutter at the dock. Break two chains for the Whaler and Storm Brig, four for the three flagships. Buy any unlocked ship under Hulls. Switch for free at a secure dock. Each berth remembers its fittings and station orders.')+
    part('Unload & repair','Bank cargo for silver at a secure dock. Hulls each have a perk. Refit one to gain seven hull and a fitting slot. Systems improve every ship. Hull ranks soften breakers and Bulkheads improve Brace.')+
    part('Fittings','Active cards and passive parts share slots. Hand previews your cards and their effects. The gold row plays a card immediately. Play up to two per round. Charges refill each fight.')+
    part('Station orders','Train a technique under Systems or Crew and assign it to a hull. Tap the underlined order on a working station to preview it. Make one call per round, once per station per fight. This leaves both card plays free.')+
    part('After a loss','Look in Log for the last watch and a route back to your cargo. Check Scout before trying that fight again.'));
  page('shore','Ashore','Take the island',
    part('Make landfall','Go ashore after the blockade. Search the supply site for a repair kit, health and a dive chart. Inspect the sentries and final guard under Island. Walk to them to fight with your deck.')+
    part('Pick a party','Build the launch under Crew. Shields turn Guard into protection, Hooks reward basic attacks and Lamp divers feed weapon skills. Change parties on the beach. Choose a first mate at a secure dock for bonuses at sea and ashore.')+
    part('Spend your drills','Each outpost and every fourth sea victory earns a drill. Spend them on launch upgrades, honing or cutting cards. Your launch limits the company rank you can bring ashore.')+
    part('Keep an oath','For an extra challenge, swear an oath before fighting sentries. Beat both sentries and the final guard to earn a banner and open a repair dock. Follow the ship marker back to your boat.'));
  page('wrecks','Diving','Below the keel',
    part('Plan your ascent','Lower the bell at a marked wreck. Each row down costs air. Changing lane costs one extra. Leave one air per row for the ascent. Spend a repair kit to pump five air once per dive.')+
    part('A fitting for each sea',`Pass through both gold seals and reach bottom with a rated bell. Lifting the fitting costs ${LIFT_AIR} extra air and adds ${LIFT_WAKE} Wake. Surface alone takes the ordinary haul. Cut free leaves the wreck open to retry.`)+
    part('Spend the pearls','Inlay active fittings for one extra charge each fight. The yard can rebuild a missed fitting once you have cleared every wreck in its sea.'));
  page('pilots','Convoys','Keep the tender safe',
    part('Join an escort','Visit Pilots after a guardian falls. Follow the tender’s course. The first delivery in a sea earns a figurehead and every delivery lights a beacon.')+
    part('Blue · Tender','Cover the blue lane with any station or spend one crew to signal the tender. Stopping the enemy salvo still leaves the tender exposed.')+
    part('Beacon roads',`Within ${BEACON_RANGE} miles of a lit berth, each mile sheds ${BEACON_HUSH} Wake. Squalls and pursuit stop there. Marked patrols and the cost of firing powder remain. Log shows the lit routes.`));
  return pages;
}

export function guideStart(s,page) {
  if(s.battle) return s.battle.breach?'wake':'fight';
  if(s.dive || page==='dives') return 'wrecks';
  if(['island','launch','crew','banners','hone','cut'].includes(page)) return 'shore';
  if(['systems','stations','ships','locker','prizes'].includes(page)) return 'yard';
  if(['pilots','escorts','prows'].includes(page)) return 'pilots';
  if(['deck','ports','view'].includes(page) && !s.shore) return 'helm';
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
    const drill=id==='fight' && s.battle && !s.battle.breach;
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
