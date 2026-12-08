/**
 * Compare a battle lab table with the baseline, against the bands of docs/COMBAT_OVERHAUL.md §5:
 * per matchup the reader's turns within 1 turn or 15%, health lost within 2 or 25%, and no win rate
 * down 5 points; the spam-to-reader gap in health lost no smaller on average (a row where spam wins
 * under 10% in either table is left out: its gap is only the few fights spam survived).
 * A win rate UP more than 5 points is flagged too (▲): the plan's band only guards against harder
 * fights, and the Stair-warden got much easier unseen (balance review, 2026-12-08). Each row out says
 * which way it moved, and the summary counts easier and harder rows and the mean signed change.
 * Holds: every Restless cell within 5 points of win rate, and its median health lost within 2 or 25%.
 *
 *   node docs/combat-handover/compare.mjs docs/combat-handover/baseline/battles.txt new-battles.txt
 *   node docs/combat-handover/compare.mjs --holds baseline/holds.txt new-holds.txt
 */
import { readFileSync } from 'node:fs';

const holds = process.argv.includes('--holds');
const [basePath, nowPath] = process.argv.slice(2).filter((a) => !a.startsWith('--'));

/** The matchup rows of a battle table: `{ key, spam: [won, lost, turns, items], reader: [...], gap }`. */
function battleRows(path) {
  const rows = [];
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const m = line.match(/^(\S+)\s+(.+?\(\w+\))\s+(.*)$/);
    if (!m || m[1] === 'player') continue;
    const nums = m[3].split('|')[0].trim().split(/\s+/).map((t) => (t === '—' ? NaN : Number.parseFloat(t)));
    if (nums.length < 8) continue;
    rows.push({ key: `${m[1]} ${m[2]}`, spam: nums.slice(0, 4), reader: nums.slice(4, 8), gap: nums[8] });
  }
  return rows;
}

/** The cells of a holds table: `{ key: 'row col', won, lost }`. */
function holdCells(path) {
  const lines = readFileSync(path, 'utf8').split('\n');
  const head = lines.find((l) => l.startsWith('tier/build'));
  const cols = head.trim().split(/\s+/).slice(1);
  const cells = [];
  for (const l of lines) {
    const m = l.match(/^(\w+)\/(\w+)\s+(.*)$/);
    if (!m || m[1] === 'tier') continue;
    const vals = [...m[3].matchAll(/(\d+)% \((-?\d+)\)/g)];
    vals.forEach((v, i) => cells.push({ key: `${m[1]} ${cols[i]}`, won: Number(v[1]), lost: Number(v[2]) }));
  }
  return cells;
}

if (holds) {
  const base = new Map(holdCells(basePath).map((c) => [c.key, c]));
  let bad = 0;
  for (const c of holdCells(nowPath)) {
    const b = base.get(c.key);
    if (!b) continue;
    const restless = c.key.includes('Restl');
    const lostOut = Math.abs(c.lost - b.lost) > Math.max(2, 0.25 * Math.abs(b.lost));
    const flag = restless && Math.abs(c.won - b.won) > 5 ? '  ✗ Restless win rate out of band'
      : restless && lostOut ? '  ✗ Restless health lost out of band' : '';
    if (flag) bad += 1;
    console.log(`${c.key.padEnd(22)} won ${String(b.won).padStart(3)} → ${String(c.won).padStart(3)}   lost ${String(b.lost).padStart(3)} → ${String(c.lost).padStart(3)}${flag}`);
  }
  console.log(bad ? `${bad} Restless cell(s) out of band` : 'every Restless cell within 5 points');
} else {
  const base = new Map(battleRows(basePath).map((r) => [r.key, r]));
  let out = 0; let gapsBase = 0; let gapsNow = 0; let n = 0;
  let easier = 0; let harder = 0; let rows = 0; let dWon = 0; let dLost = 0; let nLost = 0;
  const f = (x) => (Number.isNaN(x) ? '  NaN' : x.toFixed(1).padStart(5));
  for (const r of battleRows(nowPath)) {
    const b = base.get(r.key);
    if (!b) { console.log(`${r.key}: new row`); continue; }
    const [bw, bl, bt] = b.reader; const [w, l, t] = r.reader;
    const why = [];
    let dir = 0;
    if (w < bw - 5) { why.push(`won ${bw}→${w}`); dir = 1; }
    if (w > bw + 5) { why.push(`won ${bw}→${w} ▲`); dir = -1; }
    if (!Number.isNaN(bt) && !Number.isNaN(t) && Math.abs(t - bt) > Math.max(1, 0.15 * bt)) why.push(`turns ${bt}→${t}`);
    if (!Number.isNaN(bl) && !Number.isNaN(l) && Math.abs(l - bl) > Math.max(2, 0.25 * Math.abs(bl))) { why.push(`lost ${bl}→${l}`); dir ||= l > bl ? 1 : -1; }
    if (why.length) { out += 1; if (dir > 0) harder += 1; else if (dir < 0) easier += 1; else harder += 1; }
    rows += 1; dWon += w - bw;
    if (!Number.isNaN(bl) && !Number.isNaN(l)) { dLost += l - bl; nLost += 1; }
    // The gap: left out where spam wins under 10% in either table (survivors only).
    if (!Number.isNaN(b.gap) && !Number.isNaN(r.gap) && b.spam[0] >= 10 && r.spam[0] >= 10) { gapsBase += b.gap; gapsNow += r.gap; n += 1; }
    console.log(`${r.key.padEnd(44)} reader won ${f(bw)}→${f(w)}  lost ${f(bl)}→${f(l)}  turns ${f(bt)}→${f(t)}  gap ${f(b.gap)}→${f(r.gap)}${why.length ? `   ✗ ${why.join(', ')}` : ''}`);
  }
  console.log(`\n${out} row(s) out of band: ${easier} easier, ${harder} harder or longer (a row marked ▲ won more).`);
  console.log(`Mean change a row: reader win ${dWon / rows >= 0 ? '+' : ''}${(dWon / rows).toFixed(1)} points, health lost ${dLost / nLost >= 0 ? '+' : ''}${(dLost / nLost).toFixed(2)}.`);
  console.log(`Mean gap over the ${n} rows where spam wins 10% or more in both: ${(gapsBase / n).toFixed(2)} → ${(gapsNow / n).toFixed(2)}${gapsNow < gapsBase ? '  ✗ smaller' : '  (held)'}`);
}
