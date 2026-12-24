/**
 * Transient map feedback: expanding sighting pings on newly discovered sites,
 * stone-probe ripples, and world-space floating chips (+2 Wood, +4 HP, −2 HP)
 * drawn over the map while active and completely idle otherwise.
 */
import { hexToScreen } from './gridView.js';
import { drawSongWave } from './songLight.js';

const RES_LABEL = Object.freeze({
  wood: 'Wood',
  stone: 'Stone',
  herbs: 'Herbs',
  food: 'Food',
});

const COLOURS = Object.freeze({
  gold: '240,212,140',
  teal: '154,224,208',
  plain: '216,220,212',
  wood: '204,168,118',
  stone: '198,206,210',
  herbs: '154,218,150',
  food: '234,186,120',
  heal: '156,222,152',
  danger: '244,122,108',
});

/**
 * Turn one turn's events into transient map FX entries starting at `now` (ms).
 * Pure; unit tested.
 * @param {Array<object>} events
 * @param {number} now
 * @param {{ playerAt?: { q: number, r: number } | null }} [ctx]
 */
export function mapFxFromEvents(events, now, { playerAt = null } = {}) {
  const out = [];
  const pinged = new Set();
  for (const e of events ?? []) {
    switch (e.type) {
      case 'songHeard':
        if (e.first && !out.some((fx) => fx.kind === 'song')) {
          out.push({ kind: 'song', at: e.from, from: e.at, country: e.country, start: now, duration: 2100 });
        }
        break;
      case 'songSung':
      case 'wonderAnswered':
        out.push({
          kind: 'song', at: e.to ?? e.at, country: e.country, learned: e.type === 'wonderAnswered', choir: e.choir === true,
          start: now, duration: e.choir ? 3600 : e.type === 'wonderAnswered' ? 2350 : 1480,
        });
        break;
      case 'discovered':
      case 'leadRevealed':
        if (e.at) {
          const k = `${e.at.q},${e.at.r}`;
          if (!pinged.has(k)) {
            pinged.add(k);
            out.push({ kind: 'ping', at: { q: e.at.q, r: e.at.r }, start: now, duration: 1150, colour: 'gold' });
          }
        }
        break;
      case 'attuned':
        if (e.at) {
          out.push({ kind: 'ping', at: { q: e.at.q, r: e.at.r }, start: now, duration: 1200, colour: 'teal' });
          out.push({ kind: 'chip', at: { q: e.at.q, r: e.at.r }, start: now, duration: 1250, text: 'Attuned', colour: 'teal' });
        }
        break;
      case 'probed':
        if (e.at) out.push({ kind: 'ping', at: { q: e.at.q, r: e.at.r }, start: now, duration: 750, colour: 'plain' });
        break;
      case 'leadPinged':
        if (e.at) out.push({ kind: 'ping', at: { q: e.at.q, r: e.at.r }, start: now, duration: 1150, colour: 'gold' });
        break;
      case 'enemyLured':
        if (e.to) out.push({ kind: 'ping', at: { q: e.to.q, r: e.to.r }, start: now, duration: 700, colour: 'teal' });
        break;
      case 'gathered':
        if (e.at && e.amount > 0) {
          const name = RES_LABEL[e.resource] ?? e.resource ?? '';
          out.push({
            kind: 'chip',
            at: { q: e.at.q, r: e.at.r },
            start: now,
            duration: 1050,
            text: `+${e.amount}${name ? ` ${name}` : ''}${e.healed ? ` · +${e.healed} health` : ''}`,
            colour: COLOURS[e.resource] ? e.resource : 'gold',
          });
        }
        break;
      case 'used':
        if (e.healed > 0 && playerAt) {
          out.push({ kind: 'chip', at: { q: playerAt.q, r: playerAt.r }, start: now, duration: 1050, text: `+${e.healed} HP`, colour: 'heal' });
        }
        break;
      case 'wakeHurt':
      case 'bellHauled':
      case 'anomalyMire':
        if (e.damage > 0 && playerAt) {
          out.push({ kind: 'chip', at: { q: playerAt.q, r: playerAt.r }, start: now, duration: 1050, text: `−${e.damage} HP`, colour: 'danger' });
        }
        break;
      case 'seaHurt': // hull lost to a mile of open water (systems/fleet.js)
        if (e.at && e.damage > 0) {
          out.push({ kind: 'chip', at: { q: e.at.q, r: e.at.r }, start: now, duration: 1250, text: `−${e.damage} hull`, colour: 'danger' });
        }
        break;
      default:
        break;
    }
  }
  return out;
}

/** Drop finished map FX items. */
export function pruneMapFx(items, now) {
  return items.filter((x) => now - x.start < x.duration);
}

/**
 * Draw active map pings and floating chips onto `ctx` using `view`.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('./gridView.js').GridView} view
 * @param {Array<object>} items
 * @param {number} now
 */
export function drawMapFx(ctx, view, items, now) {
  if (!items.length) return;
  const s = view.size;
  const tilt = view.kind === 'tilt';
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  let chipIdx = 0;
  for (const item of items) {
    const p = (now - item.start) / item.duration;
    if (p < 0 || p >= 1) continue;
    if (item.kind === 'song') { drawSongWave(ctx, view, item, p); continue; }
    const c = hexToScreen(view, item.at);
    const rgb = COLOURS[item.colour] ?? COLOURS.gold;
    if (item.kind === 'ping') {
      // Two staggered expanding rings so a sighted landmark catches the eye immediately.
      for (const offset of [0, 0.22]) {
        const q = (p - offset) / (1 - offset);
        if (q <= 0 || q >= 1) continue;
        const ease = 1 - (1 - q) ** 2;
        const r = Math.max(8, s * (0.35 + ease * 1.45));
        const alpha = (1 - q) * 0.85;
        ctx.beginPath();
        if (tilt) ctx.ellipse(c.x, c.y, r, r * 0.62, 0, 0, Math.PI * 2);
        else ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
        ctx.lineWidth = Math.max(1.5, (2.6 - q * 1.4) * Math.min(1.2, s / 32));
        ctx.strokeStyle = `rgba(${rgb},${alpha.toFixed(3)})`;
        ctx.stroke();
      }
    } else if (item.kind === 'dust') {
      // A piece set down (render/gait.js `piece`): a few soft puffs spread low over the ground and thin out.
      const ease = 1 - (1 - p) ** 3;
      const alpha = 0.32 * (1 - p) ** 1.5;
      const squash = tilt ? 0.5 : 1;
      ctx.fillStyle = `rgba(196,188,170,${alpha.toFixed(3)})`;
      for (let j = 0; j < 6; j++) {
        const a = ((j + 0.5) / 6) * Math.PI * 2 + (item.seed ?? 0) * 0.4;
        const d = s * (0.12 + ease * 0.34);
        const r = s * (0.07 + ease * 0.07);
        ctx.beginPath();
        ctx.ellipse(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * squash - ease * s * 0.04, r, r * squash, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (item.kind === 'chip') {
      const rise = 1 - (1 - p) ** 2;
      const alpha = p < 0.65 ? 1 : Math.max(0, 1 - (p - 0.65) / 0.35);
      const pop = p < 0.14 ? 1 + (0.14 - p) * 2.2 : 1;
      const px = Math.max(12, Math.min(18, s * 0.36)) * pop;
      const y = c.y - s * 0.45 - rise * Math.max(24, s * 0.85) - chipIdx * 16;
      chipIdx += 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.round(px)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.lineWidth = Math.max(2.5, px * 0.24);
      ctx.strokeStyle = 'rgba(10,14,12,0.92)';
      ctx.strokeText(item.text, c.x, y);
      ctx.fillStyle = `rgb(${rgb})`;
      ctx.fillText(item.text, c.x, y);
      ctx.restore();
    }
  }
  ctx.restore();
}
