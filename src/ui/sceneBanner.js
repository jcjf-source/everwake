/**
 * The picture at the head of the event panel: an illustrated Style A diorama
 * banner (`assets/banners/<kind>.webp`, or bespoke room art in `assets/rooms/`
 * when the event has one), with gentle live atmosphere (Wake sky tint, motes,
 * drifting mist) composited over it while the panel is open.
 *
 * Falls back cleanly to the procedural silhouette renderer (`render/sceneArt.js`)
 * while an image loads or if unavailable.
 */
import { SCENE_KINDS, drawSceneStill, drawSceneLive, drawSceneAtmosphere } from '../render/sceneArt.js';
import { roomImage } from './iconArt.js';
import { createFrameGate } from '../core/frameGate.js';

const FPS = 20;

// Where to frame the subject of each room when the wide banner crops its square painting.
// Faces and the routes in the glass sit high, the chain and coins at the bottom of the wells sit low.
const ROOM_FOCUS = Object.freeze({
  ruinsTowerStair: 0.27, ruinsBeacon: 0.52, ruinsDrownedChapel: 0.29, ruinsHeartDrillYard: 0.22,
  laterRisenGuard: 0.23, ruinsSentry: 0.19, ruinsTrappedWolf: 0.28, laterRival: 0.19,
  ruinsHeartCistern: 0.81, ruinsDryWell: 0.81, ruinsCellarStair: 0.66, ruinsCollapsedHall: 0.48,
  ruinsColdAltar: 0.58, ruinsOssuary: 0.44, ruinsSealedDoor: 0.35, ruinsHeartStrongroom: 0.28,
  ruinsStrongbox: 0.44,
});

/** Per-event illustrated widescreen banners (`assets/banners/<file>`), synced by `tools/art/generate-banners.mjs`. */
export const EVENT_BANNER_IMAGES = Object.freeze({
  anomalyDriftEye: 'anomalyDriftEye.webp',
  anomalyHollowLight: 'anomalyHollowLight.webp',
  anomalyMirefogHeart: 'anomalyMirefogHeart.webp',
  anomalyStillwaterPool: 'anomalyStillwaterPool.webp',
  ashGlassCave: 'ashGlassCave.webp',
  ashWalkers: 'ashWalkers.webp',
  campColdHearth: 'campColdHearth.webp',
  campCompanyCrates: 'campCompanyCrates.webp',
  campDrillBook: 'campDrillBook.webp',
  campLookout: 'campLookout.webp',
  campPracticePost: 'campPracticePost.webp',
  campTornTents: 'campTornTents.webp',
  campTranslatorsNotes: 'campTranslatorsNotes.webp',
  campTrapLine: 'campTrapLine.webp',
  campWarmPot: 'campWarmPot.webp',
  campWrenHale: 'campWrenHale.webp',
  campfire: 'campfire.webp',
  caveHollowMouth: 'caveHollowMouth.webp',
  caveWardenDoor: 'caveWardenDoor.webp',
  chestDeadHand: 'chestDeadHand.webp',
  chestFalseBottom: 'chestFalseBottom.webp',
  chestRustedLock: 'chestRustedLock.webp',
  chestSealedReliquary: 'chestSealedReliquary.webp',
  chestWiredLid: 'chestWiredLid.webp',
  downsKneeling: 'downsKneeling.webp',
  emberRedStag: 'emberRedStag.webp',
  gloamLampSeller: 'gloamLampSeller.webp',
  greenBirdsStop: 'greenBirdsStop.webp',
  lairBurningOak: 'lairBurningOak.webp',
  lairKiln: 'lairKiln.webp',
  lairKilnShelves: 'lairKilnShelves.webp',
  lairKingsBarrow: 'lairKingsBarrow.webp',
  lairLanternHollow: 'lairLanternHollow.webp',
  lairSallowHouse: 'lairSallowHouse.webp',
  lairSunkenTree: 'lairSunkenTree.webp',
  lairWhiteDen: 'lairWhiteDen.webp',
  lairWolfStones: 'lairWolfStones.webp',
  laterCaravan: 'laterCaravan.webp',
  laterDrownedShrine: 'laterDrownedShrine.webp',
  laterHuntersTrail: 'laterHuntersTrail.webp',
  laterOwnCamp: 'laterOwnCamp.webp',
  laterWakeHeart: 'laterWakeHeart.webp',
  leadCaptainsWreck: 'leadCaptainsWreck.webp',
  leadCompanyCache: 'leadCompanyCache.webp',
  leadTornPage: 'leadTornPage.webp',
  leadWrensLastCamp: 'leadWrensLastCamp.webp',
  lookoutBeacon: 'lookoutBeacon.webp',
  lookoutBrokenStair: 'lookoutBrokenStair.webp',
  lookoutCrows: 'lookoutCrows.webp',
  lookoutLastWatch: 'lookoutLastWatch.webp',
  lookoutMapmaker: 'lookoutMapmaker.webp',
  lookoutStillPosted: 'lookoutStillPosted.webp',
  moorEelWoman: 'moorEelWoman.webp',
  paleBreathingCave: 'paleBreathingCave.webp',
  paleOneSet: 'paleOneSet.webp',
  ruinsCompanyLedger: 'ruinsCompanyLedger.webp',
  ruinsSealedVault: 'ruinsSealedVault.webp',
  ruinsWardenDoor: 'ruinsWardenDoor.webp',
  shrineBareStone: 'shrineBareStone.webp',
  shrineHummingStone: 'shrineHummingStone.webp',
  shrineInscribedRing: 'shrineInscribedRing.webp',
  shrineKeepersRecord: 'shrineKeepersRecord.webp',
  shrineMossStele: 'shrineMossStele.webp',
  shrineNames: 'shrineNames.webp',
  shrineOfferingBowl: 'shrineOfferingBowl.webp',
  shrineOrderVow: 'shrineOrderVow.webp',
  shrinePrimerStone: 'shrinePrimerStone.webp',
  shrineSplitStone: 'shrineSplitStone.webp',
  shrineWardensForms: 'shrineWardensForms.webp',
  shrineWaysideEye: 'shrineWaysideEye.webp',
  stairOpen: 'stairOpen.webp',
  stairWarden: 'stairWarden.webp',
  travelBerries: 'travelBerries.webp',
  travelBrokenBridge: 'travelBrokenBridge.webp',
  travelCairn: 'travelCairn.webp',
  travelCart: 'travelCart.webp',
  travelCrows: 'travelCrows.webp',
  travelFallenTraveller: 'travelFallenTraveller.webp',
  travelGraveWind: 'travelGraveWind.webp',
  travelHermit: 'travelHermit.webp',
  travelHunted: 'travelHunted.webp',
  travelHurtTraveller: 'travelHurtTraveller.webp',
  travelOpenGround: 'travelOpenGround.webp',
  travelPacing: 'travelPacing.webp',
  travelPilgrim: 'travelPilgrim.webp',
  travelSinkingGround: 'travelSinkingGround.webp',
  travelStrangeLight: 'travelStrangeLight.webp',
  travelTracks: 'travelTracks.webp',
});

/** Events with no banner of their own that another event's picture fits: `id: the other's id`. (Not in the table above, which is generated.) */
export const SHARED_BANNERS = Object.freeze({
  greenDogGraves: 'shrineMossStele',
  emberEleventhAutumn: 'travelHurtTraveller',
  moorPlankRoad: 'travelSinkingGround',
  moorThornScrap: 'leadTornPage',
  downsHorn: 'travelGraveWind',
  downsStruckNames: 'shrineNames',
  ashHotChest: 'chestSealedReliquary',
  paleIceCamp: 'campTornTents',
  gloamLean: 'travelStrangeLight',
});

/** Resolved URL for an event's bespoke banner, or null if it uses room/site art. */
export function eventBannerImage(id) {
  const file = EVENT_BANNER_IMAGES[id] ?? EVENT_BANNER_IMAGES[SHARED_BANNERS[id]];
  return file ? new URL(`../../assets/banners/${file}`, import.meta.url).href : null;
}

/** Site kinds with no illustrated banner yet: drawn instead (render/sceneArt.js). Take a kind out when its picture is added. */
const DRAWN_KINDS = Object.freeze([]);

/** Resolved URL for a site kind's illustrated banner (`assets/banners/<kind>.webp`), or null for one that is drawn. */
export function siteBannerImage(kind) {
  if (DRAWN_KINDS.includes(kind)) return null;
  const k = SCENE_KINDS.includes(kind) ? kind : 'travel';
  return new URL(`../../assets/banners/${k}.webp`, import.meta.url).href;
}

/** Vertical crop bias (0 = top, 1 = bottom) so tall landmarks keep their tops and low subjects stay centered. */
const BANNER_Y_BIAS = Object.freeze({
  chest: 0.58,
  camp: 0.58,
  spoils: 0.56,
  ruins: 0.36,
  lookout: 0.36,
  pass: 0.4,
  passOpen: 0.4,
  waystone: 0.38,
  anomaly: 0.4,
  lair: 0.44,
});

/** Shared image cache across banners: URL -> HTMLImageElement | 'error'. */
const imageCache = new Map();

function loadImage(url, onReady) {
  if (typeof Image === 'undefined') return null;
  const cached = imageCache.get(url);
  if (cached === 'error') return null;
  if (cached) return cached.complete && cached.naturalWidth > 0 ? cached : null;
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => onReady();
  img.onerror = () => { imageCache.set(url, 'error'); };
  imageCache.set(url, img);
  img.src = url;
  return null;
}

/** Draw `img` covering `(0, 0, w, h)`. Biases in 0..1 place the crop along the spare axis. */
function drawCover(ctx, img, w, h, yBias = 0.45, xBias = 0.5) {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (iw - sw) * xBias;
  const sy = (ih - sh) * yBias;
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ motion?: boolean, isShown?: () => boolean }} [opts] `isShown`: whether the panel is open (the picture rests while it is not)
 */
export function createSceneBanner(canvas, { motion = true, isShown = () => true } = {}) {
  const ctx = canvas.getContext('2d');
  const still = document.createElement('canvas');
  let place = null;
  let key = '';
  let raf = 0;
  const due = createFrameGate();
  let w = 0;
  let h = 0;

  /** Size the canvases to the banner's box; true if there is one to draw in. */
  function measure() {
    // The layout box: it is the same while the picture is still easing in (css/motion.css scales it).
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(canvas.clientWidth * dpr);
    const ph = Math.round(canvas.clientHeight * dpr);
    if (pw < 2 || ph < 2) return false;
    if (pw !== canvas.width || ph !== canvas.height) {
      canvas.width = pw; canvas.height = ph;
      still.width = pw; still.height = ph;
      key = '';
    }
    w = pw; h = ph;
    return true;
  }

  function resolveArt(p) {
    const eventUrl = p.eventId ? eventBannerImage(p.eventId) : null;
    if (eventUrl) {
      const img = loadImage(eventUrl, () => { key = ''; paint(motion ? performance.now() / 1000 : 0); });
      // Keep Greymane’s clasp and muzzle together in the narrow side panel as well as the wide banner.
      if (img && p.eventId === 'lairWolfStones') return { url: eventUrl, img, yBias: 0.6, xBias: 0.84 };
      if (img && p.eventId === 'lairSunkenTree') return { url: eventUrl, img, yBias: 0.45, xBias: 0.64 };
      if (img && p.eventId === 'lairKilnShelves') return { url: eventUrl, img, yBias: 0.45, xBias: 0.68 };
      if (img && p.eventId === 'lairKiln') return { url: eventUrl, img, yBias: 0.42, xBias: 0.44 };
      if (img) return { url: eventUrl, img, yBias: 0.38 };
    }
    const roomUrl = p.eventId ? roomImage(p.eventId) : null;
    if (roomUrl) {
      const img = loadImage(roomUrl, () => { key = ''; paint(motion ? performance.now() / 1000 : 0); });
      if (img) return { url: roomUrl, img, yBias: ROOM_FOCUS[p.eventId] ?? 0.42 };
    }
    const siteUrl = siteBannerImage(p.kind);
    const img = siteUrl && loadImage(siteUrl, () => { key = ''; paint(motion ? performance.now() / 1000 : 0); });
    return img ? { url: siteUrl, img, yBias: BANNER_Y_BIAS[p.kind] ?? 0.46 } : null;
  }

  function paint(t) {
    if (!place || !measure()) return;
    const art = resolveArt(place);
    const want = `${art ? art.url : 'proc'}|${place.kind}|${place.terrain}|${place.country}|${place.band}|${place.seed}|${w}x${h}`;
    if (want !== key) {
      const sctx = still.getContext('2d');
      if (art) {
        drawCover(sctx, art.img, w, h, art.yBias, art.xBias);
      } else {
        drawSceneStill(sctx, w, h, place);
      }
      key = want;
    }
    ctx.drawImage(still, 0, 0);
    if (art) {
      drawSceneAtmosphere(ctx, w, h, place, t);
    } else {
      drawSceneLive(ctx, w, h, place, t);
    }
  }

  function tick(now) {
    raf = 0;
    if (!place || !isShown()) return;
    if (due(now, FPS)) {
      paint(now / 1000);
    }
    raf = requestAnimationFrame(tick);
  }

  return {
    /** Show `place` (`{ kind, terrain, band, seed, country }`); null clears it. */
    show(next) {
      place = next;
      if (!place) return;
      // The panel may be opening just now: paint when it has a size.
      requestAnimationFrame(() => {
        paint(motion ? performance.now() / 1000 : 0);
        if (motion && !raf) raf = requestAnimationFrame(tick);
      });
    },
    stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}
