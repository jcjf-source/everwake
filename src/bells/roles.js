import { gun, iron, repair, sail, ward } from './patterns.js';

// One sailor works a single post for the entire duel. Their work is
// already paid for when a card enters a forecast, before one-shot assists.
export const POSTS={
  bow:{name:'Bow',work:'bow shots',match:c=>c.power && c.station==='bow'},
  guns:{name:'Guns',work:'side shots',match:c=>c.power && c.station==='guns'},
  deck:{name:'Deck',work:'turns and boarding',match:c=>c.bend || c.board,reach:30},
  yard:{name:'Carpenter',work:'repairs and guard cards',match:c=>c.fix || c.school==='ward'},
};
export function staff(card,post,cardOrders=false) {
  // A role's own post still covers its order when the attack no longer
  // needs the helm. Squall wheel remains a gun fired with Deck help.
  const ownRole=cardOrders && card.role && ROLES_BY_ID.get(card.role)?.post===post;
  if(card.cost>0 && (ownRole || POSTS[post]?.match(card))) {
    card.cost--;
    card.staffed=post;
  }
}

// The tuned hull card stays. The other place in the pair belongs to
// the selected role. Neither this card nor the post can cross hulls.
const role=(id,name,post,veteran,style,card)=>({id,name,post,veteran,style,card});
export const ROLES=[
  [
    role('hunter','Silent Hunter','bow','deck','Stalk at low Wake and hunt the stern.',
      iron('hushBolt','Still water',2,10,-13,'{power} · Quiet +8','Bow {power} to 350 m. Add 8 at 30 Wake or less.',
        {range:350,half:46,when:'quiet',then:{power:8}})),
    role('corsair','Corsair','deck','bow','Close under cover. Board from 30 m farther out with a Deck hand.',
      sail('boardingRun','Boarding run',1,-72,'Left · Fast · 7','Left 72°. Speed +12. Gain 7 guard. Silence one shot.',
        {extra:12,guard:7,silence:1})),
    role('runner','Powder Runner','guns','yard','Fire a loud volley and pass powder forward.',
      gun('redFuse','Red fuse',2,14,27,'{power} · Next +6','Side {power} to 355 m. Hit banks +6 damage next turn.',
        {range:355,half:43,hit:{next:{bonus:6}}})),
  ],
  [
    role('outrider','Outrider','guns','bow','Sweep across their bow. Fire after turning.',
      gun('leeGuns','Lee guns',2,8,17,'{power} · Turn +11','Side {power} to 296 m. Add 11 after a turn.',
        {half:52,range:296,when:'turned',then:{power:11}})),
    role('knife','Reef Knife','bow','deck','Turn into a narrow gap and slip away quietly.',
      iron('coralKnife','Knife turn',2,11,-11,'Right · Bow {power}','Right 63°, then bow {power} to 264 m. On hit, 5 guard.',
        {bend:63,half:56,range:264,hit:{guard:5}})),
    role('rescue','Lifeboat','yard','guns','Patch up on the move and keep a crew member free.',
      repair('runningPatch','Running repair',1,2,4,'Fix 2 · Heal {heal} · Assist','Fix two. Heal {heal}. After a turn, gain two assists.',
        {when:'turned',then:{assist:2}})),
  ],
  [
    role('lancer','Long Lance','bow','guns','Spear the stern through the swell.',
      iron('ivoryLance','Ivory lance',2,14,-6,'{power} · Stern +12','Narrow bow {power} to 410 m. Add 12 on a stern hit.',
        {range:410,half:31,stern:12})),
    role('whalerDeck','Line Captain','deck','bow','Use a sweeping turn to set up a second harpoon.',
      sail('whaleLine','Pay out line',1,96,'Right · Next +8','Right 96°. Shed 16 Wake. Next hit +8. Bank 5 guard.',
        {noise:-16,bonus:8,next:{guard:5}})),
    role('whalerGuns','Finisher','guns','bow','Fire a harpoon, then finish the pass broadside.',
      gun('flensing','Flensing shot',2,11,16,'{power} · Bow +14','Side {power} to 280 m. Add 14 after a bow hit.',
        {range:280,half:48,when:'bowHit',then:{power:14}})),
  ],
  [
    role('foundry','Furnace Crew','yard','guns','Clear a hot battery to arm the next volley.',
      repair('firebreak','Firebreak',2,2,5,'Fix 2 · Next +12','Fix two. Heal {heal}. Next hit +12. Shed 20 Wake.',
        {bonus:12,noise:-20})),
    role('barrage','Bombardier','guns','yard','Run hot to break a blockade in one volley.',
      gun('furnaceShell','Furnace shell',3,19,34,'{power} · Hot +16','Side {power} to 364 m. Add 16 at 60 Wake or more.',
        {range:364,half:38,when:'hot',then:{power:16}})),
    role('squall','Squall Rider','deck','guns','Wheel into a broadside. Gain cover in storms.',
      gun('squallWheel','Squall wheel',2,13,21,'Left · Side {power}','Left 70°, then side {power}. In a squall gain 14 guard.',
        {bend:-70,half:52,when:'storm',then:{guard:14}})),
  ],
  [
    role('bastion','Bastion','yard','guns','Build cover for the next two salvos.',
      ward('doubleHull','Double hull',2,14,'14 · Bank 8 · +6','Gain 14 guard. Bank 8 guard and +6 damage next turn.',
        {next:{guard:8,bonus:6}})),
    role('citadel','Siege Battery','guns','yard','Fire the heaviest guns from behind a wall of guard.',
      gun('parapet','Parapet guns',3,15,27,'{power} · Guard +18','Side {power} to 380 m. Add 18 with 6 or more guard.',
        {range:380,half:42,when:'guarded',then:{power:18}})),
    role('ram','Iron Ram','bow','deck','Break the line and carry momentum into the next hit.',
      iron('beak','Iron beak',2,16,-4,'{power} · Hit +9','Wide bow {power} to 208 m. On hit, 9 guard and next hit +9.',
        {range:208,half:70,hit:{guard:9,bonus:9}})),
  ],
  [
    role('smuggler','Smuggler','deck','guns','Turn under cover of mist and silence the battery.',
      sail('moonWake','Moonwake',1,-105,'Left · Silent · +8','Left 105°. Silence two shots. Next hit +8. Shed 18 Wake.',
        {silence:2,bonus:8,noise:-18})),
    role('night','Night Battery','guns','deck','Exploit a quiet opening with a long side shot.',
      gun('nightGuns','Midnight salvo',2,13,19,'{power} · Quiet +16','Side {power} to 392 m. Add 16 at 30 Wake or less.',
        {range:392,half:45,when:'quiet',then:{power:16}})),
    role('starlight','Star Chaser','bow','guns','Follow a broadside with a quiet turn through the smoke.',
      iron('shootingStar','Shooting star',2,12,-18,'Right · Bow {power}','Right 54°, then bow {power}. Add 15 after firing guns.',
        {bend:54,range:314,half:58,when:'fired',then:{power:15}})),
  ],
  [
    role('admiralty','Admiralty','deck','yard','Use a turn to bring reinforcements on watch.',
      sail('grandTurn','Grand turn',1,88,'Right · 7 · Bank +10','Right 88°. Gain 7 guard. Bank two assists and +10 damage.',
        {guard:7,next:{assist:2,bonus:10}})),
    role('hospital','Hospital Ship','yard','bow','Clear every fault and protect the following pass.',
      repair('mercy','Mercy watch',2,3,8,'Fix all · Heal {heal} · Bank','Fix all. Heal {heal}. Bank 10 guard and a crew assist.',
        {next:{guard:10,assist:1}})),
    role('fleetGuns','Fleet Marshal','guns','deck','Fire at bell IV to prepare the next hand.',
      gun('finalOrder','Final order',3,16,21,'{power} · IV +18','Side {power}. At IV add 18. A hit banks two assists.',
        {half:53,range:368,when:'last',then:{power:18},hit:{next:{assist:2}}})),
  ],
].map((row,owner)=>row.map(r=>({...r,owner,card:{...r.card,owner,role:r.id,rarity:'hull'}})));

export const ROLES_BY_ID=new Map(ROLES.flat().map(r=>[r.id,r]));
export const ROLE_CARDS=new Map(ROLES.flat().map(r=>[r.card.id,r.card]));
export const roleFor=(hullId,id)=>ROLES[hullId]?.find(r=>r.id===id);
