/**
 * Graphics quality tiers and adaptive frame-time governor.
 *
 * The player can choose Auto, High, Balanced or Low in the Menu (remembered
 * in localStorage). In Auto mode the game starts at Balanced on coarse-pointer
 * (touch/mobile) screens and High on desktop, and steps down automatically if
 * sustained slow frames are measured so older mobile devices stay responsive
 * when weather or heavy scenes begin.
 *
 * Pure module (no DOM required; storage and coarse-pointer detection are
 * passed in or read safely when available).
 */

export const QUALITY_STORAGE_KEY = 'everwake-quality';
export const QUALITY_MODES = Object.freeze(['auto', 'high', 'balanced', 'low']);
export const QUALITY_TIERS = Object.freeze(['high', 'balanced', 'low']);

/** Labels shown in the Menu's Graphics control. */
export const QUALITY_LABELS = Object.freeze({
  auto: 'Auto',
  high: 'High',
  balanced: 'Balanced',
  low: 'Low',
});

/** Detect whether this device's primary pointer is coarse (phone/tablet). */
export function isCoarsePointer() {
  return Boolean(globalThis.matchMedia?.('(pointer: coarse)').matches);
}

/**
 * Render and animation settings for a resolved quality `tier` ('high' | 'balanced' | 'low').
 * `coarse`: true on touch/mobile screens.
 * `antialias` is the canvas's for good, set when it is made: a phone draws fewer pixels than its screen has, so
 * without it every tree and hex edge is a staircase. Only a game started on Low goes without.
 */
export function qualityProfile(tier, { coarse = isCoarsePointer() } = {}) {
  switch (tier) {
    case 'low':
      return Object.freeze({
        tier: 'low',
        glMaxDpr: 1,
        overlayMaxDpr: 1,
        weatherMaxDpr: 0.75,
        ambientFps: 12,
        weatherFps: 15,
        tilt2dFps: 10,
        shadowSize: 0,
        shadowSoft: false,
        shadowAmbientEvery: 0,
        waterQuality: 0,
        landQuality: 0,
        antialias: false,
        rainScale: 0.4,
        sway2d: false,
      });
    case 'balanced':
      return Object.freeze({
        tier: 'balanced',
        glMaxDpr: coarse ? 1.25 : 1.5,
        overlayMaxDpr: 1.5,
        weatherMaxDpr: 1,
        ambientFps: 20,
        weatherFps: 20,
        tilt2dFps: 15,
        shadowSize: 1024,
        shadowSoft: false,
        shadowAmbientEvery: 0,
        waterQuality: 1,
        landQuality: 1,
        antialias: true,
        rainScale: 0.65,
        sway2d: true,
      });
    default:
      return Object.freeze({
        tier: 'high',
        glMaxDpr: coarse ? 1.5 : 2,
        overlayMaxDpr: 2,
        weatherMaxDpr: 1.25,
        ambientFps: 30,
        weatherFps: 30,
        tilt2dFps: 20,
        shadowSize: coarse ? 1024 : 2048,
        shadowSoft: !coarse,
        shadowAmbientEvery: 6,
        waterQuality: coarse ? 1 : 2,
        landQuality: coarse ? 1 : 2,
        antialias: true,
        rainScale: 1,
        sway2d: true,
      });
  }
}

/** Next lower tier when stepping down under load, or null if already at the lowest. */
export function lowerTier(tier) {
  if (tier === 'high') return 'balanced';
  if (tier === 'balanced') return 'low';
  return null;
}

/** Initial resolved tier for a player's chosen `mode`. */
export function resolveTier(mode, { coarse = isCoarsePointer() } = {}) {
  if (mode === 'high' || mode === 'balanced' || mode === 'low') return mode;
  return coarse ? 'balanced' : 'high';
}

/**
 * Manages the persisted quality mode ('auto' | 'high' | 'balanced' | 'low')
 * and the currently active tier (which may step down in 'auto' mode).
 * @param {{ storage?: Storage | null, coarse?: boolean, onChange?: (profile: ReturnType<typeof qualityProfile>, mode: string) => void }} [opts]
 */
export function createQualityController({ storage = null, coarse = isCoarsePointer(), onChange = () => {} } = {}) {
  let mode = 'auto';
  try {
    const saved = storage?.getItem(QUALITY_STORAGE_KEY);
    if (QUALITY_MODES.includes(saved)) mode = saved;
  } catch { /* private mode */ }

  let tier = resolveTier(mode, { coarse });
  let profile = qualityProfile(tier, { coarse });

  function notify() {
    profile = qualityProfile(tier, { coarse });
    onChange(profile, mode);
  }

  return {
    get mode() { return mode; },
    get tier() { return tier; },
    get profile() { return profile; },
    setMode(next) {
      if (!QUALITY_MODES.includes(next)) return mode;
      mode = next;
      try { storage?.setItem(QUALITY_STORAGE_KEY, mode); } catch { /* ignore */ }
      const nextTier = resolveTier(mode, { coarse });
      tier = nextTier;
      notify();
      return mode;
    },
    /** Step down one tier when in 'auto' mode; returns true if the tier changed. */
    stepDown() {
      if (mode !== 'auto') return false;
      const next = lowerTier(tier);
      if (!next) return false;
      tier = next;
      notify();
      return true;
    },
  };
}

/**
 * Adaptive frame-time governor: watches frame work time and inter-frame stalls
 * and invokes `onSlow()` when the device is consistently missing its budget.
 *
 * A single stray GC pause or tab-switch stall is ignored (capped and windowed);
 * only sustained slowness triggers a step-down, followed by a cooldown so the
 * newly lowered tier can settle before being judged again.
 *
 * @param {{
 *   workBudgetMs?: number,   // synchronous frame work above this counts as slow
 *   gapBudgetMs?: number,    // rAF-to-rAF gap above this (while < stallCapMs) counts as slow
 *   stallCapMs?: number,     // gaps above this are tab switches / dialogs, ignored
 *   windowSize?: number,     // samples before judging
 *   slowRatio?: number,      // share of slow samples in a window needed to step down
 *   cooldownMs?: number,     // wait after stepping down before judging again
 *   onSlow: () => void,
 * }} opts
 */
export function createFrameGovernor({
  workBudgetMs = 22,
  gapBudgetMs = 55,
  stallCapMs = 400,
  windowSize = 30,
  slowRatio = 0.55,
  cooldownMs = 4000,
  onSlow,
} = {}) {
  let samples = 0;
  let slow = 0;
  let lastTick = null;
  let coolUntil = -Infinity;

  return {
    /**
     * Record one rendered ambient/weather tick at `now` (ms) that took `workMs`
     * of synchronous script+draw work, given `expectedGapMs` (1000 / targetFps).
     */
    record(now, workMs, expectedGapMs = 33.4) {
      if (now < coolUntil) {
        lastTick = now;
        return false;
      }
      const gap = lastTick === null ? 0 : now - lastTick;
      lastTick = now;
      if (gap >= stallCapMs) {
        // Tab was hidden or a dialog was open: reset the window.
        samples = 0;
        slow = 0;
        return false;
      }
      samples += 1;
      const gapLimit = Math.max(gapBudgetMs, expectedGapMs * 1.8);
      if (workMs >= workBudgetMs || gap >= gapLimit) slow += 1;
      if (samples < windowSize) return false;
      const tripped = slow / samples >= slowRatio;
      samples = 0;
      slow = 0;
      if (tripped) {
        coolUntil = now + cooldownMs;
        onSlow?.();
      }
      return tripped;
    },
    reset() {
      samples = 0;
      slow = 0;
      lastTick = null;
      coolUntil = -Infinity;
    },
  };
}
