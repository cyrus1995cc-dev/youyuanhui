/** Presentation envelopes only. They never feed back into collision or scores. */
export function contactEnvelope(age:number,duration=240){
 if(age<0||age>=duration)return 0;
 const u=age/duration;return Math.sin(u*Math.PI)*(1-u);
}
