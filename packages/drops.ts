import {PIECES,type DropPolicy,type DropProgress,type DropResult,type Piece} from './protocol.ts';
export const LEGACY_DROP_POLICY:DropPolicy={version:1,rate:65,pity:2,duplicates:3};
export const DEFAULT_DROP_POLICY:DropPolicy={...LEGACY_DROP_POLICY,maxMisses:1};
export function decideDrop(owned:readonly Piece[],state:DropProgress,policy:DropPolicy,roll:number,pick:number):DropResult{
 if(![roll,pick].every(n=>Number.isFinite(n)&&n>=0&&n<1))throw new Error('Invalid drop random value');
 // The allowance covers the entire collection, not consecutive bad rounds.
 // Old challenge snapshots deliberately retain their original policy.
 if(policy.maxMisses!==undefined&&policy.maxMisses!==null){
  const misses=state.misses??Math.max(0,state.revision-owned.length);
  const progress={...state,misses,revision:state.revision+1};
  const missing=PIECES.filter(p=>!owned.includes(p)),guaranteed=misses>=policy.maxMisses;
  if(!missing.length)throw new Error('Collection already complete');
  if(!guaranteed&&roll*100>=policy.rate){progress.dry++;progress.misses++;return{kind:'none',piece:null,converted:null,guaranteed:false,progress,policy};}
  progress.dry=0;
  const piece=guaranteed?missing[Math.floor(pick*missing.length)]:PIECES[Math.floor(pick*4)];
  if(!owned.includes(piece))return{kind:'new',piece,converted:null,guaranteed,progress,policy};
  progress.duplicates++;progress.misses++;
  return{kind:'duplicate',piece,converted:null,guaranteed:false,progress,policy};
 }
 const progress={...state,revision:state.revision+1},guaranteed=state.dry>=policy.pity;
 if(!guaranteed&&roll*100>=policy.rate){progress.dry++;return{kind:'none',piece:null,converted:null,guaranteed:false,progress,policy};}
 progress.dry=0;const piece=PIECES[Math.floor(pick*4)];
 if(!owned.includes(piece))return{kind:'new',piece,converted:null,guaranteed,progress,policy};
 progress.duplicates++;
 if(progress.duplicates>=policy.duplicates){progress.duplicates-=policy.duplicates;const missing=PIECES.filter(p=>!owned.includes(p));return{kind:'conversion',piece,converted:missing[Math.floor((pick*4%1)*missing.length)]||null,guaranteed,progress,policy};}
 return{kind:'duplicate',piece,converted:null,guaranteed,progress,policy};
}
