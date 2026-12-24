/**
 * Everwake entry point.
 * The error reporter is installed first and everything else is loaded
 * dynamically, so a failure in any later module is shown on screen.
 */
import { installErrorReporter, isLoadFailure } from './core/errorReporter.js';

const report = installErrorReporter({
  panel: document.getElementById('error-panel'),
  list: document.getElementById('error-list'),
  dismiss: document.getElementById('error-dismiss'),
});

/** The loading screen (index.html): moved on at each stage of starting, put away once the map and art are ready. */
const loading = window.everwakeLoading ?? { to() {}, done() {}, art() {}, audio() {}, fail() {} };
/** Starting went wrong: code that never came is asked for again (index.html `lost`); anything else is shown. */
function startupFailed(err) {
  if (loading.lost && isLoadFailure(err)) {
    console.error('[Everwake] Code did not load', err);
    loading.lost();
    return;
  }
  loading.fail();
  report(err, 'Startup failed');
}
/** Let the loading bar be drawn before a long piece of work that holds the page. */
const breathe = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
/** Where this game keeps its things. A playtest's (`access`: world/zones.js) are never the player's own. */
const storageOf = (access) => access?.preview ? (access.storage ? access.storage() : window.sessionStorage) : window.localStorage;
/** Resolved once the game is up. */
let begun;
const hasBegun = new Promise((r) => { begun = r; });

async function boot() {
  // Every other module the start-up comes to, asked for at once: one at a time, each waits a trip to the server of its
  // own, some forty in a row. (Whatever goes wrong with one is told where it is used, below.)
  Promise.allSettled([
    import('./ui/firstTime.js'), import('./ui/hints.js'), import('./ui/hintText.js'), import('./render/tiltView.js'),
    import('./render/tiltRenderer.js'), import('./ui/worldFx.js'), import('./ui/collapseText.js'), import('./systems/mechanisms.js'),
    import('./ui/mechanismText.js'), import('./render/collapseMarks.js'), import('./systems/collapse.js'), import('./render/mapFxArt.js'),
    import('./render/gait.js'), import('./systems/landShift.js'), import('./systems/sanctuaryPrep.js'), import('./systems/hearts.js'),
    import('./ui/momentCard.js'), import('./ui/pickups.js'), import('./render/figurePlace.js'), import('./render/glTerrain.js'), import('./render/wandererLook.js'),
    import('./ui/caveVeil.js'), import('./world/interiorGen.js'), import('./render/landmarkStore.js'), import('./render/landmarkSites.js'),
    import('./render/atlasChart.js'), import('./systems/threat.js'), import('./ui/fieldNote.js'), import('./render/horizon.js'),
    import('./ui/musicPanel.js'), import('./ui/sceneBanner.js'), import('./data/pois.js'), import('./ui/bearings.js'), import('./ui/atlas.js'),
    import('./systems/keepers.js'), import('./systems/deck.js'), import('./systems/wanderer.js'), import('./systems/ledger.js'),
    import('./systems/saga.js'), import('./ui/sagaText.js'), import('./data/ledger.js'), import('./ui/crossingVeil.js'), import('./ui/prologue.js'),
    import('./ui/newWorldPanel.js'), import('./data/wanderer.js'), import('./ui/journalAgenda.js'), import('./ui/mapKeys.js'),
    import('./ui/wildsongPanel.js'), import('./ui/wildsongText.js'), import('./ui/keeperHall.js'),
    import('./render/wonderArt.js'), import('./render/wonderView.js'), import('./ui/frameMeter.js'),
  ]);
  loading.to(0.1, 'Waking the land…');
  // Preload 2D art (required) and SFX/ambience audio (optional) in parallel with startup.
  Promise.all([import('./core/assetPreload.js'), import('./world/zones.js')]).then(([{ artUrls, audioUrls, preloadBatch, artCame, noteArt }, { reachAccess }]) => {
    const allArt = artUrls();
    let kept = null;
    try { kept = storageOf(reachAccess()); } catch { /* site data is blocked: the art is waited for each time */ }
    let artLoadedTotal = 0;
    const runArt = (urls) => {
      const base = artLoadedTotal;
      loading.art(base / allArt.length, `${base} / ${allArt.length}`);
      preloadBatch(urls, {
        concurrency: 6,
        onProgress({ loaded }) {
          const doneNow = base + loaded;
          loading.art(doneNow / allArt.length, `${doneNow} / ${allArt.length}`);
        },
      }).then((res) => {
        artLoadedTotal = base + res.loaded;
        if (res.failed === 0) {
          loading.art(1, 'Ready', { done: true });
          noteArt(kept, allArt);
        } else {
          const note = navigator.onLine === false
            ? `Offline (${res.failed} missing)`
            : `${res.failed} failed — try again`;
          loading.art(artLoadedTotal / allArt.length, note, { onRetry: () => runArt(res.failedUrls) });
        }
      });
    };
    // It has all come here before: straight in, and the host is asked whether any of it has changed once the game is up.
    if (artCame(kept, allArt)) {
      loading.art(1, 'Ready', { done: true });
      hasBegun.then(() => preloadBatch(allArt, { concurrency: 3 }));
    } else runArt(allArt);

    const allAudio = audioUrls();
    loading.audio(0, `0 / ${allAudio.length}`);
    preloadBatch(allAudio, {
      concurrency: 3,
      retries: 1,
      onProgress({ loaded, total }) {
        loading.audio(loaded / total, `${loaded} / ${total}`);
      },
    }).then((res) => {
      loading.audio(res.loaded / res.total, res.failed === 0 ? 'Ready' : `${res.loaded} / ${res.total}`, { done: res.failed === 0 });
    });
  }).catch(startupFailed);
  const tuning = await import('./data/expeditionTuning.js');
  const { createFrameGate } = await import('./core/frameGate.js');
  const { atFrameEnd, onFrame } = await import('./core/frameTurn.js');
  const { inKeep, keepersOf, sealedFoe, sealsOf, wardenHealth } = await import('./systems/keepers.js');
  const { createQualityController, createFrameGovernor, QUALITY_MODES } = await import('./core/quality.js');
  const WAKESTORM_WARN = tuning.WAKESTORM.warn;
  const [
    { attachCanvasSurface },
    camera,
    { hexToScreen, screenToHex, visibleHexes },
    { drawGrid },
    { createZoneWorld, harbourOpen, reachAccess, playtestKept },
    { normalizeSeed, randomSeed, seedToNumber },
    { TERRAIN },
    { hexEquals, hexNeighbors, hexDistance },
    { attachPointerInput },
    { createHud, describeSelection },
    { createWorldPanel },
    { createGame, createTurnSystem, setOut, isWaiting, departFirst },
    { planRoute, planTowards },
    { createTravel, stepDelay },
    { decideTap, nextLegTowards },
    text,
    clockText,
    { createMapPanel },
    { nodeState, planApproach },
    gatherText,
    { poiState },
    poiText,
    { createLogPanel },
    { enemyIntent, inSanctuaryWard },
    enemyText,
    { ENEMY_TYPES },
    combatText,
    { createSanctuaryPanel },
    contextActions,
    { inventoryView, fillDebugGear },
    itemText,
    { createInventoryPanel },
    { buyUpgrade, upgradeView },
    { lastReport, returnYield, terrainSightOf },
    expeditionText,
    { parseSave, gameSummary, glance, isLater, serializeGame },
    saveSlot,
    saveText,
    savePanels,
    wakeText,
    { planningCost, routeEstimate, homeEstimate, bandAt, bandIndexAt, bandIndexOf, wakeOf },
    { createWakeBar },
    battleFlow,
    battleText,
    { createBattlePanel },
    { tierBoundaries, tierDefOf },
    { fillDebugPouch, pouchList, pouchCapacityOf, spareOffer },
    pouchText,
    { craft, craftView, dropAtSanctuary },
    craftText,
    { createEventPanel },
    eventText,
    { optionsOf, resolveOption, eventContextOf },
    { sceneEvent, scenePick, spoilsKindOf },
    { DEBUG_EVENTS },
    { hashInts },
    { pickContextOf },
    relicText,
    { attunedOf, insightNow },
    anomalies,
    anomalyText,
    leads,
    fieldBearings,
    leadText,
    { createGameOutput, createMusic, createSfx, recordings, battleTrackOf, createSeaScore },
    { moodOf },
    { groundOf, terrainOn, toolsOf },
    research,
    researchText,
    glide,
    { weatherOf },
    weatherText,
    weatherArt,
    { wakestormOf },
    wakestormText,
    { wayOnScreen },
    { isPassOpen },
    huntText,
    { isCalm, countriesKnown },
    { countryDef },
    questText,
    gearNews,
    { createAmbience, thunderDelayMs, reachWeather, thundery },
    { quake, quakeFor, quakeOfFall, rumble, rumbleOf, stormFlash },
    fallArt,
    { weaponVerb, equippedIn, countOf },
    { createEnemyWalks },
    interior,
    interiorText,
    { findPath },
    { drawInteriorMarks, pruneBursts },
    { drawInteriorEyes, steadyEyes },
    { eyesInDark, EYES_WARY },
  ] = await Promise.all([
    import('./render/canvasSurface.js'),
    import('./render/camera.js'),
    import('./render/gridView.js'),
    import('./render/gridRenderer.js'),
    import('./world/zones.js'),
    import('./world/seed.js'),
    import('./data/terrain.js'),
    import('./world/hex.js'),
    import('./ui/pointerInput.js'),
    import('./ui/hud.js'),
    import('./ui/worldPanel.js'),
    import('./core/game.js'),
    import('./systems/movement.js'),
    import('./systems/travel.js'),
    import('./ui/moveIntent.js'),
    import('./ui/travelText.js'),
    import('./ui/clockText.js'),
    import('./ui/mapPanel.js'),
    import('./systems/gathering.js'),
    import('./ui/gatherText.js'),
    import('./systems/pois.js'),
    import('./ui/poiText.js'),
    import('./ui/logPanel.js'),
    import('./systems/enemies.js'),
    import('./ui/enemyText.js'),
    import('./data/enemies.js'),
    import('./ui/combatText.js'),
    import('./ui/sanctuaryPanel.js'),
    import('./ui/contextActions.js'),
    import('./systems/items.js'),
    import('./ui/itemText.js'),
    import('./ui/inventoryPanel.js'),
    import('./systems/progression.js'),
    import('./systems/expedition.js'),
    import('./ui/expeditionText.js'),
    import('./systems/persistence.js'),
    import('./systems/saveSlot.js'),
    import('./ui/saveText.js'),
    import('./ui/savePanels.js'),
    import('./ui/wakeText.js'),
    import('./systems/wake.js'),
    import('./ui/wakeBar.js'),
    import('./systems/battleFlow.js'),
    import('./ui/battleText.js'),
    import('./ui/battlePanel.js'),
    import('./world/tiers.js'),
    import('./systems/pouch.js'),
    import('./ui/pouchText.js'),
    import('./systems/crafting.js'),
    import('./ui/craftText.js'),
    import('./ui/eventPanel.js'),
    import('./ui/eventText.js'),
    import('./systems/events.js'),
    import('./systems/sites.js'),
    import('./data/debugEvents.js'),
    import('./core/rng.js'),
    import('./systems/rewards.js'),
    import('./ui/relicText.js'),
    import('./systems/waystones.js'),
    import('./systems/anomalies.js'),
    import('./ui/anomalyText.js'),
    import('./systems/leads.js'),
    import('./systems/fieldBearings.js'),
    import('./ui/leadText.js'),
    import('./audio/music.js'),
    import('./audio/score.js'),
    import('./systems/tools.js'),
    import('./systems/research.js'),
    import('./ui/researchText.js'),
    import('./render/motion.js'),
    import('./systems/weather.js'),
    import('./ui/weatherText.js'),
    import('./render/weatherArt.js'),
    import('./systems/wakestorm.js'),
    import('./ui/wakestormText.js'),
    import('./render/tiltView.js'),
    import('./systems/relics.js'),
    import('./ui/huntText.js'),
    import('./systems/lords.js'),
    import('./data/countries.js'),
    import('./ui/questText.js'),
    import('./ui/gearNews.js'),
    import('./audio/ambience.js'),
    import('./ui/quake.js'),
    import('./render/fall.js'),
    import('./systems/inventory.js'),
    import('./render/enemyWalk.js'),
    import('./systems/interior.js'),
    import('./ui/interiorText.js'),
    import('./world/pathfinding.js'),
    import('./render/interiorMarks.js'),
    import('./render/interiorEyes.js'),
    import('./systems/interiorThreats.js'),
  ]);
  loading.to(0.45, 'Reading the old maps…');

  const canvas = document.getElementById('world-canvas');
  /** The next repaint the eyes in the dark asked for (render/interiorEyes.js). */
  let eyesTimer = null;

  // The main map is drawn with the tilted camera (render/tiltView.js, render/tiltRenderer.js; the
  // Map dialog stays flat); `?view=flat` draws it flat instead. The weather (systems/weather.js) is
  // drawn over it (render/weatherArt.js); `?weather=storm` (or clear, drizzle, rain, fog) holds the
  // look to one kind, visual only: what the weather does in play is still the real weather's.
  const params = new URLSearchParams(window.location.search);
  const viewParam = params.get('view');
  const tilted = viewParam !== 'flat';
  const weatherParam = weatherArt.SKY_LOOKS.includes(params.get('weather')) ? params.get('weather') : null;
  /** The weather drawn now: out in the wilds, the real weather, or the red sky of a Wakestorm coming (systems/wakestorm.js); at the sanctuary, clear. */
  const weatherNow = () => {
    if (weatherParam) return weatherParam;
    if (game?.ship?.shore===null) return game.ship.storm?'storm':'clear';
    if (game?.interior) return 'clear'; // (no weather under ground, and none drawn in a ruin: it is heard there)
    return skyNow();
  };
  /** The weather out in the open now, wherever the wanderer is: under ground it is still heard (audio/ambience.js). */
  const skyNow = () => {
    if (game?.expedition?.status !== 'active') return 'clear';
    return game.expedition.wakestorm && !game.expedition.wakestorm.struck ? 'wakestorm' : weatherOf(game).kind;
  };
  const preview = reachAccess()?.preview;
  const sailing = reachAccess()?.shore?.sailing;
  const boatMotion = reachAccess()?.shore?.boatMotion;
  const boatView = reachAccess()?.shore?.createBoatView?.();
  const shoreMap = reachAccess()?.shore?.createShoreMap?.();
  const voyageClock = reachAccess()?.shore?.createVoyageClock?.();
  if (preview) document.title = playtestKept() ? 'Everwake · Playtest' : 'Everwake · Local playtest';
  // Keep playtest progress and preferences in this tab, or in the playtest's own storage where it has
  // one. Never fall back to the player's normal slot, even if the browser blocks storage.
  const gameStorage = () => storageOf(reachAccess());
  let qualityStorage = null;
  try { qualityStorage = gameStorage(); } catch { qualityStorage = null; }
  // What this player has been shown already (ui/firstTime.js): hints once, scenes folded once met.
  // `?teach=1` starts as a newcomer (the browser checks), whatever this browser has seen. A playtest teaches like the
  // game does, from its own storage.
  const { createSeen } = await import('./ui/firstTime.js');
  const seen = createSeen(params.get('teach') === '1' ? null : qualityStorage, { all: !!reachAccess()?.showAll || params.get('all') === '1' });
  // Live or plain numbers on cards (ui/cardNumbers.js): the switch is on the sanctuary's Wanderer station.
  const { createCardNumbers } = await import('./ui/cardNumbers.js');
  const cardNumbers = createCardNumbers(qualityStorage);
  const numbersButton = document.getElementById('numbers-toggle');
  const syncNumbers = () => {
    if (!numbersButton) return;
    numbersButton.setAttribute('aria-pressed', String(cardNumbers.live));
    numbersButton.textContent = cardNumbers.live ? 'On' : 'Off';
  };
  syncNumbers();
  numbersButton?.addEventListener('click', () => { cardNumbers.set(!cardNumbers.live); syncNumbers(); });
  // First-time hints (ui/hints.js, ui/hintText.js): one note the first time each thing happens.
  const [{ createHints }, hintText] = await Promise.all([import('./ui/hints.js'), import('./ui/hintText.js')]);
  const hints = createHints({ seen });
  // The menu's teaching switches: show everything from the start, or teach again from the beginning.
  const showAllButton = document.getElementById('show-all');
  const syncShowAll = () => showAllButton?.setAttribute('aria-pressed', String(seen.showAll));
  syncShowAll();
  showAllButton?.addEventListener('click', () => {
    seen.setShowAll(!seen.showAll);
    if (seen.showAll) hints.clear();
    syncShowAll();
    refresh();
  });
  document.getElementById('teach-again')?.addEventListener('click', () => {
    seen.reset();
    seen.setShowAll(false);
    syncShowAll();
    refresh();
  });
  const qualityParam = params.get('quality');
  let applyQuality = () => {};
  const quality = createQualityController({
    storage: QUALITY_MODES.includes(qualityParam) ? null : qualityStorage,
    onChange: (prof) => applyQuality(prof),
  });
  if (QUALITY_MODES.includes(qualityParam)) quality.setMode(qualityParam);
  const tilt = tilted ? await import('./render/tiltView.js') : null;
  const tiltArt = tilted ? await import('./render/tiltRenderer.js') : null;
  loading.to(0.62, 'Raising the hills…');
  // Water, swaying trees and weather move unless the player prefers reduced motion.
  const motion = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // The weather's sound and the Wakestorm's (src/audio/ambience.js), made with the music below.
  let ambience = null;
  let sfx = null;
  const worldFx = await import('./ui/worldFx.js');
  // A place coming down behind the wanderer (systems/collapse.js): its words and its marks on the map.
  const collapseText = await import('./ui/collapseText.js');
  // Gates, a winch, a beast asleep (systems/mechanisms.js): their words.
  const { mechanismsOf } = await import('./systems/mechanisms.js');
  const mechanismText = await import('./ui/mechanismText.js');
  /** A hex inside, as the readout says it: what works there is first, else the floor, the room or the nook it is. */
  const insideHexText = (h, o) => mechanismText.describeMechanismHex(mechanismsOf(game), h, o)
    || interiorText.describeInsideHex(caveNow(), interior.chambersOf(game), h, { ...o, nooks: interior.nooksOf(game) });
  const { drawCollapseMarks } = await import('./render/collapseMarks.js');
  const { ringsOf } = await import('./systems/collapse.js');
  const mapFxArt = await import('./render/mapFxArt.js');
  const wonderArt = await import('./render/wonderArt.js');
  const { wonderView, hindLeap, hindPose } = await import('./render/wonderView.js');
  // How the wanderer carries itself on the move (render/gait.js): `weight` unless `?move=off|piece|weight|both` says otherwise.
  const gaitArt = await import('./render/gait.js');
  const moveParam = params.get('move');
  // Prototype dials: `?pace=` ms a hex on open ground, `?arc=` the piece's lift (render/gait.js moveDialsFrom).
  const moveDials = gaitArt.moveDialsFrom(window.location.search);
  const paceScale = moveDials.pace ? moveDials.pace / stepDelay(1) : 1;
  const paceOf = (moveCost, steps = 0) => stepDelay(moveCost, steps) * paceScale;
  const gaitOf = (style) => gaitArt.createGait(style, { arc: moveDials.arc, pace: 1000 / (paceOf(1) + glide.GLIDE_MARGIN_MS) });
  let gait = gaitOf(gaitArt.moveStyleFrom(window.location.search));
  // A hunted turn is shown in order: the wanderer lands, then the Hound comes after (render/chase.js). `?chase=<ms gap>`, `?chase=off`.
  const chaseArt = await import('./render/chase.js');
  const chaseDial = chaseArt.chaseDialFrom(window.location.search);
  if (moveParam !== null) {
    // With `?move=` in the address, a small switch cycles the styles, to compare them on a phone.
    const sw = document.createElement('button');
    sw.type = 'button';
    sw.className = 'move-switch';
    sw.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top, 0px) + 54px);transform:translateX(-50%);z-index:40;'
      + 'font:600 13px/1 system-ui,sans-serif;letter-spacing:.04em;padding:8px 14px;border-radius:999px;min-height:32px;'
      + 'background:rgba(16,23,20,.86);color:#e8dfc8;border:1px solid rgba(201,169,92,.55);';
    const label = () => { sw.textContent = `Move: ${gait.style}${moveDials.pace ? ` · ${moveDials.pace} ms` : ''}${moveDials.arc !== null ? ` · arc ${moveDials.arc}` : ''}`; };
    label();
    sw.addEventListener('click', () => {
      const all = gaitArt.MOVE_STYLES;
      gait = gaitOf(all[(all.indexOf(gait.style) + 1) % all.length]);
      const url = new URL(window.location.href);
      url.searchParams.set('move', gait.style);
      window.history.replaceState(null, '', url);
      label();
    });
    document.body.append(sw);
  }
  const { isStirred, stirredOf } = await import('./systems/landShift.js');
  const { weatherForecast } = await import('./systems/weather.js');
  const sanctuaryPrep = await import('./systems/sanctuaryPrep.js');
  const hearts = await import('./systems/hearts.js'); // Heartfall: the Hearts kept, and the socket
  /** Active world-space map pings and floating gain/hurt chips (render/mapFxArt.js). */
  let mapFx = [];
  let mapFxShown = false;
  let wonders = null;
  let leap = null;
  let songAir = false;
  let songAirShown = false;
  // A moment's title over the map (a new tier, the Wake crossing a band, a Wakestorm): it waits while a panel is up.
  const { createMomentCard } = await import('./ui/momentCard.js');
  // The Hound (systems/hound.js): its coming is held over the map until it is put away (ui/houndBeat.js), a moment's
  // title waiting behind it; then what it is is told once (the hint), and the Wake bar says it hunts you while it lives.
  const [houndSys, houndText, { createHoundBeat, createHuntedSign }] = await Promise.all([import('./systems/hound.js'), import('./ui/houndText.js'), import('./ui/houndBeat.js')]);
  /** Where the Hound's mark goes on the screen: on it, or at the edge of what the HUD leaves of the map (null: no Hound out on the land). */
  function houndOnScreen() {
    const at = houndSys.houndOf(game)?.position;
    if (!at || game.interior) return null;
    const { width, height } = surface.getSize();
    const view = mainView(width, height);
    const p = hexToScreen(view, at);
    const r = canvas.getBoundingClientRect();
    const top = document.querySelector('.hud-top')?.getBoundingClientRect().bottom ?? 0;
    return houndText.houndMark({ x: r.left + p.x, y: r.top + p.y - view.size * 0.35 }, { left: 0, top, right: width, bottom: hudBottom.getBoundingClientRect().top });
  }
  const houndBeat = createHoundBeat(document.getElementById('hound-beat'), {
    isBlocked: () => !!document.querySelector('dialog[open]'),
    locate: houndOnScreen,
    keys: window,
    onFrame: (fn) => requestAnimationFrame(fn),
    onOpen: () => { if (motion) navigator.vibrate?.([50, 110, 180]); },
    onClose: () => {
      momentCard.flush(); pickups.flush(); hints.once('hound', hintText.HINTS.hound);
      if (pendingAnswer) refresh();
    },
  });
  const huntedSign = createHuntedSign(document.getElementById('hunted-sign'), {
    // A press looks at the Hound (Recentre comes back to the wanderer).
    onPress: () => { const at = houndSys.houndOf(game)?.position; if (at && !game.interior) glideCamera(camera.centerOnHex(cam, at)); },
  });
  // Debug only: `?debug=hound` puts an expedition one step short of the Hound's coming (systems/hound.js primeHound):
  // the first step off sanctuary ground brings it. For filming and checking its arrival.
  const debugHound = new URLSearchParams(window.location.search).getAll('debug').includes('hound');
  // (…or is about to be: a scene or a pick that this refresh will open. A moment let out then would pass behind it.)
  const momentCard = createMomentCard(document.getElementById('moment'), { isBlocked: () => !!document.querySelector('dialog[open]') || sceneWaits() || houndBeat.open });
  const { createPickups } = await import('./ui/pickups.js');
  const fieldBlocked = () => crossingCave || game.battle || sceneWaits() || houndBeat.open || document.querySelector('dialog[open]');
  const pickups = createPickups(document.getElementById('pickups'), {
    isBlocked: fieldBlocked,
    onSound: (name, delay) => sfx?.play(name, delay),
  });
  // The spoils of a fight (a lord's trophy, a relic, gear it dropped) are held up until taken (ui/spoils.js), once
  // the fight's scene has closed and before the pick it pays; taken, they go to the Pack's button.
  const spoils = await import('./ui/spoils.js');
  const { createSpoilsPanel } = await import('./ui/spoilsPanel.js');
  const { isRelicKnown } = await import('./systems/relics.js');
  /** Trophies won since the Pack was last looked at (lords' types). Not saved: a reload forgets it. */
  const newTrophies = new Set();
  const spoilsPanel = createSpoilsPanel({
    packButton: document.getElementById('pack-button'),
    motion,
    isBlocked: () => !!document.querySelector('dialog[open]'),
    onSound: (sounds) => sfx?.playAll(sounds),
    onTaken: (spoil) => { if (spoil.kind === 'trophy' && game.progress.trophies?.includes(spoil.id)) newTrophies.add(spoil.id); },
    onDone: () => refresh(),
  });
  // Debug, and for filming: `everwakeSpoils('trophy', 'greymane')` (or 'relic', 'gear' and an id) holds that up with
  // no fight, and `?spoils=trophy:greymane` does once the map is first in view. Nothing in the game is changed.
  window.everwakeSpoils = (kind = 'trophy', id = 'greymane') => {
    const one = spoils.sampleSpoil(kind, id);
    if (!one) return false;
    spoilsPanel.queue([one]);
    spoilsPanel.flush();
    return true;
  };
  for (const named of new URLSearchParams(window.location.search).getAll('spoils')) {
    const [kind, id] = named.split(':');
    const one = spoils.sampleSpoil(kind, id);
    if (one) spoilsPanel.queue([one]);
  }
  // The tilted view's terrain is drawn with WebGL (render/glTerrain.js) where there is WebGL;
  // without it, or with `?view=tilt`, on 2D canvases as before. The overlays are the same either way.
  let gl = null;
  let glArt = null;
  /** Where the 3D figures stand (render/figurePlace.js), with the WebGL terrain. */
  let figureArt = null;
  if (tilted && viewParam !== 'tilt') {
    try {
      figureArt = await import('./render/figurePlace.js');
      glArt = await import('./render/glTerrain.js');
      gl = glArt.createGlTerrain(canvas, { motion, onRestore: () => surface.requestRepaint(), quality: quality.profile, weather: true });
    } catch (err) {
      console.warn('Everwake: drawing the map without WebGL.', err);
      gl = null;
    }
  }
  const tiltLayers = tilted && !gl ? tiltArt.createTiltLayers(canvas) : null;
  const { createFrameMeter } = await import('./ui/frameMeter.js');
  const meter = createFrameMeter({
    button: document.getElementById('fps-toggle'), display: document.getElementById('frame-meter'),
    quality, renderer: gl ? 'GL' : '2D', storage: qualityStorage, debug: params.getAll('debug').includes('fps'),
  });
  /** What the moving layers redraw from between full frames (tiltRenderer.drawTiltAmbient). */
  let tiltScene = null;

  // Debug only (G01): `?debug=walked` draws faint footprints on walked ground.
  const debugWalked = new URLSearchParams(window.location.search).getAll('debug').includes('walked');
  // Debug only (G11): `?debug=pouch` fills the battle pouch on a new game (POUCH.debugCards, up to
  // capacity), a testing aid beside the real sources (G12 loot, G13 crafting). Saved games are left alone.
  const debugPouch = new URLSearchParams(window.location.search).getAll('debug').includes('pouch');
  // Debug only: `?debug=gear` puts a few pieces of gear built with affixes in the pack of a new game
  // (systems/items.js DEBUG_GEAR): there is no loot for them yet.
  const debugGear = new URLSearchParams(window.location.search).getAll('debug').includes('gear');
  // Debug only (W06, in place of G14's `?debug=stamina`): `?debug=calm` puts the Wake back to 0 after
  // every turn and on loading, so flows about other things never meet its bands. Saves stay ones a
  // real game could make (the Wake is never above its peak), which the save checks require.
  const debugCalm = new URLSearchParams(window.location.search).getAll('debug').includes('calm');
  // Debug only: `?debug=wake` shows the Wake as exact numbers instead of in words (ui/wakeText.js).
  wakeText.setWakeExact(new URLSearchParams(window.location.search).getAll('debug').includes('wake'));
  // Debug only (W02): `?debug=event` opens the event panel on a sample event (data/debugEvents.js)
  // when the page opens, before the game has events of its own (W03). Nothing is applied: the
  // outcome lists what its effects would do, and the game is not changed or saved.
  const debugEvent = new URLSearchParams(window.location.search).getAll('debug').includes('event');
  function calmWake() {
    if (debugCalm && game?.expedition?.status === 'active') Object.assign(game.expedition, { wake: 0, wakeCarry: 0, hurtCarry: 0 });
  }
  function newGame(seed) {
    // A new game is out in the Outer Wilds on its first expedition at once: the wanderer is chosen before it
    // (ui/newWorldPanel.js). (A save from before still waiting at the sanctuary, core/game.js isWaiting, opens there.)
    const g = createGame(createZoneWorld(seed));
    if (debugPouch) fillDebugPouch(g);
    if (debugGear) fillDebugGear(g);
    return g;
  }

  // The seed is also kept in the URL (?seed=…) so the link can be shared.
  // The save (Task 13) is what a reload restores; a link naming another
  // world is offered on the start screen as a new world.
  function seedFromUrl() {
    const raw = new URLSearchParams(window.location.search).get('seed');
    if (raw === null) return null;
    const result = normalizeSeed(raw);
    return result.ok ? result.seed : null;
  }
  function writeSeedToUrl(seed) {
    const url = new URL(window.location.href);
    url.searchParams.set('seed', seed);
    window.history.replaceState(null, '', url);
  }

  // Game state (core/game.js): the world, the player (expedition state:
  // position and inventory; replaced when an expedition sets out), map memory (player persistent state: only
  // known/unknown is saved), world changes (gathered nodes, used
  // POIs), the journal (discoveries), the world clock, the log, the
  // expedition under way and permanent progress (insight, upgrades, reports). `world`, `player` and `memory` are
  // shorthands for the current game's parts, not separate state.
  let game, world, player, memory;
  // The wanderer's look (render/wandererLook.js) is drawn from the game in hand.
  const { setWandererLook, wandererColours } = await import('./render/wandererLook.js');
  // Going into a cave and coming out of one (ui/caveVeil.js), and the ground a fight inside is drawn on.
  const { createCaveVeil, caveCoverMs } = await import('./ui/caveVeil.js');
  const { caveArenaTile, ruinArenaTile } = await import('./world/interiorGen.js');
  function useGame(next) {
    game = next;
    voyageClock?.begin(document.hidden ? null : game.ship, performance.now());
    ({ world, player, memory } = next);
    setWandererLook(next.progress.wanderer);
    calmWake();
    if (debugHound && !world.harbour) houndSys.primeHound(next);
  }
  // Inside a cave or a ruin (systems/interior.js; `cave` below is either) the map shows the place's own small map in place of the land:
  // `spaceOf()` is what is drawn and tapped, `standing()` where the wanderer is in it.
  const caveNow = () => interior.insideLayout(game);
  const spaceOf = () => {
    const cave = caveNow();
    return cave ? { has: cave.has, tileAt: cave.tileAt, memory: game.interior.memory } : { has: world.has, tileAt: world.tileAt, memory };
  };
  const standing = () => game.interior?.position ?? player.position;
  const caveName = () => world.poiAt(game.interior.at).name;
  /** What kind of place the wanderer is inside: 'cave', 'ruin', or null on the map. */
  const insideKind = () => interior.insideKind(game);
  /**
   * How far the day's light is shut out inside (render/glTerrain.js `frame.inside`): most of it in a cave, so the
   * floor beyond the lantern still reads; a third in a ruin, whose roof is half gone.
   */
  const insideLight = () => (insideKind() === 'ruin' ? 0.32 : 0.6);
  /** The pace of a step inside: rock underfoot. */
  const INSIDE_MOVE_COST = 2;
  /** The lantern inside, where it is the light to see by (render/glFigures.js): it reaches as far as the wanderer sees. */
  const insideLamp = () => ({ reach: interior.sightInside(game), power: insideKind() === 'ruin' ? 1.1 : 1.7 });
  /** Steps taken inside caves (which foot a step sounds: a step there is not a turn). */
  let insideSteps = 0;
  /** A cave is being gone into or come out of (ui/caveVeil.js): nothing else is taken meanwhile. */
  let crossingCave = false;
  /** What is marked inside (render/interiorMarks.js): made on each refresh, drawn on every frame of the ambient loop. */
  let insideMarks = [];
  /** Bursts over the inside: a chamber opened, a nook claimed, the heart first seen (each waits for the map to be in view). */
  let markBursts = [];
  /** A place coming down, for its marks (render/collapseMarks.js): `collapseOf`, how near each hex is to falling, and the way out. Null when nothing falls. */
  let insideFall = null;
  /** The eyes shown last (render/interiorEyes.js steadyEyes): one thing in the dark does not flit from room to room. */
  let insideEyes = [];
  /**
   * The part of the map the HUD leaves (canvas px; render/camera.js insideFree), which the picture inside is composed
   * in and the way out's edge marker keeps to: measured when next wanted after a refresh (by then the HUD has been
   * laid out with what the refresh put in it), null until then.
   */
  let insideSafe = null;
  function safeInside() {
    if (insideSafe) return insideSafe;
    const box = canvas.getBoundingClientRect();
    const rectOf = (...els) => {
      const all = els.map((el) => (typeof el === 'string' ? document.querySelector(el) : el)?.getBoundingClientRect()).filter((r) => r && r.width);
      return all.length ? {
        left: Math.min(...all.map((r) => r.left)) - box.left, top: Math.min(...all.map((r) => r.top)) - box.top,
        right: Math.max(...all.map((r) => r.right)) - box.left, bottom: Math.max(...all.map((r) => r.bottom)) - box.top,
      } : null;
    };
    const stack = rectOf('.hud-bottom');
    // (The healing on a phone stands over the stack: css/inside.css.)
    if (stack) document.getElementById('app').style.setProperty('--stack', `${Math.round(stack.bottom - stack.top + 12)}px`);
    const bar = rectOf('#wake-bar');
    // (On a phone the readout is over the bar: a line of it is always allowed for, so the picture does not shift as it is said.)
    if (bar && getComputedStyle(document.getElementById('selection-readout')).order === '-1') bar.top -= 26;
    const at = camera.insideFree(box.width, box.height, {
      info: rectOf('.hud-info'), pack: rectOf('#pack-button', '#log-button', '#map-button'), zoom: rectOf('.hud-zoom'), bar, stack,
    });
    // (Where the mouth counts as in view: the map above the bottom stack.)
    insideSafe = { ...at.safe, free: at.free, foot: at.foot, seen: { left: 0, top: 0, right: box.width, bottom: Math.min(at.foot, at.free.bottom) } };
    return insideSafe;
  }
  window.addEventListener('resize', () => {
    insideSafe = null;
    // (A phone turned on its side is another picture: composed again, at the player's own zoom if they chose one.)
    if (game.interior) onFrame(() => onFrame(() => { insideSafe = null; insideFresh = true; refresh(); }));
    if (game.expedition?.wonder) onFrame(() => frameWonder(true));
  });
  /** Whether the heart of the place (`key`) was in sight at the last refresh: its first sight is a moment. */
  let heartSight = { key: null, seen: false };
  /** The readout's line as a place begins to come down: it stands alone, whatever else the turn brought, until the next one. */
  let fallNews = null;
  /** The readout's line for the heart's first sight: it heads the readout until the next tap. */
  let heartNews = null;
  /** When a panel was last seen over the map (ms): a burst waits until the panel has gone and slid away. */
  let panelSeenAt = 0;
  const BURST_AFTER_PANEL_MS = 380;
  const mapClearSince = (now) => {
    if (document.querySelector('dialog[open]')) panelSeenAt = now;
    return now - panelSeenAt;
  };
  const caveVeil = createCaveVeil(document.getElementById('cave-veil'), { motion: () => motion });
  const NOTHING = () => null;
  /** The ground of a fight inside the cave at `at`, as a world's `tileAt` about the fight's `origin` (ui/battlePanel.js). */
  const insideArena = (origin, at) => (insideKind() === 'ruin'
    ? (w) => ({ ...ruinArenaTile(w.q - origin.q, w.r - origin.r), site: at }) // (whose ruin: figurePlace.js builds its arena of that ruin's set)
    : (w) => caveArenaTile(w.q - origin.q, w.r - origin.r, (at.q * 73856093) ^ (at.r * 19349663)));
  // Saving (Task 13, systems/saveSlot.js): the saved world is loaded if it
  // can be. A damaged save is held (`damaged`) and never written over until
  // the player chooses on the recovery screen; meanwhile a throwaway world
  // sits behind it and nothing is saved. Without usable storage the game
  // runs unsaved and says so.
  loading.to(0.72, 'Finding your way back…');
  await breathe();
  const urlSeed = seedFromUrl();
  const opened = saveSlot.openStorage(gameStorage);
  const storage = opened.ok ? opened.storage : null;
  const saves = storage ? saveSlot.createSaveSlot(storage) : null;
  const slot = saves ? saves.read() : { status: 'unavailable', error: opened.error };
  /** What loading did to a voyage in the Reach (ui/saveText.js voyageNews): told once, as the game is continued. */
  let voyageNews = slot.status === 'ok' ? saveText.voyageNews(slot) : null;
  /** @type {{ raw: string, error: string, outdated: boolean } | null} `outdated`: whole, but from too old a version. */
  let damaged = slot.status === 'damaged' ? { raw: slot.raw, error: slot.error, outdated: !!slot.outdated } : null;
  /** A save from an older version, carried over (systems/saveCarry.js): told once, as the game is continued. */
  let carried = slot.status === 'ok' ? slot.carried ?? null : null;
  /** What the save status line says (ui/saveText.js describeSaveStatus). */
  let saveStatus = { state: 'none' };
  if (slot.status === 'unavailable') saveStatus = { state: 'unavailable', error: slot.error };
  else if (damaged) saveStatus = { state: 'held' };
  else if (slot.status === 'ok') saveStatus = { state: 'saved', turn: slot.game.clock.turn };
  // The great landmarks the wanderer nears are carved ahead of their being seen (render/landmarkStore.js).
  const [{ warmLandmarks }, { landmarkModel }] = gl ? await Promise.all([import('./render/landmarkStore.js'), import('./render/landmarkSites.js')]) : [{}, {}];
  const LANDMARK_AHEAD = 22; // hexes: they are sighted from up to 15 (data/sighting.js)
  const aheadOf = () => {
    if (gl && !game.interior) warmLandmarks(world.pois.filter((p) => (p.type === 'lair' || p.type === 'lookout' || p.type === 'waystone') && (hexDistance(p, player.position) <= LANDMARK_AHEAD || memory.isKnown(p)))
      .map((poi) => landmarkModel({ poi, left: 1 }).key));
  };
  const startPreview = preview && !damaged && slot.status !== 'ok';
  if (slot.status === 'ok') useGame(slot.game);
  else if (startPreview) useGame(preview(urlSeed ?? 'everwake'));
  else useGame(newGame(urlSeed ?? randomSeed()));
  aheadOf();
  writeSeedToUrl(game.seed);

  /** Deferred save flag: while auto-walking a route, save once the walk pauses or ends (and on page hide). */
  let savePending = false;
  /** Asks which game to keep when another tab has saved over this one's (set once its dialog exists). */
  let whichTab = null;
  const battleSaveLine = document.getElementById('battle-save');
  /** The page is on its way out for another tab's save: nothing more is written from here. */
  let leaving = false;
  if (startPreview) autosave();
  /** Save the game now (after every turn, setting out, an upgrade, a new world or an import). */
  function autosave({ verify = true } = {}) {
    savePending = false;
    if (!storage) return;
    if (damaged) { saveStatus = { state: 'held' }; return; }
    if (leaving) return;
    const r = saves.write(game, { verify });
    if (r.conflict) { saveStatus = { state: 'elsewhere' }; whichTab?.(); return; }
    saveStatus = r.ok ? { state: 'saved', turn: game.clock.turn } : { state: 'failed', error: r.error };
    // A save that would not load is a bug in the game, not in storage: show it.
    if (!r.ok && r.unloadable) report(new Error(r.error), 'Save refused');
    else if (!r.ok) console.warn(`Everwake: ${r.error}`);
  }
  function flushSave() {
    if (savePending) autosave({ verify: true });
  }
  window.addEventListener('pagehide', flushSave);
  document.addEventListener('visibilitychange', () => {
    voyageClock?.begin(document.hidden ? null : game.ship, performance.now());
    if (document.hidden) flushSave(); else seeOtherTab();
  });
  window.addEventListener('pageshow', (e) => { if (e.persisted) seeOtherTab(); });
  /**
   * Back at this tab after another has played on. With every turn here saved and the other's game this one a little
   * later, it is loaded without a word (as the browser does when it has dropped a page); else the player is asked.
   */
  function seeOtherTab() {
    const newer = saves && !damaged && !leaving ? saves.newer() : null;
    if (newer === null) return;
    const { state } = saveStatus; // (none: nothing begun here yet)
    if (state === 'none' || (state === 'saved' && !savePending && isLater(glance(serializeGame(game)), glance(newer)))) {
      leaving = true;
      window.location.reload();
    } else {
      saveStatus = { state: 'elsewhere' };
      whichTab?.();
    }
  }

  /** Is something waiting for the player's answer in the event panel: a scene, a pick, or a card found with the pouch full? */
  const sceneWaits = () => !!(sceneEvent(game) || scenePick(game) || spareOffer(game));

  // Every player action goes through this pipeline: validate, apply, advance
  // the clock, reactions (enemies, systems/enemies.js), visibility, log,
  // expedition tally, save. Invalid actions cost no turn and are not saved;
  // nothing happens while idle.
  // Reactions: the enemies (an enemy that reaches you starts a battle,
  // systems/battleFlow.js), then the player's condition (defeat at 0 health,
  // recovery on sanctuary ground): systems/combat.js.
  const turns = createTurnSystem({
    reactions: battleFlow.createCombatReactions(),
    onSave: (_g, res) => {
      voyageClock?.turn(document.hidden ? null : game.ship, performance.now());
      calmWake();
      if (travel.active && !res.ended && !res.interrupt && !game.battle && !sceneWaits()) {
        savePending = true;
      } else {
        autosave({ verify: true });
      }
    },
  });

  // UI/view state only: nothing here is game/world state and none is saved.
  // `preview` is a planned route awaiting confirmation; `noWay` marks a hex
  // that cannot be reached; `selected` is the hex the readout talks about;
  // `travelTarget` is the node a route is walking next to, or the site it heads for, if any;
  // `towards` (W07) is that site while the walk goes on in legs until it is in reach.
  const ui = { hovered: null, selected: null, showCoords: false, preview: null, noWay: null, travelTarget: null, towards: null, hunt: null };
  const chart = await import('./render/atlasChart.js');
  let destination = null;
  let readoutText = preview ? (playtestKept() ? 'Playtest · Saved on this device, apart from your main game.' : 'Local playtest · Progress stays in this tab.') : text.MOVE_HINT;
  /** Gear gained since the Pack was last looked at (ui/gearNews.js): item ids. Not saved: a reload forgets it. */
  const newGear = new Set();
  /** How many things the expedition has kept for good, as last shown, and the readout line that told of the latest. */
  let keptSeen = 0;
  let keptText = null;
  let cam = null; // created once the canvas has a size

  // W13: the terrain as the player meets it (the Raft and the Picks open deep water and mountains).
  const terrainOf = (h) => terrainOn(groundOf(game), h);
  // (Coordinates only with the Menu’s "Hex coordinates" setting on: otherwise a player reads where things lie from the sanctuary.)
  const songText = await import('./ui/wildsongText.js');
  const locationOptions = () => ({ coords: ui.showCoords, home: world.harbour ? 'Harbour' : 'Sanctuary' });
  const coastSight = h => {
    const sight = h && world.landmarkAt && memory.isKnown(h) ? world.landmarkAt(h) : null;
    // (A captain can mend Lantern Isle: what stands there is then no ruin.)
    return sight && game.ship ? reachAccess().shore.isleSight(game.ship, sight) : sight;
  };
  const labelOf = (h) => coastSight(h)?.name ?? songText.wonderName(game, h) ?? text.placeLabel(h, terrainOf(h), world.sanctuary, locationOptions());
  const describeHex = (h) => describeSelection(h, terrainOf(h), world.sanctuary, locationOptions());

  // Resource nodes as the player knows them: only on mapped hexes.
  const nodeInfo = (h) => (h && memory.isKnown(h) ? nodeState(game, h) : null);
  const liveNodeAt = (h) => { const s = nodeInfo(h); return s && s.left > 0 ? s : null; };
  // Points of interest likewise: a mapped POI is a discovered one, and so (W05) is a site sighted from afar.
  const poiInfo = (h) => {
    if (!h || (!memory.isKnown(h) && !memory.isSighted(h))) return null;
    const s = poiState(game, h);
    return s && isStirred(game, h) ? { ...s, stirred: true } : s;
  };
  // The same for the map's own repaints, each place worked out once: a frame asks after every hex in view, some several
  // times, and a drag is nothing but frames. Forgotten whenever something may have changed (an action, a refresh, another game).
  const lookups = [];
  function forMap(read) {
    const cache = new Map();
    lookups.push(cache);
    return (h) => {
      const key = h.q * 65536 + h.r;
      let s = cache.get(key);
      if (s === undefined) cache.set(key, s = read(h));
      return s;
    };
  }
  const poiDrawn = forMap(poiInfo);
  const nodeDrawn = forMap(nodeInfo);
  const anomalyDrawn = forMap((h) => anomalies.knownAnomalyAt(game, h));
  let drawnEnemies = null;
  let drawnSites = null;
  let drawnInterior = null;
  let drawnRim = null;
  let gatherable = [];
  let usable = [];
  // A step, a gate opening or a collapse can change these. Camera movement
  // only changes the projection of the same chambers and nooks.
  function interiorScene(cave, chambers, nooks) {
    return drawnInterior ??= {
      layout: cave, site: game.interior.at,
      chambers: (chambers ?? interior.chambersOf(game)).filter((c) => c.warded || cave.isWalkable(c.at)),
      nooks: (nooks ?? interior.nooksOf(game)).filter((n) => cave.isWalkable(n.at)),
      works: mechanismsOf(game), sky: skyNow(),
    };
  }
  function clearMapLookups() {
    for (const cache of lookups) cache.clear();
    drawnEnemies = drawnSites = drawnInterior = drawnRim = null;
  }
  /** A site sighted from afar whose ground is not mapped yet (W05): its POI state, or null. */
  const sightedInfo = (h) => (h && memory.isSighted(h) && !memory.isKnown(h) ? poiState(game, h) : null);
  const sightedAt = (h) => sightedInfo(h) ?? songText.wonderName(game, h);
  const describeSighting = (h, route = null) => {
    const name = songText.wonderName(game, h);
    return name ? [name, 'Wildsong', route].filter(Boolean).join(' · ') : poiText.describeSightedSite(sightedInfo(h), route);
  };
  /** Every such site, for the renderers (a few dozen at most). */
  const sightedSites = () => drawnSites ??= memory.sightedHexes().map(sightedInfo).filter(Boolean);
  // Enemies are mobile: known only while their hex is in sight.
  const enemyInfo = (h) => (h && memory.isVisible(h) ? game.enemies.at(h) : null);
  const { threatOf } = await import('./systems/threat.js');
  const enemyNoteFor = (h) => { const e = enemyInfo(h); return e ? enemyText.enemyNote(e, enemyIntent(game, e), threatOf(game, e)) : ''; };
  const { createFieldNote, fieldNote, terrainNote } = await import('./ui/fieldNote.js');
  const terrainNoteFor = (h) => (h && memory.isKnown(h)
    ? terrainNote(battleFlow.terrainBattleRules(world, h), terrainSightOf(game, h)) : '');
  const noteFor = (h) => {
    const sight = coastSight(h);
    if (sight) return ` · ${sight.line}`;
    return terrainNoteFor(h) + gatherText.nodeNote(nodeInfo(h)) + poiText.poiNote(poiInfo(h)) + songText.wonderNote(game, h) + enemyNoteFor(h);
  };
  const notes = createFieldNote(document.getElementById('field-note'), (h) => {
    if (falling || crossingCave || travel.active) return null;
    if (game.interior) {
      if (!game.interior.memory.isKnown(h)) return null;
      const line = insideHexText(h, { known: true, here: hexEquals(h, standing()) });
      const fall = collapseText.describeCollapseHex(interior.collapseOf(game), h);
      return { title: caveName(), line: [fall, line].filter(Boolean).join(' · ') };
    }
    return fieldNote(h, {
      memory, from: player.position, site: labelOf, ground: terrainOf, notes: noteFor,
      sighted: (at) => describeSighting(at),
    });
  });
  /** Enemies in sight, as the renderer draws them. */
  const visibleEnemies = () => drawnEnemies ??= game.enemies.list
    .filter((e) => e.health > 0 && memory.isVisible(e.position) && !inKeep(e))
    .map((e) => ({ id: e.id, position: e.position, type: e.type, health: e.health, maxHealth: e.maxHealth, intent: enemyIntent(game, e), elite: enemyText.rankId(e.elite) }));
  // What can be done right here (ui/contextActions.js): combat, consumables,
  // POIs, then resource nodes in reach; nothing while travelling.
  const contextOptions = () => contextActions.contextOptions(game, {
    travelling: travel.active,
    // W11: a selected hex other than your own can have a stone thrown at it.
    selected: ui.selected && !hexEquals(ui.selected, game.player.position) ? ui.selected : null,
    hunt: huntOption(),
  });
  /** The enemy selected farther off, with the way up to it shown (ui/moveIntent.js enemyTap): its card offers to walk there and set on it. */
  function huntOption() {
    // A site's guard selected with its site in reach: its card's sword starts that fight (no walk).
    const guard = ui.selected ? enemyInfo(ui.selected) : null;
    if (guard?.site && siteInReach(guard)) return { at: { q: ui.selected.q, r: ui.selected.r }, enemy: guard, away: hexDistance(player.position, ui.selected), steps: 0, wake: '', preview: null };
    const way = ui.preview;
    if (!way?.hunt || !ui.selected || !hexEquals(way.target, ui.selected) || way.path.length === 0) return null;
    const enemy = enemyInfo(ui.selected);
    if (!enemy) return null;
    return { at: way.target, enemy, away: hexDistance(player.position, way.target), steps: way.path.length, wake: routeText(way.path), preview: way };
  }
  /** What an enemy's card (ui/enemyText.js enemyCard) says of the fight with it. */
  const foeInfo = (e) => ({
    intent: enemyIntent(game, e), threat: threatOf(game, e),
    spoils: game.expedition?.status === 'active' ? spoilsKindOf(game, e) : null,
    pouch: pouchList(game).reduce((n, c) => n + c.charges, 0), sealed: sealedFoe(game, e),
  });
  /**
   * W11: the anomalies to draw among `cells`: field ground the player knows
   * (mapped, and a studied kind, a probed hex or a Glass Moth), and the
   * shimmer of each field whose heart is seen or sighted but not understood.
   */
  function anomalyView(cells, mapped) {
    const known = [];
    for (const h of mapped) {
      const f = anomalyDrawn(h);
      if (f) known.push({ at: h, kind: f.kind, dir: f.dir });
    }
    const shimmers = world.anomalies
      .filter((f) => (memory.isKnown(f.heart) || memory.isSighted(f.heart)) && !anomalyDrawn(f.heart))
      .map((f) => ({ at: f.heart }));
    // Heartfall: the waking ground of the Heart carried, and the ring it takes next turn (seen or not: it is behind you).
    const w = anomalies.wakingOf(game);
    const waking = [];
    const next = [];
    if (w) {
      for (const h of cells) {
        if (anomalies.isWaking(game, h)) waking.push({ at: h });
        else if (anomalies.wakesWithin(game, h, 1)) next.push({ at: h });
      }
    }
    return { known, shimmers, waking, next, wakingKind: w?.kind ?? null };
  }
  /** W12: open leads' circles (with the site once revealed) and the remains, for the renderers. */
  function leadView() {
    return {
      circles: [
        ...leads.openLeads(game).map((l) => ({ centre: l.centre, radius: l.radius, site: l.revealed ? l.at : null })),
        // A bearing's circle is gone once its field is in sight: the field is drawn for itself.
        ...fieldBearings.openBearings(game).filter((b) => !b.found).map((b) => ({ centre: b.centre, radius: b.radius, site: null })),
      ],
      // Every set of remains not yet taken back. (What you just dropped is seen there once you have fallen:
      // the newest set is the one a fall in progress has just left.)
      remains: leads.remainsOf(game).filter((r) => !falling || r.expedition < game.expedition.number).map((r) => r.at),
    };
  }
  const { buttonFor, actionFor } = contextActions;

  // Events (e.g. the Wake crossing into a band) from the most recent
  // successful action, appended to the readout that describes that action.
  let lastEvents = [];
  // The Wake crossed into a band (W06) since the bar last showed it: flash it once.
  let bandCrossed = false;
  // Keep the ending event until the last blow and any spoils have been shown.
  // It tells us how the player got home, or where to show the fall.
  let pendingEnd = null;
  let pendingAnswer = null;
  // The fall under way: { at, start, timing, from (the camera then), zoom (to go back to) }, else null.
  let falling = null;

  /** The Wakestorm felt (systems/wakestorm.js): its sounds (audio/ambience.js) and the ground shaking (ui/quake.js). */
  function feelWakestorm(events) {
    for (const e of events) {
      const kind = quakeFor(e);
      if (!kind || !ambience) continue;
      quake(document.getElementById('app'), kind, { motion, vibrate: (p) => navigator.vibrate?.(p) });
      if (e.type === 'wakestormWarned') ambience.inhale();
      else if (e.type === 'wakestormNear') ambience.near(e.left);
      else {
        ambience.exhale(!!e.shelter);
        stormFlash(document.getElementById('storm-flash'), { sheltered: !!e.shelter, motion });
      }
    }
  }

  /** A place coming down (systems/collapse.js): the ground shakes (ui/quake.js), and its beginning and its outrunning are moments. */
  function feelCollapse(events) {
    const app = document.getElementById('app');
    for (const e of events) {
      if (e.type === 'collapseBegins') { quake(app, 'warn', { motion }); sfx?.play('noticed'); }
      // (A ring that falls far behind is a tremor; one at your heels throws the screen about: ui/quake.js quakeOfFall.)
      else if (e.type === 'collapseFell') quake(app, quakeOfFall(interior.collapseOf(game)?.spare ?? null), { motion, vibrate: (p) => navigator.vibrate?.(p) });
      else if (e.type === 'collapseCaught') { quake(app, 'strike', { motion, vibrate: (p) => navigator.vibrate?.(p) }); sfx?.play('hurt'); }
    }
    if (events.some((e) => e.type === 'collapseBegins')) fallNews = collapseText.collapseReadout(events);
    else if (events.length) fallNews = null;
    momentCard.show(collapseText.collapseMoment(events));
  }

  /** How many things the expedition has kept for good (systems/expedition.js keptOf). */
  const keptCount = () => game.expedition?.tally?.kept?.length ?? 0;

  /**
   * What a turn sounds like out on the map, and the moment it holds, if any (ui/worldFx.js):
   * `was` is how things stood before it.
   */
  function tellTurn(action, events, was) {
    // A beast can attack on the winning step. The song is earned and
    // saved now. Hold its music, figures and words for the return to the map.
    const answer = game.battle && events.find((e) => e.type === 'wonderAnswered');
    if (answer) {
      pendingAnswer = answer;
      events = events.filter((e) => e !== answer);
      if (answer.gained) was = { ...was, kept: was.kept + 1 };
    }
    songs.notice(events);
    pickups.queue(events);
    // Gear the turn brought, out on an expedition (ui/gearNews.js): its sound, a title for a rare piece, and a mark in the Pack.
    // (A wonder answered as a fight began has left its gift already: it is held up with the answer, after the fight.)
    const gear = (was.active && game.expedition.status === 'active' ? gearNews.gearGained(was.gear, gearNews.gearCounts(game.player.inventory), events) : [])
      .filter((g) => g.id !== answer?.gift);
    for (const g of gear) newGear.add(g.id);
    // Show relic pickups and victory rewards once the scene closes.
    const won = spoils.spoilsOf(events, { gear, relics: game.player.relics, relicKnown: (id) => isRelicKnown(game, id) });
    spoilsPanel.queue(won);
    // (Gear held up sounds there, and is not titled over the map as well.)
    const told = won.some((w) => w.kind === 'gear') ? [] : gear;
    sfx?.playAll(worldFx.worldSounds(action, events, {
      gear: told.length,
      gearRarity: told[0]?.rarity ?? null,
      terrain: world.tileAt(game.player.position)?.terrain ?? null,
      turn: game.clock.turn,
      kept: keptCount() - was.kept,
      inBattle: was.inBattle,
      steps: action?.type === 'interiorMove' ? insideSteps++ : 0,
      inside: insideKind() ?? 'cave',
    }));
    // A tier is a first when no expedition before this one reached it (this one is in the history only once it has ended).
    const tier = events.find((e) => e.type === 'tierEntered');
    const before = game.expedition.status === 'active' ? game.progress.history : game.progress.history.slice(0, -1);
    // (The Hound's coming first: the turn's title waits behind it.)
    const houndCame = events.find((e) => e.type === 'houndCame');
    if (houndCame) houndBeat.show(houndText.houndArrival(houndCame, game.player.position));
    momentCard.show(worldFx.momentOf(events, { gear: told, firstTier: !!tier && before.every((r) => (r.deepest ?? 0) < tier.index) }));
    // Inside: what was opened or claimed goes out with a burst where its mark stood (render/interiorMarks.js).
    const cave = motion ? caveNow() : null;
    if (cave) {
      for (const e of events) {
        if (e.type === 'chamberEntered' && cave.chambers[e.chamber]) markBursts.push({ kind: e.heart ? 'heartOpen' : 'chamber', at: cave.chambers[e.chamber].at, start: null });
        else if (e.type === 'nookFound' && cave.nooks?.[e.nook]) markBursts.push({ kind: e.kind === 'light' ? 'light' : 'nook', at: cave.nooks[e.nook].at, start: null, cold: cave.kind !== 'ruin' });
      }
    }
    if (motion && !was.inBattle && !game.interior) {
      const added = mapFxArt.mapFxFromEvents(events, performance.now(), { playerAt: game.player.position });
      if (added.length) mapFx = [...mapFxArt.pruneMapFx(mapFx, performance.now()), ...added];
    }
  }

  /** Perform one action through the turn pipeline. */
  function act(action) {
    const was = { kept: keptCount(), inBattle: !!game.battle, active: game.expedition?.status === 'active', gear: gearNews.gearCounts(game.player.inventory) };
    const result = turns.perform(game, action);
    if (world !== game.world) ({ world, player, memory } = game);
    clearMapLookups();
    lastEvents = result.ok ? result.events : [];
    if (lastEvents.some((e) => e.type === 'wakeBand')) bandCrossed = true;
    feelWakestorm(lastEvents);
    if (result.ok) tellTurn(action, lastEvents, was);
    if (result.ok) feelCollapse(lastEvents);
    if (result.ok) for (const { key, hint } of hintText.hintsFor(lastEvents, game.battle)) {
      // (Below the stair the land doesn't wake, and there is no sanctuary to go home to: that note would mislead.)
      if (key !== 'wake' || !world.harbour) hints.once(key, hint);
    }
    // The Stair-warden has fallen: its last track comes in on the blow.
    if (lastEvents.some((e) => e.type === 'enemyDefeated' && e.guardian)) music.playWayDown();
    if (result.ok && result.ended) pendingEnd = lastEvents.find((e) => e.type === result.ended.outcome);
    return result;
  }

  // Each travel step is its own move action, and so its own turn.
  // A call can carry across a whole country. Walk only on known ground
  // and plan each leg as it comes into view.
  const legState = (to) => ({
    position: player.position, knows: memory.isKnown, enemyAt: enemyInfo, stepCost: planningCost(game),
    maxReach: songText.wonderName(game, to) ? Infinity : undefined,
  });
  const travel = createTravel({
    // (Inside a cave a walk is along its floor: systems/interior.js.)
    step: (to) => atSea() ? helm.step(to) : act({ type: game.interior ? 'interiorMove' : 'move', to }),
    onEvent: onTravelEvent,
    // Costly ground is slower to cross, and long walks speed up into a run (the glide keeps the same pace: playerMotion).
    delay: (at, steps) => atSea() ? sailing.pace(game.ship,steps,world) : paceOf(game.interior ? INSIDE_MOVE_COST : terrainOf(at)?.moveCost, steps),
    // W07: the walk never takes the step that would spend the last of your health past Breaking (§5.4).
    guard: (to) => atSea()?helm.guard(to):!game.interior && routeEstimate(game, [to]).deadly ? 'deadly' : null,
    // W07: a walk towards a sighted site goes on in legs, as the fog lifts, until the site is in reach.
    next: () => (atSea() || game.interior ? null : ui.towards ? nextLegTowards(groundOf(game), legState(ui.towards), ui.towards)?.path ?? null : guardLeg()),
  });

  /** The main map's view of the camera: flat, or tilted with `?view=tilt`. */
  function mainView(width, height) {
    if (!tilted) return camera.cameraToView(cam, width, height);
    const sp = spaceOf();
    // (Under ground the unknown is rock: it stands as high as the walls.)
    const unknownHeight=game.interior ? tilt.INSIDE_UNKNOWN_HEIGHT : game.ship ? 0 : undefined;
    return tilt.createTiltView(cam, width, height, tilt.makeHeightAt(sp.has, sp.tileAt, sp.memory,unknownHeight), sp.has);
  }

  // Larger-world pass: the token glides one hex at a time (render/motion.js). A move of one hex
  // starts a glide from where it was drawn last; anything longer (home, a waystone) snaps.
  let shownAt = { ...player.position };
  let walkGlide = null;
  /** The hex the player last stepped from (one away), so the 3D figure faces the way it walked; null after a jump. */
  let cameFrom = null;
  /** The glide under way at `now`: raw progress `t` and how far along its hex the token is, `k`; null when at rest. */
  function glideAt(now) {
    if (!walkGlide) return null;
    const t = glide.progress(walkGlide.start, walkGlide.duration, now);
    const crossing=walkGlide.crossing;
    if (t >= 1 && !(crossing?.through && (travel.active || !hexEquals(shownAt,standing())))) return null;
    return { from: walkGlide.from, to: walkGlide.to, t, k: glide.chain(glide.glideEase(walkGlide.kind, t), walkGlide.lead), hop: glide.hopOf(walkGlide.kind),
      ...(crossing?boatMotion.crossingAt(crossing,t):{}) };
  }
  /** The carriage at `now` (render/gait.js): repaints while its springs settle, and puts dust where a piece lands. */
  function poseNow(now, m, facing) {
    const pose = gait.sample(now, m, facing);
    if (!pose) return null;
    if (pose.settling && !m) surface.requestRepaint();
    if (pose.landed && !tilt?.isWaterTerrain(spaceOf().tileAt(pose.landed)?.terrain)) {
      mapFx = [...mapFxArt.pruneMapFx(mapFx, now), { kind: 'dust', at: { ...pose.landed }, start: now, duration: 420, colour: 'plain', seed: (pose.landed.q * 7 + pose.landed.r * 13) & 7 }];
      try { sky.requestRepaint(); } catch { /* the sky layer is made later in start-up */ }
    }
    return pose;
  }
  let lastBow;
  function playerMotion() {
    const now = performance.now();
    const at = standing();
    if (!hexEquals(shownAt, at)) {
      const step = hexDistance(shownAt, at) === 1;
      cameFrom = step ? shownAt : null;
      if (motion && step) {
        // A walk keeps moving: a step taken while the token still glides takes over from where it
        // is, at a steady pace until the walk's last hex (render/motion.js).
        const before = glideAt(now);
        const more = travel.active;
        const crossing=atSea()?boatMotion.makeCrossing(shownAt,at,travel.remaining[0],before,lastBow):null;
        walkGlide = {
          from: shownAt, to: { ...at }, start: now,crossing,
          kind: glide.glideKind(!!before, more),
          lead: before ? 1 - before.k : 0,
          duration: glide.glideMs(atSea() ? sailing.pace(game.ship,travel.walked,world) : paceOf(game.interior ? INSIDE_MOVE_COST : terrainOf(at)?.moveCost, travel.active ? travel.walked : 0), !!before || more),
        };
      } else { walkGlide = null; if (!step) gait.reset(); }
      shownAt = { ...at };
    }
    lastBow=atSea()?boatMotion.restTurn(game.ship):undefined;
    const m = glideAt(now);
    if (!m) { walkGlide = null; return null; }
    surface.requestRepaint();
    return m;
  }

  // An enemy whose model walks (the Hound) crosses from hex to hex on its feet (render/enemyWalk.js).
  const enemyWalks = createEnemyWalks();
  /** When the wanderer's glide lands (ms; 0 at rest), once this turn's step has been taken up. */
  const landsAt = () => { playerMotion(); return walkGlide ? walkGlide.start + walkGlide.duration : 0; };
  /** For a move the Hound makes this turn (render/chase.js `addMove`): how long until the wanderer lands, and until a walk's next step. */
  const chaseTimes = (now) => ({
    landIn: Math.max(0, landsAt() - now), gap: chaseDial.gap,
    nextIn: travel.active && walkGlide ? Math.max(0, walkGlide.start + walkGlide.duration - glide.GLIDE_MARGIN_MS - now) : null,
  });
  /** A fight that has just begun waits to open until the Hound's move has been shown (`fightHold`); its timer, and when it was first asked. */
  let fightWait = null;
  function fightHeld() {
    if (!motion || !chaseDial.on || game.interior) return false;
    const now = performance.now();
    const ms = chaseArt.fightHold(now, { shown: enemyWalks.shownBy(), landAt: landsAt(), since: fightWait?.since ?? now });
    clearTimeout(fightWait?.timer);
    fightWait = ms > 0 ? { since: fightWait?.since ?? now, timer: setTimeout(refresh, ms) } : null;
    return ms > 0;
  }
  /** The enemies in sight at `now`, those on the move with their `motion`; repaints while any is. */
  function enemiesNow(now) {
    const list = visibleEnemies();
    const walks = enemyWalks.sample(list, now, { pace: paceOf(1) + glide.GLIDE_MARGIN_MS, motion, chase: chaseDial.on ? chaseTimes(now) : null });
    if (!walks.size) return list;
    surface.requestRepaint();
    return list.map((e) => (walks.has(e.id) ? { ...e, motion: walks.get(e.id) } : e));
  }

  // Weather blend state: shared by both the WebGL weather pass (glWeather.js) and the 2D weather canvas.
  let skyKind = null; // the kind last drawn
  let skyFrom = null;
  let skyChanged = 0;
  const skyChanging = (now = performance.now()) => skyFrom !== null && (now - skyChanged) / 1000 < weatherArt.WEATHER_FADE;
  function weatherRenderState(now = performance.now()) {
    const kind = weatherNow();
    if (motion && skyKind !== null && kind !== skyKind) {
      skyFrom = skyKind;
      skyChanged = now;
    }
    skyKind = kind;
    if (skyChanging(now)) {
      return { kind: skyKind, from: skyFrom, fade: weatherArt.weatherFade((now - skyChanged) / 1000) };
    }
    skyFrom = null;
    return { kind: skyKind, from: null, fade: 1 };
  }

  const { createHorizon } = await import('./render/horizon.js');
  const horizon = createHorizon(() => surface.requestRepaint());
  let passageCoversMap=false;
  const surface = attachCanvasSurface(
    canvas,
    (ctx, width, height) => {
      // The waterline camera follows this same glide. Keep the position
      // up to date without drawing a second moving ocean behind the lens.
      if (passageCoversMap) { playerMotion(); return; }
      const view = mainView(width, height);
      // Inside a cave (systems/interior.js) the frame is the cave's: its rock and floor, what has been seen of it, and nothing of the land.
      const sp = spaceOf();
      const cave = caveNow();
      const at = standing();
      const cells = visibleHexes(view, width, height, sp.has);
      // Share one list with the figures, anomaly marks and fog. The terrain
      // and the advancing Wake still need the whole view, including the unknown.
      // Interior models use their own floor plan. There are no outdoor marks.
      const mapped = cave ? [] : cells.filter(memory.isKnown);
      let route = null;
      if (travel.active) route = { path: travel.remaining, mode: 'travel' };
      else if (ui.preview) route = { path: ui.preview.path, mode: 'preview' };
      const now = performance.now();
      songAir = false;
      const hind = hindPose(leap, now);
      if (hind) surface.requestRepaint();
      const frame = {
        horizon: cave ? null : horizon(world.countryAt(at), width, height),
        width, height, view, cells, weather: weatherNow() === 'wakestorm' ? 'storm' : weatherNow(), // a Wakestorm darkens the land as a storm does
        wakeBand: game.expedition?.status === 'active' ? bandIndexOf(game) : 0,
        turn: game.clock.turn, // the light of the day (render/dayLight.js)
        has: sp.has,
        tileAt: sp.tileAt,
        sanctuary: cave ? null : world.sanctuary,
        harbour: !!world.harbour,
        raft: !atSea() && toolsOf(game).includes('raft'), // the shallows are crossed on it too (render/figurePlace.js raftUnder)
        ui,
        // While the fall is shown (render/fall.js) the player is drawn where they fell, going down.
        player: falling ? falling.at : at,
        playerMotion: falling ? null : playerMotion(),
        playerCameFrom: cameFrom,
        playerPose: motion && !falling && gait.style !== 'off' ? (m, facing) => poseNow(now, m, facing) : null,
        playerFall: falling ? fallArt.fallPose(now - falling.start, falling.timing) : null,
        stepRim: travel.active || falling || atSea() ? [] : drawnRim ??= cave ? hexNeighbors(at).filter(cave.isWalkable)
          : hexNeighbors(at).filter((h) => groundOf(game).isWalkable(h) && !enemyInfo(h)),
        route,
        noWay: ui.noWay,
        fog: sp.memory,
        nodeAt: cave ? NOTHING : nodeDrawn,
        poiAt: cave ? NOTHING : poiDrawn,
        sighted: cave ? [] : sightedSites(),
        wonders, hind,
        drawWonders: wonders ? () => {
          songAir = wonderArt.drawWonderGrounds(ctx, view, wonders, { width, height, gl: !!gl, hind });
          if (songAir && !motion) wonderArt.drawWonderAir(ctx, view, wonders, width, height, 0, !!gl);
        } : null,
        anomalies: cave ? { known: [], shimmers: [], waking: [], next: [], wakingKind: null } : anomalyView(cells, mapped),
        leads: cave ? { circles: [], remains: [] } : leadView(),
        gatherable: falling || travel.active ? [] : gatherable,
        usable: falling || travel.active ? [] : usable,
        enemies: cave ? [] : enemiesNow(now),
        walked: debugWalked ? sp.memory.isWalked : null,
        // Under ground: the day's light mostly shut out, the unknown as rock, the lantern the light to see by, and 3D props inside.
        ...(cave ? { inside: insideLight(), unknownHeight: tilt?.INSIDE_UNKNOWN_HEIGHT, lamp: insideLamp(), interiorScene: interiorScene(cave) } : {}),
      };
      if (game.ship && boatMotion) {
        frame.horizon=boatView.horizon();
        if (gl) frame.ocean=boatView.ocean;
        frame.boat=boatMotion.vessel(game.ship,frame.playerMotion,sailing.maxHull(game.ship));
        if (gl) frame.outpost=shoreMap.prepare(game,frame);
        frame.wakeBand=frame.boat.wake/25;
        if (frame.boat.storm) frame.weather='storm';
        frame.boatWake=boatView.wake(frame.boat,now,motion);
        if (frame.boat.aboard) {
          frame.player=null;
          frame.ui={hovered:null,selected:null,showCoords:false};
          frame.route=frame.noWay=null;
        }
      }
      if (gl) {
        Object.assign(frame, figureArt.mapFigures(frame, mapped));
        if (frame.boat?.aboard) boatView.models(frame);
        // The terrain is filled a little past the screen's edge, so most repaints can keep its meshes (render/glTerrain.js).
        if (!cave) frame.wider = () => {
          const wide = visibleHexes(view, width, height, world.has, glArt.terrainPadding(view.size));
          return { cells: wide, clearings: figureArt.mapFigures({ ...frame, cells: wide, enemies: [], playerPose: null }).clearings };
        };
        gl.draw(frame, now / 1000, gl.hasWeather ? weatherRenderState(now) : null);
        tiltArt.drawTiltOverlays(ctx, frame, mapped);
      } else if (tilted) tiltScene = tiltArt.drawTiltGrid(ctx, frame, tiltLayers, now / 1000, motion, { sway: quality.profile.sway2d });
      else drawGrid(ctx, frame, cave ? null : mapped);
      if (frame.boat && boatView.draw(ctx,frame,game,route,ui,now,motion,!!gl)) surface.requestRepaint();
      if (game.ship?.shore) shoreMap?.draw(ctx,view,game,hexToScreen,!!gl);
      if (destination && !cave && !falling) {
        const way = wayOnScreen(view, at, destination.at);
        if (way) needle.style.transform = `rotate(${Math.atan2(way.x, -way.y)}rad)`;
        if (!atSea()) chart.drawBeacon(ctx, view, destination);
      }
      // Inside: the way out, unopened chambers, and unclaimed nooks where they have been seen (render/interiorMarks.js).
      // With motion they live on the sky canvas, which the ambient loop repaints; with reduced motion they stand still here.
      if (cave) {
        // A place coming down: rubble where it fell, cracks where it falls next (render/collapseMarks.js). As the marks: here
        // only with reduced motion, else on the sky canvas.
        if (!motion && insideFall) drawCollapseMarks(ctx, view, insideFall, { motion: false, place: spaceKey, figure: gl ? { from: at } : null });
        if (!motion) drawInteriorMarks(ctx, view, insideMarks, { motion: false, safe: safeInside(), arch: !gl, urgent: !!insideFall?.falling });
      }
      // Eyes in the dark where something waits beyond the light (systems/interiorThreats.js, render/interiorEyes.js); they blink on a timer of their own.
      const eyesWait = drawInteriorEyes(ctx, view, cave && !game.battle ? insideEyes : [], { now, motion, from: at, place: cave ? `${game.interior.at.q},${game.interior.at.r}` : null });
      clearTimeout(eyesTimer);
      if (eyesWait !== null) eyesTimer = setTimeout(() => surface.requestRepaint(), eyesWait);
      if (meter.tick) atFrameEnd(meter.tick);
    },
    report,
    { maxDpr: () => quality.profile.overlayMaxDpr },
  );

  const size0 = surface.getSize();
  cam = camera.centerOnHex(
    camera.createCamera({
      zoom: camera.initialZoom(size0.width, size0.height),
      bounds: camera.gridWorldBounds(world.radius),
    }),
    player.position,
  );
  if (shoreMap) cam=shoreMap.centre(cam,game,size0,tilted);

  // The 2D sky canvas over the map: used for map effects always, and for 2D weather whenever WebGL
  // weather (glWeather.js) is not active (?view=tilt, ?view=flat, or no WebGL). Painted
  // synchronously inside the ambient tick so stacked canvases never alternate across rAFs.
  const weatherCanvas = document.createElement('canvas');
  weatherCanvas.className = 'weather-canvas';
  weatherCanvas.setAttribute('aria-hidden', 'true');
  canvas.after(weatherCanvas);
  // While it has nothing on it, it is hidden: an empty layer over the whole screen is still blended over the map by a
  // phone's compositor for every frame the map draws. (Drawn on and shown in the same frame, so nothing flashes.)
  let skyHidden = false;
  const sky = attachCanvasSurface(
    weatherCanvas,
    (ctx, width, height) => {
      const now = performance.now();
      let bare = !!gl?.hasWeather;
      if (gl?.hasWeather) {
        // WebGL draws the weather itself; this canvas only draws the map effects.
        ctx.clearRect(0, 0, width, height);
      } else {
        const ws = weatherRenderState(now);
        const rainScale = quality.profile.rainScale;
        if (ws.from !== null && ws.fade < 1) {
          weatherArt.drawWeatherBlend(ctx, width, height, now / 1000, ws.from, ws.kind, ws.fade, { motion, rainScale });
        } else {
          weatherArt.drawWeather(ctx, width, height, now / 1000, ws.kind, { motion, rainScale });
        }
      }
      songAirShown = songAir && motion;
      const viewNow = (mapFx.length || songAirShown) ? mainView(width, height) : null;
      if (songAirShown) {
        bare = false;
        wonderArt.drawWonderAir(ctx, viewNow, wonders, width, height, now / 1000, !!gl);
      }
      mapFx = mapFxArt.pruneMapFx(mapFx, now);
      mapFxShown = mapFx.length > 0;
      if (mapFxShown) bare = false;
      if (mapFxShown) mapFxArt.drawMapFx(ctx, viewNow, mapFx, now);
      // Inside, the marks live (render/interiorMarks.js): the heart's beacon, a chamber's shimmer, a nook's twinkle,
      // the mouth's breath, and the bursts of what was opened (not started under a panel: they wait for the map).
      if (motion && game.interior && insideMarks.length + markBursts.length) {
        bare = false;
        markBursts = pruneBursts(markBursts, now);
        const inView = viewNow ?? mainView(width, height);
        if (insideFall) drawCollapseMarks(ctx, inView, insideFall, { now, motion: true, place: spaceKey, figure: glideAt(now) ?? { from: standing() } });
        drawInteriorMarks(ctx, inView, insideMarks, {
          t: now / 1000, now, motion: true, arch: !gl, urgent: !!insideFall?.falling, bursts: mapClearSince(now) > BURST_AFTER_PANEL_MS ? markBursts : [], safe: safeInside(), width, height,
        });
      }
      if (bare !== skyHidden) { skyHidden = bare; weatherCanvas.style.visibility = bare ? 'hidden' : ''; }
    },
    report,
    { maxDpr: () => quality.profile.weatherMaxDpr },
  );

  // Adaptive frame governor: in Auto mode, steps graphics quality down if frames are consistently slow.
  const governor = createFrameGovernor({
    onSlow: () => quality.stepDown(),
  });
  if (motion) {
    const ambientDue = createFrameGate();
    const skyDue = createFrameGate();
    const tick = (now) => {
      const prof = quality.profile;
      const kind = weatherNow();
      const changing = skyChanging(now);
      const slowSky = kind === 'fog' || kind === 'wakestorm';
      // WebGL ambient runs at ambientFps (or weatherFps when fast rain/storm is active);
      // 2D tilt fallback stays decoupled at tilt2dFps so weather never forces trees/water to 30 fps.
      const ambientFps = gl
        ? (gl.hasWeather && kind !== 'clear' && !slowSky ? Math.max(prof.ambientFps, prof.weatherFps) : prof.ambientFps)
        : prof.tilt2dFps;
      const need2dWeather = !gl?.hasWeather && (kind !== 'clear' || skyKind !== 'clear' || changing);
      const hasMapFx = mapFx.length > 0 || mapFxShown || songAir || songAirShown || !!game.interior;
      const wantSky = need2dWeather || hasMapFx;
      const skyFps = (need2dWeather && !slowSky) || hasMapFx ? prof.weatherFps : Math.min(prof.weatherFps, 15);

      const doAmbient = ambientDue(now, ambientFps);
      const doSky = wantSky && skyDue(now, skyFps);
      if (game.interior) mapClearSince(now); // (a burst inside waits for a panel to have gone: render/interiorMarks.js)
      if ((doAmbient || doSky) && !document.querySelector('dialog[open]')) {
        const t0 = performance.now();
        try {
          if (doAmbient && (gl || tiltArt?.tiltSceneMoves(tiltScene))) {
            if (gl) gl.render(now / 1000, gl.hasWeather ? weatherRenderState(now) : null);
            else tiltArt.drawTiltAmbient(tiltLayers, tiltScene, now / 1000);
            if (meter.tick) atFrameEnd(meter.tick);
          }
          if (doSky) {
            // Paint synchronously in this same rAF so the compositor never wakes twice per cycle.
            sky.paintNow();
          }
        } catch (err) {
          report(err, 'Render failed');
        }
        const workMs = performance.now() - t0;
        const targetFps = Math.max(doAmbient ? ambientFps : 0, doSky ? skyFps : 0) || ambientFps;
        // (The land itself is drawn at the end of the frame, once whoever asked: render/glTerrain.js. Its time is part of the work.)
        atFrameEnd(() => governor.record(now, workMs + (doAmbient && gl ? gl.paintMs : 0), 1000 / targetFps));
      }
      onFrame(tick);
    };
    onFrame(tick);
  }

  /** The world hex under a canvas point, or null if outside the map. */
  function hexAt(point) {
    if (atSea()) {
      const picked=boatView.pick(point);
      if (picked) return picked;
    } else if (game.ship?.shore) {
      const site=shoreMap?.pick(point,game.ship.shore);
      if (site) return site;
    }
    const { width, height } = surface.getSize();
    const view = mainView(width, height);
    const active = wonders?.grounds.find((w) => w.active);
    const h = wonderArt.wonderStepHit(view, active, point) ?? screenToHex(view, point.x, point.y);
    return spaceOf().has(h) ? h : null;
  }

  let lastPointer = null; // for refreshing hover after button zoom

  function setHovered(h) {
    const same = h === ui.hovered || (h && ui.hovered && hexEquals(h, ui.hovered));
    if (same) return false;
    ui.hovered = h;
    return true;
  }

  // Larger-world pass: a recentre that follows the player glides there (render/motion.js);
  // any other camera change (a pan, a zoom, a jump) cancels the glide.
  let camGlide = null;
  let camFollow = null;
  let followHeld = false;
  function glideCamera(target) {
    if (!motion) { updateCamera(target); return; }
    camGlide = { fromX: cam.x, fromY: cam.y, toX: target.x, toY: target.y, fromZoom: cam.zoom, toZoom: target.zoom, start: performance.now() };
    const tick = () => {
      if (!camGlide) return;
      const t = glide.easeInOut(glide.progress(camGlide.start, glide.CAMERA_GLIDE_MS, performance.now()));
      const g = camGlide;
      setCamera(camera.clampCamera({ ...cam, x: g.fromX + (g.toX - g.fromX) * t, y: g.fromY + (g.toY - g.fromY) * t, zoom: g.fromZoom + (g.toZoom - g.fromZoom) * t }));
      if (t < 1) onFrame(tick);
      else camGlide = null;
    };
    onFrame(tick);
  }

  function updateCamera(next) {
    camGlide = null;
    camFollow = null;
    arriving = null;
    setCamera(next);
  }

  // On a walk along a route the camera follows the token instead (render/motion.js): it closes on
  // the point the token is drawn at, a little behind it, and settles when the walk ends. Panning
  // by hand lets go of the walk (`followHeld`) until the next one starts.
  function followWalk() {
    if (camFollow) return;
    camGlide = null;
    const mine = { last: performance.now() };
    camFollow = mine;
    const tick = () => {
      if (camFollow !== mine) return;
      const now = performance.now();
      // Keep even the fastest ship within about half a mile of centre
      // so a small screen leaves water to steer into ahead of the bow.
      const lag=atSea()?Math.min(155,sailing.pace(game.ship,travel.walked,world)*.55):undefined;
      const share = glide.followShare(Math.min(64, now - mine.last),lag);
      mine.last = now;
      const m = glideAt(now);
      const to = centredOn(cam, m?.point ?? standing());
      const from = m && !m.point ? centredOn(cam, m.from) : to;
      const k = m ? m.k : 1;
      const target = camera.clampCamera({ ...cam, x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k });
      const dx = target.x - cam.x;
      const dy = target.y - cam.y;
      if (!travel.active && !m && Math.hypot(dx, dy) < 0.25) {
        camFollow = null;
        setCamera(target);
        return;
      }
      setCamera({ ...cam, x: cam.x + dx * share, y: cam.y + dy * share });
      onFrame(tick);
    };
    onFrame(tick);
  }

  function setCamera(next) {
    notes.clear();
    cam = next;
    hud.showZoom(cam);
    // (Inside, the marks on the sky canvas move with the map: render/interiorMarks.js.)
    if (game.interior || songAirShown) try { sky.requestRepaint(); } catch { /* the sky layer is made later in start-up */ }
    // The world moved under a stationary mouse: keep hover truthful.
    if (lastPointer) setHovered(hexAt(lastPointer));
    surface.requestRepaint();
  }

  const hudBottom = document.querySelector('.hud-bottom');

  // Close in on a newly opened clearing. Leave a deliberate zoom alone,
  // otherwise give back the previous scale when walking away or winning.
  let focus = null;
  function clearingCamera(c, fit = false, free = wonderSpace()) {
    const { width, height } = surface.getSize();
    return camera.wonderCamera(tilted ? tilt : null, c, width, height, {
      at: focus.at, country: focus.country, free, fit,
      heightAt: tilted ? tilt.makeHeightAt(world.has, world.tileAt, memory) : null,
    });
  }
  // Rotate around the clearing when framed. Its centre can be a long
  // way from the centre of the canvas, especially in landscape.
  function rotateMap(c, radians) {
    const turned = tilt.rotateTilt(c, radians);
    return focus && !focus.held && Math.abs(c.zoom - focus.zoom) < 0.001
      ? clearingCamera(turned, false, focus.free) : turned;
  }
  function frameWonder(resized = false) {
    if (focus?.game !== game) focus = null;
    const active = wonders?.grounds.find((w) => w.active);
    if (!active && !focus) return;
    const auto = focus && Math.abs((camGlide?.toZoom ?? cam.zoom) - focus.zoom) < 0.001;
    if (!active) {
      const before = focus.before;
      focus = null;
      if (auto && !game.interior && !falling && game.expedition.status === 'active') {
        glideCamera(centredOn({ ...cam, zoom: before }, standing()));
      }
      return;
    }
    if (game.battle || game.scene || travel.active || (focus && (!resized || !auto || focus.held))) return;
    const free = wonderSpace();
    if (focus && Object.keys(free).every((k) => Math.abs(focus.free[k] - free[k]) < 1)) return;
    focus = { game, country: active.country, at: active.at, before: focus?.before ?? cam.zoom, free };
    const target = clearingCamera(cam, true, free);
    focus.zoom = target.zoom;
    glideCamera(target);
  }
  // The guide can wrap, or the healing row appear, during a challenge.
  if (globalThis.ResizeObserver) {
    const refit = new ResizeObserver(() => { if (focus) frameWonder(true); });
    for (const sel of ['.hud-info', '#heal-actions', '.hud-bottom', '#wonder', '.hud-zoom']) refit.observe(document.querySelector(sel));
  }
  /**
   * Camera follow: recentre when the player nears the edge of the view, or
   * goes under the bottom stack (the hand bar, G04, is tall on phones).
   */
  function followPlayer() {
    if (camFollow || falling) return; // (a fall moves the camera itself)
    if (game.interior) { followInside(); return; }
    if (motion && (travel.active || atSea()) && !followHeld) { followWalk(); return; }
    const { width, height } = surface.getSize();
    const view = mainView(width, height);
    const c = hexToScreen(view, standing());
    const mx = Math.min(width * 0.4, Math.max(view.size * 2, width * 0.18));
    const my = Math.min(height * 0.4, Math.max(view.size * 2, height * 0.18));
    const under = height - hudBottom.getBoundingClientRect().top + view.size;
    const myBottom = Math.min(height * 0.45, Math.max(my, under));
    if (c.x < mx || c.x > width - mx || c.y < my || c.y > height - myBottom) {
      if (!camGlide) glideCamera(centredOn(cam, standing()));
    }
  }

  /** The camera `c` centred on hex `h` of the land; inside a cave or a ruin, composed on the place (insideComposed). */
  function centredOn(c, h) {
    if (game.interior) return insideComposed(c);
    if (focus && game.expedition.wonder && Math.abs(c.zoom - focus.zoom) < 0.001) return clearingCamera(c);
    return camera.centerOnHex(c, h);
  }

  // Inside, the picture is composed in what the HUD leaves (render/camera.js insideCamera): on the ground that is
  // known and the way ahead, not on the wanderer alone. A walk moves it once, softly, towards what it will show at its
  // end. A pan by hand is kept (`insideHeld`) until the wanderer walks out of the view, or Recentre; a zoom and a turn
  // are the player's for as long as they are inside.
  let insideHeld = false;
  /** The player has chosen a zoom of their own here: it is not fitted again. */
  let insideZoomed = false;
  /** The place was come into (or the window changed) and is to be composed once the HUD stands as it will. */
  let insideFresh = false;
  /** An arrival under way: the camera closing in from a wide view (render/camera.js ARRIVE), or null. */
  let arriving = null;
  function insideComposed(c) {
    const { width, height } = surface.getSize();
    const sp = spaceOf();
    const { free, foot } = safeInside();
    const way = travel.active ? travel.remaining : insideFall?.falling ? insideFall.way : [];
    return camera.insideCamera(tilted ? tilt : null, c, width, height, {
      at: standing(), radius: caveNow().radius, free, foot,
      heightAt: tilt ? tilt.makeHeightAt(sp.has, sp.tileAt, sp.memory, tilt.INSIDE_UNKNOWN_HEIGHT) : () => 0,
      points: camera.insideInterest({ layout: caveNow(), memory: sp.memory, at: standing(), opened: game.interior.opened, way, distance: hexDistance, neighbors: hexNeighbors }),
    });
  }
  /** `c` at the zoom and the slant the free space asks for, composed. */
  function insideFitted(c) {
    const { free } = safeInside();
    const squash = camera.insideSquash(free);
    return insideComposed({ ...c, squash, zoom: insideZoomed ? c.zoom : camera.insideZoom(free, squash) });
  }
  /** Whether the wanderer stands out of the free part of the view (or within `pad` hexes of its edge). */
  function insideStrayed(pad) {
    const { width, height } = surface.getSize();
    const view = mainView(width, height);
    const p = hexToScreen(view, standing());
    const { free, foot } = safeInside();
    const m = view.size * pad;
    return p.x < free.left + m || p.x > free.right - m || p.y < free.top + m || p.y > foot - m * 0.6;
  }
  function followInside() {
    if (camFollow || arriving) return;
    // With the player's own view, or reduced motion, the camera stays where it is until it must move.
    if ((insideHeld || !motion) && !insideStrayed(1)) return;
    insideHeld = false;
    if (!motion) { updateCamera(insideComposed(cam)); return; }
    camGlide = null;
    const mine = { last: performance.now(), vx: 0, vy: 0 };
    camFollow = mine;
    const tick = () => {
      if (camFollow !== mine) return;
      if (!game.interior) { camFollow = null; return; }
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - mine.last) / 1000));
      mine.last = now;
      const to = insideComposed(cam);
      if (!travel.active && !glideAt(now) && Math.hypot(to.x - cam.x, to.y - cam.y) < 0.2 && Math.hypot(mine.vx, mine.vy) < 2) {
        camFollow = null;
        setCamera(to);
        return;
      }
      const x = camera.dampTo(cam.x, to.x, mine.vx, dt);
      const y = camera.dampTo(cam.y, to.y, mine.vy, dt);
      mine.vx = x.vel;
      mine.vy = y.vel;
      setCamera({ ...cam, x: x.value, y: y.value });
      onFrame(tick);
    };
    onFrame(tick);
  }
  /** The arrival: the camera starts wide, over the dark, and `settle` closes it on the wanderer; `done` ends it at once. */
  function arriveInside() {
    const to = insideFitted(cam);
    // (Wide, and half way to the middle of the place, so it is seen how much dark there is.)
    const from = { ...to, zoom: to.zoom * camera.ARRIVE.wide, x: to.x * 0.5, y: to.y * 0.5 };
    const app = document.getElementById('app');
    const mine = {};
    arriving = mine;
    app.dataset.arriving = '';
    setCamera(from);
    const done = () => {
      delete app.dataset.arriving;
      if (arriving !== mine) return;
      arriving = null;
      setCamera(to);
    };
    const settle = () => {
      const start = performance.now();
      const tick = () => {
        if (arriving !== mine) { delete app.dataset.arriving; return; }
        const ms = performance.now() - start;
        if (ms > camera.ARRIVE.ms * 0.45) delete app.dataset.arriving; // (the HUD comes up as the camera comes to rest)
        if (ms >= camera.ARRIVE.ms) { done(); return; }
        setCamera(camera.arriveCamera(from, to, ms));
        onFrame(tick);
      };
      onFrame(tick);
    };
    return { settle, done };
  }
  /** How many places have been walked into: the crossing is told at length the first few times. */
  let crossings = 0;

  // Going into a cave, coming out of one, or loading a game inside one (systems/interior.js): the map turns to
  // the other space. The camera kept for the land is put by and taken up again; the cave has its own, closer in,
  // with the mouth at the foot of the screen. Called at the top of every refresh; nothing happens while the space is the same.
  let spaceKey = null;
  let spaceSynced = false;
  let landCam = null;
  function syncSpace() {
    const key = game.interior ? `${world.seed}:${game.interior.at.q},${game.interior.at.r}` : null;
    if (key === spaceKey) return;
    // A change of place nobody pressed a button for (a cave left be from its scene): out of the dark, plainly.
    // Not the first look at a loaded game, nor a fall, which has its own dark.
    if (spaceSynced && !crossingCave && !pendingEnd) caveVeil.flash();
    spaceSynced = true;
    travel.stop({ silent: true });
    Object.assign(ui, { hovered: null, selected: null, preview: null, noWay: null, travelTarget: null, towards: null, hunt: null });
    camGlide = null;
    camFollow = null;
    arriving = null;
    insideFall = null;
    insideEyes = [];
    fallNews = null;
    // The HUD inside is laid out for the place (css/inside.css).
    if (key) document.getElementById('app').dataset.inside = insideKind(); else delete document.getElementById('app').dataset.inside;
    if (key) {
      if (!spaceKey) landCam = cam;
      // (Composed at the end of this refresh, once the HUD stands as it will inside: showInside.)
      cam = camera.createCamera({ zoom: 1, bounds: camera.gridWorldBounds(caveNow().radius), squash: camera.INSIDE_SQUASH.wide });
      insideHeld = false;
      insideZoomed = false;
      insideFresh = true;
    } else {
      insideFresh = false;
      cam = camera.centerOnHex(landCam ?? cam, player.position);
      landCam = null;
    }
    spaceKey = key;
    // The marks inside are drawn on the sky canvas, which is not painted on its own out on the land: wipe the last of them.
    try { sky.requestRepaint(); } catch { /* the sky layer is made later in start-up */ }
    shownAt = { ...standing() };
    walkGlide = null;
    cameFrom = null;
    gait.reset();
    lastPointer = null;
    hud.showZoom(cam);
  }

  /**
   * An expedition has ended (systems/expedition.js): the player is already
   * at the sanctuary. Drop any route, say what happened, look at the
   * sanctuary and open the sanctuary screen with the report.
   */
  async function showEnded(via) {
    travel.stop({ silent: true });
    Object.assign(ui, { preview: null, travelTarget: null, towards: null, hunt: null, selected: null, noWay: null });
    if (inventoryPanel.isOpen) inventoryPanel.close();
    readoutText = clockText.describeEvents(lastEvents);
    updateCamera(camera.centerOnHex(cam, player.position));
    // The return is already saved. Only a live crossing waits for the stone to open.
    if (via === 'waystone') {
      sfx?.play('stoneLit');
      await crossing.waystone();
    }
    sanctuaryPanel.show();
  }

  /**
   * The player has fallen at `at` (render/fall.js): drawn there going down while the camera
   * closes in and the screen darkens, then the expedition's end is shown as usual (showEnded),
   * at the zoom the camera had, as the dark lifts. Nothing can be pressed meanwhile.
   */
  const fallVeil = document.getElementById('fall-veil');
  function showFall(at) {
    travel.stop({ silent: true });
    Object.assign(ui, { preview: null, travelTarget: null, towards: null, hunt: null, selected: null, noWay: null, hovered: null });
    if (inventoryPanel.isOpen) inventoryPanel.close();
    camGlide = null;
    camFollow = null;
    const timing = motion ? fallArt.FALL : fallArt.FALL_STILL;
    const centre = camera.centerOnHex(cam, at);
    falling = { at: { ...at }, start: performance.now(), timing, from: cam, zoom: cam.zoom };
    fallVeil.hidden = false;
    document.getElementById('app').dataset.falling = '';
    fallVeil.style.setProperty('--gloom', '0');
    fallVeil.style.setProperty('--dark', '0');
    const end = fallArt.fallLength(timing);
    const tick = () => {
      if (!falling) return;
      const ms = performance.now() - falling.start;
      setCamera(camera.clampCamera(fallArt.fallCamera(falling.from, centre, ms, timing)));
      fallVeil.style.setProperty('--gloom', String(fallArt.fallGloom(ms, timing)));
      fallVeil.style.setProperty('--dark', String(Math.min(1, Math.max(0, (ms - timing.dark) / timing.fade))));
      if (ms < end) { onFrame(tick); return; }
      // Dark: back to the zoom from before, and on to the sanctuary and the report.
      const zoom = falling.zoom;
      falling = null;
      delete document.getElementById('app').dataset.falling;
      cam = camera.clampCamera({ ...cam, zoom });
      showEnded();
      refresh();
      liftFallVeil(timing.fade);
    };
    onFrame(tick);
  }
  /** The dark after a fall lifts over `ms`, on the sanctuary screen. */
  function liftFallVeil(ms) {
    const start = performance.now();
    fallVeil.style.setProperty('--gloom', '0');
    const tick = () => {
      if (falling) return; // (a new fall has the veil)
      const t = Math.min(1, (performance.now() - start) / ms);
      fallVeil.style.setProperty('--dark', String(1 - t));
      if (t < 1) onFrame(tick);
      else fallVeil.hidden = true;
    };
    onFrame(tick);
  }

  // Music (src/audio): Everwake's own score, synthesised in the browser. It follows the game's mood
  // (the sanctuary, the Wake's band, a battle) and starts on the first tap or key press.
  const musicButton = document.getElementById('music-toggle');
  const trackUrl = (name) => new URL(`./audio/assets/${encodeURIComponent(name)}.mp3`, import.meta.url).href;
  let musicPanel = null;
  const output = createGameOutput();
  const music = createMusic({
    output,
    storage: qualityStorage,
    prefersReducedMotion: !motion,
    seed: () => (world?.seedNumber ?? 0) >>> 0, // each world has its own melodies
    onChange: (on) => { showMusicButton(on); sfx?.refresh(); ambience?.refresh(); musicPanel?.show(); },
    onTrack: () => { musicPanel?.show(); ambience?.refresh(); },
    tracks: recordings(trackUrl),
  });
  const menuSound = document.getElementById('start-sound');
  function showMusicButton(on) {
    // The main menu's own switch, in its corner.
    if (menuSound) {
      menuSound.setAttribute('aria-pressed', String(on));
      document.getElementById('start-sound-text').textContent = on ? 'Sound on' : 'Sound off';
    }
    if (!musicButton) return;
    // In the Menu, beside Volume: its row names it, so the button says only its state.
    musicButton.setAttribute('aria-pressed', String(on));
    musicButton.textContent = on ? 'On' : 'Off';
  }
  showMusicButton(music.on);
  // Sounds (src/audio/sfx.js): one for each kind of thing a card or an enemy does in a fight (ui/battleFx.js),
  // and for what a turn brings out on the map (ui/worldFx.js), on the same switch as the music,
  // but with a volume of their own.
  sfx = createSfx({ output, isOn: () => music.on, level: () => music.soundVolume ** 2 });
  // Bring the landscape forward a little between cues. Leave previews clear.
  ambience = createAmbience({
    output, isOn: () => music.on,
    level: () => music.auditioning?.url ? 0 : music.ambienceVolume ** 2,
    musicLevel: () => music.track ? music.volume ** 2 : 0,
  });
  // The weather left over the pass belongs to the last journey, even after the Wake resets.
  const sanctuaryBand = () => bandIndexAt(lastReport(game)?.peakWake ?? 0);
  /** Tell the ambience what is out now (called with the music's mood, on every refresh). Silent under the main menu: its title track plays alone, not the saved world's weather. */
  function showAmbience() {
    if (!ambience) return;
    const menuUp = !!document.getElementById('start-dialog')?.open;
    if (!menuUp && (game.scene?.id === 'stairDescent' || world.harbour)) {
      const below = !world.harbour && (game.scene.landing ?? 0) < 3;
      const watching = document.getElementById('reach-glass')?.open && !game.ship?.finished;
      ambience.set({ weather: watching?'abyss':reachWeather(game.ship,world), inside:below, duck:!!(game.battle || game.ship?.battle) });
      // The cliff muffles the surf, while the theme plays through the reveal.
      music.setInside(false);
      return;
    }
    if (!menuUp && (game.expedition.status === 'ended' || isWaiting(game))) {
      ambience.set({ sanctuary: sanctuaryBand() });
      music.setInside(false);
      return;
    }
    const w = !menuUp && game.expedition.status === 'active' ? game.expedition.wakestorm : null;
    // (Under ground the weather is the one outside, heard through the rock, under the cave's own drip and air.)
    const inside = !menuUp && !!game.interior && insideKind();
    ambience.set({
      weather: menuUp ? 'clear' : weatherParam ?? skyNow(),
      storm: w && !w.struck ? { left: w.left, warn: WAKESTORM_WARN } : null,
      duck: !!game.battle,
      inside,
      country: menuUp || inside ? null : world.countryAt(player.position),
      terrain: menuUp || inside ? null : world.tileAt(player.position)?.terrain,
    });
    music.setInside(inside === 'cave'); // (a ruin is open to the sky: the music stays)
  }
  // Thunder follows the lightning drawn in a storm (render/weatherArt.js lightningAt: the same clock),
  // a little after the flash, by how far off it fell. It sounds with reduced motion too, when nothing flashes.
  let thunderPeriod = null;
  setInterval(() => {
    // (Under ground nothing flashes, but the thunder is still heard, dulled: the ambience muffles it.)
    if (game.expedition.status !== 'active' || isWaiting(game) || document.getElementById('start-dialog')?.open) return;
    const sky = world.harbour ? (thundery(game.ship, world) ? 'storm' : 'clear') : skyNow();
    if (game.scene?.id === 'stairDescent' || (weatherParam ?? sky) !== 'storm') return;
    const strike = weatherArt.lightningAt(performance.now() / 1000);
    if (!strike || strike.period === thunderPeriod) return;
    thunderPeriod = strike.period;
    const distance = (hashInts(strike.period >>> 0, 41, 7) >>> 0) / 0x100000000;
    ambience.thunder(distance, thunderDelayMs(distance));
  }, 120);
  // The three levels are remembered independently.
  for (const [id, name, get, set] of [
    ['volume', 'Music volume', () => music.volume, (v) => { music.setVolume(v); ambience.refresh(); }],
    ['ambience-volume', 'Ambience volume', () => music.ambienceVolume, (v) => { music.setAmbienceVolume(v); ambience.refresh(); }],
    ['sound-volume', 'Effects volume', () => music.soundVolume, (v) => { music.setSoundVolume(v); sfx.refresh(); }],
  ]) {
    const slider = document.getElementById(id);
    if (!slider) continue;
    const showVolume = () => {
      const pct = Math.round(get() * 100);
      slider.value = String(pct);
      slider.setAttribute('aria-valuetext', `${pct}%`);
      slider.title = `${name}: ${pct}%`;
    };
    showVolume();
    slider.addEventListener('input', () => { set(Number(slider.value) / 100); showVolume(); });
    // Let go, the sounds' slider says how loud it is.
    if (id === 'sound-volume') slider.addEventListener('change', () => sfx.play('sight'));
  }
  // The Menu's list of the music, to listen to each track (ui/musicPanel.js). Closed, the game's own plays again.
  const { createMusicPanel } = await import('./ui/musicPanel.js');
  musicPanel = createMusicPanel({ list: document.getElementById('music-list'), off: document.getElementById('music-list-off') }, music, trackUrl);
  document.getElementById('world-dialog').addEventListener('close', () => musicPanel.done());
  musicButton?.addEventListener('click', () => music.toggle());
  menuSound?.addEventListener('click', () => music.toggle());
  // Browsers let sound start only from a gesture that counts as one: a click, a released touch or a
  // key (not Escape). The first of them starts the music; Coords, a hex or any button will do.
  const unlockMusic = (e) => {
    if (e.type === 'keydown' && (e.key === 'Escape' || e.repeat)) return;
    for (const type of ['click', 'pointerup', 'keydown']) window.removeEventListener(type, unlockMusic, true);
    unlockSound();
  };
  /** Also for a gesture inside a frame, which this window does not hear (the sea battle's: ui/crewOrders.js). */
  function unlockSound() {
    music.unlock();
    music.rouse();
    ambience.unlock();
  }
  for (const type of ['click', 'pointerup', 'keydown']) window.addEventListener(type, unlockMusic, true);
  /** The track of a fight that may be about to start: with whoever hunts near by or stands within two hexes, or the one a scene would start with the Stair-warden. */
  function fightNear() {
    if (game.expedition.status !== 'active') return null;
    if (sceneEvent(game)?.id === 'stairWarden') return battleTrackOf([{ type: 'stairWarden' }]);
    const at = player.position;
    return battleTrackOf(game.enemies.list.filter((e) => e.health > 0 && !inKeep(e) && hexDistance(e.position, at) <= (e.mode === 'hunting' ? 4 : 2)));
  }
  const seaScore = createSeaScore();
  /** A turn at sea is being shown, though the rules are already past it: the music waits, or it would tell how it ends. */
  let seaFilm = false;
  const showSeaFilm = (on) => { if (seaFilm !== on) { seaFilm = on; if (!on) showMusicMood(); } };
  function showMusicMood() {
    if (seaFilm) return;
    const x = game.expedition;
    const sea = world.harbour ? seaScore(game.ship, world) : null;
    // A fall takes the music down with it, and the sanctuary's comes in as the dark lifts.
    music.setFalling(falling ? fallArt.fallLength(falling.timing) / 1000 : 0);
    const active = x.status === 'active';
    const band = active ? bandIndexOf(game) : 0;
    const ward = inSanctuaryWard(world, player.position);
    music.setMood(moodOf({ status: x.status, band, battle: !!game.battle, ward }));
    music.setMap({
      band, country: active && !ward ? world.countryAt(player.position) : null,
      descent: game.scene?.id === 'stairDescent', theme: sea?.theme, hush: sea?.hush,
      wakestorm: active && !!x.wakestorm && !x.wakestorm.struck,
      hunting: active && !!x.hound && !x.hound.slain, sanctuary: x.status === 'ended',
    });
    // A battle's is over all of those; it is fetched as one nears, to be there on the first blow.
    music.setBattle(game.battle ? battleTrackOf(game.battle.enemies()) : sea?.battle);
    const near = game.battle ? null : fightNear();
    if (near) music.prepare(near);
    showAmbience();
  }

  /**
   * A place coming down (systems/collapse.js), for its marks (render/collapseMarks.js): how many steps off each seen hex
   * of floor is from falling (`stages`, the next ring 0), and the way out that keeps furthest ahead of it.
   */
  function markFall(cave, mem, me) {
    const fall = interior.collapseOf(game);
    const app = document.getElementById('app');
    if (!fall) { insideFall = null; delete app.dataset.falls; return; }
    const rings = ringsOf(interior.interiorLayout(game, game.interior.at));
    const down = fall.fallen.length ? game.interior.collapse.fallen : 0;
    const stages = !fall.falling ? [] : cave.floor.filter((h) => mem.isKnown(h) && !hexEquals(h, cave.mouth))
      .map((h) => ({ h, stage: rings.of(h) - down })).filter((x) => x.stage >= 0 && x.stage <= 2);
    // The shortest way, and of those as short the one furthest from the front.
    const way = fall.falling && !hexEquals(me, cave.mouth)
      ? findPath(me, cave.mouth, { costOf: (h) => (cave.isWalkable(h) && mem.isKnown(h) ? 1 + 0.01 * Math.max(0, 12 - (rings.of(h) - down)) : Infinity) }) : null;
    insideFall = { ...fall, fallen: fall.fallen.filter((h) => mem.isKnown(h)), stages, way: way?.found ? way.path : [] };
    if (fall.falling) app.dataset.falls = fall.spare !== null && fall.spare <= 1 ? 'near' : 'far'; else delete app.dataset.falls;
  }

  /**
   * Inside a cave or a ruin, on each refresh: what is marked on the map (render/interiorMarks.js), the depth pips
   * beside the turn, the part of the screen the HUD leaves, and the heart's first sight (a sound, a ring over the
   * map with the heart named over its beacon, and the readout's line). Not on the first look at a place (a load inside): nothing is new then.
   */
  function markInside() {
    const cave = caveNow();
    if (!cave) {
      insideMarks = [];
      markBursts = [];
      insideSafe = null;
      insideFall = null;
      insideEyes = [];
      delete document.getElementById('app').dataset.falls;
      heartSight = { key: null, seen: false };
      heartNews = null;
      hud.showDepth(null);
      return;
    }
    const mem = game.interior.memory;
    const chambers = interior.chambersOf(game);
    const nooks = interior.nooksOf(game);
    if (gl) interiorScene(cave, chambers, nooks);
    const me = standing();
    insideMarks = [
      { at: cave.mouth, kind: 'mouth', here: hexEquals(me, cave.mouth) },
      ...chambers.filter((c) => !c.opened && !c.lost && !c.warded && mem.isKnown(c.at)).map((c) => ({ at: c.at, kind: c.heart ? 'heart' : 'chamber' })),
      // (Not over a beast asleep: it is seen for itself.)
      ...nooks.filter((n) => !n.claimed && !n.lost && mem.isKnown(n.at) && !(n.kind === 'sleeper' && !game.interior.collapse)).map((n) => ({ at: n.at, kind: 'nook' })),
    ].map((m) => ({ ...m, near: hexDistance(me, m.at) }));
    markFall(cave, mem, me);
    if (!travel.active || !insideEyes.length) insideEyes = steadyEyes(insideEyes, eyesInDark(game), {
      at: me, wary: EYES_WARY,
      // Only a cave's first encounter can move from one chamber to another.
      holds: (eye) => { const c = chambers[eye.chamber]; return cave.kind === 'cave' && !game.interior.opened.length && !!c && !c.lost && cave.isWalkable(c.at) && !c.hexes.some((h) => mem.isVisible(h)); },
    });
    else insideEyes = insideEyes.filter((eye) => { const c = chambers[eye.chamber]; return c && !c.opened && !c.lost && !c.hexes.some((h) => mem.isVisible(h)); });
    hud.showDepth(interiorText.depthPips(chambers, insideKind()));
    insideSafe = null; // (measured again when next drawn: safeInside)
    const heart = chambers.find((c) => c.heart);
    const seen = !!heart && !heart.opened && !heart.warded && mem.isKnown(heart.at);
    if (heartSight.key !== spaceKey) heartSight = { key: spaceKey, seen };
    else if (seen && !heartSight.seen) {
      heartSight.seen = true;
      sfx?.play('heartSeen', 120);
      if (motion) markBursts.push({ kind: 'heart', at: heart.at, start: null });
      heartNews = interiorText.heartSeenText(caveName(), insideKind());
    }
    // (One thing at a time: the place coming down before all, the heart's first sight in place of what the step was.)
    if (fallNews) readoutText = fallNews;
    else if (heartNews) readoutText = heartNews;
  }

  /** What the Log lists. The first land's quests can't be done below the stair: there it says the next step instead. */
  function questsNow() {
    if (!world.harbour) return questText.questLog(game);
    const step = reachStep();
    return { quests: [], left: 0, note: `${step ? `Next: ${step.label}. ${step.note}. ` : ''}The first land’s quests wait at the top of the stair.` };
  }

  function hasNewPreparation(log) {
    return log.quests.some((q) => q.optional && !q.done) && !seen.has(`shown:preparation:${game.seed}`);
  }

  function refresh() {
    notes.clear();
    clearMapLookups();
    aheadOf();
    syncSpace();
    helm?.sync();
    boatView?.scan(game);
    markInside();
    // The spoils of a fight just won, now that its scene has closed: nothing else opens until they are taken.
    spoilsPanel.flush();
    if (pendingEnd && !spoilsPanel.open && !battlePanel.ending) {
      if (pendingEnd.type === 'returned') {
        const { via } = pendingEnd;
        pendingEnd = null;
        showEnded(via);
      } else if (!document.querySelector('dialog[open]')) {
        // A defeat: the fall is shown on the map first (once the scene or battle it came from is closed).
        const { at } = pendingEnd;
        pendingEnd = null;
        showFall(at);
      }
    }
    // A moment that came while a panel was up is shown once the map is in view; none outlives its expedition.
    if (game.expedition.status === 'ended') { pendingAnswer = null; momentCard.clear(); houndBeat.clear(); pickups.clear(); }
    else { houndBeat.flush(); momentCard.flush(); }
    if (pendingAnswer && !fieldBlocked()) {
      const answer = pendingAnswer;
      pendingAnswer = null;
      tellTurn(null, [answer], { kept: keptCount(), inBattle: false });
    }
    // Between expeditions, and in a new game until it sets out, the sanctuary screen is always up (after a
    // reload, or once a dialog over it closes), except during a fall or a waystone crossing.
    if ((game.expedition.status === 'ended' || isWaiting(game)) && !pendingEnd && !falling && !document.querySelector('dialog[open]')) sanctuaryPanel.show();
    // A line that tells of something kept for good (systems/expedition.js keptOf) is shown in gold, while it is the line shown.
    const keptNow = game.expedition?.tally?.kept?.length ?? 0;
    if (keptNow > keptSeen) keptText = readoutText;
    keptSeen = keptNow;
    hud.showReadout(readoutText, { kept: readoutText === keptText });
    hud.showSaveWarning(saveText.hudSaveWarning(saveStatus));
    worldPanel.showSaveStatus(saveText.describeSaveStatus(saveStatus));
    battleSaveLine.textContent = saveText.hudSaveWarning(saveStatus); // (a fight covers the map's own)
    hud.showStatus(game.interior ? [interiorText.describeInsideStatus(caveName(), interior.chambersOf(game), insideKind()), collapseText.collapseStatus(interior.collapseOf(game))].filter(Boolean).join(' · ') : text.describePlayer(player));
    const shipStatus=atSea()?sailing.status(game):null;
    const landing=!shipStatus && game.ship?.shore && game.ship.shore!=='harbour'
      ? reachAccess().shore.islandStatus(game.ship) : null;
    if (shipStatus) hud.showHealth('Hull '+game.ship.hull+'/'+shipStatus.hull,game.ship.hull,shipStatus.hull);
    else hud.showHealth(combatText.describeHealth(player.health, player.maxHealth), player.health, player.maxHealth);
    const region = world.harbour
      ? (hexDistance(world.harbour, player.position) <= 1 ? 'Harbour' : world.islandAt(player.position)?.name)
      : countryDef(world.countryAt(player.position))?.name;
    hud.showClock(shipStatus?.name ?? landing?.name ?? clockText.describeClock(game.expedition, game.clock.turn, region));
    // What the expedition has earned, what a find is worth while the land is this awake, and how much a fall would cost.
    hud.showInsight(shipStatus?{text:shipStatus.cargo}:landing?landing.party:game.expedition.status === 'active' && !isWaiting(game)
      ? expeditionText.insightLine(insightNow(game), tuning.INSIGHT_RULES.boostByBand[bandIndexOf(game)] ?? 0, bandAt(wakeOf(game)).name)
      : null);
    hud.showTurn(game.expedition.status === 'active' ? game.clock.turn : null,shipStatus?.rig ?? landing?.crew);
    // The turn in the middle of the screen whenever it moves on over the map: it counts a walk from its
    // first step ("+6 turns"), and a step by hand on its own. Not under a dialog; not on a load.
    const turnNow = game.clock.turn;
    if (document.querySelector('dialog[open]')) hud.hideTurnBanner();
    else if (turnMark >= 0 && turnNow > turnMark && game.expedition.status === 'active') {
      if (walkFrom < 0) walkFrom = turnMark;
      hud.showTurnBanner(clockText.turnBannerText(turnNow, turnNow - walkFrom));
    }
    turnMark = turnNow;
    if (!travel.active) walkFrom = -1;
    hud.setWaitEnabled(!travel.active && game.expedition.status === 'active' && !atSea());
    // Wait is held back on the first expedition, until an enemy has hunted you (when standing still is a choice).
    if (lastEvents.some((e) => e.type === 'enemyDetected')) seen.mark('shown:wait');
    hud.showWait(!shipStatus && !landing && (!!game.expedition.wonder || game.expedition.number > 1 || seen.has('shown:wait')));
    // A resource shows once you carry some: no row of noughts before the first gather.
    hud.showInventory(shipStatus ? [] : itemText.inventoryEntries(player.inventory).filter((e) => e.count > 0));
    // Quiet badge on Pack when carrying an unslotted relic with a free slot, or gear for an empty slot.
    const packBtn = document.getElementById('pack-button');
    if (packBtn) {
      const iv = inventoryView(game);
      const freeRelicSlot = iv.relics.filter((r) => r.slotted).length < iv.relicSlots;
      const hasUnslottedRelic = freeRelicSlot && iv.relics.some((r) => !r.slotted);
      const emptyGearSlots = new Set(iv.slots.filter((s) => !s.item).map((s) => s.slot));
      const hasEmptySlotGear = emptyGearSlots.size > 0 && iv.items.some((e) => emptyGearSlots.has(e.def.kind));
      // …or gear that has come since the Pack was last looked at.
      for (const id of newGear) if (!iv.items.some((e) => e.item === id)) newGear.delete(id);
      packBtn.toggleAttribute('data-badge', hasUnslottedRelic || hasEmptySlotGear || newGear.size > 0 || newTrophies.size > 0);
    }
    // A quiet mark on the Log while there are quests in it that have not been looked at.
    const questList = questsNow();
    const questsLeft = !world.harbour && questList.left > 0;
    const newPreparation = hasNewPreparation(questList);
    document.getElementById('log-button')?.toggleAttribute('data-badge', (!seen.has('shown:log') && questsLeft) || newPreparation);
    // Call attention to the Log again when the second seal unlocks optional quests.
    const callLog = newPreparation || (questsLeft && !seen.has(`shown:log:${game.seed}`));
    document.getElementById('log-button')?.toggleAttribute('data-call', callLog);
    const logCallout = document.getElementById('log-callout');
    if (logCallout) {
      const message = newPreparation ? 'New quests unlocked' : 'Your quests are here';
      if (logCallout.textContent !== message) logCallout.textContent = message;
      logCallout.hidden = !callLog;
    }
    const actions = atSea() ? [] : contextOptions();
    // The map highlights the same places as the buttons. Moving the camera
    // doesn't need another search for available actions on every frame.
    gatherable = actions.filter((x) => x.kind === 'gather').map((x) => x.o.at);
    usable = actions.filter((x) => x.kind === 'interact').map((x) => x.o.at);
    const buttons = actions.map((a) => buttonFor(a, { foeInfo }));
    if (atSea()) {
      buttons.push(...helm.actions());
    } else if (canSail()) {
      buttons.unshift(...helm.dockActions(),...shoreActions());
    }
    hud.showActions(buttons);
    songs.refresh({ travelling: travel.active });
    const scene = wonderView(game);
    leap = motion ? hindLeap(wonders, scene, leap, performance.now()) : null;
    wonders = scene;
    if (actions.some((o) => o.kind === 'camp') && game.clock.turn - game.expedition.startTurn >= 15) hints.once('camp', hintText.HINTS.camp);
    if (atSea()) helm.status(hud,wakeBar);
    else if (landing) {
      hud.showCarried(null);
      wakeBar.show(landing.meter);
    }
    else showWakeBar();
    // A place just come into is composed now that the HUD stands as it will (and again when the window changes).
    if (insideFresh && game.interior) { insideFresh = false; insideSafe = null; cam = insideFitted(cam); hud.showZoom(cam); }
    // The last turns before a Wakestorm: the ground shakes without a stop (not under a battle, where the count waits).
    rumble(document.getElementById('app'), game.battle ? 0 : rumbleOf(wakestormOf(game)?.left, tuning.WAKESTORM.shake));
    showMusicMood();
    showTrail();
    frameWonder();
    // The battle covers the whole map. Refresh the ground on entry and
    // when handing back to the player, without redrawing it for every card.
    if (!game.battle || !battlePanel.open) {
      surface.requestRepaint();
      if (!gl?.hasWeather && weatherNow() !== skyKind) sky.requestRepaint();
    }
    if (savePending && (!travel.active || game.battle || pendingEnd || sceneWaits())) flushSave();
    mapPanel.refresh();
    logPanel.refresh();
    inventoryPanel.refresh();
    // A battle (G08) is its own scene over the map, until it ends; a reload resumes it.
    if (game.battle) {
      if (battlePanel.open) battlePanel.show();
      else if (!document.querySelector('dialog[open]')) {
        travel.stop({ silent: true });
        flushSave();
        if (!fightHeld()) battlePanel.show(readoutText);
      }
    } else if (battlePanel.open && !battlePanel.ending) battlePanel.close(); // (while its last blow is shown, the panel hands back itself)
    // A site's scene (W03) is its own panel over the map until it is answered; a reload resumes it.
    if (sceneWaits() && !eventPanel.open && !document.querySelector('dialog[open]')) {
      travel.stop({ silent: true });
      flushSave();
      const event = sceneEvent(game);
      if (event?.id === 'stairWarden' && !scenePick(game) && !spareOffer(game)) {
        keeperHall.show(poiState(game, game.scene.at), {
          health: wardenHealth(game, ENEMY_TYPES.stairWarden.health),
          available: optionsOf(event, eventContextOf(game))[0].available,
          watch: event.options[1].outcomes[0].text,
        });
      } else if (event?.id === 'stairDescent' && !spareOffer(game)) {
        descent.show(game.scene.landing ?? 0, quality.profile);
      } else eventPanel.show();
    }
    if (eventPanel.open && sceneEvent(game)?.options.length > 1) hints.once('scene', hintText.HINTS.scene);
    if (eventPanel.open && scenePick(game)?.pool === 'technique') hints.once('technique', hintText.HINTS.technique);
    // (The sanctuary needs no hint of its own: coming home is told a part at a time, ui/sanctuaryPanel.js.)
    // A hint follows whatever dialog is now on top.
    hints.replace();
    pickups.flush();
  }

  /** The turn at the last refresh, and the turn a walk under way started from (-1: none). */
  let turnMark = -1;
  let walkFrom = -1;
  /** Forget both (a load or a new world is no move): the next refresh takes the turn as it is. */
  const resetTurnMark = () => { turnMark = -1; walkFrom = -1; };

  /** Has the weather mattered yet (it does once rain, fog or a storm has come)? Noted for good once it has. */
  function weatherMatters(kind) {
    if (kind !== 'clear' && kind !== 'drizzle') seen.mark('shown:weather');
    return seen.has('shown:weather');
  }

  /** Memoized Home estimate so non-movement UI refreshes never re-run A*. */
  let cachedHome = { key: null, value: null };
  function homeEstimateCached() {
    const x = game.expedition;
    const p = game.player;
    const key = [
      world.seed, p.position.q, p.position.r, p.health, memory.revision, memory.walkedCount(),
      x.status, x.wake, x.wakeCarry, x.hurtCarry, x.songs?.stride ?? 0,
      JSON.stringify(game.progress.research), JSON.stringify(game.progress.upgrades),
      JSON.stringify(game.progress.studied), JSON.stringify(game.zoneProgress.probed),
    ].join('|');
    if (cachedHome.key === key) return cachedHome.value;
    const value = homeEstimate(game);
    cachedHome = { key, value };
    return value;
  }

  /**
   * Inside a cave or a ruin, the Home line is the way out (docs/INTERIORS_IDEAS.md idea 27): how far the mouth is
   * over the floor seen, and pressing it walks there. Null on the map.
   */
  function wayOutNow() {
    const cave = caveNow();
    if (!cave) return null;
    const at = standing();
    const here = hexEquals(at, cave.mouth);
    const way = here ? null : findPath(at, cave.mouth, { costOf: (x) => (cave.isWalkable(x) && game.interior.memory.isKnown(x) ? 1 : Infinity) });
    return { here, steps: here ? 0 : way.found ? way.path.length - 1 : null, ...interiorText.wayOutLine({ here, steps: here ? 0 : way.found ? way.path.length - 1 : null }, insideKind()) };
  }

  /** The Wake bar (W06): the Wake with its band, and the Home estimate; a band crossed flashes it. */
  function showWakeBar() {
    const wake = wakeOf(game); // (the land's Wake waits at the stair while you are in the Reach)
    const away = game.ship && (game.ship.shore!=='harbour' || game.ship.battle);
    const wayOut = world.harbour ? { text: away ? 'Ship & chart' : 'Back to the pass', here: false } : wayOutNow();
    const home = wayOut ? null : homeEstimateCached();
    const wNow = weatherOf(game);
    const wForecast = game.expedition.status === 'active' ? weatherForecast(game, 8) : null;
    const wakingNow = anomalies.wakingOf(game);
    const heartNow = game.expedition.status === 'active'
      ? anomalyText.heartLine(game.expedition.heart ?? null, wakingNow, wakingNow ? hexDistance(game.player.position, wakingNow.heart) : 0) : null;
    // A Heart carried: named in the status panel, with what it is and what to do behind a hover or a tap.
    hud.showCarried(game.expedition.status === 'active' ? anomalyText.carriedHeartCard(game.expedition.heart ?? null, wakingNow,
      wakingNow ? hexDistance(game.player.position, wakingNow.heart) : 0, { houndSlain: !!game.expedition.hound?.slain }) : null);
    const wakeNow = {
      wake: wakeText.wakeShown(wake), // in steps, never the exact count (ui/wakeText.js)
      band: bandAt(wake).id,
      text: wakeText.describeWake(wake),
      label: wakeText.describeWakeLabel(wake),
      home: wayOut ? wayOut.text : wakeText.describeHome(home),
      homeFull: wayOut?.full,
      returnBonus: !wayOut && home.status === 'ok'
        ? expeditionText.returnBonusText(returnYield(game), mastery.returnOffer(game).limit) : '',
      planningHome: !!ui.preview?.destination && hexEquals(ui.preview.destination, world.sanctuary),
      danger: !wayOut && home.status === 'ok' && home.health > 0,
      walk: wayOut ? !wayOut.here && game.expedition.status === 'active' : home.status === 'ok' && game.expedition.status === 'active',
      walkHint: away ? 'Open ship orders' : world.harbour ? 'Climb the stair and continue this expedition' : wayOut ? interiorText.WAY_OUT_PRESS : undefined,
      // A Wakestorm coming (systems/wakestorm.js), else the weather (or incoming forecast) out in the wilds.
      // The weather is said only once it has first taken something away (rain, fog, a storm): until
      // then a forecast of drizzle is one more thing to read that changes nothing (ui/firstTime.js).
      // A Heart carried (systems/heartfall.js) comes first when the waking ground is at your heels, and after a storm otherwise.
      weather: (heartNow?.urgent ? heartNow : null) ?? wakestormText.wakestormLine(wakestormOf(game)) ?? heartNow
        ?? (game.expedition.status === 'active' && (wNow.kind !== 'clear' || wForecast) && weatherMatters(wNow.kind)
          ? weatherText.weatherLine(wNow.kind, wForecast) : null),
    };
    wakeBar.show(wakeNow);
    battleWake.show(wakeNow); // the same meter at the top of a fight
    // Hunted: the Hound lives (ui/houndText.js huntedSign).
    const hunter = houndSys.houndOf(game);
    huntedSign.show(hunter ? houndText.huntedSign({ hound: hunter.position, player: game.player.position, ward: inSanctuaryWard(game.world, game.player.position), inside: !!game.interior }) : null);
    if (bandCrossed) {
      bandCrossed = false;
      wakeBar.flash();
      battleWake.flash();
    }
  }

  /** The Wake readout for a planned route. */
  const routeText = (path) => wakeText.describeRouteWake(routeEstimate(game, path));

  /** A route's target as the readout names it: a site by its name (W05: its ground may be unmapped), else the hex. */
  const targetLabel = (h) => {
    const s = poiInfo(h);
    return s && !memory.isKnown(h) ? poiText.poiName(s.poi.type, s.poi.name) : labelOf(h);
  };

  /** The sites found or sighted on earlier steps of the walk under way: a discovery does not stop a walk, so the readout keeps them to its end. */
  let walkFound = [];

  /** A walk inside a cave (systems/interior.js), as it goes: a step is not a turn, and a chamber stepped into stops it with its scene. */
  function onInsideTravel(e) {
    const fall = interior.collapseOf(game);
    if ((e.type === 'step' || e.type === 'arrived') && fall?.falling && !lastEvents.some((x) => x.type === 'chamberEntered' || x.type === 'nookFound')) {
      // While the place comes down: how far there is to go, and how near it is.
      if (e.type === 'arrived') ui.selected = null;
      readoutText = collapseText.collapseStepText(lastEvents, fall, wayOutNow());
    } else if (e.type === 'step') {
      readoutText = lastEvents.some((x) => x.type === 'chamberEntered' || x.type === 'collapseCaught') ? clockText.describeEvents(lastEvents)
        : clockText.withEvents(interiorText.describeInsideWalk(e.done, e.total), lastEvents);
    }
    else if (e.type === 'arrived') {
      ui.selected = null;
      // (A chamber opened by the last step says so itself.)
      readoutText = lastEvents.some((x) => x.type === 'chamberEntered' || x.type === 'collapseCaught') ? clockText.describeEvents(lastEvents)
        : clockText.withEvents(insideHexText(e.at, { here: true }), lastEvents);
    } else if (e.type === 'stopped') readoutText = interiorText.INSIDE_STOPPED;
    else if (e.type === 'interrupted') readoutText = clockText.describeEvents(lastEvents);
    else if (e.type === 'blocked') {
      ui.noWay = e.at;
      readoutText = interiorText.INSIDE_NO_WAY;
    }
    if (e.type !== 'step') flushSave();
    if (e.type !== 'stopped') followPlayer();
    refresh();
  }

  function onTravelEvent(e) {
    if (ui.passage && game.ship?.shore) {
      helm.event(e);
      centreNewMap();
      flushSave();
      refresh();
      return;
    }
    if (atSea()) {
      if (e.type==='stopped' && walkGlide?.crossing?.through) {
        const now=performance.now();
        const t=glide.progress(walkGlide.start,walkGlide.duration,now);
        walkGlide.crossing=boatMotion.dropSail(walkGlide.crossing,t);
        walkGlide.duration=Math.max(165,walkGlide.duration*(1-t));
        walkGlide.start=now;
      }
      helm.event(e);
      if (e.type!=='step') flushSave();
      if (e.type!=='stopped') followPlayer();
      refresh();
      if (game.ship.battle) {
        const battle=game.ship.battle;
        setTimeout(()=>{if (game.ship?.battle===battle) showFleet();},Math.max(0,landsAt()-performance.now()));
      }
      return;
    }
    if (game.interior) { onInsideTravel(e); return; }
    // W07: a walk towards a site is named by the site, whichever leg it is on.
    const label = ui.towards ? targetLabel(ui.towards) : labelOf(e.destination);
    // What this step brought, after what the walk found before it.
    const earlier = walkFound;
    const told = e.type === 'leg' ? earlier : [...earlier, ...lastEvents];
    if (e.type === 'step') walkFound = [...earlier, ...lastEvents.filter((x) => x.type === 'discovered')];
    else if (e.type !== 'leg') walkFound = [];
    if (e.type === 'step' || e.type === 'leg') {
      readoutText = clockText.withEvents(text.describeTravelling(label, e.done, e.total), told);
      if (e.type === 'leg') { refresh(); return; }
    } else if (e.type === 'arrived') {
      // Walking next to a node (or, W07, a site): keep it selected and say it is in reach.
      const target = ui.travelTarget;
      const hunted = ui.hunt;
      ui.travelTarget = null;
      ui.towards = null;
      ui.hunt = null;
      ui.selected = target;
      readoutText = clockText.withEvents(text.describeArrived(label, e.total) + noteFor(target ?? e.destination), told);
      // Walked up to an enemy: if it is still there beside you (and the fight has not already found you), set on it.
      // A site's guard: into reach of its site, its fight.
      if (hunted?.site) {
        if (hunted.health > 0 && !game.battle && !game.scene && game.expedition?.status === 'active' && siteInReach(hunted)) fightGuard(hunted);
      } else if (hunted && hunted.health > 0 && !game.battle && !game.scene && game.expedition?.status === 'active'
        && hexDistance(hunted.position, player.position) === 1 && enemyInfo(hunted.position) === hunted) {
        takeOption({ kind: 'attack', o: { at: { q: hunted.position.q, r: hunted.position.r } } });
      } else if (hunted && hunted.health > 0 && !hunted.site && !game.battle && !game.scene && enemyInfo(hunted.position) === hunted) {
        // (It moved off: show where it went, a tap away from walking on after it.)
        const again = decideTap(groundOf(game), { ...legState(hunted.position), preview: null, travelling: null, selected: null }, hunted.position).action;
        if (again?.kind === 'enemy') { applyTapAction(again); readoutText = clockText.withEvents(readoutText, told); }
      }
    } else if (e.type === 'stopped' || e.type === 'interrupted' || e.type === 'halted') {
      // Keep the rest of the route as a preview: tapping the destination (or
      // the node it leads to, or the site it heads for) resumes it.
      const rest = planRoute(groundOf(game), player.position, e.destination, { knows: memory.isKnown, avoid: enemyInfo, stepCost: planningCost(game) });
      const target = ui.travelTarget;
      const towards = !!ui.towards;
      // (A walk up to an enemy is taken up again by tapping it: where it stands now.)
      const hunted = ui.hunt && ui.hunt.health > 0 && enemyInfo(ui.hunt.position) === ui.hunt ? ui.hunt : null;
      const hunt = !!hunted;
      ui.travelTarget = null;
      ui.towards = null;
      ui.hunt = null;
      const huntAt = hunted ? { q: hunted.position.q, r: hunted.position.r } : null;
      ui.preview = rest.status === 'ok'
        ? { destination: e.destination, path: rest.path, cost: rest.cost, ...(huntAt ?? target ? { target: huntAt ?? target } : {}), ...(towards ? { towards } : {}), ...(hunt ? { hunt } : {}) }
        : null;
      const resumeLabel = hunted ? enemyText.huntLabel(hunted) : target ? targetLabel(target) : label;
      if (e.type === 'stopped') readoutText = clockText.withEvents(text.describeStopped(resumeLabel, e.done, e.total), earlier);
      else if (e.type === 'halted') readoutText = clockText.withEvents(text.describeHalted(e.done, e.total), earlier);
      else readoutText = clockText.withEvents(text.describeInterrupted(resumeLabel, e.done, e.total), told);
    } else if (e.type === 'blocked') {
      ui.preview = null;
      ui.travelTarget = null;
      ui.towards = null;
      ui.hunt = null;
      ui.noWay = e.at;
      ui.selected = e.at;
      const blocker = e.reason === 'occupied' ? game.enemies.at(e.at) : null;
      readoutText = blocker ? enemyText.describeRouteBlockedBy(e.at, blocker, e.done) : text.describeBlocked(e.at, e.done);
    }
    if (e.type !== 'step' && e.type !== 'leg') flushSave();
    if (e.type !== 'stopped') followPlayer();
    refresh();
    if (guidedWalk && !['step','leg'].includes(e.type)) {
      guidedWalk=false;
      if (e.type==='arrived') showFleet();
    }
  }

  function applyTapAction(action) {
    ui.noWay = null;
    switch (action.kind) {
      case 'clear':
        ui.preview = null;
        ui.selected = null;
        readoutText = text.MOVE_HINT;
        break;
      case 'here':
        ui.preview = null;
        ui.selected = player.position;
        readoutText = `${describeHex(player.position)} · you are here${noteFor(player.position)}`;
        break;
      case 'step': {
        ui.preview = null;
        ui.selected = null;
        const result = act({ type: 'move', to: action.to });
        if (result.ok) readoutText = clockText.withEvents(text.describeStepped(labelOf(action.to)) + noteFor(action.to), lastEvents);
        else if (result.reason === 'occupied') readoutText = enemyText.describeOccupied(labelOf(action.to), game.enemies.at(action.to));
        else readoutText = text.describeImpassable(labelOf(action.to));
        if (result.ok) followPlayer();
        break;
      }
      case 'preview': {
        const p = action.preview;
        ui.preview = p;
        ui.selected = p.destination;
        readoutText = text.describePreview(labelOf(p.destination), p.path.length, routeText(p.path)) + noteFor(p.destination);
        break;
      }
      case 'approach': {
        const p = action.preview;
        ui.preview = p;
        ui.selected = p.target;
        readoutText = gatherText.describeApproach(labelOf(p.target), nodeInfo(p.target), p.path.length, routeText(p.path));
        break;
      }
      case 'node':
        ui.preview = null;
        ui.selected = action.at;
        readoutText = gatherText.describeInReach(labelOf(action.at), nodeInfo(action.at));
        break;
      case 'blocked':
        ui.preview = null;
        ui.selected = action.at;
        ui.noWay = action.at;
        readoutText = gatherText.describeNodeBlocked(labelOf(action.at), nodeInfo(action.at));
        break;
      case 'travel':
        ui.preview = null;
        ui.selected = action.preview.target ?? action.preview.destination;
        ui.travelTarget = action.preview.target ?? null;
        ui.towards = action.preview.towards ? action.preview.target : null;
        // Walking up to an enemy: the one it is (it may move meanwhile), set on when the walk ends beside it.
        ui.hunt = action.preview.hunt ? enemyInfo(action.preview.target) : null;
        if (action.preview.path.length === 0) {
          // Already next to the node (the approach hex is where you stand).
          ui.travelTarget = null;
          ui.towards = null;
          ui.hunt = null;
          const node = action.preview.target && nodeInfo(action.preview.target);
          if (node) readoutText = gatherText.describeInReach(labelOf(action.preview.target), node);
          break;
        }
        followHeld = false;
        walkFound = [];
        travel.start(action.preview.path); // first step now; onTravelEvent updates the readout
        break;
      case 'unexplored':
        ui.preview = null;
        ui.selected = action.at;
        readoutText = text.describeUnexplored(action.at, { coords: ui.showCoords });
        break;
      case 'towards': {
        // W05: a site sighted from afar; the route runs to the mapped hex nearest it.
        const p = action.preview;
        ui.preview = p;
        ui.selected = p.target;
        readoutText = describeSighting(p.target, text.describeTowards(p.path.length, routeText(p.path)));
        break;
      }
      case 'sighted': {
        ui.preview = null;
        ui.selected = action.at;
        const near = planTowardsWay(action.at);
        readoutText = describeSighting(action.at, near);
        break;
      }
      case 'enemy': {
        // Inspect (no turn), with the way up to it shown: a second tap walks it and sets on it there,
        // or, beside you, sets on it at once (ui/moveIntent.js enemyTap).
        const foe = enemyInfo(action.at);
        const way = game.expedition?.status === 'active' ? action.approach : null;
        ui.preview = way;
        ui.selected = action.at;
        // (A site's guard is in reach when its site is.)
        const near = foe.site ? siteInReach(foe) : hexDistance(action.at, player.position) === 1;
        const hint = game.expedition?.status === 'active'
          ? enemyText.describeHuntHint(foe, { adjacent: near, steps: way?.path.length ?? 0, wake: way ? routeText(way.path) : '' })
          : '';
        // Its card (ui/enemyText.js enemyCard) says the rest: how it fights, its rank, what it pays.
        const carded = game.expedition?.status === 'active' && !game.scene && (way || near);
        if (carded) readoutText = `${labelOf(action.at)} · ${enemyText.rankedName(foe.type, foe.elite)}${hint}`;
        // (With what the fight would pay: systems/sites.js spoilsKindOf.)
        else readoutText = enemyText.describeEnemyHex(labelOf(action.at), foe, enemyIntent(game, foe), threatOf(game, foe), game.expedition?.status === 'active' ? spoilsKindOf(game, foe) : null, pouchList(game).reduce((n, c) => n + c.charges, 0), sealedFoe(game, foe)) + hint;
        break;
      }
      case 'attack': {
        // A second tap on an enemy beside you: set on it, as its Attack button does. A guard's fight is started from its site.
        const foe = enemyInfo(action.at);
        if (!foe || game.expedition?.status !== 'active') { applyTapAction({ kind: 'enemy', at: action.at, approach: null }); break; }
        if (foe.site) { fightGuard(foe); break; }
        ui.hunt = null;
        takeOption({ kind: 'attack', o: { at: action.at } });
        break;
      }
      case 'impassable':
      case 'unreachable':
        ui.preview = null;
        ui.selected = action.at;
        ui.noWay = action.at;
        readoutText = (action.kind === 'impassable'
          ? text.describeImpassable(labelOf(action.at))
          : text.describeUnreachable(labelOf(action.at))) + noteFor(action.at);
        break;
    }
  }

  /** Why there is no route towards a sighted site (W05): as near as the map goes, or no mapped way nearer. */
  function planTowardsWay(site) {
    const r = planTowards(groundOf(game), player.position, site, { ...legState(site), avoid: enemyInfo });
    return r.status === 'here' ? text.TOWARDS_HERE : text.TOWARDS_NO_WAY;
  }

  /**
   * A tap inside a cave (systems/interior.js): floor that has been seen is walked to at once (no Wake
   * to weigh: a step there costs a turn and nothing else); a tap while walking stops the walk.
   */
  function handleInsideTap(h) {
    heartNews = null; // (the heart's first sight has been told)
    fallNews = null;
    if (arriving) updateCamera(insideFitted(cam)); // (a tap moves the arrival on)
    const cave = caveNow();
    const inside = game.interior;
    Object.assign(ui, { preview: null, noWay: null });
    if (travel.active) { travel.stop(); return; } // (its `stopped` event refreshes)
    let known = !!h && inside.memory.isKnown(h);
    // A tap into the dark is a wish to go that way: the seen floor nearest it, if that is nearer than here.
    if (h && !known) {
      const d = (x) => hexDistance(x, h);
      const nearer = cave.floor.filter((x) => inside.memory.isKnown(x) && d(x) < d(inside.position)).sort((a, b) => d(a) - d(b) || hexDistance(a, inside.position) - hexDistance(b, inside.position))[0];
      if (nearer) { h = nearer; known = true; }
    }
    ui.selected = h;
    if (!h) readoutText = interiorText.insideHint(insideKind());
    else if (hexEquals(h, inside.position) || !known || !cave.isWalkable(h)) {
      if (known && !cave.isWalkable(h)) ui.noWay = h;
      readoutText = insideHexText(h, { known, here: hexEquals(h, inside.position) });
      const fallen = known ? collapseText.describeCollapseHex(interior.collapseOf(game), h) : '';
      if (fallen) readoutText = `${fallen} · ${readoutText}`;
    } else {
      const way = findPath(inside.position, h, { costOf: (x) => (cave.isWalkable(x) && inside.memory.isKnown(x) ? 1 : Infinity) });
      if (way.found) {
        followHeld = false;
        walkFound = [];
        travel.start(way.path.slice(1)); // first step now; onInsideTravel updates the readout
        return;
      }
      ui.noWay = h;
      // (What stands behind a barred gate is seen, and not come to.)
      readoutText = mechanismText.describeMechanismHex(mechanismsOf(game), h) || interiorText.INSIDE_NO_WAY;
    }
    refresh();
  }

  function handleTap(h) {
    if (crossingCave) return;
    if (atSea()) { helm.tap(h); return; }
    if (canSail() && game.ship) {
      const step=reachAccess().shore?.tap(game,h);
      if (step?.open) { showFleet(step.page); return; }
      if (step?.path) { walkToShore(step.path); return; }
    }
    if (game.interior) { handleInsideTap(h); return; }
    const { stop, action } = decideTap(
      groundOf(game),
      {
        ...legState(h), preview: ui.preview, travelling: travel.destination,
        travelTarget: ui.travelTarget, nodeAt: liveNodeAt, sightedAt, selected: ui.selected,
      },
      h,
    );
    if (stop) travel.stop();
    if (action) applyTapAction(action);
    refresh();
  }

  const hud = createHud(
    {
      readout: document.getElementById('selection-readout'),
      status: document.getElementById('player-status'),
      saveWarning: document.getElementById('save-warning'),
      coordsToggle: document.getElementById('coords-toggle'),
      zoomIn: document.getElementById('zoom-in'),
      zoomOut: document.getElementById('zoom-out'),
      recenter: document.getElementById('recenter'),
      clock: document.getElementById('clock-status'),
      wait: document.getElementById('wait-button'),
      inventory: document.getElementById('inventory-status'),
      insight: document.getElementById('insight-status'),
      packArt: document.getElementById('pack-art'),
      logArt: document.getElementById('log-art'),
      mapArt: document.getElementById('map-art'),
      carried: {
        box: document.getElementById('carried'), button: document.getElementById('carried-button'),
        label: document.getElementById('carried-label'), todo: document.getElementById('carried-todo'),
        title: document.getElementById('carried-title'), lines: document.getElementById('carried-lines'),
      },
      health: document.getElementById('health-status'),
      actions: document.getElementById('context-actions'),
      // What can be done here is shown in three places (ui/hud.js showActions).
      heal: document.getElementById('heal-actions'),
      utility: document.getElementById('utility-actions'),
      place: document.getElementById('place-card'),
      placeKicker: document.getElementById('place-kicker'),
      placeTitle: document.getElementById('place-title'),
      placeLines: document.getElementById('place-lines'),
      placeAction: document.getElementById('place-action'),
    },
    {
      onToggleCoords(on) {
        ui.showCoords = on;
        surface.requestRepaint();
      },
      onZoomStep(factor) {
        const { width, height } = surface.getSize();
        // (Inside, about the wanderer: they are seldom in the middle.)
        const p = game.interior ? hexToScreen(mainView(width, height), standing()) : { x: width / 2, y: height / 2 };
        if (game.interior) insideZoomed = true;
        updateCamera((tilted ? tilt.zoomAtTilt : camera.zoomAt)(cam, factor, p.x, p.y, width, height));
      },
      onRecenter() {
        insideHeld = false;
        if (focus) focus.held = false;
        if (atSea()) followHeld=false;
        updateCamera(centredOn(cam, standing()));
        if (atSea() && travel.active && motion) followWalk();
        // (What the picture was composed from, for tools/browser/cave-walk.mjs to work out where each hex is shown.)
        if (game.interior) canvas.dataset.inside = JSON.stringify({ free: safeInside().free, foot: safeInside().foot, zoom: cam.zoom, squash: cam.squash, angle: cam.angle ?? 0 });
      },
      onWait() {
        if (travel.active || crossingCave) return; // the button is disabled while travelling
        const result = act({ type: 'wait' });
        if (result.ok) {
          ui.noWay = null;
          readoutText = clockText.withEvents(clockText.WAITED, lastEvents);
        }
        refresh();
      },
      onAction(index) {
        // Buttons are rebuilt on every refresh, so `index` names a current
        // option; the action is still validated by the turn pipeline.
        if (atSea()) { helm.choose(helm.actions()[index]?.id); return; }
        if (canSail()) {
          const dock=helm.dockActions();
          if (index<dock.length) { helm.choose(dock[index].id); return; }
          index-=dock.length;
          const sites=shoreActions();
          if (index<sites.length) {
            if (sites[index].page) { showFleet(sites[index].page); return; }
            if (act({type:'fleet',id:sites[index].id}).ok) readoutText=game.ship.note;
            refresh();
            return;
          }
          index-=sites.length;
        }
        const option = contextOptions()[index];
        if (!option || crossingCave) return;
        // Move to and attack: walk the way shown, and set on it on arrival (onTravelEvent); a guard in reach of its site: its fight.
        if (option.kind === 'hunt') {
          if (option.o.preview) { applyTapAction({ kind: 'travel', preview: option.o.preview }); refresh(); } else fightGuard(option.o.enemy);
          return;
        }
        runOption(option);
      },
    },
  );

  const helm=reachAccess()?.shore?.createHelm?.({
    current:()=>game,ui,act,travel,showFleet,refresh,centre:centreNewMap,showAmbience,step:reachStep,follow:followReach,
    vessel:()=>boatMotion.vessel(game.ship,glideAt(performance.now()),sailing.maxHull(game.ship)),
    coverMap:on=>{passageCoversMap=on;if(!on) surface.requestRepaint();},
    quality:()=>quality.profile,motion,
    say:message=>{readoutText=message;},sound:(id,strength)=>sfx?.play(id,0,0,strength),
    resume:()=>{followHeld=false;guidedWalk=false;},
  });
  function atSea() { return !!game.ship && (!game.ship.shore || !!game.ship.battle); }
  /** The Reach's next step on land (ui/reachTask.js), whether or not its card was put away. */
  function reachStep() { return world.harbour ? reachAccess()?.shore?.reachStep?.(game, task.isAway(game)) ?? null : null; }
  /** Do what the step says: walk there, or open the page for it. */
  function followReach() {
    const step = reachStep();
    if (!step || travel.active) return;
    if (step.quest === 'cast') helm.choose('cast');
    else if (step.site === undefined && step.quest !== 'back' && hexDistance(step.at, player.position) <= 2) showFleet(step.quest === 'tune' ? 'tune' : undefined);
    else handleTap(step.quest === 'back' && game.ship.shore === 'harbour' ? world.harbour : step.at);
  }
  function shoreActions() { return game.ship && !atSea() ? reachAccess().shore?.actions(game, reachStep()) ?? [] : []; }
  let guidedWalk=false;
  function walkToShore(path) {
    guidedWalk=true;
    followHeld=false;
    walkFound=[];
    Object.assign(ui,{preview:null,travelTarget:null,towards:null,hunt:null});
    travel.start(path);
    refresh();
  }
  function canSail() {
    return world.harbour && reachAccess()?.voyage && !travel.active && !game.scene && !game.battle && !crossingCave
      && ((game.ship && game.ship.shore!=='harbour') || hexDistance(world.harbour, player.position) <= 2);
  }

  async function showFleet(page) {
    if (atSea()) travel.stop();
    if (!canSail() || document.querySelector('dialog[open]')) return;
    const run = (id,to,detail) => act({type:'fleet',id,to,detail}).ok;
    if (!game.ship && !run('commission')) return;
    let ashore,course,plotted,escape;
    const was=game.ship.shore;
    const planned=ui.preview?.destination;
    try {
      await reachAccess().voyage(world,qualityStorage,sfx,ambience,{
        game,run,sfx,exportSave,page,planned,saveStatus:()=>saveStatus,saveAlert:()=>saveText.hudSaveWarning(saveStatus),quality:quality.profile,motion,
        unlock:unlockSound,unlocked:()=>music.unlocked,film:showSeaFilm,score:music.playOnce,showAll:seen.showAll,
        // Lantern Isle is drawn in 3D where the map is, with the wanderer as they look now.
        isle:gl?{look:game.progress.wanderer,worn:game.player.equipped}:null,
        walk(path) { ashore=path; },
        plot(to,breakAway=false) { plotted=to;escape=breakAway; },
        sail(to) { course=to; },
        closed() {
          showSeaFilm(false);
          centreNewMap();
          readoutText=game.ship.note;
          helm.sync();
          if (atSea()) {
            const preview=helm.restore(course ?? plotted ?? (was?null:planned) ?? game.ship.course);
            if (preview && plotted && !course) readoutText=preview.detail;
          }
          refresh();
          if (ashore) walkToShore(ashore);
          else if (course) helm.choose('go');
          else if (escape) helm.choose('detour');
          // The button that opened the page was drawn again meanwhile.
          if (document.activeElement===document.body) document.querySelector('#context-actions button')?.focus({preventScroll:true});
        },
      });
    } catch (error) {
      report(error,'Ship orders could not open');
      refresh();
    }
  }

  /** Do what a context option's button does (onAction): a keeper's hall, a cave's crossing, or the turn pipeline. */
  function runOption(option) {
    if (option.kind === 'interact' && option.o.keeper && option.o.guard) {
      keeperHall.show(option.o);
      return;
    }
    // Going into a cave, or coming out of one, is done in the dark of its crossing (ui/caveVeil.js).
    if ((option.kind === 'interact' && option.o.enters && !option.o.guard) || option.kind === 'leave') { crossCave(option); return; }
    takeOption(option);
  }

  /** Is the site a guard holds (a hunt's lord, a keeper…) in reach: stood on or beside? Its fight starts there. */
  function siteInReach(foe) { return !!foe?.site && hexDistance(foe.site, player.position) <= 1; }

  /**
   * A walk up to a site's guard that has ended short of its site (its ground was not mapped when it set out:
   * ui/moveIntent.js enemyTap): one more leg, into reach of it. Null when in reach, or there is no way.
   */
  function guardLeg() {
    const foe = ui.hunt;
    if (!foe?.site || foe.health <= 0 || siteInReach(foe) || game.battle || game.scene) return null;
    const leg = planApproach(groundOf(game), player.position, foe.site, { knows: memory.isKnown, stepCost: planningCost(game), avoid: enemyInfo });
    return leg?.path.length ? leg.path : null;
  }

  /** Start the fight with a site's guard, as its site's button does; refused, the readout says why. */
  function fightGuard(foe) {
    ui.hunt = null;
    const option = contextOptions().find((x) => x.kind === 'interact' && hexEquals(x.o.at, foe.site));
    if (option) runOption(option);
    else takeOption({ kind: 'interact', o: { at: { q: foe.site.q, r: foe.site.r } } });
  }

  /** Take a context option through the turn pipeline, and say what came of it. */
  function takeOption(option) {
    const { kind, o } = option;
    const result = act(actionFor(option));
    ui.preview = null;
    ui.noWay = null;
    ui.selected = o.at ?? null;
    if (result.ok) readoutText = clockText.describeEvents(lastEvents);
    else if (kind === 'gather') readoutText = gatherText.describeGatherRefused(result.reason, labelOf(o.at));
    else if (kind === 'interact') readoutText = poiText.describeInteractRefused(result.reason, labelOf(o.at));
    else if (kind === 'return') readoutText = expeditionText.describeReturnRefused(result.reason);
    else if (kind === 'probe') readoutText = anomalyText.describeProbeRefused(result.reason);
    else if (kind === 'camp') readoutText = 'You cannot make camp now';
    else if (kind === 'winch') readoutText = mechanismText.describeWinchRefused(result.reason);
    else if (kind === 'leave') readoutText = interiorText.describeLeaveRefused(result.reason, insideKind());
    else if (kind === 'searchLead' || kind === 'recoverRemains') readoutText = leadText.describeLeadRefused(kind, result.reason);
    else if (kind === 'secureInsight') readoutText = expeditionText.describeSecureRefused(result.reason);
    else readoutText = combatText.describeCombatRefused(kind, result.reason);
    refresh();
    return result;
  }

  /**
   * Going into a cave or coming out of one (`option`: the Enter or the Leave button's). The screen goes dark
   * first, the camera closing on the cave's mouth on the way in; the action is taken and the map turned to the
   * other place unseen; then the way in shows the cave's name and opens from the wanderer's lantern, and the way
   * out clears warm and fast. Nothing else is taken meanwhile.
   */
  async function crossCave(option) {
    crossingCave = true;
    try {
      travel.stop({ silent: true });
      const goingIn = option.kind === 'interact';
      const from = cam;
      let pushing = goingIn && motion;
      if (pushing) {
        // The push into the dark: as a fall's close-in (render/fall.js), aimed at the mouth.
        camGlide = null;
        camFollow = null;
        const centre = camera.centerOnHex(cam, option.o.at);
        const timing = { zoom: caveCoverMs(true) * 1.15 };
        const start = performance.now();
        const tick = () => {
          if (!pushing) return;
          setCamera(camera.clampCamera(fallArt.fallCamera(from, centre, performance.now() - start, timing)));
          onFrame(tick);
        };
        onFrame(tick);
      }
      await caveVeil.cover({ quick: !goingIn });
      // (The land's camera is put by as it was before the push.)
      pushing = false;
      cam = from;
      takeOption(option);
      if (goingIn && game.interior && !game.scene && !game.battle && game.expedition.status === 'active') {
        const told = lastEvents.find((e) => e.type === 'interiorEntered');
        sfx?.play(insideKind() === 'ruin' ? 'ruinIn' : 'caveIn');
        const arrival = motion ? arriveInside() : null;
        const { width, height } = surface.getSize();
        const view = mainView(width, height);
        const at = hexToScreen(view, standing());
        const box = canvas.getBoundingClientRect();
        const light = wandererColours().light;
        // Told at length the first few times; after that the name is only passed by.
        const walked = crossings + (game.journal?.entries ?? []).filter((e) => e.type === 'interiorWalked').length;
        crossings += 1;
        await caveVeil.arrive(
          interiorText.arrivalCard({ name: caveName(), rooms: caveNow().rooms, lantern: !!told?.lantern, kind: insideKind() }),
          { x: box.left + at.x, y: box.top + at.y - view.size * 0.5 },
          [(light >> 16) & 255, (light >> 8) & 255, light & 255],
          { brief: walked >= 3, onOpen: arrival?.settle, onSkip: arrival?.done },
        );
      } else if (!goingIn && !game.interior) await caveVeil.bloom();
      else await caveVeil.flash();
    } catch (err) {
      report(err, 'Crossing failed');
      caveVeil.flash();
    } finally {
      crossingCave = false;
      pickups.flush();
    }
  }

  const wakeBar = createWakeBar({
    root: document.getElementById('wake-bar'),
    meter: document.getElementById('wake-meter'),
    text: document.getElementById('wake-text'),
    home: document.getElementById('home-estimate'),
    weather: document.getElementById('weather-line'),
    bonus: document.getElementById('home-bonus'),
  });
  // The Wake at the top of a fight: the meter alone (no way home to plan from inside one).
  const battleWakeMeter = document.getElementById('battle-wake');
  const battleWake = createWakeBar({ root: battleWakeMeter, meter: battleWakeMeter, text: document.getElementById('battle-wake-text') });
  // The Home line plans the walk home: the same as a tap on the sanctuary, which is seldom on screen
  // (a route shown, its cost told, and a second press or a tap on it walks it).
  document.getElementById('home-estimate').addEventListener('click', () => {
    if (game.expedition.status !== 'active') return;
    if (atSea()) { helm.choose(sailing.canSteer(game.ship)?'rig':'orders'); return; }
    if (game.ship && (game.ship.shore!=='harbour' || game.ship.battle)) {
      travel.stop();
      showFleet('island');
      return;
    }
    if (world.harbour) { crossZone('backToPass'); return; }
    // (From inside a cave there is no walk home to plan: the line is the way out, and pressing it walks there.)
    if (game.interior) { if (!crossingCave) handleInsideTap(caveNow().mouth); return; }
    handleTap(world.sanctuary);
  });

  // The event panel (W02): the scene of a site (W03, systems/sites.js) while one is up. Each option
  // goes through the turn pipeline (not a turn: eventChoose costs nothing). The debug preview
  // (`?debug=event`) shows data/debugEvents.js instead, and changes nothing.
  const eventPreview = { event: null, chain: null, picks: 0 };
  function sceneChoose(index) {
    const event = sceneEvent(game);
    if (!event) return { refused: eventText.describeRefused({ reason: 'noOption' }) };
    const missing = optionsOf(event, eventContextOf(game))[index]?.missing ?? [];
    const result = act({ type: 'eventChoose', option: index });
    if (!result.ok) return { refused: eventText.describeRefused({ reason: result.reason, missing }) };
    readoutText = clockText.describeEvents(lastEvents);
    if (event.id === 'stairOpen') return { view: null, straightOn: true };
    const teeth = spoils.wolfStonesOutcome(lastEvents);
    if (teeth?.reveal) return { view: null, straightOn: true };
    const told = lastEvents.find((e) => e.type === 'eventResolved');
    const lines = teeth?.lines ?? eventText.appliedLines(told.applied);
    if (lastEvents.some((e) => e.type === 'defeated')) lines.push('You fall, and wake at the sanctuary.');
    // (A card found with the pouch full asks what makes way for it next, as a pick.)
    const pickNext = spareOffer(game) ? 'swap' : scenePick(game)?.pool ?? false;
    const view = eventText.outcomeView({ text: told.text, effects: [], chain: told.chain }, lines, { fight: !!game.battle, pick: pickNext });
    // An option that leads straight to a find has no screen of its own: what it did heads the pick (ui/eventPanel.js).
    const fell = lastEvents.some((e) => e.type === 'defeated');
    return { view, straightOn: !!pickNext && !game.battle && !fell };
  }
  // A card found with the pouch full (systems/pouch.js spareOffer): the pouch card at `index` makes way for it, or it is left (null).
  function swapChoose(spare, index) {
    const result = act({ type: 'swapCard', index, card: spare.id, ...(index === null ? {} : { out: player.pouch[index]?.id }) });
    if (!result.ok) return { refused: pouchText.describePouchRefused(result.reason) };
    readoutText = clockText.describeEvents(lastEvents);
    return { view: null, straightOn: true };
  }
  // W04: a reward pick, through the pipeline like an option (eventPick: not a turn either).
  function scenePickChoose(index) {
    const result = act({ type: 'eventPick', choice: index });
    if (!result.ok) return { refused: eventText.describeRefused({ reason: result.reason }) };
    readoutText = clockText.describeEvents(lastEvents);
    const told = lastEvents.find((e) => e.type === 'rewardPicked');
    const lines = eventText.pickedLines(told);
    if (lastEvents.some((e) => e.type === 'defeated')) lines.push('You fall, and wake at the sanctuary.');
    const deckPick = ['technique', 'hone', 'cut', 'master'].includes(told.pool);
    const text = told.pool === 'rooms' ? (told.picked ? 'You go on, further in.' : 'You turn back for the open air.')
      : deckPick ? (told.picked ? 'You go over it once more, and walk on.' : 'You leave your deck as it is.')
      : told.picked ? 'You pack it away.' : 'You leave it all where it lies.';
    const view = eventText.outcomeView({ text, effects: [], chain: sceneEvent(game) ? game.scene.id : null }, lines, { fight: !!game.battle, pick: scenePick(game)?.pool ?? false });
    // What was taken is on the tile just pressed and in the readout: the panel goes straight on
    // (ui/eventPanel.js), unless there is more to tell (a fight starts, or you fell).
    const fell = lastEvents.some((e) => e.type === 'defeated');
    return { view, straightOn: !game.battle && !fell };
  }
  /**
   * Where the scene in front of the player is, for its picture and heading (ui/sceneBanner.js,
   * ui/eventText.js placeKicker): the kind of place, its name, the ground it stands on and the Wake's band.
   */
  const [{ createSceneBanner }, { POI_TYPES }, { createKeeperHall }, { createDescent }] = await Promise.all([
    import('./ui/sceneBanner.js'), import('./data/pois.js'), import('./ui/keeperHall.js'), import('./ui/descent.js'),
  ]);
  // Re-read the guard and the options after preparing. Equipment changes still
  // use the ordinary Pack, including any world turns and interruptions they cost.
  const atKeep = site => contextOptions().find(({ kind, o }) => kind === 'interact'
    && o.guard?.id === site.guard.id && o.keeper === site.keeper && hexEquals(o.at, site.at));
  const keeperHall = createKeeperHall(document.getElementById('keeper-hall'), {
    motion, world: () => world, refresh,
    createGl: gl && ((canvas, onRestore) => glArt.createGlTerrain(canvas, { motion, onRestore, quality: quality.profile })),
    light: (at, width, height) => ({
      turn: game.clock.turn, weather: skyNow(), wakeBand: bandIndexOf(game), horizon: horizon(world.countryAt(at), width, height),
    }),
    enter: () => sfx?.play('ruinIn'),
    choose: sceneChoose,
    challenge(site) {
      const option = atKeep(site);
      if (option) takeOption(option);
      else refresh();
    },
    pack(site) {
      inventoryPanel.open();
      document.getElementById('pack-dialog').addEventListener('close', () => {
        if (fieldBlocked() || falling || game.expedition.status !== 'active') return;
        const option = atKeep(site);
        if (option) keeperHall.show(option.o, null, true);
      }, { once: true });
    },
    deckView: () => inventoryView(game),
    refreshSite: (site) => atKeep(site)?.o ?? site,
    setAside(card, aside) {
      const result = act({ type: 'setAside', card, aside });
      const text = result.ok ? clockText.describeEvents(lastEvents) : pouchText.describeSetAsideRefused(result.reason);
      readoutText = text;
      refresh();
      return { ok: result.ok, text };
    },
  });
  function scenePlace() {
    const sc = game.scene;
    // (With no scene, a found card that needs room in the pouch: where it was found, in a place or on a body.)
    const find = !sc && spareOffer(game) ? game.log.findLast((e) => e.type === 'cardFound') : null;
    const at = sc?.at ?? find?.at ?? player.position;
    const poi = find?.poi || (sc && !sc.spoils && !sc.travel && !sc.lead) ? world.poiAt(at) : null;
    // (A pass whose guardian has fallen is drawn with nobody on its stair.)
    const open = poi?.type === 'pass' && game.changes.poiUsesTaken(at) > 0;
    const kind = !sc ? (find?.enemy ? 'spoils' : poi?.type ?? 'travel') : sc.spoils ? 'spoils' : sc.travel ? 'travel' : sc.lead ? 'lead' : open ? 'passOpen' : poi?.type ?? 'travel';
    return {
      kind,
      typeName: poi ? POI_TYPES[poi.type]?.name ?? null : null,
      name: poi?.name ?? null,
      terrain: world.tileAt(at)?.terrain ?? 'grassland',
      country: world.countryAt(at),
      band: game.expedition.status === 'active' ? bandIndexOf(game) : 0,
      seed: hashInts(seedToNumber(world.seed), at.q, at.r) >>> 0,
    };
  }
  const descent = createDescent(document.getElementById('descent'), {
    motion,
    sound: (name) => sfx?.play(name),
    thunder: () => ambience?.thunder(.82, thunderDelayMs(.82)),
    advance() {
      const result = act({ type: 'stairStep' });
      showAmbience();
      return result.ok;
    },
    leave: (option) => !sceneChoose(option).refused,
    enterHarbour: harbourOpen() ? () => crossZone('enterHarbour') : null,
    refresh,
  });
  const eventDialog = document.getElementById('event-dialog');
  const eventPanel = createEventPanel(
    {
      banner: createSceneBanner(document.getElementById('event-banner'), { motion, isShown: () => eventDialog.open }),
      kicker: document.getElementById('event-kicker'),
      dialog: document.getElementById('event-dialog'),
      title: document.getElementById('event-title'),
      text: document.getElementById('event-text'),
      options: document.getElementById('event-options'),
      outcome: document.getElementById('event-outcome'),
      outcomeText: document.getElementById('event-outcome-text'),
      outcomeLines: document.getElementById('event-outcome-lines'),
      message: document.getElementById('event-message'),
      next: document.getElementById('event-next'),
      seen,
    },
    {
      scene() {
        const spare = eventPreview.event ? null : spareOffer(game);
        if (spare) return { pick: eventText.swapView(spare, player.pouch), place: scenePlace() };
        const pick = eventPreview.event ? null : scenePick(game);
        if (pick) return { pick: eventText.pickView(pick, pickContextOf(game)), place: scenePlace() };
        const event = eventPreview.event ?? sceneEvent(game);
        // Show the Warden's Seal before offering the stair. Once the player
        // chooses to descend, nothing should interrupt the walk.
        if (!eventPreview.event && (event?.id === 'stairDescent' ||
            (event?.id === 'stairOpen' && spoilsPanel.waiting))) return null;
        return event ? { event, options: optionsOf(event, eventContextOf(game)), place: scenePlace() } : null;
      },
      onPick: (index) => { const spare = spareOffer(game); return spare ? swapChoose(spare, index) : scenePickChoose(index); },
      onSound: (sounds) => sfx?.playAll(sounds),
      onChoose(index) {
        if (!eventPreview.event) return sceneChoose(index);
        const u32 = hashInts(seedToNumber(world.seed), eventPreview.picks++, index);
        const r = resolveOption(eventPreview.event, index, eventContextOf(game), u32);
        if (!r.ok) return { refused: eventText.describeRefused(r) };
        eventPreview.chain = r.chain;
        return { view: eventText.outcomeView(r) };
      },
      onNext() {
        if (!eventPreview.event) return; // the game has moved on already: a chain is the next scene
        eventPreview.event = eventPreview.chain ? DEBUG_EVENTS.byId[eventPreview.chain] : null;
        eventPreview.chain = null;
      },
    },
  );
  document.getElementById('event-dialog').addEventListener('close', () => { if (!eventPreview.event) refresh(); });
  function openEventPreview() {
    eventPreview.event = DEBUG_EVENTS.list[0];
    eventPreview.chain = null;
    eventPanel.show();
  }

  // The battle scene (G08): every action in it is one battle turn through the pipeline.
  const battlePanel = createBattlePanel(
    {
      dialog: document.getElementById('battle-dialog'),
      stage: document.getElementById('battle-stage'),
      turn: document.getElementById('battle-turn'),
      terms: document.getElementById('battle-terms'),
      status: document.getElementById('battle-status'),
      canvas: document.getElementById('battle-canvas'),
      enemies: document.getElementById('battle-enemies'),
      you: document.getElementById('battle-you'),
      energy: document.getElementById('battle-energy'),
      drawPile: document.getElementById('battle-draw'),
      discardPile: document.getElementById('battle-discard'),
      cornerL: document.getElementById('battle-corner-left'),
      cornerR: document.getElementById('battle-corner-right'),
      hint: document.getElementById('battle-hint'),
      bar: document.getElementById('battle-bar'),
      plays: document.getElementById('battle-plays'),
      glow: document.getElementById('battle-glow'),
      choiceRow: document.getElementById('battle-choice-row'),
      choices: document.getElementById('battle-choices'),
      cancel: document.getElementById('battle-cancel'),
      hand: document.getElementById('battle-hand'),
      basics: document.getElementById('battle-basics'),
      message: document.getElementById('battle-message'),
    },
    {
      scene: () => (game.battle ? {
        battle: game.battle,
        arena: game.ship?.raid ? reachAccess()?.shore?.islandArena(game.ship) : null,
        landingTitle: game.ship?.raid ? dialog=>reachAccess().shore.showLandingTitle(dialog,game.ship,game.battle) : null,
        // A fight inside a cave (systems/interior.js) is drawn in a chamber of it: floor round the lines, rock
        // beyond, the cave's light, and nothing of the land (world/interiorGen.js caveArenaTile).
        ...(game.interior ? {
          tileAt: insideArena(game.battle.origin(), game.interior.at),
          has: () => true,
          poiAt: NOTHING,
          sanctuary: null,
          inside: insideLight(),
          lamp: insideLamp(),
        } : { tileAt: world.tileAt, has: world.has, poiAt: poiInfo, sanctuary: world.sanctuary }),
        weather: weatherNow() === 'wakestorm' ? 'storm' : weatherNow(),
        weatherState: () => weatherRenderState(performance.now()),
        wakeBand: game.expedition?.status === 'active' ? bandIndexOf(game) : 0,
        turn: game.clock.turn,
        // What the place does to the fight, shown for the whole of it (ui/battleText.js battleTermPills).
        terms: battleFlow.fightTermsOf(game), ground: game.interior ? {} : battleFlow.terrainBattleRules(world, player.position),
        songPills: songText.battleSongPills(game),
        // What the Attack button is called: the plain attack of the weapon in hand (data/items.js `verb`).
        verb: weaponVerb(player.inventory),
        // Plain numbers on the cards: your Focus before the fight; null for live ones.
        plain: cardNumbers.live ? null : battleFlow.focusBefore(game),
        // The weapon in hand, drawn as the card the bar stands on (its picture and name; null bare-handed).
        weapon: equippedIn(player.inventory, 'weapon'),
      } : null),
      onAct(a) {
        const result = act(battleFlow.fromBattleAction(a));
        if (!result.ok) return battleText.describeBattleRefused(result.reason, battleFlow.fightTermsOf(game));
        const shown = clockText.describeEvents(lastEvents);
        readoutText = shown;
        const ended = !game.battle;
        // While the battle goes on, show its new state at once. When it has ended the panel shows
        // the last blow first, then calls onEnded.
        if (!ended) refresh();
        return { text: shown, events: lastEvents, ended };
      },
      onEnded() {
        // Back on the map, where the battle started (or at the sanctuary after a defeat).
        battlePanel.close();
        Object.assign(ui, { selected: null, noWay: null });
        followPlayer();
        refresh();
      },
      onSound: (sounds) => sfx.playAll(sounds),
      motion,
      quality: () => quality.profile,
      // The battle's ground is drawn like the main map's: in 3D with weather & daylight where that is.
      createGl: gl ? (under, onRestore) => glArt.createGlTerrain(under, { motion, onRestore, quality: quality.profile, weather: true }) : null,
    },
    report,
  );
  // The battle cannot be skipped: if the dialog is closed while a battle runs (Escape on some browsers), it reopens.
  document.getElementById('battle-dialog').addEventListener('close', () => { if (game.battle) refresh(); });

  // Graphics setting in the Menu (core/quality.js): Auto, High, Balanced, Low.
  const qualityControl = document.getElementById('quality-control');
  function syncQualityButtons() {
    if (!qualityControl) return;
    for (const btn of qualityControl.querySelectorAll('button[data-quality]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.quality === quality.mode));
    }
  }
  applyQuality = (prof) => {
    gl?.setQuality?.(prof);
    battlePanel?.setQuality?.(prof);
    keeperHall.setQuality(prof);
    surface.requestRepaint();
    if (!gl?.hasWeather) sky.requestRepaint();
    syncQualityButtons();
  };
  syncQualityButtons();
  qualityControl?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-quality]');
    if (!btn) return;
    governor.reset();
    quality.setMode(btn.dataset.quality);
  });

  const worldPanel = createWorldPanel(
    {
      button: document.getElementById('seed-button'),
      buttonText: document.getElementById('seed-text'),
      dialog: document.getElementById('world-dialog'),
      form: document.getElementById('world-form'),
      current: document.getElementById('world-current-seed'),
      newWorld: document.getElementById('world-new'),
      close: document.getElementById('world-close'),
      saveStatus: document.getElementById('save-status'),
      saveMessage: document.getElementById('save-message'),
      exportSave: document.getElementById('save-export'),
      importSave: document.getElementById('save-import'),
      backup: document.getElementById('save-backup'),
    },
    {
      onNewWorld: () => newWorldPanel.open(),
      onExport: () => exportSave(),
      onImport: (show) => pickImport(show),
      onBackup: () => downloadBackup(),
      onOpen: () => showBackups(),
    },
  );
  document.getElementById('world-dialog').addEventListener('close', () => refresh());

  // ---------------------------------------------------------------- saving and loading (Task 13)

  /** Give the browser a file to save. */
  function download(name, content) {
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  /** Download the current world's save; returns what to show. */
  function exportSave() {
    if (damaged) return 'There is no world to export yet: download the damaged save instead.';
    const name = saveSlot.exportFileName(game);
    download(name, saveSlot.exportText(game));
    return `Save exported as ${name}.`;
  }

  /** Download the saves put aside in this browser, one with each press (a phone refuses several at once). */
  let nextBackup = 0;
  function downloadBackup() {
    const list = storage ? saveSlot.backups(storage) : [];
    if (!list.length) return 'There is no backup in this browser.';
    const at = nextBackup++ % list.length;
    const name = saveText.backupFileName(list[at].key);
    download(name, list[at].raw);
    return saveText.backupDownloaded(name, at + 1, list.length);
  }
  const showBackups = () => {
    const n = storage ? saveSlot.backups(storage).length : 0;
    worldPanel.showBackups(n ? saveText.backupLabel(n) : '');
  };

  /** What the current save holds, for the confirmations (null while the save is damaged). */
  const currentSummary = () => (damaged ? null : gameSummary(game));

  /**
   * Make way for a new game in the slot: a damaged save is kept as a backup
   * first (if that fails, the player is asked whether to go on without one).
   * Resolves true when it is safe to replace.
   */
  async function clearDamaged() {
    if (!damaged) return true;
    const kept = storage ? saveSlot.setAsideDamaged(storage, damaged.raw) : { ok: false, error: 'browser storage is unavailable' };
    if (!kept.ok && !(await confirmPanel.ask(saveText.confirmNoBackup(kept.error, damaged.outdated)))) return false;
    damaged = null;
    recoveryPanel.close();
    return true;
  }

  /** Clear the previous map's route, selection and camera motion together. */
  function centreNewMap() {
    Object.assign(ui, { selected: null, hovered: null, preview: null, noWay: null, travelTarget: null, towards: null, hunt: null });
    lastPointer = null;
    shownAt = { ...standing() };
    walkGlide = cameFrom = null;
    gait.reset();
    const centred=camera.centerOnHex({ ...cam, bounds: camera.gridWorldBounds(world.radius) }, player.position);
    updateCamera(shoreMap?shoreMap.centre(centred,game,surface.getSize(),tilted):centred);
  }

  /** Switch the map under the same veil used for setting out. */
  async function crossZone(type) {
    if (crossing.isOpen) return;
    const outward = type === 'enterHarbour';
    travel.stop({ silent: true });
    flushSave();
    await crossing.cover(outward ? 'The Drowned Reach' : 'The cliff stair', {
      kicker: outward ? 'The harbour' : 'Back at the pass',
    });
    const result = act({ type });
    if (!result.ok) {
      crossing.cancel();
      report(new Error(result.error ?? result.reason), 'Could not cross the stair');
      return;
    }
    if (outward) descent.close();
    resetTurnMark();
    hints.clear();
    momentCard.clear();
    pickups.clear();
    houndBeat.clear();
    centreNewMap();
    readoutText = clockText.describeEvent(result.events[0]);
    refresh();
    await crossing.reveal();
    refresh();
  }

  /** Put `next` in play (a new world or an imported save), save it, and show it. */
  function adopt(next, readout) {
    trail.set(game, null);
    resetTurnMark();
    travel.stop({ silent: true });
    battlePanel.close();
    useGame(next);
    clearMapLookups();
    freshWorld = false; // (saved below: from now on a new world replaces it)
    writeSeedToUrl(game.seed);
    worldPanel.showSeed(game.seed);
    pendingEnd = null;
    pendingAnswer = null;
    lastEvents = [];
    momentCard.clear(); // (a moment of the world before is not this one's)
    pickups.clear();
    spoilsPanel.clear();
    newTrophies.clear();
    houndBeat.clear();
    sanctuaryPanel.close();
    startPanel.close();
    autosave();
    readoutText = readout;
    centreNewMap();
    refresh(); // between expeditions this opens the sanctuary screen
  }

  /**
   * The new-world screen chose `seed` and who sets out: confirm when a world would be replaced (a save, or a
   * damaged one), then make it and cross straight into the Outer Wilds. Resolves false if the world was kept.
   */
  let titleLingers = false;
  async function startNewWorld(seed, choice) {
    if (crossing.isOpen) return false;
    if (!freshWorld || damaged) {
      const ok = await confirmPanel.ask(
        saveText.confirmReplace({ current: currentSummary(), damaged: !!damaged, outdated: !!damaged?.outdated, seed }),
        { offerExport: !damaged },
      );
      if (!ok || !(await clearDamaged())) return false;
    }
    // A fresh page has already built this unplayed seed. On a phone rebuilding
    // all 21,931 hexes here stalls the first tap on Set out.
    const next = freshWorld && seed === game.seed ? game : newGame(seed);
    wanderer.chooseWanderer(next, choice); // its first moment: the background is taken on at once
    // The first world a player begins opens with a few lines over the sanctuary at night (ui/prologue.js); the
    // fade to black then comes down over its last picture.
    const told = seen.first('prologue') && (await prologue.play());
    // Fade to black over the screens, make the world unseen, then say where you are and fade in on the map.
    await crossing.cover('Entering the Outer Wilds', { kicker: 'Expedition 1' });
    prologue.close();
    // From the main menu its music is not cut off: it plays on as the new world's first track (audio/music.js).
    titleLingers = startPanel.open;
    music.newWorld();
    newWorldPanel.close();
    worldPanel.close();
    adopt(next, worldFx.GOAL);
    beginNewWorld({ told });
    await crossing.reveal();
    refresh(); // the goal, held while the veil was up, is shown now
    return true;
  }

  // Import: one hidden file input, shared by every panel that offers it.
  const importInput = document.getElementById('import-file');
  let onPicked = null;
  importInput.addEventListener('change', () => {
    const file = importInput.files?.[0] ?? null;
    importInput.value = '';
    const cb = onPicked;
    onPicked = null;
    if (file && cb) cb(file);
  });

  /** Pick a save file, check it, confirm, and load it. Problems are shown through `show`. */
  function pickImport(show) {
    show('');
    onPicked = async (file) => {
      if (file.size > saveText.MAX_IMPORT_BYTES) { show(saveText.describeImportError('the file is far too large to be a save')); return; }
      let content;
      try {
        content = await file.text();
      } catch (err) {
        show(saveText.describeImportError(`the file could not be read (${err?.message ?? err})`));
        return;
      }
      const r = parseSave(content, { mend: true });
      if (!r.ok) { show(saveText.describeImportError(r.error)); return; }
      const incoming = gameSummary(r.game);
      const ok = await confirmPanel.ask(
        saveText.confirmImport({ current: currentSummary(), damaged: !!damaged, outdated: !!damaged?.outdated, incoming, notes: saveText.importNews(r) }),
        { offerExport: !damaged },
      );
      if (!ok || !(await clearDamaged())) { refresh(); return; }
      if (r.aside && storage) saveSlot.keepVoyage(storage, r.game, content);
      adopt(r.game, r.carried ? `${saveText.describeImported(incoming)} ${saveText.describeCarried(r.carried)}` : saveText.describeImported(incoming));
      worldPanel.close();
    };
    importInput.click();
  }

  const confirmPanel = savePanels.createConfirmPanel(
    {
      dialog: document.getElementById('confirm-dialog'),
      title: document.getElementById('confirm-title'),
      lines: document.getElementById('confirm-lines'),
      confirm: document.getElementById('confirm-ok'),
      cancel: document.getElementById('confirm-cancel'),
      exportFirst: document.getElementById('confirm-export'),
      message: document.getElementById('confirm-message'),
    },
    { onExport: () => exportSave() },
  );

  /** Tell what loading did to a voyage in the Reach, once; `then` when it has been read, or at once with nothing to tell. */
  function tellVoyageNews(then = () => {}) {
    if (!voyageNews) { then(); return; }
    const { title, lines, download: keep } = voyageNews;
    voyageNews = null;
    confirmPanel.ask({ title, lines, confirm: 'Continue' }, { calm: true, offerExport: !!keep, exportText: 'Download a copy', exportAs: () => {
      download('everwake-voyage-save.json', slot.raw);
      return 'Downloaded everwake-voyage-save.json.';
    } }).then(then);
  }

  let asking = false;
  whichTab = async () => {
    if (asking) return;
    asking = true;
    travel.stop({ silent: true });
    try {
      for (let done = false; !done;) {
        const here = glance(serializeGame(game));
        const there = glance(saves.newer());
        // (Going back is never the answer under Enter.)
        const other = await confirmPanel.ask(saveText.whichTab({ here, there }), { calm: isLater(here, there), must: true });
        const kept = other ? saves.giveWay(game) : saves.replace();
        done = kept.ok || await confirmPanel.ask(saveText.confirmNoCopy(kept.error));
        if (done && other) { leaving = true; window.location.reload(); return; }
        if (done && !kept.ok) saves.claim();
      }
    } finally { asking = false; }
    autosave();
    refresh();
  };

  // The main menu. With no save (`freshWorld`: the world behind it is a throwaway) its way in is New world.
  let freshWorld = false;
  const startPanel = savePanels.createStartPanel(
    {
      dialog: document.getElementById('start-dialog'),
      scene: document.getElementById('start-scene'),
      link: document.getElementById('start-link'),
      message: document.getElementById('start-message'),
      cont: document.getElementById('start-continue'),
      world: document.getElementById('start-world'),
      newWorld: document.getElementById('start-new'),
      importSave: document.getElementById('start-import'),
    },
    {
      // Only with a save: between expeditions it opens on the sanctuary, mid-expedition on the map where it was.
      onContinue() {
        // A battle under way opens at once: its own lines say what is happening.
        readoutText = game.battle ? '' : saveText.describeContinued(gameSummary(game));
        if (carried) readoutText = `${readoutText} ${saveText.describeCarried(carried)}`;
        carried = null;
        refresh(); // between expeditions this opens the sanctuary screen
        tellVoyageNews();
      },
      onNewWorld: () => newWorldPanel.open(freshWorld ? game.seed : urlSeed !== game.seed ? urlSeed : null),
      onImport: (show) => pickImport(show),
      onReopened: () => recoveryPanel.raise(),
    },
  );
  // The title track plays while the menu is up, and gives way to the game's music as it goes.
  // (Not if it was only closed by Escape on the wake screen: it is opened again before this hears of it.)
  document.getElementById('start-dialog').addEventListener('close', () => {
    if (startPanel.open) return;
    music.setTitle(false, { linger: titleLingers });
    titleLingers = false;
    showAmbience(); // the world's weather fades in now the menu is gone
  });

  const recoveryPanel = savePanels.createRecoveryPanel(
    {
      dialog: document.getElementById('recovery-dialog'),
      title: document.getElementById('recovery-title'),
      reason: document.getElementById('recovery-reason'),
      note: document.getElementById('recovery-note'),
      message: document.getElementById('recovery-message'),
      download: document.getElementById('recovery-download'),
      retry: document.getElementById('recovery-retry'),
      importSave: document.getElementById('recovery-import'),
      newWorld: document.getElementById('recovery-new'),
    },
    {
      onDownload() {
        download(saveText.heldFileName(damaged.outdated), damaged.raw);
        return saveText.heldDownloaded(damaged.outdated);
      },
      onRetry: () => window.location.reload(),
      onImport: (show) => pickImport(show),
      onNewWorld: () => newWorldPanel.open(urlSeed),
    },
  );

  // The atlas uses the live memory for both scales. No explored map or
  // landmark coordinates are duplicated in saves.
  const [bearings, atlas, firstTask] = await Promise.all([
    import('./ui/bearings.js'), import('./ui/atlas.js'), import('./ui/firstTask.js'),
  ]);
  const trail = atlas.createTrail(qualityStorage);
  // With nothing tracked, a new wanderer's first quests are pointed to in turn (ui/firstTask.js).
  const task = firstTask.createFirstTask(qualityStorage);
  const trailBox = document.getElementById('trail');
  const needle = trailBox.querySelector('.trail__needle');
  function showTrail() {
    destination = game.interior || falling ? null : atSea() ? helm.compass() : trail.resolve(game) ?? task.resolve(game, reachAccess()?.shore?.reachTask);
    trailBox.hidden = !destination;
    if (!destination) return;
    trailBox.dataset.kind = destination.kind;
    trailBox.querySelector('strong').textContent = destination.label;
    const toDo = destination.kind === 'task';
    trailBox.querySelector('.trail__target').title = !toDo ? 'Open the atlas' : world.harbour ? 'Your next task' : 'Your next task: open your quests';
    trailBox.querySelector('.trail__clear').setAttribute('aria-label', toDo ? 'Put this task away' : 'Stop tracking');
    trailBox.querySelector('.trail__clear').title = toDo ? 'Put this task away' : 'Stop tracking';
    if (toDo) {
      trailBox.querySelector('small').textContent = destination.detail;
      // (Not under the title or the fade to black: a world being made clears the notes that wait.)
      if (world.harbour) tellReach();
      else if (!document.querySelector('dialog[open]')) hints.once(`task:${destination.quest}`, firstTask.TASK_HINTS[destination.quest]);
      return;
    }
    if (atSea()) {
      tellReach();
      trailBox.querySelector('small').textContent=destination.detail;
      return;
    }
    const way = bearings.wayTo(player.position, destination.at);
    trailBox.querySelector('small').textContent = destination.kind === 'wonder' ? way.replace(' to the ', ' ') : way;
  }
  /** The note for this kind of step in the Reach, the first time (ui/reachTask.js). */
  function tellReach() {
    const { hint } = destination;
    if (!hint || document.querySelector('dialog[open]')) return;
    // (Put away unread once its step is done: at sea, "Improve one ship card" is behind.)
    hints.once(`reach:${hint}`, { ...reachAccess().shore.reachHint(game, destination), still: () => destination?.hint === hint });
  }
  function track(place) {
    trail.set(game, place);
    showTrail();
    surface.requestRepaint();
    if (place) sfx?.play('bearing');
  }
  const { createWildsongPanel, wonderSpace } = await import('./ui/wildsongPanel.js');
  function takeSongAction(action) {
    if (travel.active || falling || crossingCave) return;
    const result = act(action);
    ui.preview = ui.noWay = ui.selected = null;
    readoutText = result.ok ? clockText.describeEvents(lastEvents) : 'The song falls silent.';
    if (result.ok && (action.recall || action.act === 'listen')) updateCamera(camera.centerOnHex(cam, player.position));
    refresh();
  }
  const songs = createWildsongPanel({
    game: () => game,
    tracked: () => destination?.id,
    onOpen() {
      if (falling || crossingCave || game.battle || game.interior || sceneWaits()) return false;
      travel.stop();
      if (momentCard.showing?.kind === 'call') momentCard.clear();
      notes.clear();
      return true;
    },
    onTrack: (id) => track(id ? atlas.atlasPlaces(game).find((place) => place.id === id) : null),
    approach(to) {
      const preview = nextLegTowards(groundOf(game), legState(to), to);
      if (!preview) return null;
      return {
        steps: preview.path.length, cost: routeText(preview.path),
        go() {
          applyTapAction({ kind: 'travel', preview });
          refresh();
        },
      };
    },
    onStep: handleTap,
    onAct: takeSongAction,
    onSelect: (country) => sfx?.playAll(worldFx.songSounds(country)),
    onTune: (tune) => sfx?.playAll(worldFx.pealSounds(tune)),
  });
  document.getElementById('songs-dialog').addEventListener('close', () => refresh());
  const mapPanel = createMapPanel(
    {
      button: document.getElementById('map-button'),
      dialog: document.getElementById('map-dialog'),
      canvas: document.getElementById('map-canvas'),
      summary: document.getElementById('map-summary'),
    },
    {
      draw(ctx, width, height, { realm, places, target }) {
        // W12: open leads' circles are fitted in too, so the map shows where they point.
        const lv = leadView();
        const cells = memory.knownHexes();
        const view = chart.chartView({ realm, radius: world.radius, known: cells, circles: lv.circles }, width, height);
        drawGrid(ctx, {
          width, height, view,
          cells,
          anomalies: anomalyView(cells, cells), // The chart already contains only known hexes.
          leads: lv, // W12
          has: world.has,
          tileAt: world.tileAt,
          sanctuary: world.sanctuary,
          harbour: !!world.harbour,
          ui: { hovered: null, selected: null, showCoords: false },
          overview: true, chart: true,
          fog: memory,
          nodeAt: nodeInfo,
          poiAt: poiInfo,
          sighted: sightedSites(),
          walked: debugWalked ? memory.isWalked : null,
          // G10: where the Mid Wilds and the Deep Frontier begin, along mapped ground.
          tierRings: world.harbour ? null : tierBoundaries(world).map((r) => r.edges.filter(([a, b]) => memory.isKnown(a) || memory.isKnown(b))),
        }, cells);
        const lookouts = world.pois.filter((p) => p.type === 'lookout' && poiInfo(p)).map((p) => ({ ...hexToScreen(view, p), inside: true, label: '' }));
        // The countries walked into, named across the ground mapped in them.
        const names = bearings.countryNames(cells, world.countryAt, (id) => countriesKnown(game).includes(id))
          .map((c) => ({ ...hexToScreen(view, c.at), name: countryDef(c.id).name, hexes: c.hexes, calm: isCalm(game, c.id) }));
        const marks = chart.drawAtlasChart(ctx, view, width, height, {
          realm, places, target, radius: world.radius, position: player.position, names, lookouts,
        });
        return { view, marks };
      },
      snapshot: () => {
        const places = atlas.atlasPlaces(game);
        const lands = atlas.atlasLands(game);
        return {
          harbour: !!world.harbour, current: world.harbour ? atlas.coastRegion : countryDef(world.countryAt(player.position)),
          known: memory.knownCount, total: memory.totalCount,
          places, lands, brief: atlas.atlasBrief(game), guide: atlas.sealGuide(game, places, lands),
          position: player.position, seals: sealsOf(game), inside: !!game.interior, target: trail.resolve(game),
        };
      },
      target: () => trail.resolve(game),
      onTrack: track,
      summary: () => world.harbour ? `You are ${bearings.whereFrom(player.position, world.harbour, 'the harbour')}.` : bearings.mapSummary({
        known: memory.knownCount, total: memory.totalCount, position: player.position, sanctuary: world.sanctuary,
        tier: tierDefOf(world, player.position).name, country: countryDef(world.countryAt(player.position))?.name ?? null, pass: world.pass?.at ?? null, passOpen: isPassOpen(game),
      }),
      isPickable: (h) => memory.isKnown(h),
      // Travel would carry on behind the modal map: stop it (one tap resumes).
      onOpen: () => { travel.stop(); notes.clear(); },
      onPick(h) {
        // (From inside a cave the land is not in view: say so, and leave the cave's own view alone.)
        if (game.interior) { readoutText = interiorText.describeInsideOnly(caveName(), insideKind()); refresh(); return; }
        ui.preview = null;
        ui.noWay = null;
        ui.selected = h;
        // W05: a site only sighted from afar: its ground is not on the map, so say nothing of it.
        readoutText = memory.isKnown(h) ? describeHex(h) + noteFor(h) : describeSighting(h);
        refresh();
        updateCamera(camera.centerOnHex(cam, h));
      },
    },
    report,
  );

  trailBox.querySelector('.trail__target').addEventListener('click', () => atSea() ? helm.choose('bearing') : destination?.kind !== 'task' ? mapPanel.open() : world.harbour ? followReach() : logPanel.open('quests'));
  trailBox.querySelector('.trail__clear').addEventListener('click', () => {
    if (atSea()) { helm.choose('dismiss'); return; }
    if (destination?.kind === 'task') task.putAway(game, destination.quest);
    track(null);
  });

  // Sanctuary screen: the report of the expedition that just ended, insight
  // and upgrades, crafting from blueprints (G13), and Set out (the only way back to the map).
  const mastery = await import('./systems/deck.js');
  // The wanderer (systems/wanderer.js): chosen on the new-world screen and in the sanctuary's tent.
  // Not a turn; saved straight after. A background taken on at once (a new world's first moment) can change health.
  const wanderer = await import('./systems/wanderer.js');
  const ledger = await import('./systems/ledger.js');
  const saga = await import('./systems/saga.js');
  const sagaText = await import('./ui/sagaText.js');
  const lords = await import('./systems/lords.js');
  const { COUNTRIES } = await import('./data/countries.js');
  const { LEDGER_STEPS } = await import('./data/ledger.js');
  const wandererHandlers = {
    choice: () => wanderer.wandererOf(game),
    // A background the Company's Ledger hasn't opened yet: the step that opens it (systems/ledger.js).
    locked: (id) => (ledger.isBackgroundOpen(game, id) ? null : expeditionText.backgroundLockText(id)),
    onChoose(choice) {
      const r = wanderer.chooseWanderer(game, choice);
      if (r.ok) {
        setWandererLook(game.progress.wanderer);
        autosave();
        refresh();
      }
      return r;
    },
  };
  /**
   * A new world's first moment: the goal is told over the map (ui/worldFx.js GOAL_MOMENT; it waits until the
   * crossing is gone). The readout pairs it with how to take the first step.
   */
  function beginNewWorld({ told = false } = {}) {
    readoutText = text.MOVE_HINT;
    refresh();
    // (The opening, heard to its end, has just said it: ui/prologue.js.)
    if (!told) momentCard.show(worldFx.GOAL_MOMENT);
  }
  const { createCrossingVeil } = await import('./ui/crossingVeil.js');
  const crossing = createCrossingVeil(document.getElementById('crossing-veil'), { motion });
  const { createPrologue } = await import('./ui/prologue.js');
  const prologue = createPrologue({
    dialog: document.getElementById('prologue'),
    line: document.getElementById('prologue-line'),
    skip: document.getElementById('prologue-skip'),
  }, {
    // Each beat has a low far note that climbs; the goal has the bell.
    onBeat: (i, beat) => sfx?.play(beat.title ? 'prologueGoal' : 'prologueBeat', 250, i),
  });

  // The new-world screen (ui/newWorldPanel.js): who sets out, and the seed, then straight into the Outer Wilds.
  const [{ createNewWorldPanel }, { DEFAULT_WANDERER }] = await Promise.all([import('./ui/newWorldPanel.js'), import('./data/wanderer.js')]);
  /** What a world just begun allows (no Company's Ledger steps passed yet): checked against a blank progress. */
  const blankWorld = { progress: { wanderer: DEFAULT_WANDERER, history: [] } };
  const newWorldPanel = createNewWorldPanel(
    {
      dialog: document.getElementById('newworld-dialog'),
      form: document.getElementById('newworld-form'),
      picker: document.getElementById('newworld-wanderer'),
      seed: document.getElementById('newworld-seed'),
      edit: document.getElementById('newworld-edit'),
      random: document.getElementById('newworld-random'),
      daily: document.getElementById('newworld-daily'),
      error: document.getElementById('newworld-seed-error'),
      back: document.getElementById('newworld-back'),
      go: document.getElementById('newworld-go'),
    },
    {
      // The wanderer of the world in hand, when there is one, with a background a new world has open.
      start() {
        if (freshWorld || damaged) return { ...DEFAULT_WANDERER };
        const w = wanderer.wandererOf(game);
        return { ...w, background: ledger.isBackgroundOpen(blankWorld, w.background) ? w.background : DEFAULT_WANDERER.background };
      },
      check: (choice) => wanderer.checkChooseWanderer(blankWorld, choice),
      locked: (id) => (ledger.isBackgroundOpen(blankWorld, id) ? null : expeditionText.backgroundLockText(id)),
      onSetOut: (seed, choice) => startNewWorld(seed, choice),
      // Left without a world: the map's figure wears the look of the world in hand again.
      onBack: () => setWandererLook(game.progress.wanderer),
    },
  );
  function masteryWithHoning() {
    const view = mastery.masteryView(game);
    for (const technique of view.mastered) technique.hone = sanctuaryPrep.honeMasteryView(game, technique.id);
    return view;
  }
  // The opening painting and the return share the same world. The sanctuary alone
  // holds back a newly earned light until its moment in the homecoming.
  function homeScene() {
    const trophies = lords.trophiesOf(game);
    return {
      saga: saga.sagaOf(game),
      tools: toolsOf(game),
      buildings: research.buildingsOf(game),
      fire: ledger.ledgerOf(game).passed.length / Math.max(1, LEDGER_STEPS.length),
      candles: COUNTRIES.map((c) => ({ country: c.id, land: c.name, lord: ENEMY_TYPES[c.lord]?.name ?? c.lord, lit: trophies.includes(c.lord) })),
      heart: hearts.heartsOf(game).set ?? null,
    };
  }
  const sanctuaryPanel = createSanctuaryPanel(
    {
      dialog: document.getElementById('sanctuary-dialog'),
      title: document.getElementById('report-title'),
      summary: document.getElementById('report-summary'),
      rows: document.getElementById('report-rows'),
      insight: document.getElementById('report-insight'),
      balance: document.getElementById('sanctuary-balance'),
      upgrades: document.getElementById('upgrade-list'),
      requisitions: document.getElementById('requisition-list'),
      bought: document.getElementById('insight-bought'),
      armory: document.getElementById('armory-list'),
      hearts: document.getElementById('hearts-list'),
      message: document.getElementById('sanctuary-message'),
      setOut: document.getElementById('set-out'),
      carry: document.getElementById('return-choice'),
      crafts: document.getElementById('craft-list'),
      pouch: document.getElementById('sanctuary-pouch'),
      pouchHeading: document.getElementById('sanctuary-pouch-heading'),
      starts: document.getElementById('start-list'),
      startsHeading: document.getElementById('start-heading'),
      leads: document.getElementById('lead-list'),
      leadsHeading: document.getElementById('lead-heading'),
      research: document.getElementById('research-list'),
      buildings: document.getElementById('build-list'),
      sites: document.getElementById('cairn-sites'),
      tools: document.getElementById('workshop-tools'),
      mastery: document.getElementById('mastery-list'),
      masteryHeading: document.getElementById('mastery-heading'),
      disciplines: document.getElementById('mastery-disciplines'),
      // The place (Sanctuary A): the scene, the station open at the side, and the arrival card.
      scene: document.getElementById('sanctuary-scene'),
      canvas: gl ? document.getElementById('sanctuary-model') : null,
      horizon: document.getElementById('cairn-horizon'),
      cairnTip: document.getElementById('cairn-tip'),
      resetView: document.getElementById('cairn-reset'),
      objective: document.getElementById('cairn-objective'),
      projects: document.getElementById('cairn-projects'),
      stores: document.getElementById('sanctuary-stores'),
      station: document.getElementById('sanctuary-station'),
      stationBody: document.querySelector('#sanctuary-station .station-panel__body'),
      stationTitle: document.getElementById('station-title'),
      stationArt: document.getElementById('station-art'),
      stationStores: document.getElementById('station-stores'),
      back: document.getElementById('station-back'),
      gateSetOut: document.getElementById('gate-set-out'),
      arrival: document.getElementById('sanctuary-arrival'),
      arrivalLine: document.getElementById('arrival-line'),
      arrivalTiles: document.getElementById('arrival-tiles'),
      arrivalReport: document.getElementById('arrival-report'),
      arrivalDismiss: document.getElementById('arrival-dismiss'),
      // Coming home (the voice of the place, the stones lit, the one thing to do next) and the gate's road ahead.
      arrivalVoice: document.getElementById('arrival-voice'),
      arrivalYield: document.getElementById('arrival-yield'),
      saga: document.getElementById('arrival-saga'),
      sagaPips: document.getElementById('saga-pips'),
      sagaText: document.getElementById('saga-text'),
      go: document.getElementById('arrival-go'),
      goText: document.getElementById('arrival-go-text'),
      rite: document.getElementById('sanctuary-rite'),
      riteKicker: document.getElementById('rite-kicker'),
      riteTitle: document.getElementById('rite-title'),
      riteLine: document.getElementById('rite-line'),
      roadNote: document.getElementById('road-note'),
      road: document.getElementById('road-list'),
      kicker: document.getElementById('report-kicker'),
      tiles: document.getElementById('report-tiles'),
      highlights: document.getElementById('report-highlights'),
      // What the expedition kept for good, and the Company's Ledger.
      kept: document.getElementById('report-kept'),
      keptList: document.getElementById('report-kept-list'),
      ledger: document.getElementById('report-ledger'),
      ledgerFill: document.getElementById('ledger-fill'),
      ledgerTotal: document.getElementById('ledger-total'),
      ledgerNext: document.getElementById('ledger-next'),
      ledgerPassed: document.getElementById('ledger-passed'),
      wanderer: document.getElementById('sanctuary-wanderer'),
    },
    {
      wanderer: wandererHandlers,
      quality: () => quality.profile,
      // Tabs open as they are needed, and a newly opened one is told once (ui/hintText.js).
      seen,
      onNewTab: (name) => hints.once(name, hintText.HINTS[name]),
      onSound: (name) => sfx?.play(name),
      view: () => ({
        // The stones of the ring (systems/saga.js), the keeps still held and the way to the stair, for the gate's road ahead.
        world: game.seed,
        ...homeScene(),
        keeps: keepersOf(game).filter((k) => k.health > 0).map((k) => ({ name: ENEMY_TYPES[k.type].name, where: bearings.wayTo(world.sanctuary, k.site) })),
        pass: world.pass ? bearings.wayTo(world.sanctuary, world.pass.at) : null,
        // A new game not yet set out has no report: the screen says where you are, and the first expedition is next.
        waiting: isWaiting(game),
        report: isWaiting(game) ? null : lastReport(game), earlier: game.progress.history.slice(0, -1), insight: game.progress.insight, upgrades: upgradeView(game), requisitions: sanctuaryPrep.requisitionView(game), armory: sanctuaryPrep.armoryView(game), hearts: anomalyText.heartSocketText(hearts.heartView(game)), next: isWaiting(game) ? 1 : game.expedition.number + 1,
        kept: isWaiting(game) ? [] : expeditionText.keptChips(lastReport(game)), ledger: isWaiting(game) ? null : expeditionText.ledgerView(game, lastReport(game)),
        crafts: craftView(game), pouch: pouchList(game), capacity: pouchCapacityOf(game),
        // What is in store, shown over the scene: the materials in the pack, and the lore read (kept).
        stores: {
          wood: countOf(game.player.inventory, 'wood'), stone: countOf(game.player.inventory, 'stone'),
          herbs: countOf(game.player.inventory, 'herbs'), lore: (game.progress.lore ?? []).length,
        },
        // W09: the attuned waystones an expedition can set out from.
        starts: attunedOf(game).map((at) => ({
          at, name: world.poiAt(at)?.name ?? 'Waystone', tier: tierDefOf(world, at).name, distance: hexDistance(at, world.sanctuary),
        })),
        // W12: the open leads and the remains.
        leads: [...researchText.bearingLines(fieldBearings.openBearings(game), world.sanctuary), ...leadText.openLeadLines(leads.leadsOf(game), leads.remainsOf(game), world.sanctuary)],
        // W13: the Workshop.
        research: research.researchView(game),
        // The techniques mastered (systems/deck.js), each of which can be given up here.
        mastery: masteryWithHoning(), carry: mastery.returnOffer(game),
        // The report's picture: the sanctuary, under the sky of the highest the Wake went (render/sceneArt.js).
        banner: {
          kind: 'sanctuary', terrain: world.tileAt(world.sanctuary)?.terrain ?? 'grassland',
          band: sanctuaryBand(),
          seed: hashInts(seedToNumber(world.seed), game.expedition.number, 7) >>> 0,
        },
      }),
      // Mastering a proven technique for its insight is not a turn; saved straight after.
      onMaster(id) {
        const r = mastery.masterProven(game, id);
        if (r.ok) autosave();
        return r.ok ? craftText.describeCraftEvent?.(r.event) ?? `Mastered ${id}` : r.reason === 'tooCostly' ? `Not enough insight: mastering it takes ${r.cost}` : 'It can’t be mastered now';
      },
      onCopies(id, copies) {
        const r = mastery.setMasteryCopies(game, id, copies);
        if (!r.ok) return 'You can change starting copies of mastered techniques at the Insight stone.';
        autosave();
        return pouchText.describeStartingCopies(id, copies);
      },
      // Forgetting a mastered technique is not a turn; saved straight after.
      onForget(id) {
        const r = mastery.forgetMastery(game, id);
        if (r.ok) autosave();
        return r.ok ? pouchText.describeForgotten(r.event) : pouchText.describeForgetRefused(r.reason);
      },
      // W13: research and studies are not turns either; saved straight after.
      onResearch(id) {
        const r = research.doResearch(game, id);
        if (r.ok) {
          autosave();
          sfx?.play(r.event?.tool ? 'kept' : 'upgrade');
        }
        return r.ok ? researchText.describeResearchEvent(r.event) : researchText.describeResearchRefused(r);
      },
      onBearing(kind) {
        const r = fieldBearings.takeBearing(game, kind);
        if (r.ok) {
          autosave();
          sfx?.play('kept');
        }
        return researchText.describeBearing(r, world.sanctuary);
      },
      onStudy(target) {
        const r = research.study(game, target);
        if (r.ok) {
          autosave();
          sfx?.play('upgrade');
        }
        return r.ok ? researchText.describeResearchEvent(r.events[0]) : researchText.describeResearchRefused(r);
      },
      onBuy(id) {
        const r = buyUpgrade(game, id);
        if (r.ok) {
          autosave();
          sfx?.play('upgrade');
        }
        const shown = r.ok ? expeditionText.describeUpgraded(r.event) : expeditionText.describeBuyRefused(r.reason, r.cost ?? null);
        return shown;
      },
      onRequisition(id, technique) {
        const r = sanctuaryPrep.buyRequisition(game, id, technique);
        if (r.ok) {
          autosave();
          sfx?.play(r.event.technique ? 'kept' : 'craft');
          if (r.event.items) return `Requisitioned 3 wood, 3 stone and 2 herbs (${r.event.cost} insight)`;
          if (r.event.card) return `Packed ${pouchText.chargedName(r.event.card, r.event.charges)} onto your combat belt (${r.event.cost} insight)`;
          if (r.event.technique) return `Honed ${pouchText.chargedName(r.event.technique, null)} for good (${r.event.cost} insight)`;
        }
        return r.reason === 'tooCostly' ? `Needs ${r.cost} insight` : r.reason === 'pouchFull' ? 'Your pouch belt is full' : 'Not available right now';
      },
      onArmory(kind, args) {
        let r;
        if (kind === 'equip') r = sanctuaryPrep.equipAtSanctuary(game, args.join(':'));
        else if (kind === 'temper') r = sanctuaryPrep.temperAtSanctuary(game, args[0]);
        else if (kind === 'salvage') r = sanctuaryPrep.salvageAtSanctuary(game, args.join(':'));
        else if (kind === 'relic') r = sanctuaryPrep.slotRelicAtSanctuary(game, Number(args[0]), args[1], args[2] === '1');
        else if (kind === 'heart') r = hearts.setHeart(game, args[1] === '1' ? args[0] : null);
        else return '';
        if (r.ok) {
          autosave();
          sfx?.play(kind === 'temper' ? 'kept' : 'craft');
          if (kind === 'equip') return itemText.describeItemEvent(r.event);
          if (kind === 'temper') return `Tempered into ${itemText.itemNoun(r.event.to)}`;
          if (kind === 'salvage') return `Salvaged ${itemText.itemNoun(r.event.item)} for +${r.event.wood} wood, +${r.event.stone} stone, +${r.event.insight} insight`;
          if (kind === 'relic') return relicText.describeRelicEvent(r.event);
          if (kind === 'heart') return anomalyText.describeAnomalyEvent(r.event);
        }
        return 'Cannot do that right now';
      },
      // G13: crafting and dropping at the sanctuary are not turns; the game is saved straight after.
      onCraft(id) {
        const r = craft(game, id);
        if (r.ok) {
          autosave();
          sfx?.play('craft');
        }
        return r.ok ? craftText.describeCraftEvent(r.event) : craftText.describeCraftRefused(r);
      },
      onDrop(index, card) {
        const r = dropAtSanctuary(game, index, card);
        if (r.ok) autosave();
        return r.ok ? pouchText.describePouchEvent(r.event) : craftText.describeCraftRefused(r);
      },
      async onSetOut(from, carry) {
        if (crossing.isOpen) return;
        // A new game's first expedition is already under way: setting out only leaves the sanctuary
        // (and the readout keeps the new world's goal).
        const first = isWaiting(game);
        const r = first ? departFirst(game) : setOut(game, { from, carry });
        if (!r.ok) return;
        useGame(game); // a new expedition has a new player
        autosave();
        // Fade to black over the sanctuary, turn to the map unseen, then say where you are going and fade in.
        await crossing.cover('Entering the Outer Wilds', sagaText.departure(game.expedition.number, saga.sagaOf(game)));
        sanctuaryPanel.close();
        if (!first) readoutText = clockText.describeEvents(r.events);
        const stirred = stirredOf(game);
        if (stirred.length) {
          const names = stirred.slice(0, 2).map((x) => x.name).join(', ');
          readoutText += ` (${names}${stirred.length > 2 ? `, +${stirred.length - 2} more` : ''})`;
        }
        tellTurn(null, r.events, { kept: keptCount(), inBattle: false });
        refresh();
        updateCamera(camera.centerOnHex(cam, player.position));
        await crossing.reveal();
        refresh(); // a moment held while the veil was up is shown now
      },
    },
  );

  // The Log: the quests, and the journal of places discovered and what came of them (tap one to look there).
  const { agendaOf } = await import('./ui/journalAgenda.js');

  const logPanel = createLogPanel(
    {
      button: document.getElementById('log-button'),
      dialog: document.getElementById('log-dialog'),
      subtitle: document.getElementById('log-subtitle'),
      tabs: { quests: document.getElementById('log-tab-quests'), hunts: document.getElementById('log-tab-hunts'), journal: document.getElementById('log-tab-journal') },
      panels: { quests: document.getElementById('log-quests'), hunts: document.getElementById('log-hunts'), journal: document.getElementById('log-journal') },
      quests: { list: document.getElementById('quests-list'), note: document.getElementById('quests-note') },
      hunts: { list: document.getElementById('hunts-list'), note: document.getElementById('hunts-note') },
      list: document.getElementById('journal-list'),
      summary: document.getElementById('journal-summary'),
      script: document.getElementById('journal-script'),
      agenda: {
        section: document.getElementById('journal-agenda'),
        heading: document.getElementById('journal-agenda-heading'),
        list: document.getElementById('journal-agenda-list'),
        more: document.getElementById('journal-agenda-more'),
      },
    },
    {
      quests: questsNow,
      onTrackKeeper: (at) => track(atlas.atlasPlaces(game).find((p) => p.kind === 'keep' && hexEquals(p.at, at))),
      hunts: () => huntText.huntLog(game),
      entries: () => game.journal.entries,
      game: () => game,
      // The places known and not yet done with, as they are now, nearest first (ui/journalAgenda.js).
      agenda() {
        const places = new Map();
        for (const e of game.journal.entries) if (e.type === 'discovered') places.set(`${e.at.q},${e.at.r}`, e.at);
        return agendaOf([...places.values()].map(poiInfo), player.position);
      },
      onOpen(questList) {
        travel.stop();
        const reveal = hasNewPreparation(questList);
        seen.mark('shown:log');
        seen.mark(`shown:log:${game.seed}`);
        if (reveal) seen.mark(`shown:preparation:${game.seed}`);
        document.getElementById('log-button')?.removeAttribute('data-badge');
        document.getElementById('log-button')?.removeAttribute('data-call');
        const logCallout = document.getElementById('log-callout');
        if (logCallout) logCallout.hidden = true;
        return reveal;
      },
      onPick(h) {
        // (From inside a cave the land is not in view: say so, and leave the cave's own view alone.)
        if (game.interior) { readoutText = interiorText.describeInsideOnly(caveName(), insideKind()); refresh(); return; }
        ui.preview = null;
        ui.noWay = null;
        ui.selected = h;
        // W05: a site only sighted from afar: its ground is not on the map, so say nothing of it.
        readoutText = memory.isKnown(h) ? describeHex(h) + noteFor(h) : describeSighting(h);
        refresh();
        updateCamera(camera.centerOnHex(cam, h));
      },
    },
  );

  // Pack: what is carried and worn. Every button is one action through the
  // pipeline (a turn, then the enemies); the dialog stays open and shows the outcome.
  const inventoryPanel = createInventoryPanel(
    {
      button: document.getElementById('pack-button'),
      dialog: document.getElementById('pack-dialog'),
      stats: document.getElementById('pack-stats'),
      subtitle: document.getElementById('pack-subtitle'),
      slots: document.getElementById('pack-slots'),
      portrait: document.getElementById('pack-portrait'),
      background: document.getElementById('pack-background'),
      spare: document.getElementById('pack-spare'),
      spareHeading: document.getElementById('pack-spare-heading'),
      supplies: document.getElementById('pack-supplies'),
      list: document.getElementById('pack-list'),
      message: document.getElementById('pack-message'),
      pouch: document.getElementById('pack-pouch'),
      pouchHeading: document.getElementById('pack-pouch-heading'),
      deck: document.getElementById('pack-deck'),
      deckHeading: document.getElementById('pack-deck-heading'),
      deckDiff: document.getElementById('pack-deck-diff'),
      relics: document.getElementById('pack-relics'),
      relicsHeading: document.getElementById('pack-relics-heading'),
    },
    {
      view: () => inventoryView(game),
      // Gear that has come since the Pack was last looked at: tagged "New" until it is closed.
      isNew: (id) => newGear.has(id),
      // The lords' trophies held (ui/spoils.js), one just won tagged "New" as gear is.
      trophies: () => spoils.trophyRows(lords.heldTrophies(game.progress), (id) => newTrophies.has(id)),
      onClose() { if (newGear.size || newTrophies.size) { newGear.clear(); newTrophies.clear(); refresh(); } },
      wanderer: () => wanderer.wandererOf(game),
      // As with the map, travel would carry on behind the modal: stop it.
      onOpen: () => travel.stop(),
      onAction(action) {
        const result = act(action);
        ui.noWay = null;
        const refused = action.type === 'dropCard' ? pouchText.describePouchRefused
          : action.type === 'setAside' ? pouchText.describeSetAsideRefused
            : action.type === 'slotRelic' ? relicText.describeRelicRefused
              : (reason) => itemText.describeItemRefused(action.type, reason);
        readoutText = result.ok ? clockText.describeEvents(lastEvents) : refused(result.reason);
        const shown = readoutText;
        refresh(); // a defeat closes the dialog and rewrites the readout
        return shown;
      },
    },
  );

  document.getElementById('sanctuary-world').addEventListener('click', () => worldPanel.open());

  worldPanel.showSeed(game.seed);
  // What the page opens on: the main menu, up since the page opened (as the loading screen, then the wake
  // screen: its track starts with the tap or key that wakes it). Then Continue for a saved world (the sanctuary, or the
  // map mid-expedition), New world for the new-world screen (nothing is saved until it sets out); or, for a damaged save, no choices and the recovery screen over it.
  music.setTitle(true);
  if (damaged) {
    startPanel.hold();
    startPanel.whenWoken(() => recoveryPanel.show(saveText.recoveryText(damaged)));
  } else {
    freshWorld = !preview && slot.status !== 'ok';
    startPanel.show({
      link: !freshWorld && urlSeed && urlSeed !== game.seed ? saveText.linkNote(urlSeed) : '',
      fresh: freshWorld,
      world: freshWorld ? '' : saveText.describeWorldLine(gameSummary(game)),
      scene: freshWorld ? undefined : homeScene(),
    });
  }
  refresh();
  hud.showZoom(cam);
  if (debugEvent) {
    // Once nothing is up: after the menu or the recovery screen, and the sanctuary and the crossing if they follow.
    const whenClear = () => {
      const up = document.querySelector('dialog[open]');
      if (up) up.addEventListener('close', () => setTimeout(whenClear), { once: true });
      else openEventPreview();
    };
    whenClear();
  }

  // The turn buttons: a sixth of a turn each, so the hexes sit as they did; eased unless motion is reduced.
  if (gl) {
    let left = 0;
    const ease = () => {
      const step = Math.abs(left) < 0.004 ? left : left * 0.28;
      left -= step;
      setCamera(rotateMap(cam, step));
      if (left) onFrame(ease);
      // Land exactly on the sixth, so rounding never leaves the map a hair off square.
      else {
        setCamera(rotateMap({ ...cam, angle: 0 }, Math.round((cam.angle ?? 0) / (Math.PI / 3)) * (Math.PI / 3)));
        if (game.interior) followPlayer(); // (a turned place is another shape on the screen)
      }
    };
    for (const [id, way] of [['turn-left', -1], ['turn-right', 1]]) {
      const button = document.getElementById(id);
      button.hidden = false;
      button.addEventListener('click', () => {
        // From wherever a drag left it, go on to the next sixth that way.
        const sixth = Math.PI / 3;
        const now = (cam.angle ?? 0) + left;
        const target = (way > 0 ? Math.floor(now / sixth + 1e-6) + 1 : Math.ceil(now / sixth - 1e-6) - 1) * sixth;
        const idle = left === 0;
        left = target - (cam.angle ?? 0);
        if (!motion) { left = 0; updateCamera(rotateMap(cam, target - (cam.angle ?? 0))); } else if (idle) onFrame(ease);
      });
    }
  }

  const { attachMapKeys } = await import('./ui/mapKeys.js');
  document.getElementById('turn-help').hidden = !gl;
  document.getElementById('turn-keys').hidden = !gl;
  attachMapKeys(() => falling || crossingCave || game.battle);
  // Escape stops travel, or clears a planned route.
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || falling || document.querySelector('dialog[open]')) return;
    handleTap(null);
  });

  attachPointerInput(canvas, {
    onPress: notes.clear,
    onInspect(point) {
      if (travel.active) { travel.stop(); return; }
      if (atSea()) { helm.tap(hexAt(point),true);return; }
      notes.show(hexAt(point), point, true);
    },
    onHover(point) {
      lastPointer = point;
      const changed = setHovered(point ? hexAt(point) : null);
      canvas.style.cursor = ui.hovered ? 'pointer' : 'grab';
      if (changed) {
        if (!atSea()) notes.show(ui.hovered, point);
        surface.requestRepaint();
      } else if (!point) notes.clear();
    },
    onTap(point) {
      const peal = wonders?.grounds.find((w) => w.bells);
      if (peal && !travel.active) {
        const { width, height } = surface.getSize();
        const note = wonderArt.bellHit(mainView(width, height), peal.at, point);
        if (note !== null) { takeSongAction({ type: 'wonder', id: peal.id, act: 'ring', note }); return; }
      }
      handleTap(hexAt(point));
    },
    onPan(dx, dy) {
      followHeld = true;
      insideHeld = true;
      if (focus) focus.held = true;
      updateCamera((tilted ? tilt.panByTilt : camera.panBy)(cam, dx, dy));
    },
    onZoom(factor, x, y) {
      const { width, height } = surface.getSize();
      if (game.interior) insideZoomed = true;
      updateCamera((tilted ? tilt.zoomAtTilt : camera.zoomAt)(cam, factor, x, y, width, height));
    },
    // Only the WebGL terrain can be turned (the 2D layers paint in rows from the far edge).
    onRotate: gl ? (radians) => updateCamera(rotateMap(cam, radians)) : undefined,
    onDragChange(dragging) {
      if (dragging) { lastPointer = null; notes.clear(); }
      canvas.style.cursor = dragging ? 'grabbing' : 'grab';
    },
  });
  // Started: once the map's first frame is up, the loading screen fills and fades.
  loading.to(0.92, 'Lighting the lanterns…');
  requestAnimationFrame(() => requestAnimationFrame(() => {
    loading.done(preview && !damaged ? () => {
      startPanel.close();
      // While the title covered the map, refresh deferred any pending
      // battle and spoils dialogs. A preview skips the usual Continue.
      tellVoyageNews(() => {
        if (game.battle || sceneWaits()) refresh();
        else if (game.ship?.battle?.bells || game.ship?.below) showFleet();
        else showTrail(); // (its note waited for the title to go)
      });
    } : undefined);
    begun();
    // Keep the optional model off the critical path. Let the wake screen and
    // map present first, then prepare for a return without moving the controls.
    if (gl && !navigator.connection?.saveData) {
      window.requestIdleCallback?.(() => sanctuaryPanel.prepare(), { timeout: 4000 });
    }
  }));
}

boot().catch(startupFailed);
