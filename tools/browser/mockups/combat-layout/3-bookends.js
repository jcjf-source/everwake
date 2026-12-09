// Mockup #3 "Bookends": the DOM regrouped so the CSS can place it (tools/browser/mockups/combat-layout/3-bookends.css).
// Landscape: weapon card bottom-left, a matching column bottom-right (Keep, End turn, discard), the charged cards
// as a rack of tabs between the hand and that column, energy + Plays as one plaque centred over the hand.
// Portrait: weapon strip, plaque, hand, then a bottom rail: draw | charged tabs | discard | Keep over End turn.
const $ = (q) => document.querySelector(q);
const stage = $('#battle-stage');
stage.classList.add('bk');
const portrait = window.matchMedia('(max-width: 859px) and (min-height: 501px)').matches;

const barrow = $('.battle-barrow');
const cornerL = $('#battle-corner-left');
const cornerR = $('#battle-corner-right');
const basics = $('#battle-basics');
const drawBox = $('.battle-pilebox--draw');
const discardBox = $('.battle-pilebox--discard');
const pouch = $('#battle-pouch');
pouch.classList.add('bk-rack');

// Each charged card becomes a tab: its picture, its name, its use dots.
for (const b of pouch.querySelectorAll('.battle-belt-card')) {
  if (b.querySelector('.bk-tabname')) continue;
  const name = document.createElement('span');
  name.className = 'bk-tabname';
  name.textContent = b.querySelector('.battle-card__name')?.textContent ?? '';
  b.append(name);
}

// Energy and Plays: one plaque.
const plaque = document.createElement('div');
plaque.className = 'bk-plaque';
plaque.append($('#battle-energy'), $('#battle-plays'));

// End turn, Keep (and Flee, which the CSS sends to the top corner) in one column with the discard pile at its foot.
const col = document.createElement('div');
col.className = 'bk-col';
col.append(basics, discardBox);

if (portrait) {
  $('.battle-controls').append(plaque);
  const rail = document.createElement('div');
  rail.className = 'bk-rail';
  rail.append(drawBox, pouch, col);
  stage.append(rail);
} else {
  stage.append(plaque);
  cornerL.append(drawBox);
  cornerR.append(pouch, col);
}

window.dispatchEvent(new Event('resize'));

if (!portrait) {
  // The right column stands as tall as the weapon card; the plaque sits centred over the hand (as ui/battleHand.js centres it).
  col.style.height = `${barrow.offsetHeight}px`;
  window.dispatchEvent(new Event('resize'));
  const left = Math.max(cornerL.offsetLeft + cornerL.offsetWidth, barrow.offsetLeft + barrow.offsetWidth) + 32;
  const right = cornerR.offsetLeft - 24;
  plaque.style.left = `${(left + right) / 2}px`;
}

// (For the shot: the screenshot's resting mouse can land on a tab, which previews it on the plates. Not in a real layout.)
for (const b of pouch.querySelectorAll('.battle-belt-card')) b.style.pointerEvents = 'none';
setTimeout(() => {
  for (const b of pouch.querySelectorAll('.battle-belt-card')) b.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: document.body }));
}, 120);
