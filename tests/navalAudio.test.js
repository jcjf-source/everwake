import test from 'node:test';
import assert from 'node:assert/strict';
import { contactSound, deckSound } from '../src/ui/navalAudio.js';
import { SOUND_NAMES } from '../src/audio/sfx.js';

function record() {
  const cues=[];
  return {cues,play(name,at=0,variant=0) {
    assert.ok(SOUND_NAMES.includes(name),name);
    cues.push([name,at,variant]);
  }};
}

test('the dive and next surface are heard once, even through repeated repaints',()=>{
  const audio=record();
  const sound=contactSound(audio);
  const b={kind:'leviathan',phase:0,round:1,used:[],hp:100,maxHp:100,boss:true};
  sound(b);
  sound(b);
  assert.deepEqual(audio.cues,[['seaRise',0,0],['seaBell',320,0]]);
  b.hp=75;
  sound(b);
  sound(b);
  assert.equal(audio.cues.length,3);
  assert.equal(audio.cues[2][0],'seaBelow');
  b.round++;
  b.phase++;
  sound(b);
  sound(b);
  assert.deepEqual(audio.cues[3],['seaRise',0,1]);
  assert.equal(audio.cues.length,5);
  const resume=contactSound(audio);
  resume(b);
  assert.equal(audio.cues.length,5);
});

test('muffled guns use the quieter sound even after the shot consumes the order',()=>{
  const audio=record();
  const s={battle:{muffled:true},wake:75,chains:2};
  const result=deckSound(s,'guns');
  s.battle.muffled=false;
  result(audio);
  deckSound(s,'guns')(audio);
  deckSound(s,'spear')(audio);
  assert.deepEqual(audio.cues.map(a=>a[0]),['seaHush','seaGuns','seaBolt']);
});

test('severing a chain at the fortress dock precedes the victory cue',()=>{
  const s={battle:{},wake:0,chains:0,shore:'crown'};
  const audio=record();
  const play=deckSound(s,'spear');
  s.battle=null;
  s.chains++;
  play(audio,'won');
  assert.deepEqual(audio.cues.map(a=>a[0]),['seaBolt','seaChainBreak','win']);
  assert.ok(audio.cues[1][1]<audio.cues[2][1]);
});
