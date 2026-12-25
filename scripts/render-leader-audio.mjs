// Rebuild the original stage piece and its short cues for browsers without Web Audio.
import {execFileSync} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {CUE_RATE,renderAudioCue} from '../packages/audio-cues.ts';
import {STAGE_RATE,renderStageMusic} from '../packages/stage-music.ts';

const folder='public/audio/carnival-v6';
mkdirSync(folder+'/sfx',{recursive:true});
function encode(pcm,rate,file,quality){
 const data=Buffer.alloc(pcm.length*4);
 pcm.forEach((n,i)=>data.writeFloatLE(n,i*4));
 execFileSync('ffmpeg',['-v','error','-y','-f','f32le','-ac','1','-ar',String(rate),'-i','pipe:0','-c:a','libmp3lame','-q:a',String(quality),folder+'/'+file],{input:data});
}
encode(renderStageMusic(),STAGE_RATE,'stage-winter-dance.mp3',4);
for(const [game,event] of [['park','train'],['park','wish-sparkler'],['park','firework-burst'],['park','ride-lights'],['pack','jump'],['snow','miss']]){
 encode(renderAudioCue(game,event),CUE_RATE,`sfx/${game}-${event}.mp3`,5);
}
