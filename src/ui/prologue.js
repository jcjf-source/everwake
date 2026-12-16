/**
 * The opening of a new world: five illustrations leading to
 * the goal, before the first step (what is said: ui/prologueText.js).
 *
 * A modal `<dialog>` over whatever is up (the new-world screen). `play()`
 * fades it in, shows each beat in turn (the picture changes with `data-shot`), and resolves after the last; the dialog stays
 * up, on its last picture, until `close()`, so the caller can fade to black
 * over it (ui/crossingVeil.js) with nothing else showing through. A tap, or
 * Enter, Space or the right arrow, moves on; Skip or Escape ends it.
 * With reduced motion nothing drifts or fades (css/sanctuary.css): the
 * lines change in place.
 *
 * DOM only.
 */
import { PROLOGUE, PROLOGUE_MIN_MS } from './prologueText.js';

/**
 * @param {{ dialog: HTMLDialogElement, line: HTMLElement, skip: HTMLButtonElement, count?: HTMLElement }} el
 * @param {{ beats?: typeof PROLOGUE, onBeat?: (index: number, beat: object) => void }} [opts]
 */
export function createPrologue(el, { beats = PROLOGUE, onBeat = null } = {}) {
  const world = el.dialog.querySelector('.prologue__world');
  const steps = el.dialog.querySelector('.prologue__steps');
  // Fetch the illustrations only for a player who sees the opening.
  function prepare() {
    if (world.childElementCount) return;
    for (const beat of beats) {
      const image = new Image();
      image.alt = '';
      image.src = new URL(`../../assets/lands/${beat.art}.webp`, import.meta.url);
      world.append(image);
      steps.append(document.createElement('i'));
    }
  }

  let next = null; // moves the beat in hand on
  let ended = false;
  let shownAt = 0;

  const goOn = () => { if (next && performance.now() - shownAt >= PROLOGUE_MIN_MS) next(); };
  const end = () => { ended = true; next?.(); };
  el.dialog.addEventListener('pointerdown', (e) => { if (!e.target.closest?.('button')) goOn(); });
  el.dialog.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
      if (e.target === el.skip) return; // (Skip, pressed by a key, is Skip)
      e.preventDefault();
      goOn();
    }
  });
  el.dialog.addEventListener('cancel', (e) => { e.preventDefault(); end(); });
  el.skip.addEventListener('click', end);

  const hold = (ms) => new Promise((done) => {
    const timer = setTimeout(finish, ms);
    function finish() { clearTimeout(timer); next = null; done(); }
    next = finish;
  });

  return {
    get isOpen() { return el.dialog.open; },
    prepare,
    /** Tell it from the start. Resolves when the last beat is over (true), or it is skipped (false). */
    async play() {
      prepare();
      ended = false;
      el.line.textContent = '';
      el.dialog.dataset.shot = 'dark';
      delete el.dialog.dataset.title;
      if (!el.dialog.open) el.dialog.showModal(); // (focus goes to the words, not to Skip: no ring round a button nobody chose)
      void el.dialog.offsetWidth;
      el.dialog.dataset.up = '';
      for (let i = 0; i < beats.length && !ended; i++) {
        const b = beats[i];
        el.dialog.dataset.shot = b.shot;
        for (let j = 0; j < beats.length; j++) {
          world.children[j].classList.toggle('is-current', i === j);
          steps.children[j].classList.toggle('is-current', i === j);
        }
        el.dialog.toggleAttribute('data-title', !!b.title);
        // The line leaves and the next arrives (css: `.prologue__line.is-in`).
        el.line.classList.remove('is-in');
        void el.line.offsetWidth;
        el.line.textContent = b.line;
        el.line.classList.add('is-in');
        if (el.count) el.count.textContent = `${i + 1} of ${beats.length}`;
        shownAt = performance.now();
        onBeat?.(i, b);
        await hold(b.ms);
      }
      return !ended;
    },
    /** Take it away (once something else covers the screen). */
    close() {
      if (el.dialog.open) el.dialog.close();
      world.replaceChildren();
      steps.replaceChildren();
      delete el.dialog.dataset.up;
      el.dialog.dataset.shot = 'dark';
    },
  };
}
