// One set of dimensions drives art, input and foreground clearance.
export function wayfindingLayout(p:{id:string;posted:boolean;scale?:number}){
 const compact=p.id==='entrance',scale=p.scale??1,width=compact?184:224,offset=compact?-22:0;
 return {scale,width,offset,hitX:offset*scale,hitY:-93*scale,hitWidth:(width+12)*scale,hitHeight:145*scale,
  left:(offset-width/2-6)*scale,right:(offset+width/2+6)*scale,top:-180*scale,bottom:-26*scale};
}
