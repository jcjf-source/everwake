import { createGlTerrain } from '../src/render/glTerrain.js';
import { createTiltView, hexPolygon, project, terrainHeight, tiltVisibleHexes, TILT_SQUASH, PERSPECTIVE } from '../src/render/tiltView.js';
import { BASE_HEX_SIZE } from '../src/render/camera.js';
import {
  BATTLE_POSES,
  BATTLE_REST,
  BATTLE_SCALE,
  BATTLE_STANCES,
  ENEMY_MODEL_TOP,
  facingTurn,
  hexWorld,
  poseAt,
} from '../src/render/figurePlace.js';
import { DEFAULT_TURN, hourOf } from '../src/render/dayLight.js';
import { hexToPixel } from '../src/world/hex.js';
import { qualityProfile } from '../src/core/quality.js';
import { hashCoords } from '../src/core/hash.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';

const overlay = document.getElementById('overlay');
const ctx = overlay.getContext('2d');
const stageWrap = document.getElementById('stage-wrap');
const vignetteEl = document.getElementById('vignette');
const hudSummary = document.getElementById('hud-summary');

// Real WebGL terrain & 3D figures renderer from Everwake
const gl = createGlTerrain(overlay, {
  motion: true,
  quality: qualityProfile('high'),
  weather: true,
});

const ENEMY_KEYS = Object.keys(ENEMY_MODEL_TOP);
const POSE_KEYS = Object.keys(BATTLE_POSES);
const WAKE_LABELS = ['Quiet', 'Stirring', 'Restless', 'Roused', 'Waking'];

const PRESETS = [
  {
    id: 'current',
    label: 'Side-On (Current)',
    angle: 0, squash: TILT_SQUASH, persp: PERSPECTIVE, zoom: 1.0, shiftY: 0, scale: BATTLE_SCALE,
    formation: 'line', facePlayer: false, backdrop: 'flat', time: Math.round(DEFAULT_TURN), weather: 'clear', wake: 0,
  },
  {
    id: 'dynamic34',
    label: '3/4 Dynamic',
    angle: 23, squash: 0.56, persp: 3.3, zoom: 1.06, shiftY: 12, scale: 1.45,
    formation: 'arc', facePlayer: true, backdrop: 'wilds', time: Math.round(DEFAULT_TURN), weather: 'clear', wake: 0,
  },
  {
    id: 'heroic',
    label: 'Low Heroic',
    angle: 28, squash: 0.45, persp: 2.6, zoom: 1.12, shiftY: 28, scale: 1.5,
    formation: 'wedge', facePlayer: true, backdrop: 'ruins', time: 48, weather: 'clear', wake: 1,
  },
  {
    id: 'boss',
    label: 'Boss Loom',
    angle: 26, squash: 0.44, persp: 2.4, zoom: 1.1, shiftY: 32, scale: 1.5,
    formation: 'high', facePlayer: true, backdrop: 'pass', time: 52, weather: 'fog', wake: 2,
    pack: 'warden',
  },
  {
    id: 'night',
    label: 'Night Ambush',
    angle: -22, squash: 0.52, persp: 3.0, zoom: 1.08, shiftY: 18, scale: 1.45,
    formation: 'flank', facePlayer: true, backdrop: 'camp', time: 68, weather: 'clear', wake: 1,
    pack: 'wolves',
  },
  {
    id: 'storm',
    label: 'Storm Clash',
    angle: 20, squash: 0.50, persp: 2.8, zoom: 1.08, shiftY: 20, scale: 1.5,
    formation: 'arc', facePlayer: true, backdrop: 'anomaly', time: 46, weather: 'storm', wake: 3,
    pack: 'keepers',
  },
];

const PACKS = {
  wolves: [
    { type: 'wolf', pose: 'attack' },
    { type: 'hound', pose: 'heavy' },
    { type: 'wolf', pose: 'circle' },
  ],
  ruins: [
    { type: 'skeleton', pose: 'counter' },
    { type: 'husk', pose: 'heavy' },
    { type: 'wisp', pose: 'channel' },
  ],
  warden: [
    { type: 'stairWarden', pose: 'heavy' },
    { type: 'skeleton', pose: 'guard' },
  ],
  keepers: [
    { type: 'ironKeeper', pose: 'guard' },
    { type: 'stoneKeeper', pose: 'heavy' },
    { type: 'thornKeeper', pose: 'channel' },
  ],
};

// Mutable lab state
let nextEnemyId = 1;
const state = {
  presetId: 'dynamic34',
  angle: 23,
  squash: 0.56,
  persp: 3.3,
  zoom: 1.06,
  shiftY: 12,
  scale: 1.45,
  formation: 'arc',
  facePlayer: true,
  zoomPunch: true,
  dashLunge: true,
  vignette: true,
  emblems: true,
  terrain: 'grassland',
  backdrop: 'wilds',
  time: Math.round(DEFAULT_TURN),
  weather: 'clear',
  wake: 0,
  selectedId: null,
  hoveredId: null,
  enemies: [],
};

// Smoothly animated camera values (so preset changes feel cinematic)
const liveCam = {
  angle: state.angle,
  squash: state.squash,
  persp: state.persp,
  zoom: state.zoom,
  shiftY: state.shiftY,
  swoopT: 0,
  punchT: -1,
};

// Active transient combat FX
let activeFx = null; // { kind, t0, attacker, targetId, style, dmg, heavy }

function enemyLabel(type) {
  return ENEMY_TYPES[type]?.name ?? type.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
}

function addEnemy(type, pose = 'attack') {
  if (state.enemies.length >= 6) return;
  const def = ENEMY_TYPES[type];
  const hp = def?.health ?? 24;
  const atk = def?.attack ?? 6;
  const enemy = { id: nextEnemyId++, type, pose, hp, maxHp: hp, atk };
  state.enemies.push(enemy);
  if (state.selectedId === null) state.selectedId = enemy.id;
  renderRoster();
  updateConfigOut();
}

function loadPack(packName) {
  state.enemies = [];
  state.selectedId = null;
  for (const item of PACKS[packName] ?? PACKS.wolves) {
    addEnemy(item.type, item.pose);
  }
}

/**
 * Compute hex coordinates for the player and each enemy based on the chosen formation.
 * Note: fractional hexes are allowed for smooth staging, while terrain cells remain integer hexes.
 */
function formationSpots() {
  const n = state.enemies.length;
  const player = { q: 0, r: 0 };
  const spots = [];

  if (state.formation === 'line') {
    for (let i = 0; i < n; i++) spots.push({ q: 2 + i, r: 0 });
  } else if (state.formation === 'arc') {
    player.r = 0.2;
    const templates = [
      [{ q: 2.2, r: -0.2 }],
      [{ q: 1.9, r: 0.55 }, { q: 2.6, r: -0.55 }],
      [{ q: 1.85, r: 0.72 }, { q: 2.65, r: -0.15 }, { q: 3.1, r: -0.95 }],
      [{ q: 1.75, r: 0.85 }, { q: 2.35, r: 0.1 }, { q: 2.9, r: -0.65 }, { q: 3.55, r: -1.1 }],
      [{ q: 1.7, r: 0.9 }, { q: 2.25, r: 0.2 }, { q: 2.8, r: -0.45 }, { q: 3.35, r: -1.0 }, { q: 3.15, r: 0.75 }],
      [{ q: 1.7, r: 0.9 }, { q: 2.25, r: 0.2 }, { q: 2.8, r: -0.45 }, { q: 3.35, r: -1.0 }, { q: 3.05, r: 0.85 }, { q: 3.7, r: 0.1 }],
    ];
    const tpl = templates[Math.max(0, Math.min(n - 1, templates.length - 1))] ?? [];
    for (let i = 0; i < n; i++) spots.push(tpl[i]);
  } else if (state.formation === 'wedge') {
    player.r = 0.15;
    const offsets = [
      { q: 1.75, r: 0.05 },
      { q: 2.55, r: -0.8 },
      { q: 2.45, r: 0.85 },
      { q: 3.45, r: -1.15 },
      { q: 3.35, r: 0.35 },
      { q: 3.9, r: -0.35 },
    ];
    for (let i = 0; i < n; i++) spots.push(offsets[i]);
  } else if (state.formation === 'flank') {
    player.q = 1;
    player.r = 0.1;
    const offsets = [
      { q: 2.7, r: 0.55 },
      { q: 2.65, r: -0.7 },
      { q: -0.75, r: -0.6 },
      { q: 3.6, r: -0.1 },
      { q: -0.6, r: 0.75 },
      { q: 3.5, r: 0.95 },
    ];
    for (let i = 0; i < n; i++) spots.push(offsets[i]);
  } else if (state.formation === 'high') {
    player.q = 0;
    player.r = 0.35;
    const offsets = [
      { q: 2.6, r: -0.65 },
      { q: 2.0, r: 0.55 },
      { q: 3.4, r: -1.1 },
      { q: 3.05, r: 0.2 },
      { q: 3.95, r: -0.45 },
      { q: 2.45, r: 1.1 },
    ];
    for (let i = 0; i < n; i++) spots.push(offsets[i]);
  }
  return { player, spots };
}

/** Synthesize terrain tiles for the chosen ground + backdrop so the fight feels embedded in a real place. */
function makeTileAt() {
  const base = state.terrain;
  const mode = state.backdrop;
  const highGround = state.formation === 'high';

  return (h) => {
    const roll = hashCoords(h.q, h.r, 173);
    if (mode === 'flat' && !highGround) {
      return { q: h.q, r: h.r, terrain: base, elevation: 0.45 };
    }
    // Keep the immediate clash hexes on the chosen base ground (except high-ground ridge)
    const inArena = Math.abs(h.r) <= 1 && h.q >= -1 && h.q <= 4;
    if (highGround && h.r <= -1 && h.q >= 2) {
      return { q: h.q, r: h.r, terrain: base === 'rocky' ? 'rocky' : 'hills', elevation: 0.72 + roll * 0.15 };
    }
    if (inArena) {
      return { q: h.q, r: h.r, terrain: base, elevation: 0.44 + (roll - 0.5) * 0.08 };
    }
    // Background scenery beyond the fighting clearing
    if (h.r <= -2) {
      if (mode === 'pass' || (mode === 'wilds' && h.q >= 3 && roll > 0.45)) {
        return { q: h.q, r: h.r, terrain: roll > 0.75 ? 'rocky' : 'hills', elevation: 0.68 + roll * 0.2 };
      }
      if (mode === 'wilds' && h.q <= -2 && roll > 0.55) {
        return { q: h.q, r: h.r, terrain: 'shallowWater', elevation: 0.2 };
      }
      if (roll > 0.42) {
        return { q: h.q, r: h.r, terrain: base === 'sand' ? 'hills' : 'forest', elevation: 0.5 + roll * 0.15 };
      }
    }
    if (h.r >= 2 && mode === 'wilds' && roll > 0.65) {
      return { q: h.q, r: h.r, terrain: base === 'sand' ? 'sand' : 'forest', elevation: 0.45 };
    }
    return { q: h.q, r: h.r, terrain: base, elevation: 0.45 + (roll - 0.5) * 0.14 };
  };
}

/** Optional 3D site props standing in the background of the fight. */
function backdropFigures(groundY) {
  const mode = state.backdrop;
  const out = [];
  const place = (key, h, turn = 0, lit = 0, scale = 1.25) => {
    const c = hexWorld(h);
    out.push({
      key,
      x: c.x,
      y: groundY(h),
      z: c.z,
      turn,
      veil: 0,
      lit,
      bright: 1,
      ghost: false,
      lamp: lit > 0,
      scale,
    });
  };
  if (mode === 'ruins') {
    place('ruinsAshlarKeep', { q: 3, r: -2 }, 0.2, 0, 1.3);
    place('ruinsAshlarArchWall', { q: 1, r: -2 }, -0.35, 0, 1.15);
    place('ruinsAshlarRubble', { q: 5, r: -2 }, 0.5, 0, 1.15);
    place('ruinsAshlarPillar', { q: 0, r: -2 }, 0.8, 0, 1.15);
  } else if (mode === 'shrine') {
    place('shrine', { q: 2, r: -2 }, 0.15, 1, 1.4);
  } else if (mode === 'camp') {
    place('camp', { q: 1, r: -2 }, 0.2, 1, 1.35);
  } else if (mode === 'pass') {
    place('pass', { q: 3, r: -2 }, 0.15, 1, 1.35);
  } else if (mode === 'anomaly') {
    place('anomalyHollowLight', { q: 3, r: -2 }, 0, 1, 1.4);
  }
  return out;
}

/** Build the 3D figures array for glTerrain, supporting staggered positions, facing, dashes & hit knockback. */
function buildFigures(groundY, playerHex, enemySpots, tSec) {
  const playerWorld = hexWorld(playerHex);
  const figs = [];

  // Compute FX state
  let pSurge = 0;
  let pDashTo = null;
  let pHit = 0;
  const eHit = new Map();
  const eSurge = new Map();

  if (activeFx) {
    const age = (performance.now() - activeFx.t0) / 1000;
    if (age > 0.95) {
      activeFx = null;
    } else if (activeFx.attacker === 'player') {
      if (age < 0.32) {
        const lp = age / 0.32;
        pSurge = Math.sin(Math.PI * lp);
        pDashTo = activeFx.targetId;
      }
      if (age >= 0.06 && age < 0.28) {
        eHit.set(activeFx.targetId, (age - 0.06) / 0.22);
      }
    } else {
      if (age < 0.30) {
        eSurge.set(activeFx.attacker, Math.sin(Math.PI * (age / 0.30)));
      }
      if (age >= 0.08 && age < 0.28) {
        pHit = (age - 0.08) / 0.20;
      }
    }
  }

  // Player dash offset toward target
  let pOffX = 0;
  let pOffZ = 0;
  let pTurn = 0;
  const selSpot = enemySpots.find((s) => s.enemy.id === (pDashTo ?? state.selectedId)) ?? enemySpots[0];
  if (selSpot && state.facePlayer) {
    const ew = hexWorld(selSpot.at);
    pTurn = facingTurn(ew.x - playerWorld.x, ew.z - playerWorld.z);
  }
  if (pSurge > 0 && selSpot) {
    const ew = hexWorld(selSpot.at);
    const dx = ew.x - playerWorld.x;
    const dz = ew.z - playerWorld.z;
    const dist = Math.hypot(dx, dz) || 1;
    const travel = state.dashLunge ? Math.min(dist * 0.42, 1.15) : 0.34;
    pOffX = (dx / dist) * travel * pSurge;
    pOffZ = (dz / dist) * travel * pSurge;
  }
  const pKick = pHit > 0 ? Math.sin(Math.PI * pHit) * 0.18 : 0;

  figs.push({
    key: 'player',
    x: playerWorld.x + pOffX - Math.cos(pTurn) * pKick,
    y: groundY(playerHex) + (state.dashLunge ? pSurge * 0.14 : 0),
    z: playerWorld.z + pOffZ + Math.sin(pTurn) * pKick,
    turn: pTurn,
    veil: 0,
    lit: 1,
    bright: pHit > 0 ? 1 + 0.9 * (1 - pHit) : 1,
    ghost: false,
    lamp: true,
    scale: state.scale,
    sx: 1,
    sy: 1,
    lean: pSurge * 0.45,
    tint: null,
    rest: BATTLE_REST,
  });

  // Enemies
  enemySpots.forEach(({ enemy, at }, i) => {
    const ew = hexWorld(at);
    const dx = playerWorld.x - ew.x;
    const dz = playerWorld.z - ew.z;
    const dist = Math.hypot(dx, dz) || 1;
    const baseTurn = state.facePlayer ? facingTurn(dx, dz) : Math.PI;
    const ux = dx / dist;
    const uz = dz / dist;

    let o = poseAt(enemy.pose ?? 'idle', tSec, true, { progress: 0.72, phase: i * 1.9 });
    const stance = BATTLE_STANCES[enemy.type] ? (BATTLE_STANCES[enemy.type][enemy.pose] ?? 0) : null;
    if (stance) o = { ...o, fwd: 0, side: 0, up: 0, lean: 0, turn: 0, sx: Math.max(1, o.sx), sy: Math.max(1, o.sy) };

    const hp = eHit.get(enemy.id);
    const kick = hp === undefined ? 0 : Math.sin(Math.PI * Math.min(1, hp)) * 0.2;
    const es = eSurge.get(enemy.id) ?? 0;
    const surgeDist = state.dashLunge ? Math.min(dist * 0.36, 0.95) : 0.34;

    const fwdTotal = o.fwd + es * surgeDist - kick;
    figs.push({
      key: enemy.type,
      x: ew.x + ux * fwdTotal - uz * o.side,
      y: groundY(at) + o.up + (state.dashLunge ? es * 0.1 : 0),
      z: ew.z + uz * fwdTotal + ux * o.side,
      turn: baseTurn + o.turn,
      veil: 0,
      lit: o.lit,
      bright: hp === undefined ? 1 : 1 + 0.95 * (1 - hp),
      ghost: false,
      lamp: false,
      scale: state.scale,
      sx: o.sx,
      sy: o.sy,
      lean: o.lean,
      tint: o.tint,
      ...(stance === null ? null : { stance }),
    });
  });

  return figs;
}

/** 2D overlay helpers matching Everwake's battleArt.js emblems & bursts. */
function drawEmblem(x, y, r, pose, atk, tSec) {
  ctx.save();
  ctx.translate(x, y);
  const isHeavy = pose === 'heavy' || pose === 'windUp';
  const isShield = pose === 'counter' || pose === 'guard';
  const isOpen = pose === 'open' || pose === 'roar' || pose === 'channel';
  const rr = r * (isHeavy ? 1 + 0.07 * Math.sin(tSec * 6) : 1);

  if (isHeavy) {
    ctx.fillStyle = 'rgba(255, 196, 150, 0.28)';
    ctx.beginPath();
    ctx.arc(0, 0, rr * 1.32, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.beginPath();
  let fill = '#b2382c';
  let text = String(atk);
  if (isShield) {
    ctx.moveTo(-rr, -rr * 0.9);
    ctx.lineTo(rr, -rr * 0.9);
    ctx.lineTo(rr, rr * 0.1);
    ctx.quadraticCurveTo(rr * 0.85, rr * 0.95, 0, rr * 1.25);
    ctx.quadraticCurveTo(-rr * 0.85, rr * 0.95, -rr, rr * 0.1);
    ctx.closePath();
    fill = '#46688c';
    text = pose === 'counter' ? `↩${Math.max(2, atk - 2)}` : '';
  } else if (isOpen) {
    for (let i = 0; i < 16; i++) {
      const a = tSec * 0.6 + (i * Math.PI) / 8;
      const d = i % 2 ? rr * 0.92 : rr * 1.3;
      if (i === 0) ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d);
      else ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    ctx.closePath();
    fill = pose === 'open' ? '#3e8450' : '#a87230';
    text = pose === 'open' ? '+3' : '!';
  } else {
    const a = Math.atan2(0.84, 0.55);
    ctx.moveTo(-rr * 1.65, 0);
    ctx.lineTo(-rr * 0.55, -rr * 0.84);
    ctx.arc(0, 0, rr, Math.PI + a, Math.PI - a, false);
    ctx.closePath();
    fill = isHeavy ? '#d02c22' : '#b2382c';
    text = isHeavy ? String(atk + 4) : String(atk);
  }

  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = Math.max(2, rr * 0.14);
  ctx.strokeStyle = isHeavy ? 'rgba(255,236,214,0.9)' : 'rgba(12,16,14,0.85)';
  ctx.stroke();

  if (text) {
    ctx.font = `700 ${Math.round(rr * 1.05)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fcf6ec';
    ctx.fillText(text, 0, 1);
  }
  ctx.restore();
}

function drawBurst(x, y, s, style, p) {
  const a = Math.max(0, 1 - p);
  ctx.save();
  ctx.translate(x, y - s * 0.45);
  ctx.lineCap = 'round';
  if (style === 'slash' || style === 'heavy') {
    const big = style === 'heavy';
    const len = s * (big ? 1.15 : 0.82) * (0.55 + 0.55 * p);
    const w = Math.max(2, s * (big ? 0.11 : 0.07) * a);
    ctx.strokeStyle = big ? `rgba(255,226,154,${a.toFixed(3)})` : `rgba(255,244,228,${a.toFixed(3)})`;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(-len * 0.65, -len * 0.45);
    ctx.quadraticCurveTo(0, -len * 0.08, len * 0.65, len * 0.45);
    ctx.stroke();
    if (big) {
      ctx.strokeStyle = `rgba(244,132,102,${(a * 0.85).toFixed(3)})`;
      ctx.lineWidth = w * 0.7;
      ctx.beginPath();
      ctx.moveTo(-len * 0.45, len * 0.4);
      ctx.quadraticCurveTo(0, 0, len * 0.5, -len * 0.35);
      ctx.stroke();
    }
    const rays = big ? 7 : 4;
    ctx.lineWidth = Math.max(1.5, s * 0.035 * a);
    for (let i = 0; i < rays; i++) {
      const ang = (i / rays) * Math.PI * 2 + 0.35;
      const r0 = s * (0.2 + 0.5 * p);
      const r1 = r0 + s * (big ? 0.36 : 0.22) * a;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
      ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
      ctx.stroke();
    }
  } else if (style === 'shatter') {
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 - 0.3;
      const dist = s * (0.18 + 0.82 * p);
      const sz = s * (0.15 - 0.06 * p);
      ctx.save();
      ctx.translate(Math.cos(ang) * dist, Math.sin(ang) * dist + p * p * s * 0.25);
      ctx.rotate(ang + p * 2.4);
      ctx.beginPath();
      ctx.moveTo(-sz, 0); ctx.lineTo(0, -sz * 0.6); ctx.lineTo(sz, 0); ctx.lineTo(0, sz * 0.55);
      ctx.closePath();
      ctx.fillStyle = i % 2 ? `rgba(244,218,146,${a.toFixed(3)})` : `rgba(156,232,216,${a.toFixed(3)})`;
      ctx.fill();
      ctx.restore();
    }
  } else if (style === 'parry') {
    const r = s * (0.35 + 0.55 * p);
    ctx.strokeStyle = `rgba(220,236,255,${a.toFixed(3)})`;
    ctx.lineWidth = Math.max(2, s * 0.07 * a);
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r * 0.25, Math.sin(ang) * r * 0.25);
      ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawLabel(text, x, y, px, fill, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `700 ${Math.round(px)}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2.5, px * 0.2);
  ctx.strokeStyle = 'rgba(10,14,12,0.92)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function triggerAction(kind) {
  const target = state.enemies.find((e) => e.id === state.selectedId) ?? state.enemies[0];
  if (!target && kind !== 'swoop') return;

  if (kind === 'swoop') {
    liveCam.swoopT = 0.001;
    return;
  }
  if (kind === 'strike') {
    activeFx = { kind, t0: performance.now(), attacker: 'player', targetId: target.id, style: 'slash', dmg: 6, heavy: false };
  } else if (kind === 'heavy') {
    activeFx = { kind, t0: performance.now(), attacker: 'player', targetId: target.id, style: 'heavy', dmg: 12, heavy: true };
    if (state.zoomPunch) liveCam.punchT = 0;
  } else if (kind === 'shatter') {
    activeFx = { kind, t0: performance.now(), attacker: 'player', targetId: target.id, style: 'shatter', dmg: 9, heavy: true };
    if (state.zoomPunch) liveCam.punchT = 0;
  } else if (kind === 'enemy') {
    activeFx = { kind, t0: performance.now(), attacker: target.id, targetId: 'player', style: 'parry', dmg: target.atk, heavy: target.pose === 'heavy' };
    if (state.zoomPunch && target.pose === 'heavy') liveCam.punchT = 0;
  }
}

// --- UI wiring ---
const presetsEl = document.getElementById('presets');
const addTypeEl = document.getElementById('add-type');
const rosterEl = document.getElementById('roster');
const enemyCountEl = document.getElementById('enemy-count');
const configOutEl = document.getElementById('config-out');

const controls = {
  angle: document.getElementById('c-angle'),
  squash: document.getElementById('c-squash'),
  persp: document.getElementById('c-persp'),
  zoom: document.getElementById('c-zoom'),
  shiftY: document.getElementById('c-y'),
  scale: document.getElementById('c-scale'),
  formation: document.getElementById('c-formation'),
  facePlayer: document.getElementById('opt-face'),
  zoomPunch: document.getElementById('opt-punch'),
  dashLunge: document.getElementById('opt-dash'),
  vignette: document.getElementById('opt-vignette'),
  emblems: document.getElementById('opt-emblems'),
  terrain: document.getElementById('e-terrain'),
  backdrop: document.getElementById('e-backdrop'),
  time: document.getElementById('e-time'),
  weather: document.getElementById('e-weather'),
  wake: document.getElementById('e-wake'),
};

const vals = {
  angle: document.getElementById('v-angle'),
  squash: document.getElementById('v-squash'),
  persp: document.getElementById('v-persp'),
  zoom: document.getElementById('v-zoom'),
  shiftY: document.getElementById('v-y'),
  scale: document.getElementById('v-scale'),
  time: document.getElementById('v-time'),
  wake: document.getElementById('v-wake'),
};

function formatTime(turn) {
  const h = hourOf(turn);
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm === 60 ? 0 : mm).padStart(2, '0')}`;
}

function syncUiFromState() {
  controls.angle.value = String(state.angle);
  controls.squash.value = String(state.squash);
  controls.persp.value = String(state.persp);
  controls.zoom.value = String(state.zoom);
  controls.shiftY.value = String(state.shiftY);
  controls.scale.value = String(state.scale);
  controls.formation.value = state.formation;
  controls.facePlayer.checked = state.facePlayer;
  controls.zoomPunch.checked = state.zoomPunch;
  controls.dashLunge.checked = state.dashLunge;
  controls.vignette.checked = state.vignette;
  controls.emblems.checked = state.emblems;
  controls.terrain.value = state.terrain;
  controls.backdrop.value = state.backdrop;
  controls.time.value = String(state.time);
  controls.weather.value = state.weather;
  controls.wake.value = String(state.wake);

  vals.angle.textContent = `${state.angle}°`;
  vals.squash.textContent = state.squash.toFixed(2);
  vals.persp.textContent = state.persp.toFixed(1);
  vals.zoom.textContent = `${state.zoom.toFixed(2)}×`;
  vals.shiftY.textContent = `${state.shiftY}`;
  vals.scale.textContent = `${state.scale.toFixed(2)}×`;
  vals.time.textContent = formatTime(state.time);
  vals.wake.textContent = WAKE_LABELS[state.wake] ?? 'Quiet';

  for (const btn of presetsEl.querySelectorAll('button')) {
    btn.classList.toggle('active', btn.dataset.preset === state.presetId);
  }
  const activePreset = PRESETS.find((p) => p.id === state.presetId);
  hudSummary.textContent = `${activePreset ? activePreset.label : 'Custom'} · ${state.angle}° · squash ${state.squash.toFixed(2)} · P ${state.persp.toFixed(1)}`;
  updateConfigOut();
}

function updateConfigOut() {
  const cfg = {
    angleDeg: state.angle,
    squash: Number(state.squash.toFixed(2)),
    perspective: Number(state.persp.toFixed(1)),
    zoomMul: Number(state.zoom.toFixed(2)),
    shiftY: state.shiftY,
    figureScale: Number(state.scale.toFixed(2)),
    formation: state.formation,
    facePlayer: state.facePlayer,
    backdrop: state.backdrop,
  };
  configOutEl.textContent = JSON.stringify(cfg, null, 2);
}

function applyPreset(p) {
  state.presetId = p.id;
  state.angle = p.angle;
  state.squash = p.squash;
  state.persp = p.persp;
  state.zoom = p.zoom;
  state.shiftY = p.shiftY;
  state.scale = p.scale;
  state.formation = p.formation;
  state.facePlayer = p.facePlayer;
  state.backdrop = p.backdrop;
  state.time = p.time;
  state.weather = p.weather;
  state.wake = p.wake;
  if (p.pack) loadPack(p.pack);
  syncUiFromState();
}

// Build preset buttons
for (const p of PRESETS) {
  const btn = document.createElement('button');
  btn.className = 'btn';
  btn.dataset.preset = p.id;
  btn.textContent = p.label;
  btn.addEventListener('click', () => applyPreset(p));
  presetsEl.appendChild(btn);
}

// Populate enemy type selector
for (const key of ENEMY_KEYS) {
  const opt = document.createElement('option');
  opt.value = key;
  opt.textContent = enemyLabel(key);
  addTypeEl.appendChild(opt);
}

document.getElementById('btn-add').addEventListener('click', () => addEnemy(addTypeEl.value, 'attack'));
document.querySelectorAll('[data-pack]').forEach((btn) => {
  btn.addEventListener('click', () => loadPack(btn.dataset.pack));
});

function renderRoster() {
  enemyCountEl.textContent = String(state.enemies.length);
  rosterEl.innerHTML = '';
  for (const enemy of state.enemies) {
    const row = document.createElement('div');
    row.className = `roster-item${enemy.id === state.selectedId ? ' selected' : ''}`;

    const name = document.createElement('span');
    name.className = 'roster-name';
    name.textContent = enemyLabel(enemy.type);
    name.title = 'Click to select target';
    name.addEventListener('click', () => {
      state.selectedId = enemy.id;
      renderRoster();
    });

    const poseSel = document.createElement('select');
    for (const pk of POSE_KEYS) {
      const o = document.createElement('option');
      o.value = pk;
      o.textContent = pk;
      if (pk === enemy.pose) o.selected = true;
      poseSel.appendChild(o);
    }
    poseSel.addEventListener('change', () => {
      enemy.pose = poseSel.value;
    });

    const del = document.createElement('button');
    del.className = 'icon-btn';
    del.textContent = '×';
    del.title = 'Remove enemy';
    del.addEventListener('click', () => {
      state.enemies = state.enemies.filter((e) => e.id !== enemy.id);
      if (state.selectedId === enemy.id) state.selectedId = state.enemies[0]?.id ?? null;
      renderRoster();
    });

    row.append(name, poseSel, del);
    rosterEl.appendChild(row);
  }
}

// Wire sliders & inputs
function bindRange(key, parse = Number) {
  controls[key].addEventListener('input', () => {
    state[key] = parse(controls[key].value);
    state.presetId = 'custom';
    syncUiFromState();
  });
}
bindRange('angle');
bindRange('squash');
bindRange('persp');
bindRange('zoom');
bindRange('shiftY');
bindRange('scale');
bindRange('time');
bindRange('wake');

for (const key of ['formation', 'terrain', 'backdrop', 'weather']) {
  controls[key].addEventListener('change', () => {
    state[key] = controls[key].value;
    state.presetId = 'custom';
    syncUiFromState();
  });
}
for (const key of ['facePlayer', 'zoomPunch', 'dashLunge', 'vignette', 'emblems']) {
  controls[key].addEventListener('change', () => {
    state[key] = controls[key].checked;
    syncUiFromState();
  });
}

document.getElementById('act-strike').addEventListener('click', () => triggerAction('strike'));
document.getElementById('act-heavy').addEventListener('click', () => triggerAction('heavy'));
document.getElementById('act-enemy').addEventListener('click', () => triggerAction('enemy'));
document.getElementById('act-shatter').addEventListener('click', () => triggerAction('shatter'));
document.getElementById('act-swoop').addEventListener('click', () => triggerAction('swoop'));

document.getElementById('btn-copy').addEventListener('click', async () => {
  const btn = document.getElementById('btn-copy');
  try {
    await navigator.clipboard.writeText(configOutEl.textContent);
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = 'Copy JSON'; }, 1200);
  } catch {
    btn.textContent = 'Select text';
  }
});

// Canvas interactions: click enemy to select/strike, drag horizontally to orbit angle
let lastEnemyScreen = [];
let drag = null;

overlay.addEventListener('pointerdown', (e) => {
  drag = { x0: e.clientX, angle0: state.angle, moved: false };
  overlay.setPointerCapture(e.pointerId);
});

overlay.addEventListener('pointermove', (e) => {
  const rect = overlay.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;

  if (drag) {
    const dx = e.clientX - drag.x0;
    if (Math.abs(dx) > 5) drag.moved = true;
    if (drag.moved) {
      const next = Math.max(-45, Math.min(45, Math.round(drag.angle0 + dx * 0.2)));
      if (next !== state.angle) {
        state.angle = next;
        state.presetId = 'custom';
        syncUiFromState();
      }
      return;
    }
  }

  let best = null;
  let bestD = 54;
  for (const item of lastEnemyScreen) {
    const d = Math.hypot(mx - item.x, my - (item.y - 34));
    if (d < bestD) { bestD = d; best = item.id; }
  }
  state.hoveredId = best;
});

overlay.addEventListener('pointerup', (e) => {
  const wasDrag = drag?.moved;
  drag = null;
  if (wasDrag) return;
  const rect = overlay.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  let best = null;
  let bestD = 54;
  for (const item of lastEnemyScreen) {
    const d = Math.hypot(mx - item.x, my - (item.y - 34));
    if (d < bestD) { bestD = d; best = item.id; }
  }
  if (best !== null) {
    state.selectedId = best;
    renderRoster();
  }
});

// --- Main render loop ---
let lastNow = performance.now();

function frameLoop(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  const tSec = now / 1000;

  // Ease live camera toward controls
  const ease = 1 - Math.exp(-9 * dt);
  liveCam.angle += (state.angle - liveCam.angle) * ease;
  liveCam.squash += (state.squash - liveCam.squash) * ease;
  liveCam.persp += (state.persp - liveCam.persp) * ease;
  liveCam.zoom += (state.zoom - liveCam.zoom) * ease;
  liveCam.shiftY += (state.shiftY - liveCam.shiftY) * ease;

  if (liveCam.swoopT > 0) {
    liveCam.swoopT += dt / 0.55;
    if (liveCam.swoopT >= 1) liveCam.swoopT = 0;
  }
  if (liveCam.punchT >= 0) {
    liveCam.punchT += dt / 0.45;
    if (liveCam.punchT >= 1) liveCam.punchT = -1;
  }

  const width = Math.max(320, stageWrap.clientWidth);
  const height = Math.max(240, stageWrap.clientHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (overlay.width !== Math.round(width * dpr) || overlay.height !== Math.round(height * dpr)) {
    overlay.width = Math.round(width * dpr);
    overlay.height = Math.round(height * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Opening swoop & impact punch offsets
  let swoopZoom = 0;
  let swoopAngle = 0;
  if (liveCam.swoopT > 0 && liveCam.swoopT < 1) {
    const k = 1 - Math.pow(1 - liveCam.swoopT, 3);
    swoopZoom = -0.22 * (1 - k);
    swoopAngle = -14 * (1 - k);
  }
  let punchZoom = 0;
  let punchShiftX = 0;
  let shakeX = 0;
  let shakeY = 0;
  if (liveCam.punchT >= 0 && liveCam.punchT < 1) {
    const t = liveCam.punchT;
    const env = t < 0.24 ? t / 0.24 : Math.pow(1 - (t - 0.24) / 0.76, 2.2);
    punchZoom = 0.08 * env;
    punchShiftX = 24 * env;
    if (t < 0.36) {
      const s = (1 - t / 0.36) * 6;
      shakeX = Math.sin(t * 145) * s;
      shakeY = Math.cos(t * 115) * s * 0.6;
    }
  }

  const { player, spots } = formationSpots();
  const enemySpots = state.enemies.map((enemy, i) => ({ enemy, at: spots[i] ?? { q: 2 + i, r: 0 } }));

  // Fit base zoom nicely to viewport & number of enemies
  const allHexes = [player, ...enemySpots.map((s) => s.at)];
  const xs = allHexes.map((h) => hexToPixel(h, BASE_HEX_SIZE).x);
  const ys = allHexes.map((h) => hexToPixel(h, BASE_HEX_SIZE).y);
  const midX = (Math.min(...xs) + Math.max(...xs)) / 2;
  const midY = (Math.min(...ys) + Math.max(...ys)) / 2;
  const spanX = Math.max(BASE_HEX_SIZE * 4.2, Math.max(...xs) - Math.min(...xs) + BASE_HEX_SIZE * 2.2);
  const baseZoom = Math.min(80 / BASE_HEX_SIZE, (width - 60) / spanX, (height - 80) / (BASE_HEX_SIZE * 3.6));

  const tileAt = makeTileAt();
  const heightAt = (h) => {
    const ih = { q: Math.round(h.q), r: Math.round(h.r) };
    const tile = tileAt(ih);
    return terrainHeight(tile.terrain, tile.elevation);
  };

  const finalZoom = Math.max(0.25, baseZoom * liveCam.zoom * (1 + swoopZoom + punchZoom));
  const cam = {
    x: midX + punchShiftX + shakeX / finalZoom,
    y: midY - liveCam.shiftY / (liveCam.squash * finalZoom) + shakeY / finalZoom,
    zoom: finalZoom,
    angle: ((liveCam.angle + swoopAngle) * Math.PI) / 180,
    squash: liveCam.squash,
    perspective: liveCam.persp,
  };

  const view = createTiltView(cam, width, height, heightAt);
  const groundY = (h) => heightAt(h) / BASE_HEX_SIZE;

  // Visible cells for WebGL terrain
  const cells = tiltVisibleHexes(view, () => true, 2);
  const bare = (h) => Math.abs(h.r) <= 1 && h.q >= -1 && h.q <= 4;

  const figures = [
    ...backdropFigures(groundY),
    ...buildFigures(groundY, player, enemySpots, tSec),
  ];

  const weatherState = { kind: state.weather, from: null, fade: 1 };
  gl.draw({
    width,
    height,
    view,
    cells,
    tileAt,
    has: () => true,
    bare,
    figures,
    weather: state.weather,
    wakeBand: state.wake,
    turn: state.time,
  }, tSec, weatherState);

  // 2D overlay pass: selection rings, emblems, names, impact bursts, floating damage
  ctx.clearRect(0, 0, width, height);

  const s = view.size;
  const placeOf = (h) => {
    const p = hexToPixel(h, BASE_HEX_SIZE);
    return project(view, p.x, p.y, heightAt(h));
  };

  // Highlight selected & hovered enemies
  lastEnemyScreen = [];
  for (const { enemy, at } of enemySpots) {
    const c = placeOf(at);
    lastEnemyScreen.push({ id: enemy.id, x: c.x, y: c.y });

    const isSel = enemy.id === state.selectedId;
    const isHov = enemy.id === state.hoveredId;
    if (isSel || isHov) {
      const pts = hexPolygon(view, at, heightAt(at), isSel ? 0.88 : 0.84);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < 6; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.fillStyle = isSel ? 'rgba(232, 200, 128, 0.16)' : 'rgba(228, 220, 198, 0.1)';
      ctx.fill();
      ctx.lineWidth = isSel ? 2.5 : 1.5;
      ctx.strokeStyle = isSel ? 'rgba(250, 226, 160, 0.95)' : 'rgba(228, 220, 198, 0.55)';
      ctx.stroke();
    }

    // Intent emblem over head
    if (state.emblems) {
      const top = ENEMY_MODEL_TOP[enemy.type] ?? 0.95;
      const r = Math.max(12, Math.min(24, s * 0.28 * c.s));
      const headY = Math.max(r + 18, c.y - s * top * state.scale * c.s - r * 1.4);
      drawEmblem(c.x, headY, r, enemy.pose, enemy.atk, tSec);
    }

    // Name plate under figure
    drawLabel(enemyLabel(enemy.type), c.x, c.y + s * 0.48 * c.s, Math.max(11, Math.min(14, s * 0.22 * c.s)), isSel ? '#fae2a0' : '#ece7dc');
  }

  // Player label
  const pScreen = placeOf(player);
  drawLabel('Wanderer', pScreen.x, pScreen.y + s * 0.48 * pScreen.s, Math.max(11, Math.min(14, s * 0.22 * pScreen.s)), '#d6e6de');

  // Active combat FX overlay
  if (activeFx) {
    const age = (now - activeFx.t0) / 1000;
    const hitPos = activeFx.targetId === 'player'
      ? pScreen
      : (() => {
          const sp = enemySpots.find((x) => x.enemy.id === activeFx.targetId);
          return sp ? placeOf(sp.at) : null;
        })();

    if (hitPos) {
      if (age >= 0.05 && age < 0.34) {
        drawBurst(hitPos.x, hitPos.y, s * hitPos.s, activeFx.style, (age - 0.05) / 0.29);
      }
      if (age >= 0.10 && age < 0.90) {
        const fp = (age - 0.10) / 0.80;
        const rise = 1 - Math.pow(1 - fp, 2);
        const alpha = fp < 0.65 ? 1 : Math.max(0, 1 - (fp - 0.65) / 0.35);
        const pop = fp < 0.14 ? 1 + (0.14 - fp) * (activeFx.heavy ? 4.2 : 3.0) : 1;
        const col = activeFx.style === 'shatter' ? '#a8f0dc' : activeFx.heavy ? '#ffde8a' : '#f47868';
        const txt = activeFx.style === 'shatter' ? `Ward broken! −${activeFx.dmg}` : `−${activeFx.dmg}`;
        drawLabel(txt, hitPos.x, hitPos.y - s * 0.65 * hitPos.s - rise * s * 0.95, (activeFx.heavy ? 22 : 17) * pop, col, alpha);
      }
    }
  }

  // Atmospheric vignette
  if (state.vignette) {
    const punchVig = liveCam.punchT >= 0 && liveCam.punchT < 0.5 ? 0.16 * (1 - liveCam.punchT * 2) : 0;
    const baseVig = (state.time > 56 || state.time < 6) ? 0.44 : 0.28;
    vignetteEl.style.opacity = '1';
    vignetteEl.style.background = `radial-gradient(ellipse at 50% 48%, rgba(0,0,0,0) 46%, rgba(6,10,10,${(baseVig + punchVig).toFixed(3)}) 100%)`;
  } else {
    vignetteEl.style.opacity = '0';
  }

  requestAnimationFrame(frameLoop);
}

// Initialize with a great default encounter
loadPack('ruins');
syncUiFromState();
liveCam.swoopT = 0.001;
requestAnimationFrame(frameLoop);
