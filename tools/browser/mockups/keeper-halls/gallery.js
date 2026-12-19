// Classic script so the studies also open directly from disk.
(() => {
  'use strict';
  const guardians = {
    stone: {
      label: 'Stone', name: 'Stone-keeper', country: 'Drownmoor',
      gate: 'The split drum',
      sealed: 'A round tower lists into the marsh. A single deep impact has split its door. The little strikes around it barely marked the stone.',
      reveal: 'The cracked slab tips forward. A hand catches it. What looked like the door is only the keeper’s shield.',
      clue: 'The dent hints at the way through. A single strike of 10 or more deals 50% extra damage.',
      after: 'The two halves of the slab lie apart. The pale line goes out, leaving a way down between the stones.',
      room: 'The ram house',
      inside: 'A siege ram hangs motionless on two chains. Opposite it, the same dent is hammered into a shield. Let the player examine the damage before stepping onto the marked stone.',
      niche: 'A squat arch leans against a flooded drum tower. The keeper fits so tightly that its shoulder stones seem to carry the roof.',
      statue: 'A hand on the lintel',
      sleep: 'A carved figure appears to be holding up the keep. The line around its shield leads straight into the masonry.',
      wake: 'Dust runs from the joints. The keeper pulls out the slab it was supporting and the whole arch drops an inch.',
      camera: 'Leave space above both shoulder pillars. As the slab comes up, pull back just enough to keep the rim in shot. The wanderer still stands below its knee.',
      alt: 'a grey stone giant with two pillar shoulders and a slab shield',
    },
    thorn: {
      label: 'Thorn', name: 'Thorn-keeper', country: 'Pale Reach',
      gate: 'The winter chapel',
      sealed: 'A live thorn tree grows through the frozen chapel. Red berries pick out a narrow seam in a door that has healed over.',
      reveal: 'First the branches part. Then a second pair moves inside the arch. Those are antlers.',
      clue: 'Every cut in the door closes except the one that still bleeds. The keeper regains 8 health each turn while free of Bleed.',
      after: 'The roots loosen their grip and the door stays open. Leave the tree standing so the chapel is still recognisable from the road.',
      room: 'The root chapel',
      inside: 'The aisle has grown shut around an empty altar. Follow the blood-red berries to a patch of bark that won’t heal. At the far end, the branches turn to face you.',
      niche: 'The antlers of the keeper interlock with the boughs of a living arch. Even in the snow it has fruit.',
      statue: 'A winter effigy',
      sleep: 'The tree and the shrine share one silhouette. A carved mask rests between two branches, almost lost among the thorns.',
      wake: 'The roots stay in the stone as the antlers pull free. A thorn spear unthreads itself from the wall.',
      camera: 'Keep the full spread of the antlers in frame. Turn the pale mask toward the light, with red berries behind it to show how far the spear reaches.',
      alt: 'a pale masked giant in green with antlers and a woven shield',
    },
    iron: {
      label: 'Iron', name: 'Iron-keeper', country: 'Ashen Waste',
      gate: 'The chained foundry',
      sealed: 'Two furnace towers breathe through narrow slits. The bars between them glow at every hammer blow. The player hears the keeper long before they see it.',
      reveal: 'The chains go slack. The grate lifts past a pair of boots, then a shield the size of the doorway. The helm is still in shadow.',
      clue: 'Heat gets through the armour. A red seam running through the grate hints at Burn and spells.',
      after: 'The furnaces go cold. The chains hang slack, the mark splits and the same ruin is open for exploration.',
      room: 'The silent armoury',
      inside: 'Six empty suits of armour stand along the walls. As you step onto the inlaid line, the seventh turns. Its shield alone is taller than any of the others.',
      niche: 'A single forge arch shelters the keeper. Hot iron in the joints lights the underside of the shield and gives away the danger at night.',
      statue: 'The cast sentinel',
      sleep: 'A shield, a hood and a heavy hammer are cast into the face of a furnace. The iron mark is the only warm part.',
      wake: 'Orange light leaks through the casting. The first sound is the hammer tearing loose of the wall.',
      camera: 'Drop beside the wanderer’s boots. Hold the shield in the foreground and let the furnace outline the helm. Ease back on the hammer lift so the blow stays readable.',
      alt: 'a giant in blackened plate with a tower shield and hammer',
    },
    stair: {
      label: 'Stair-warden', name: 'Stair-warden', country: 'The cliff stair',
      gate: 'The door in the cliff',
      sealed: 'Three marks over a blind arch tell you who holds the stair. Each fallen keeper cracks its own mark here. Any two make the door part.',
      reveal: 'Watch gives a safe glimpse through the ward. The Warden is already there, one foot braced on the stair. Only Go down commits you.',
      clue: 'The third keeper is optional. Breaking its seal costs the Warden 44 starting health and weakens the last intact mark it can wear.',
      after: 'The hammer remains by the open stair. No figure returns to the cliff, and no second door interrupts the descent.',
      room: 'The first landing',
      inside: 'The stair sinks out of the light. Two broken marks lie at your feet. The Warden fills the landing below, shield braced against the rock. Watch ends here. Go down starts the fight.',
      niche: 'The Warden fills the arch cut into the cliff. Three marks sit just above its helm. A traveller can read the lock from several hexes away.',
      statue: 'The cliff has a face',
      sleep: 'The last statue on the road is the Warden itself, its shield mortared into the stair. Broken marks remain visible above it.',
      wake: 'Only when you choose Go down does the cliff shed its outer skin. The Warden steps out, leaving a dark stair in the space it occupied.',
      camera: 'Keep the wanderer below the first step. The rise to the landing adds height again. Frame the helm below the phase bar, with the three seals on the left post.',
      alt: 'the blue-armoured Stair-warden with a long shield, crested helm and hammer',
    },
  };

  const ideas = {
    today:  { code: 'Now', label: 'Current game', first: 'current' },
    arch:   { code: 'A', label: 'Sentry arch', first: 'niche' },
    gate:   { code: 'B', label: 'Behind the seal', first: 'sealed' },
    hall:   { code: 'C', label: 'Inner hall', first: 'inner' },
    relief: { code: 'D', label: 'Living stone', first: 'relief' },
    battle: { code: 'Cam', label: 'Battle camera', first: 'battle' },
  };
  const siteKeys = Object.keys(guardians);
  const proposals = ['arch', 'gate', 'hall', 'relief'];
  const outcomes = [
    'All three hold. Watch is safe. The stair is shut.',
    'One crack. Defeat either remaining keeper to open the stair.',
    'Any two open the stair. Go down faces a Warden at 220 health, with one mark still whole.',
    'All three marks are weak. The Warden starts with 176 of 220 health.',
  ];
  const states = {
    today: [['roadNow', 'Map'], ['current', 'Up close']],
    arch: [['roadA', 'Map'], ['niche', 'Approach']],
    gate: [['road', 'Map'], ['sealed', 'Gate'], ['watch', 'Reveal'], ['empty', 'After']],
    hall: [['road', 'Map'], ['sealed', 'Gate'], ['inner', 'Inside']],
    relief: [['roadD', 'Map'], ['relief', 'Dormant'], ['stir', 'Awake']],
    battle: [['before', 'Current'], ['battle', 'Low angle'], ['strike', 'Turn two'], ['move', '▶ Play']],
  };
  const $ = id => document.getElementById(id);
  const symbol = id => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>';
  const button = (key, label, selected, kind = 'pick') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset[kind] = key;
    b.setAttribute('aria-pressed', selected);
    b.innerHTML = label;
    return b;
  };
  const first = (items, key, fallback) => items.includes(key) ? key : fallback;
  const sheetKeys = ['ideas', 'sites', 'map', 'cameras'];
  let site, idea, phase, count, phone, sheet;
  const stair = () => site === 'stair';
  const views = (i = idea, id = site) => {
    if (i === 'battle' && id === 'stair') return [['before', 'Current'], ['battle', 'Ward'], ['strike', 'Seals'], ['later', 'Last watch'], ['move', '▶ Play']];
    return states[i];
  };
  const normalise = () => {
    phase = first(views().map(([key]) => key), phase, ideas[idea].first);
    if (stair() && phase === 'empty' && count < 2) count = 2;
    if (phase === 'move' || idea !== 'battle') phone = false;
  };
  function readHash() {
    const [s, i, p, c, display, mode] = location.hash.slice(1).split('/');
    site = first(siteKeys, s, 'iron');
    idea = first(Object.keys(ideas), i, 'gate');
    phase = p || (i ? ideas[idea].first : 'watch');
    count = Number(first(['0', '1', '2', '3'], c, '2'));
    phone = display === 'phone';
    sheet = first(sheetKeys, mode, '');
    normalise();
  }
  function url() {
    const hash = '#' + [site, idea, phase, count, phone ? 'phone' : 'wide', ...(sheet ? [sheet] : [])].join('/');
    if (location.hash !== hash) {
      try { history.replaceState(null, '', hash); }
      catch { location.hash = hash; }
    }
  }
  function file(id, i, p, narrow = false) {
    let name = p;
    if (id === 'stair' && ['gate', 'hall'].includes(i)) {
      const n = i === 'hall' ? 2 : count;
      const marks = {
        road: ['road', 'road1', 'road2', 'road3'],
        sealed: ['sealed', 'one', 'two', 'three'],
        watch: ['watch0', 'watch1', 'watch', 'watch3'],
        empty: ['empty', 'empty', 'empty', 'empty3'],
      };
      name = marks[p]?.[n] || p;
    }
    return 'views/' + id + '-' + name + (narrow && p !== 'move' ? '-phone' : '') + '.webp';
  }
  function caption(id, i, p) {
    const g = guardians[id];
    const which = views(i, id).find(([key]) => key === p)?.[1] || 'Encounter';
    return [g.name, ideas[i].label, which.replace('▶ ', '')].join(' · ');
  }
  function alt(id, i, p) {
    const g = guardians[id];
    const description = {
      niche: 'The wanderer approaches ' + g.alt + ' under a roof of stone.',
      watch: 'The gate opens onto ' + g.alt + ' towering over the wanderer.',
      sealed: g.sealed,
      empty: g.after,
      inner: g.inside,
      relief: g.sleep,
      stir: g.wake,
      battle: 'A ground-level view of ' + g.alt + ' with the combat controls visible.',
      strike: g.camera,
    };
    return caption(id, i, p) + '. ' + (description[p] || (p.startsWith('road') ? 'A wide view of the site and the surrounding roads.' : g.country + '.'));
  }

  function textFor(g) {
    const isStair = stair();
    const road = phase.startsWith('road');
    switch (idea) {
      case 'today':
        return ['The open approach', isStair
          ? 'A figure marks the cliff stair from the outset. You can see the Warden before the seals have meant anything to you.'
          : 'The keeper stands on a hex beside a ruin. At map scale the silhouette reads much like another roaming enemy.',
        'What’s worth keeping', isStair
          ? 'The player can find the stair early, Watch without danger and come back when the way opens.'
          : 'The player can see the danger before choosing to fight. Victory opens a ruin they can still explore.',
        'These are reference views with the map interface hidden.'];
      case 'arch':
        return ['The sentry arch', g.niche, road ? 'From the road' : 'On approach',
          road ? 'A single bright mark is easy to find. The two lights show which side of the arch is open.'
               : 'The giant is still until the wanderer steps close. Then the helm follows you. Walking past is safe.',
          'The smallest build. You trade away the surprise of seeing the giant for the first time.'];
      case 'gate': {
        const scene = {
          road: ['From the road', isStair ? 'Read the three marks from the path. Their order here is just one possible run.' : 'The mark on the door matches one on the cliff. Keep both visible on the map from the first day.'],
          sealed: [isStair ? 'Reading the lock' : 'A clue in the door', g.clue],
          watch: [isStair ? 'Watch' : 'A safe first look', isStair && count < 2
            ? 'Watch lets you see through the ward. The Warden waits beyond two chains of light. Each of the first two fallen keepers lifts one chain.'
            : g.reveal],
          empty: ['After victory', g.after],
        }[phase];
        const trade = isStair ? 'The examples break Stone first, then Thorn. Any pair works.'
            : 'One door per keeper. Keep the threat rating on the approach and reserve combat for a deliberate Fight.';
        return [g.gate, g.sealed, ...scene, trade];
      }
      case 'hall':
        return [g.room, g.inside, isStair ? 'At the threshold' : 'A moment to prepare',
          isStair ? 'Show the first landing through the gate only after the player chooses Watch. The two broken seals here are an example.'
                  : 'Make this a single space. Read the clue, change your kit, then challenge the keeper or walk away. The full ruin waits beyond it.',
          'The most work. Save it for the Warden if the three extra rooms would slow repeat runs.'];
      case 'relief':
        return [g.statue, g.sleep, phase === 'stir' ? 'When it moves' : 'An early warning', phase === 'stir' ? g.wake
          : 'The mark pulses once on approach. Inspecting reveals the name and threat. Only a deliberate challenge wakes the figure.',
          'The strongest surprise. Keep the threat symbol visible so a new player can tell a guardian from decoration.'];
      case 'battle': {
        const step = {before: 'Current camera', battle: isStair ? 'The ward' : 'Ground level', strike: isStair ? 'The three seals' : 'The next turn', later: 'The last watch', move: 'The camera drop'}[phase];
        const detail = phase === 'before' ? 'The existing angle gives the two fighters similar weight in the picture. Use the next view to compare the same fight.'
          : phase === 'move' ? 'Start high enough to read the room. Drop to the wanderer’s boots and let the guardian turn into the light. Settle before the first choice. The clip plays without the HUD.'
          : phase === 'later' ? 'The shield falls and the light changes. When the Warden copies the player’s last act, the intent must still be easy to read.'
          : phase === 'strike' && isStair ? 'One mark is still whole. Leave the seals visible behind the Warden as it takes up Iron.'
          : 'Place the intent beside the head and the name near the feet. Keep the wanderer visible on the left, even on a phone.';
        return [isStair ? 'Six wanderers high' : 'Five wanderers high', g.camera, step, detail,
          'Aim for this height on screen. Keep the view steady while choosing cards. Offer a skip and a still frame for reduced motion.'];
      }
    }
  }
  const toggle = $('toggle');
  const film = $('film');
  const zoom = $('zoom');
  const picture = $('picture');
  const zoomArt = zoom.querySelector('img');
  // Keep the controls and the gate in sight at the same time.
  const narrow = matchMedia('(max-width: 974px)');
  function placeSeals() {
    if (narrow.matches) document.querySelector('.art').append($('seals'));
    else $('story').before($('seals'));
  }
  narrow.addEventListener('change', placeSeals);
  placeSeals();
  function drawSheet() {
    const choose = (id, i, p) => {
      const isStrip = sheet === 'ideas' || sheet === 'map';
      const title = isStrip ? ideas[i].label : guardians[id].name;
      const sup = isStrip ? ideas[i].code : symbol(id);
      const path = file(id, i, p, phone && sheet === 'sites');
      const b = button('', '<img width="1440" height="900"><span><b>' + sup + '</b>' + title + '<i aria-hidden="true">↗</i></span>', false);
      b.removeAttribute('aria-pressed');
      b.firstChild.alt = alt(id, i, p);
      b.firstChild.src = path;
      b.onclick = () => {
        site = id; idea = i; phase = p;
        if (sheet !== 'sites') phone = false;
        sheet = '';
        show();
        $('enlarge').focus({preventScroll: true});
        $('focus').scrollIntoView({block: 'nearest'});
      };
      return b;
    };
    const group = $('sheet');
    $('sheetNote').textContent = {
      ideas: 'For the ' + guardians[site].name + '. Choose a scene to see how the approach works.',
      map: 'The inner hall uses the sealed gate on the map. Check how much of the path each design covers.',
      sites: ideas[idea].label + ' across all four sites. Choose a guardian for a closer look.',
      cameras: 'Four low angles with the combat HUD. Choose a fight to see the camera drop or switch to phone.',
    }[sheet];
    group.classList.toggle('portrait', phone && sheet === 'sites');
    for (const b of document.querySelectorAll('[data-sheet]')) b.setAttribute('aria-pressed', b.dataset.sheet === sheet);
    if (sheet === 'ideas') group.replaceChildren(...proposals.map(i => choose(site, i, ideas[i].first)));
    if (sheet === 'map') group.replaceChildren(...['today', 'arch', 'gate', 'relief'].map(i => choose(site, i, states[i][0][0])));
    if (sheet === 'cameras') group.replaceChildren(...siteKeys.map(id => choose(id, 'battle', 'battle')));
    if (sheet === 'sites') group.replaceChildren(...siteKeys.map(id => choose(id, idea, views(idea, id).some(([p]) => p === phase) ? phase : ideas[idea].first)));
  }
  function illustrate(play) {
    const moving = phase === 'move';
    const src = file(site, idea, phase, phone);
    $('enlarge').hidden = moving;
    film.hidden = !moving;
    $('focus').classList.toggle('phone', phone);
    $('focus').classList.toggle('camera', idea === 'battle');
    const paired = phone && phase !== 'before';
    $('focus').classList.toggle('paired', paired);
    $('reference').hidden = !paired;
    if (paired) {
      const before = $('reference').querySelector('img');
      before.src = file(site, 'battle', 'before', true);
      before.alt = guardians[site].name + ' with the current battle camera on a phone.';
      $('phoneLabel').textContent = 'Low angle · ' + (phase === 'battle' ? 'Opening' : views().find(([key]) => key === phase)[1]);
    }
    picture.src = src;
    picture.alt = alt(site, idea, phase);
    if (moving) {
      film.poster = src;
      film.src = src.replace('.webp', '.webm');
      film.setAttribute('aria-label', guardians[site].name + ' camera drop, silent');
      if (play) film.play().catch(() => {});
    }
    if (zoom.open) {
      zoomArt.src = src;
      zoomArt.alt = picture.alt;
      $('legend').textContent = caption(site, idea, phase) + (phone ? ' · Phone' : '');
    }
  }
  function show(play = false) {
    const focus = document.activeElement;
    const parent = focus.parentElement;
    const pick = focus.dataset.pick;
    normalise();
    url();
    const g = guardians[site];
    const current = ideas[idea];
    const battle = idea === 'battle';
    const isGate = idea === 'gate';
    film.pause();
    document.body.dataset.site = site;
    toggle.innerHTML = sheet ? symbol('back') + 'Back to study' : symbol('grid') + 'Compare ideas';
    $('focus').hidden = !!sheet;
    $('overview').hidden = !sheet;
    $('sites').replaceChildren(...siteKeys.map(id => button(id, symbol(id) + guardians[id].label, id === site)));
    if (sheet) drawSheet();
    else {
      illustrate(play);
      $('directions').replaceChildren(...Object.entries(ideas).map(([i, value]) => {
        const thumb = file(site, i, i === 'battle' ? 'move' : value.first);
        return button(i, '<img src="' + thumb + '" alt="" width="260" height="110"><span><b>' + value.code + '</b>' + value.label + '</span>', i === idea);
      }));
      $('moments').replaceChildren(...views().map(([p, text]) => button(p, text, p === phase)));
      $('device').hidden = !battle || phase === 'move';
      $('device').textContent = phone ? 'Desktop' : 'Phone';
      $('device').setAttribute('aria-label', phone ? 'Show desktop layout' : 'Show phone layout');
      $('toBattle').hidden = battle;
      $('direction').textContent = idea === 'today' ? g.country : battle ? 'Battle camera' : current.code + '  /  ' + current.label;
      $('favourite').hidden = !(stair() ? idea === 'hall' : isGate);
      const text = textFor(g);
      ['title', 'idea', 'scene', 'detail', 'cost'].forEach((key, i) => { $(key).textContent = text[i]; });
      $('seals').hidden = !isGate || !stair();
      $('outcome').textContent = outcomes[count];
      $('counts').replaceChildren(...outcomes.map((_, n) => button(n, n, n === count)));
    }
    if (parent && pick !== undefined && !parent.closest('[hidden]')) {
      const b = Array.from(parent.children).find(node => node.dataset.pick === pick);
      if (b && b !== focus) b.focus({preventScroll: true});
    }
  }
  function select(container, fn) {
    $(container).addEventListener('click', e => {
      const node = e.target.closest('button[data-pick]');
      if (!node) return;
      fn(node.dataset.pick);
      show(phase === 'move' && container === 'moments');
    });
  }
  select('sites', id => {
    site = id;
    if (sheet === 'cameras') { idea = 'battle'; phase = 'battle'; }
    if (sheet === 'cameras' || sheet === 'sites') sheet = '';
  });
  select('directions', i => {
    idea = i;
    phase = ideas[i].first;
    phone = i === 'battle' && matchMedia('(max-width: 705px)').matches;
  });
  select('moments', p => {
    if (phase === 'move') phone = matchMedia('(max-width: 705px)').matches;
    phase = p;
  });
  select('counts', n => {
    count = Number(n);
    if (phase === 'empty' && count < 2) phase = 'sealed';
  });
  $('device').onclick = () => { phone = !phone; show(); };
  $('toBattle').onclick = () => {
    idea = 'battle';
    phase = 'move';
    show(true);
    film.focus({preventScroll: true});
  };
  toggle.onclick = () => { sheet = sheet ? '' : idea === 'battle' ? 'cameras' : 'ideas'; show(); };
  for (const b of document.querySelectorAll('[data-sheet]')) b.onclick = () => { sheet = b.dataset.sheet; show(); };
  function step(delta) {
    const stills = views().map(([p]) => p).filter(p => p !== 'move');
    phase = stills[(stills.indexOf(phase) + delta + stills.length) % stills.length];
    show();
  }
  $('previous').onclick = () => step(-1);
  $('next').onclick = () => step(1);
  $('enlarge').onclick = () => { zoom.showModal(); illustrate(false); };
  $('reference').onclick = () => { phase = 'before'; show(); $('enlarge').click(); };
  zoom.querySelector('.close').onclick = () => zoom.close();
  zoom.onclick = event => { if (event.target === zoom) zoom.close(); };
  zoom.onkeydown = event => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      step(event.key === 'ArrowRight' ? 1 : -1);
    }
  };
  window.addEventListener('hashchange', () => { if (zoom.open) zoom.close(); readHash(); show(); });
  readHash();
  show();
})();
