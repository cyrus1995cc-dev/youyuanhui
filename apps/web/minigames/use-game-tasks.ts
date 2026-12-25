import {useEffect,useRef,type RefObject} from 'react';

// Reveal/turn/cooldown work follows the same active game clock as replay.
// Browser timers can finish while hidden; these tasks retain their remainder.
export function useGameTasks(clock:RefObject<number>,active:boolean){
 const tasks=useRef<{at:number;run():void}[]>([]);
 useEffect(()=>{
  if(!active)return;let frame=0;
  const tick=()=>{const due=tasks.current.filter(task=>task.at<=clock.current);tasks.current=tasks.current.filter(task=>task.at>clock.current);for(const task of due)task.run();frame=requestAnimationFrame(tick);};
  frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
 },[active,clock]);
 useEffect(()=>()=>{tasks.current=[];},[]);
 return(run:()=>void,delay:number)=>tasks.current.push({at:clock.current+delay,run});
}
