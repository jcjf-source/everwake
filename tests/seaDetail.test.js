import test from 'node:test';
import assert from 'node:assert/strict';
import { waveBytes, foamBytes, SLOPE_RANGE, SQUARE_RANGE } from '../src/render/seaDetail.js';

const N = 256;
const mean = (bytes, channel, f = v => v) => {
  let sum = 0;
  for (let i = channel; i < bytes.length; i += 4) sum += f(bytes[i] / 255);
  return sum / (N * N);
};

test('the wave tile lies level, and its slopes and their squares agree', () => {
  const bytes = waveBytes();
  assert.equal(bytes.length, N * N * 4);
  const slope = v => (v * 2 - 1) * SLOPE_RANGE;
  assert.ok(Math.abs(mean(bytes, 0, slope)) < .02);
  assert.ok(Math.abs(mean(bytes, 1, slope)) < .02);
  // seaWaves takes the slope squared from alpha to find the roughness that a mip level hides.
  const squares = mean(bytes, 0, v => slope(v) ** 2) + mean(bytes, 1, v => slope(v) ** 2);
  assert.ok(Math.abs(squares - 1) < .12, String(squares));
  assert.ok(Math.abs(mean(bytes, 3) * SQUARE_RANGE - 1) < .12);
});

test('the wave tile meets itself at its edges', () => {
  const bytes = waveBytes();
  const height = (x, y) => bytes[(y * N + x) * 4 + 2];
  let inside = 0, across = 0;
  for (let i = 0; i < N; ++i) {
    inside += Math.abs(height(127, i) - height(128, i)) + Math.abs(height(i, 127) - height(i, 128));
    across += Math.abs(height(N - 1, i) - height(0, i)) + Math.abs(height(i, N - 1) - height(i, 0));
  }
  assert.ok(across < inside * 1.8, `${across} against ${inside}`);
});

test('foam covers the share of the water it is asked to', () => {
  const bytes = foamBytes();
  for (const cover of [.2, .5, .8]) {
    const share = mean(bytes, 0, v => Number(v > 1 - cover));
    assert.ok(Math.abs(share - cover) < .02, `${cover}: ${share}`);
  }
});

test('a battle’s page takes the tiles the game has baked, and bakes what it was not given', async () => {
  const game = await import('../src/render/seaDetail.js?game'), battle = await import('../src/render/seaDetail.js?battle');
  assert.deepEqual(game.seaTiles(), {}, 'nothing is baked just to be handed over');
  const waves = game.waveTile().image.data;
  const given = game.seaTiles();
  assert.deepEqual(Object.keys(given), ['waves']);
  battle.seedTiles(given);
  const taken = battle.waveTile().image.data;
  assert.notEqual(taken, waves, 'its own copy');
  assert.deepEqual(taken, waves);
  // Marked, so that a tile baked again would show.
  battle.seedTiles({ waves: new Uint8Array(waves.length), foam: new Uint8Array(waves.length).fill(7) });
  assert.equal(battle.waveTile().image.data, taken, 'what it has it keeps');
  assert.equal(battle.foamTile().image.data[0], 7);
  const alone = await import('../src/render/seaDetail.js?alone');
  alone.seedTiles(undefined);
  alone.seedTiles({ waves: null, foam: new Uint8Array(3) });
  assert.deepEqual(alone.seaTiles(), {});
  assert.deepEqual(alone.foamTile().image.data, foamBytes());
});
