import { incoming, wakeWord } from '../systems/naval.js';
import { submerged } from '../systems/navalIntents.js';

const sounds={
  guns:'seaGuns',spear:'seaBolt',guard:'block',chain:'seaChain',repair:'craft',
  left:'stepWet',right:'stepWet',turn:'dodge',take:'relic',walk:'stepSoft',
  wreck:'gather',land:'arrive',dive:'roar',cut:'flee',harbour:'home',direct:'setOut',flank:'setOut',
  'station.wheel':'dodge','station.surf':'stepWet','station.grape':'seaChain','station.felt':'craft',
  'station.lines':'shatter','station.lance':'seaBolt',mortar:'seaGuns',sun:'seaBell',hook:'seaBolt',
  spark:'fire',mirror:'seaSiren',relic:'seaBell',double:'gear',reload:'gear',patch:'craft',ward:'block',
  leadline:'seaChain',ballast:'block',needle:'shatter',maul:'seaGuns',bloodcoral:'craft',knell:'seaBell',
};
const attacks={
  eel:'lightning',kraken:'lash',ghost:'arcane',reef:'roar',siren:'seaSiren',
  hydra:'lash',leviathan:'roar',ironclad:'seaGuns',queen:'seaWood',raider:'seaChain',
};

// Menus and station previews may repaint at any time. An entrance plays
// once when the guardian surfaces, and never just for reopening a save
// in the middle of a later watch.
export function contactSound(sfx) {
  let contact,phase,depth,breach;
  return b=>{
    if (b) {
      const first=b!==contact;
      const under=submerged(b);
      if (b.breach && (first || !breach)) {
        sfx.play('seaRise',0,3);
        sfx.play('roar',510);
      } else if (b.boss && !b.breach) {
        if (under && !first && !depth) sfx.play('seaBelow',210);
        else if (!under && (first?b.round===1 && !b.used.length && !b.turned && !b.shifted:phase!==b.phase)) {
          sfx.play('seaRise',0,b.phase);
          if (b.kind==='leviathan') sfx.play('seaBell',320);
        }
      }
      depth=under;
      breach=b.breach;
      phase=b.phase;
    }
    contact=b;
  };
}

// Take the same forecast that is about to be resolved. Play sounds
// after a successful order only, since crew costs and Wake can change.
export function deckSound(s,id) {
  const b=s.battle;
  const end=id==='end'?incoming(s):null;
  const attack=end && b.targets.length && b.kind;
  const action=id==='guns' && b?.muffled?'seaHush':id?.startsWith('fix')?'craft':sounds[id]??'choose';
  const stage=wakeWord(s.wake);
  const chain=s.chains;
  const split=b?.shattered;
  return (sfx,outcome)=>{
    if (attack) sfx.play(attacks[attack]??'seaGuns');
    else if (!end) sfx.play(action);
    if (end?.wave) sfx.play('seaCrest',65);
    if (end?.chain) sfx.play('seaIron',0,Number(end.chain.rang));
    if (end?.loss) sfx.play('seaWood',265);
    else if (attack || end?.wave && !end.wave.riding) sfx.play('guarded',275);
    if (!split && b?.shattered) sfx.play('shatter',280);
    if (!s.finished && stage!=='Close' && wakeWord(s.wake)==='Close') sfx.play('dread',320);
    // The view of the broken chain, and of the first morning, brings its own (battleCues.js).
    if (outcome==='won' && s.chains===chain) sfx.play(b?.kind==='leviathan' && s.finished?'seaBelow':'win',380);
    if (outcome==='sunk' || outcome==='dived') sfx.play('seaBelow',310);
  };
}
