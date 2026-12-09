// Mockup #1 "Two Corners": regroup the DOM (looks are in 1-two-corners.css).
const $ = (s) => document.querySelector(s);
const cornerL = $('#battle-corner-left');
const dock = document.createElement('div');
dock.className = 'mk-dock';
dock.append($('#battle-energy'), $('#battle-plays'));
cornerL.append(dock); // draw pile, then the turn's dock at the hand's left end
// The charged cards slide under the weapon card.
$('#battle-weapon').append($('#battle-pouch'));
window.dispatchEvent(new Event('resize'));
