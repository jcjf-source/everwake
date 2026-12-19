/**
 * The player is still at the door while looking inside. No second map or
 * save state is needed. Only an explicit challenge reaches the turn pipeline.
 * At the pass, the existing scene supplies both the lock and the watch.
 */
import { onFrame } from '../core/frameTurn.js';
import { ASPECT_IDS, ENEMY_TYPES } from '../data/enemies.js';
import { MARK_PATH } from './bossStage.js';
import { THREAT_TEXT } from './enemyText.js';
import { crossingFrame, gateFrame, hallFrame } from '../render/keeperHall.js';

const PLACES = {
  stone: {
    gate: 'The split drum', hall: 'The ram house',
    outside: 'A tower lists over the arch. Hundreds of little blows have barely chipped the door. One deep impact has split it from crown to sill.',
    inside: 'A siege ram hangs motionless on two chains. The same deep dent marks the shield of the giant across the hall.',
    clue: 'One strike of 10 or more deals 50% extra damage. Spells do half damage. Bleed and Burn won’t take hold.',
  },
  thorn: {
    gate: 'The winter chapel', hall: 'The root chapel',
    outside: 'A living thorn has grown through the chapel. Red berries trace a narrow seam where the door keeps healing shut.',
    inside: 'The aisle has grown shut around an empty altar. Only the cuts that bleed stay open. At the far end, a pair of branches turns to face you.',
    clue: 'The keeper regains 8 health at the start of its turn. Bleed stops the regrowth.',
  },
  iron: {
    gate: 'The chained foundry', hall: 'The silent armoury',
    outside: 'Two furnaces breathe through narrow slits. With each blow of a hammer, a red seam runs through the bars of the gate.',
    inside: 'Six empty suits of armour line the walls. The seventh turns. Its shield alone stands taller than any of the others.',
    clue: 'Spells and Burn pass through the armour. Blades can draw a counter, and there is nothing inside to bleed.',
  },
  stair: {
    gate: 'The door in the cliff', hall: 'The first landing',
    outside: 'Three marks span the arch, one for each keep. Between the stones you can hear a slow breath and the scrape of iron.',
    inside: 'The stair sinks out of the light. A giant in blue mail fills the landing below. When its hammer touches the stone, you feel it through your boots.',
  },
};

function sealClue({ won, needed, of }) {
  if (won < needed) return `Break ${needed - won === 1 ? 'one more seal' : `${needed - won} more seals`} to descend. The first step won’t bear your weight yet.`;
  if (won < of) return 'The stair will bear your weight. Break the last seal to weaken the Warden before the fight.';
  return of > needed ? 'Every seal is broken. The Warden will begin the fight wounded.' : 'The first step will bear your weight.';
}

/** The same choices and tells are available with or without WebGL. */
export function hallReading(site, inside, pass = null) {
  const id = site.hall ?? 'stair';
  const room = PLACES[id];
  const type = site.keeper ?? site.def.guardian;
  const foe = ENEMY_TYPES[type];
  const health = site.guard?.health ?? pass?.health ?? foe.health;
  const threat = site.guard ? THREAT_TEXT[site.guard.threat] : 'three phases';
  return {
    id, type, title: inside ? room.hall : room.gate,
    foe: `${foe.name} · ${health} HP · ${threat}`,
    story: inside ? room.inside : room.outside,
    clue: pass ? sealClue(site.seals) : inside ? room.clue : 'You can look inside and turn back safely.',
    action: pass ? (inside ? 'Go down the stair' : 'Watch the Warden') : (inside ? `Fight the ${foe.name}` : 'Enter the hall'),
    locked: !!(inside && pass && !pass.available),
  };
}

export function createKeeperHall(dialog, hooks) {
  const el = name => dialog.querySelector('#hall-' + name);
  const stage = dialog.querySelector('.keeper-hall__stage');
  const canvas = stage.querySelector('canvas');
  const advance = el('advance');
  const watch = el('watch');
  let gl, scene, pending = false, dirty = false, last = 0;
  const request = () => {
    if (!pending && dialog.open) { pending = true; onFrame(paint); }
  };
  const repaint = () => { dirty = true; request(); };
  new ResizeObserver(repaint).observe(stage);

  function paint(now) {
    pending = false;
    if (!dialog.open || !scene) return;
    const { site, inside, view } = scene;
    const width = stage.clientWidth, height = stage.clientHeight;
    if (!width || !height) return;
    if (!gl && hooks.createGl) {
      try { gl = hooks.createGl(canvas, repaint); }
      catch { /* The mark and the written description remain available. */ }
    }
    if (!gl) return;
    if (dirty) {
      const frame = inside ? hallFrame(view.id, view.type, site.cracked ?? [], width, height)
        : gateFrame(site, hooks.world(), width, height, hooks.light(site.at, width, height));
      if (!inside) scene.gate = frame;
      gl.draw(frame, now / 1000);
      dialog.classList.add('keeper-hall--lit');
      dirty = false;
      last = now;
    } else if (scene.crossing !== undefined) {
      const t = Math.min(1, Math.max(0, now - scene.crossing) / 930);
      if (t >= 1) { show(site, scene.pass, true); return; }
      stage.style.opacity = String(Math.min(1, (1 - t) * 4));
      gl.draw(crossingFrame(scene.gate, t), now / 1000);
      last = now;
    } else if (now - last >= 1000 / 30) {
      gl.render(now / 1000);
      last = now;
    }
    if (hooks.motion) request();
  }

  function show(site, pass = null, inside = false) {
    const view = hallReading(site, inside, pass);
    scene = { site, pass, inside, view };
    stage.style.opacity = '';
    dialog.dataset.hall = view.id;
    dialog.dataset.room = inside ? 'inside' : 'gate';
    el('place').textContent = site.poi.name;
    el('title').textContent = view.title;
    el('foe').textContent = view.foe;
    el('story').textContent = view.story;
    el('clue').textContent = view.clue;
    el('mark').setAttribute('d', MARK_PATH[view.id] ?? 'M2 17H18 M4 13H16 M6 9H14 M8 5H12');
    el('seals').replaceChildren();
    if (pass) {
      for (const mark of ASPECT_IDS) {
        const broken = site.cracked.includes(mark);
        const seal = document.createElement('span');
        seal.dataset.seal = mark;
        seal.classList.toggle('broken', broken);
        seal.textContent = mark;
        seal.setAttribute('aria-label', `${mark} seal ${broken ? 'broken' : 'whole'}`);
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 20 20');
        const path = document.createElementNS(svg.namespaceURI, 'path');
        path.setAttribute('d', MARK_PATH[mark]);
        svg.append(path);
        seal.prepend(svg);
        el('seals').append(seal);
      }
    }
    watch.hidden = !(pass && inside);
    watch.open = false;
    watch.querySelector('p').textContent = pass?.watch ?? '';
    advance.textContent = view.action;
    advance.disabled = view.locked;
    el('pack').hidden = !!pass || !inside;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector('.keeper-hall__copy').scrollTop = 0;
    el('title').focus({ preventScroll: true });
    repaint();
  }

  function close() {
    scene = null;
    dialog.close();
  }
  function choose(fight) {
    const { site, pass, inside } = scene;
    if (pass) {
      // Watching remains safe. Leaving after the watch records that answer.
      const result = hooks.choose(fight ? 0 : inside ? 1 : 2);
      if (result.refused) { el('clue').textContent = result.refused; return; }
    }
    close();
    if (!pass && fight) hooks.challenge(site);
    else hooks.refresh();
  }
  advance.addEventListener('click', e => {
    if (!scene || advance.disabled) return;
    // A double click on the door must never be taken for a challenge.
    if (scene.inside) { if (e.detail <= 1) choose(true); return; }
    if (scene.crossing !== undefined) { show(scene.site, scene.pass, true); return; }
    hooks.enter();
    if (hooks.motion && scene.gate) {
      scene.crossing = performance.now();
      advance.textContent = 'Skip entrance';
      request();
    } else show(scene.site, scene.pass, true);
  });
  el('back').addEventListener('click', () => choose(false));
  dialog.addEventListener('cancel', e => { e.preventDefault(); choose(false); });
  el('pack').addEventListener('click', () => {
    const { site } = scene;
    close();
    hooks.pack(site);
  });
  return { show, setQuality(profile) { gl?.setQuality(profile); repaint(); } };
}
