import { useRef, useState } from 'react';
import { Check, Snowflake, Sparkles } from 'lucide-react';
import { memoryDeck } from '../../../packages/rules.ts';
import { MEMORY_MOTIFS, memoryArt, type BoardProps } from './shared.ts';
import {playGameSound} from '../park-sound.ts';
import {useGameTasks} from './use-game-tasks.ts';
import './memory.css';

// Brass inlays on the painted canopy, from left to right. Each of the eight
// motifs plays one ivory key and leaves its corresponding lamp lit.
const sockets = [[54,198],[122,114],[209,75],[333,46],[627,46],[751,75],[838,114],[906,198]];

function MusicBox({collected, note, card}: {collected:Set<number>; note:number|undefined; card:number|undefined}){
  return <div className="memory-canopy" aria-hidden="true">
    <div className="memory-mechanism">
      {sockets.map(([x,y],i)=><i key={i} className={collected.has(i)?'music-bulb lit':'music-bulb'}
        style={{left:x/960*100+'%',top:y/1200*100+'%'}}/>)}
      {note!==undefined&&<span key={card} className="music-key" data-key={note}/>}
    </div>
  </div>;
}

export function Memory({ challenge, active, record,clock }: BoardProps) {
  const deck = useRef(memoryDeck(challenge.seed)).current;
  const [open, setOpen] = useState<number[]>([]), [matched, setMatched] = useState<number[]>([]);
  const [locked, setLocked] = useState(false), [mismatch, setMismatch] = useState(false), [streak, setStreak] = useState(0);
  const first = useRef(-1), lock = useRef(false), paired = useRef(new Set<number>());
  const later=useGameTasks(clock,active);
  function flip(index: number) {
    if (!active || lock.current || first.current === index || paired.current.has(index)) return;
    if (!record('flip', index)) return;
    playGameSound('memory','flip');
    if (first.current < 0) { first.current = index; setOpen([index]); return; }
    const previous = first.current, correct = deck[previous] === deck[index];
    lock.current = true; setLocked(true); setOpen([previous, index]); setMismatch(!correct);
    later(()=>playGameSound('memory',correct?'match':'miss'),160);
    if (correct) { paired.current.add(previous); paired.current.add(index); setStreak(n => n + 1); } else setStreak(0);
    later(() => {
      if (correct) setMatched([...paired.current]);
      first.current = -1; lock.current = false; setOpen([]); setLocked(false); setMismatch(false);
    }, correct ? 300 : 700);
  }
  const collected=new Set(matched.map(index=>deck[index]));
  const card=open.at(-1);
  return <div className={`memory-collection crafted-scene memory-theme-${challenge.seed%3}`}>
    <MusicBox collected={collected} card={card} note={card===undefined?undefined:deck[card]}/>
    <div className="memory-table-caption"><span>栗栗的冬日收藏<small>WINTER COLLECTION</small></span><b>{collected.size}<small> / 8 对</small></b></div>
    <div className="memory-board">{deck.map((value, index) => {
      const shown = open.includes(index) || matched.includes(index), done = matched.includes(index), motif = MEMORY_MOTIFS[value];
      return <button key={index} className={`memory-card ${shown ? 'flipped' : ''} ${done ? 'matched' : ''} ${locked&&!mismatch&&open.includes(index)?'is-pairing':''} ${mismatch && open.includes(index) ? 'is-mismatch' : ''}`} disabled={!active || locked || done} onClick={() => flip(index)} aria-pressed={shown} aria-label={`第${index + 1}张卡片${shown?'，'+motif[1]:''}${done ? '，已配对' : shown ? '，已翻开' : ''}`} data-card={index}>
        <span className="card-back"><i className="card-corner top"/><Snowflake size={26}/><small>九吨 · 冬日收藏</small><i className="card-corner bottom"/><b className="card-number">{String(index + 1).padStart(2, '0')}</b></span>
        <span className="card-front"><img src={memoryArt(motif[0])} alt="" draggable={false}/><small>{motif[1]}</small>{done && <Check className="pair-check" size={14}/>}</span>
      </button>;
    })}</div>
    <div className="memory-shelf" aria-label={`已经收集${matched.length / 2}对图案`}>{MEMORY_MOTIFS.map(([art, label], value) => <span key={art} className={collected.has(value) ? 'is-collected' : ''}><img src={memoryArt(art)} alt={label} draggable={false}/></span>)}</div>
    <p className="memory-table-note"><Sparkles size={12}/>{streak > 1 ? `连续配对 ${streak} 次，记性真好！` : mismatch ? '记住这两个位置，再试一对' : '翻开小小收藏，把惊喜一对对找回来'}</p>
  </div>;
}
