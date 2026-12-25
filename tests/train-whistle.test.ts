import assert from 'node:assert/strict';
import test from 'node:test';
import {CUE_RATE,renderAudioCue} from '../packages/audio-cues.ts';

test('the train whistle sustains two distinct calls over the park music',()=>{
  const pcm=renderAudioCue('park','train');
  const rms=(from:number,to:number)=>{
    const samples=pcm.subarray(Math.round(from*CUE_RATE),Math.round(to*CUE_RATE));
    return Math.sqrt(samples.reduce((sum,v)=>sum+v*v,0)/samples.length);
  };
  // The music averages -22 dB before mixing. Check the bodies of both
  // calls, not just their attacks, and leave a quiet gap between them.
  assert.ok(rms(.20,.42)>.13);
  assert.ok(rms(.57,.69)<.01);
  assert.ok(rms(.83,.99)>.13);
  assert.ok(pcm.every(v=>Math.abs(v)<1));
});
