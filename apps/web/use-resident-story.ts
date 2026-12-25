import {useCallback,useEffect,useMemo,useState} from 'react';
import {advanceResidentStory,emptyResidentMemory,parseResidentMemory,residentMemoryKey,type StoryAction} from './resident-story.ts';

function loadMemory(employeeId:string){try{return parseResidentMemory(localStorage.getItem(residentMemoryKey(employeeId)));}catch{return emptyResidentMemory();}}
export function useResidentStory(employeeId:string){
  const initial=useMemo(()=>loadMemory(employeeId),[employeeId]);
  const [state,setState]=useState(()=>({owner:employeeId,memory:initial}));
  const memory=state.owner===employeeId?state.memory:initial;
  useEffect(()=>{setState(previous=>previous.owner===employeeId?previous:{owner:employeeId,memory:initial});},[employeeId,initial]);
  useEffect(()=>{if(state.owner!==employeeId)return;try{localStorage.setItem(residentMemoryKey(employeeId),JSON.stringify(state.memory));}catch{/* Private mode: the current visit remains playable in memory. */}},[state,employeeId]);
  const advance=useCallback((action:StoryAction)=>setState(previous=>{
    const base=previous.owner===employeeId?previous.memory:initial,next=advanceResidentStory(base,action);
    return previous.owner===employeeId&&next===base?previous:{owner:employeeId,memory:next};
  }),[employeeId,initial]);
  return {memory,advance};
}
