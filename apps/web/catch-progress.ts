import type {Action} from '../../packages/protocol.ts';
import type {FallingItem} from '../../packages/rules.ts';

/** Consume each gift and recorded move once. Settlement still replays the
 * original action stream on the server using the same collision rule. */
export function catchProgress(schedule:readonly FallingItem[]){
 const landings=schedule.map(gift=>({gift,at:gift.born+gift.fall})).sort((a,b)=>a.at-b.at);
 let next=0,move=0,x=180,score=0;
 const caught=new Set<number>();
 return {
  caught,
  advance(time:number,actions:readonly Action[],onLanding?:(gift:FallingItem,hit:boolean)=>void){
   // Inputs use integer milliseconds. Leave the current millisecond open
   // until every input with that timestamp has had a chance to arrive.
   const through=time>=35000?35000:Math.floor(time)-1;
   while(next<landings.length&&landings[next].at<=through){
    const {gift,at}=landings[next++];
    while(move<actions.length&&actions[move].t<=at)x=actions[move++].value!;
    const hit=Math.abs(x-gift.x)<38;
    if(hit){caught.add(gift.id);score+=gift.bad?-20:10;}
    onLanding?.(gift,hit);
   }
   return Math.max(0,score);
  },
 };
}
