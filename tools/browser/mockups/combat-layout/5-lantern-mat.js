// Mockup 5, "Lantern Mat": one stitched player mat across the bottom, a lip along its top edge holding the
// turn budget (lantern energy + Plays) on a leather strap that also carries the charged cards as pouches.
// Moves #battle-energy, #battle-plays and #battle-pouch into JS-made elements (fine for a look-only mockup).
const stage = document.getElementById('battle-stage');
const mat = document.createElement('div');
mat.className = 'lm-mat';
const lip = document.createElement('div');
lip.className = 'lm-lip';
const budget = document.createElement('div');
budget.className = 'lm-budget';
const strap = document.createElement('div');
strap.className = 'lm-strap';
budget.append(document.getElementById('battle-energy'), document.getElementById('battle-plays'));
strap.append(document.getElementById('battle-pouch'));
lip.append(budget, strap);
stage.insertBefore(mat, stage.querySelector('.battle-controls'));
stage.append(lip);

const portrait = matchMedia('(max-width: 859px) and (min-height: 501px)').matches;
stage.classList.add(portrait ? 'lm-portrait' : 'lm-wide');

// The mat's top edge: just over the tallest thing of the player's on it (the weapon card, or the controls in portrait).
function place() {
  const s = stage.getBoundingClientRect();
  const top = portrait
    ? document.querySelector('.battle-controls').getBoundingClientRect().top + 4
    : Math.min(...['#battle-weapon', '#battle-corner-right', '#battle-corner-left'].map((q) => document.querySelector(q).getBoundingClientRect().top)) - 14;
  stage.style.setProperty('--lm-mat-h', `${Math.round(s.bottom - top)}px`);
}
place();
window.dispatchEvent(new Event('resize'));
setTimeout(() => { place(); window.dispatchEvent(new Event('resize')); }, 120);
