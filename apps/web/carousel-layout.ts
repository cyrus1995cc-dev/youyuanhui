// Coordinates share the carousel base's center axis and front-step baseline.
// Horse mounting poles end on the ellipse painted into the wooden deck.
export const CAROUSEL_LAYOUT={roofY:-340,deckY:-175,radiusX:270,radiusY:50,columnX:350,columnFootY:-145,columnHeight:280} as const;
export const CAROUSEL_CANOPY_WIDTH=870;
export const CAROUSEL_CANOPY_HEIGHT=CAROUSEL_CANOPY_WIDTH*643/1500;
export function carouselHorsePose(time:number,index:number,reduced=false){
 const angle=(reduced?0:time)/17000*Math.PI*2+index*Math.PI/3,z=Math.sin(angle);
 return{x:Math.cos(angle)*CAROUSEL_LAYOUT.radiusX,y:CAROUSEL_LAYOUT.deckY+z*CAROUSEL_LAYOUT.radiusY+(reduced?0:Math.sin(time/550+index)*6),z,scale:.87+z*.12,flipX:Math.cos(angle)>0};
}
