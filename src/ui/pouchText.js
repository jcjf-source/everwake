/**
 * Text for charged battle cards and the pouch (G11): uses left ("2 uses"),
 * a card as the battle panel and the Pack dialog name it ("Whirlwind · 2
 * uses"), the pouch's rows in the Pack dialog, and the pouch's events. Pure;
 * unit tested, and mirrored by the browser check.
 */
import { battleCardDef, cardAs } from '../data/battleCards.js';
import { withArticle } from './craftText.js';
import { MASTERY } from '../data/expeditionTuning.js';

export const RETURN_HINT = `return safely to bring up to ${MASTERY.returnLimit} techniques next trip`;

/** "1 use", "2 uses". */
export const describeUses = (n) => `${n} ${n === 1 ? 'use' : 'uses'}`;

/** "Whirlwind · 2 uses" (a gear card: just its name). */
export function chargedName(id, charges) {
  const name = battleCardDef(id)?.name ?? id;
  return charges === null || charges === undefined ? name : `${name} · ${describeUses(charges)}`;
}

/** "Pouch · 2/3 cards". */
export const describePouchHeading = (count, capacity) => `Pouch · ${count}/${capacity} ${capacity === 1 ? 'card' : 'cards'}`;

/**
 * The pouch's rows for the Pack dialog: `[{ index, card, name, detail, drop: { text, label } }]`.
 * @param {{ id: string, charges: number }[]} pouch
 */
export function pouchRows(pouch) {
  return pouch.map((c, index) => {
    const def = battleCardDef(c.id);
    const name = chargedName(c.id, c.charges);
    return {
      index, card: c.id, name, detail: c.charges < def.charges ? `${def.about} ${describeUses(def.charges)} when new.` : def.about,
      drop: { text: 'Drop', label: `Drop ${name}: it is gone for good` },
    };
  });
}

/**
 * A found charged card (G12): "You find a Fire Flask (1 use) · into your
 * pouch", or, with the pouch full, "You find a Fire Flask · your pouch is
 * full" (what makes way for it is asked next: ui/eventText.js swapView).
 */
export function describeCardFound(e) {
  const a = withArticle(battleCardDef(e.card)?.name ?? e.card);
  return e.left ? `You find ${a} · your pouch is full` : `You find ${a} (${describeUses(e.charges)}) · into your pouch`;
}

/** "Deck · 10 cards". */
export const describeDeckHeading = (size) => `Deck · ${size} ${size === 1 ? 'card' : 'cards'}`;

/**
 * The run deck as rows (systems/deck.js deckList): `[{ card, name, detail }]`,
 * "Slash+ ×4" with what the card does as it now plays.
 */
export function deckRows(deck) {
  return deck.map((c) => {
    const def = cardAs(c.id, c.honed);
    return {
      card: c.id, name: `${def.name}${c.count > 1 ? ` ×${c.count}` : ''}`,
      detail: `${def.cost} energy · ${def.about}${c.kind !== 'technique' ? '' : c.mastered ? (c.kept ? ' (mastered and honed for good)' : ' (mastered: choose starting copies at the Insight stone)') : c.proven ? ' (proven: master it at the Insight stone to choose starting copies)' : ` (${RETURN_HINT})`}${c.honed && !c.kept ? ' Its hone is this expedition’s only.' : ''}`,
    };
  });
}

/** The heading over the mastered techniques: the places taken (second-nature ones take none, systems/deck.js). */
export const describeMasteryHeading = (count, most, view = null) => {
  if (!view) return `Mastered · ${count} of ${most}`;
  const taken = most - view.left;
  const waiting = (view.proven ?? []).length;
  const second = view.mastered.length - (taken - waiting);
  return `Mastery · ${taken} of ${most} places${waiting > 0 ? ` · ${waiting} proven, waiting` : ''}${second > 0 ? ` · ${second} second nature` : ''}`;
};

const RANK = ['', 'I', 'II', 'III'];

/** The disciplines (systems/deck.js disciplinesOf) as one line: held ones first, with what they give, then the rest with their points. */
export function describeDisciplines(list, need = 3) {
  if (!list?.length) return '';
  const held = list.filter((d) => d.held).map((d) => `${DISCIPLINE_NAMES[d.tag] ?? d.tag} (${DISCIPLINE_TEXT[d.tag] ?? ''})`);
  const near = list.filter((d) => !d.held).map((d) => `${DISCIPLINE_NAMES[d.tag] ?? d.tag} ${d.points}/${need}`);
  return [held.length ? `Disciplines held: ${held.join('; ')}` : 'No discipline held yet', near.length ? `growing: ${near.join(', ')}` : ''].filter(Boolean).join(' · ');
}
export const DISCIPLINE_NAMES = Object.freeze({ bleed: 'Bleed', burn: 'Burn', expose: 'Expose', guard: 'Guard', flurry: 'Flurry', spell: 'Spellcraft', control: 'Control', followUp: 'Follow-up' });
export const DISCIPLINE_TEXT = Object.freeze({
  bleed: 'the Bleed you deal is 1 deeper', burn: 'the Burn you deal is 2 deeper', expose: 'Exposed adds 1 more',
  guard: 'every block blocks 1 more', flurry: 'your first card each fight doesn’t count towards the two a turn', spell: '2 more Focus from the start',
  control: '3 Ward from the start', followUp: 'your first follow-up each turn draws a card',
});

/** What the sanctuary says when nothing is mastered. */
export const NO_MASTERY = 'Beat a site’s guard and choose a technique to prove. It will wait here even if you fall.';

/** Show the cost and rules of the honed card before spending insight. */
function honeButton(m) {
  if (!m.hone) return null;
  const { cost, shortfall } = m.hone;
  const next = cardAs(m.id, true);
  const preview = `Rank II · ${next.name} · ${next.cost} energy · ${next.about}`;
  const note = shortfall ? `${shortfall} more insight needed` : '';
  return {
    text: 'Hone', price: cost, short: shortfall > 0, disabled: shortfall > 0, preview, note,
    label: `Permanently hone ${battleCardDef(m.id).name} for ${cost} insight · ${preview}${note ? ` · ${note}` : ''}`,
  };
}

function masteryNext(m) {
  if (m.rank === 3 || (m.max === 2 && m.rank === 2)) {
    return 'Second nature. It takes no place and counts twice towards its disciplines.';
  }
  if (m.honed) return 'Honed for good. Beat a Deep Frontier guard to make it second nature.';
  if (m.max === 2) return 'Beat a Deep Frontier guard to make it second nature.';
  if (m.hone) return 'Hone permanently here or defeat a guard in the Mid Wilds or beyond.';
  return 'Defeat a Keeper to unlock honing here, or earn a permanent hone from a guard in the Mid Wilds or beyond.';
}

/**
 * The mastered techniques as rows (systems/deck.js masteryView), with
 * the current face's hone kept separate from the upgrade on offer.
 * `armed`: the id whose Forget has been pressed once; its button then asks to be pressed again.
 */
export function masteryRows(view, armed = null) {
  // First the techniques proven against a guard, waiting to be mastered for insight; then the mastered ones.
  const proven = (view.proven ?? []).map((m) => {
    const def = battleCardDef(m.id);
    const short = m.master.ok ? 0 : m.master.reason === 'tooCostly' ? Math.max(0, m.cost - (view.insight ?? 0)) : 0;
    const sure = armed === m.id;
    return {
      id: m.id, name: def?.name ?? m.id, proven: true, honed: false,
      master: {
        text: 'Master', price: m.cost, short: !m.master.ok, disabled: !m.master.ok,
        note: !m.master.ok && m.master.reason === 'tooCostly' ? (short ? `${short} more insight needed` : 'not enough insight') : '',
        label: `Master ${def?.name ?? m.id} for ${m.cost} insight and choose zero to three starting copies`,
      },
      detail: `Proven · ${def.cost} energy · ${def.about}`,
      next: `Master for ${m.cost} insight to choose 0–3 copies for your starting deck.`,
      forget: {
        text: sure ? 'Let go for good?' : 'Let go',
        label: sure ? `Press again to let ${def?.name ?? m.id} go: its place is free for another` : `Let ${def?.name ?? m.id} go: its place is free for another to be proven`,
        disabled: !m.check.ok,
      },
    };
  });
  return [...proven, ...masteredRows(view, armed)];
}

function masteredRows(view, armed = null) {
  return view.mastered.map((m) => {
    const def = cardAs(m.id, !!m.honed) ?? battleCardDef(m.id);
    const name = `${battleCardDef(m.id)?.name ?? m.id}${m.honed ? '+' : ''}`;
    const sure = armed === m.id;
    return {
      id: m.id, name, honed: !!m.honed, copies: m.copies ?? 1,
      hone: honeButton(m),
      // Its rank (systems/deck.js) and what it does, and (`next`) how to take it higher.
      detail: `Rank ${RANK[m.rank] ?? 'I'} · ${def.cost} energy · ${def.about}`,
      next: masteryNext(m),
      forget: {
        text: sure ? 'Forget for good?' : 'Forget',
        label: sure ? `Press again to forget ${name}: it will no longer start in your deck`
          : `Forget ${name}: it will no longer start in your deck, and its place is free for another`,
        disabled: !m.check.ok,
      },
    };
  });
}

export function describeStartingCopies(id, copies) {
  const name = battleCardDef(id)?.name ?? id;
  if (copies === 0) return `${name} stays mastered but leaves your starting deck. You can add it back for free.`;
  return `You’ll start each expedition with ${copies} ${copies === 1 ? 'copy' : 'copies'} of ${name}.`;
}

/** What pressing Forget once says: it must be pressed again. */
export const describeForgetArmed = (id, proven = false) => proven
  ? `Let ${battleCardDef(id)?.name ?? id} go? This frees its place. You’ll need to prove it again before you can master it. Press again to let it go.`
  : `Forget ${battleCardDef(id)?.name ?? id}? It will no longer start in your deck, and the place must be earned back from a guard. Press again to forget it.`;

/** A `masteryForgotten` event as a sentence. */
export const describeForgotten = (e) => `You let ${battleCardDef(e.technique)?.name ?? e.technique} go · ${e.mastered} of ${e.most} mastered: beat a guard to prove another`;

/** Why forgetting was refused. */
export function describeForgetRefused(reason) {
  switch (reason) {
    case 'onExpedition': return 'Only at the sanctuary, between expeditions';
    case 'notMastered': return 'That technique is not mastered';
    default: return `You cannot do that (${reason})`;
  }
}

/** One pouch/deck event as a sentence, or null if it is not one. */
export function describePouchEvent(e) {
  switch (e.type) {
    case 'cardDropped': return `You drop ${chargedName(e.card, e.charges)}`;
    case 'cardFound': return describeCardFound(e);
    case 'cardSwapped': return e.out ? `You swap ${chargedName(e.out, e.outCharges)} for ${chargedName(e.card, e.charges)}` : `${chargedName(e.card, e.charges)} goes into your pouch: there is room now`;
    case 'cardLeft': return `You leave the ${battleCardDef(e.card)?.name ?? e.card}`;
    case 'cardSetAside': {
      const name = battleCardDef(e.card)?.name ?? e.card;
      return e.aside ? `${name} is set aside. It stays out of your deck until you bring it back.` : `${name} is back in your deck.`;
    }
    default: return null;
  }
}

/** Why setting a card aside or bringing it back was refused. */
export function describeSetAsideRefused(reason) {
  switch (reason) {
    case 'notHere': return 'You can change what’s set aside at a camp, an attuned waystone, a fallen keep or a lair.';
    case 'notDocked': return 'You can change what’s set aside beside your ship, at Lantern Isle or any island you have secured.';
    case 'asideFull': return 'Three cards are set aside already. Bring one back first.';
    case 'minDeck': return 'A deck can’t go below 5 cards.';
    case 'noCard': return 'That card is not in your deck.';
    case 'notAside': return 'That card is not set aside.';
    case 'inBattle': return 'Not during a fight.';
    case 'noExpedition': return 'Only while out on an expedition.';
    default: return `You cannot do that (${reason}).`;
  }
}

/** Why dropping a card was refused. */
export function describePouchRefused(reason) {
  switch (reason) {
    case 'noCard': return 'That card is not in your pouch';
    case 'noSpare': return 'That card is no longer there to take';
    case 'inBattle': return 'Not during a battle';
    case 'noExpedition': return 'Set out first';
    default: return `You cannot drop that (${reason})`;
  }
}
