import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ParkMusic,AudioButtons} from '../../apps/web/ParkMusic.tsx';
import {playGameSound} from '../../apps/web/park-sound.ts';
import {setParkPerformance} from '../../apps/web/park-sound.ts';
import {AUDIO_EVENTS,AMBIENT_EVENTS} from '../../packages/audio-cues.ts';
import type {GameId} from '../../packages/protocol.ts';
function Fixture(){const [game,setGame]=useState<GameId|'park'>('catch');return <main><h1>背景音乐与六个游戏音效验收</h1><ParkMusic game={game==='park'?null:game} controls={false}/><AudioButtons game/><select aria-label="游戏" value={game} onChange={e=>setGame(e.target.value as GameId|'park')}>{['park','catch','memory','spot','runner','pack','snow'].map(g=><option key={g}>{g}</option>)}</select>{[...AUDIO_EVENTS,...(game==='park'?AMBIENT_EVENTS:[])].map(event=><button data-cue={event} key={event} onClick={()=>playGameSound(game,event,event==='success'||event==='hurt')}>{event}</button>)}</main>;}
function StageControls(){return <><button data-stage-start onClick={()=>setParkPerformance(true)}>点播舞台</button><button data-stage-stop onClick={()=>setParkPerformance(false)}>结束舞台</button></>;}
createRoot(document.getElementById('root')!).render(<><Fixture/><StageControls/></>);
