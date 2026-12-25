import type {SVGProps} from 'react';
import type {GameId} from '../../packages/protocol.ts';
import type {StampArtwork,StampShape} from './KeepsakeStamp.tsx';

// Small relief-print illustrations of the actual stalls, shared by the passport
// and its exported souvenir. Filled areas keep each scene readable at 72 px.
function GiftBasket(props:SVGProps<SVGSVGElement>){
 return <svg {...props} viewBox="0 0 80 56" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
  <path d="m18 35 5 16h34l5-16Z" fill="currentColor" fillOpacity=".17"/>
  <path d="M16 34h48v5H16Zm8 6 3 10m6-10 2 10m10-10-1 10m11-10-3 10M22 45h36M24 32c1-14 30-14 32 0"/>
  <path d="M37 38c-6-7-13-5-10 0 2 3 7 2 10 0Zm0 0c6-7 13-5 10 0-2 3-7 2-10 0Zm-1 2-6 7m9-7 6 7" fill="currentColor" fillOpacity=".17"/>
  <g transform="rotate(-14 25 14)"><path d="M17 9h16v13H17Z" fill="currentColor" fillOpacity=".15"/><path d="M15 8h20v5H15Zm9 0v14M24 7c-9-1-6-8 0-2 7-7 11 1 0 2Z"/></g>
  <g transform="rotate(14 56 17)"><path d="M48 12h16v15H48Z" fill="currentColor" fillOpacity=".24"/><path d="M46 11h20v5H46Zm9 0v16M55 10c-8-2-5-8 0-3 6-6 10 1 0 3Z"/></g>
  <path d="m8 22 2 3 3 1-3 1-2 3-1-3-3-1 3-1Zm62 11 1 2 3 1-3 1-1 3-1-3-2-1 2-1Z" fill="currentColor" stroke="none"/>
  <path d="m39 5 1 4m1 13-2 4M10 39h2m57 7h3M20 54h42" strokeWidth="1.2"/>
 </svg>;
}

function Glasshouse(props:SVGProps<SVGSVGElement>){
 return <svg {...props} viewBox="0 0 80 56" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
  <path d="M8 26 28 10l20 16M11 26v24h34V26L28 13Zm-5 0h44M16 24v26m12-34v34m12-26v26M11 33h34"/>
  <path d="M12 47h31v3H12Z" fill="currentColor" fillOpacity=".26"/>
  <path d="M20 46v-9m0 5c-7 0-8-5-8-5 6 0 8 3 8 5Zm0-3c6 0 7-5 7-5-6 0-7 5-7 5ZM32 46v-5m0 2c-6-1-5-5-5-5 5 1 5 5 5 5Zm0-1c5-2 7-6 7-6-6 0-7 6-7 6Z" fill="currentColor" fillOpacity=".15"/>
  <path d="M27 11V6h6v9M14 10l2 3m33-4-2 3"/>
  <circle cx="54" cy="26" r="13" fill="currentColor" fillOpacity=".07" strokeWidth="2.7"/>
  <path d="m63 36 10 11" strokeWidth="6"/>
  <path d="M48 33V21l6-5 7 5v12M48 25h13m-7-8v16" strokeWidth="1.35"/>
  <path d="M57 28h3v5h-3Z" fill="currentColor" stroke="none"/>
  <path d="M7 54h54m3-43 3-3m-2 13h5" strokeWidth="1.2"/>
 </svg>;
}

function MemoryCards(props:SVGProps<SVGSVGElement>){
 return <svg {...props} viewBox="0 0 80 56" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
  <g transform="rotate(-12 27 28)">
   <rect x="10" y="5" width="29" height="43" rx="3" fill="currentColor" fillOpacity=".07"/>
   <rect x="13" y="8" width="23" height="37" rx="1" strokeWidth=".9"/>
   <path d="M18 21h13v12H18Zm-2-3h17v5H16Zm8 0v15M24 17c-7-1-5-7 0-2 5-5 8 1 0 2Z" fill="currentColor" fillOpacity=".15"/>
   <path d="m18 12 2 1m9 25 2 1" strokeWidth="2"/>
  </g>
  <g transform="rotate(9 54 28)">
   <rect x="38" y="9" width="29" height="43" rx="3" fill="var(--stamp-paper, #f8efdc)"/>
   <rect x="41" y="12" width="23" height="37" rx="1" strokeWidth=".9"/>
   <path d="M46 25h13v12H46Zm-2-3h17v5H44Zm8 0v15M52 21c-7-1-5-7 0-2 5-5 8 1 0 2Z" fill="currentColor" fillOpacity=".23"/>
   <path d="m46 16 2 1m9 25 2 1" strokeWidth="2"/>
  </g>
  <path d="m71 11 1 3 3 1-3 1-1 3-1-3-3-1 3-1ZM5 39l1 2 3 1-3 1-1 2-1-2-2-1 2-1Z" fill="currentColor" stroke="none"/>
 </svg>;
}

function ParadeLane(props:SVGProps<SVGSVGElement>){
 return <svg {...props} viewBox="0 0 80 56" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
  <path d="M18 54 31 24h18l14 30M29 54l8-30m14 30-8-30"/>
  <path d="M27 22V12h26v10M24 13h32M30 12c7-7 13-7 20 0M40 5v5"/>
  <path d="m40 3 1.4 2.8 3.1.5-2.3 2.2.5 3.1-2.7-1.5-2.7 1.5.5-3.1-2.3-2.2 3.1-.5Z" fill="currentColor"/>
  <path d="M18 40V20m-7 11h14l-7-14-7 14Zm51 10V19m-7 13h14l-7-15-7 15Z" fill="currentColor" fillOpacity=".19"/>
  <path d="M28 15c5 4 19 4 24 0m-21 2v3m6-2v4m6-4v4m6-5v3"/>
  <path d="m45 36 11-2 3 12-12 2Zm-2-1 13-3 1 4-13 3Zm6-1 3 13" fill="currentColor" fillOpacity=".25"/>
  <path d="m34 45 6-7 4 7h-3v7h-4v-7Z" fill="currentColor" stroke="none"/>
  <path d="M7 51h7m51 0h8M30 28h20M10 9l2 3m56-4-2 3" strokeWidth="1.15"/>
 </svg>;
}

function SnowJump(props:SVGProps<SVGSVGElement>){
 return <svg {...props} viewBox="0 0 80 56" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
  <path d="M5 44c8-4 16-4 25-2m20 0c8-3 17-2 25 1M8 49h17m31 0h16"/>
  <path d="M27 43c6-7 20-7 26 0-4 10-22 10-26 0Z" fill="currentColor" fillOpacity=".8" stroke="none"/>
  <path d="M27 43c6-6 20-6 26 0-5 3-21 3-26 0Z" fill="var(--stamp-paper, #f8efdc)"/>
  <path d="M32 43c4-2 11-2 15 0M61 39V25c0-3 10-3 10 0v15m-10-1c3-2 7-2 10 1m-8-9v5m5-7v7" fill="currentColor" fillOpacity=".13"/>
  <ellipse cx="66" cy="25" rx="5" ry="2.5"/>
  <path d="M6 34c15-35 45-34 63-15" strokeDasharray="2.4 3.4" strokeWidth="1.3"/>
  <path d="m63 18 8 3-2-8"/>
  <g transform="rotate(-13 37 16)"><path d="M30 10h15v14H30Zm-2-2h19v5H28Zm9 0v16M37 7c-8-1-6-7 0-2 6-6 9 1 0 2Z" fill="currentColor" fillOpacity=".23"/></g>
  <path d="m15 18 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z" fill="currentColor" stroke="none"/>
 </svg>;
}

function SnowballRack(props:SVGProps<SVGSVGElement>){
 return <svg {...props} viewBox="0 0 80 56" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
  <path d="M16 45h53v5H16Zm4 5v4m44-4v4" fill="currentColor" fillOpacity=".3"/>
  <path d="M32 24c-4-2-5-10 0-13 6-5 14-1 14 5 0 4-2 6-4 8 10 3 14 17 5 21H27c-8-6-5-17 5-21Z" fill="currentColor" fillOpacity=".07"/>
  <path d="M28 11h20M31 10V5h13v5" fill="currentColor" fillOpacity=".4"/>
  <path d="m31 23 14-1v5l-7 1v7l-5-1v-7l-3-1Z" fill="currentColor" fillOpacity=".6" strokeWidth="1"/>
  <path d="m39 18 8 2-8 1M24 31l-8-4m32 3 6-5"/>
  <circle cx="35" cy="16" r="1.1" fill="currentColor" stroke="none"/>
  <circle cx="39" cy="37" r="6"/><circle cx="39" cy="37" r="2.4" fill="currentColor" stroke="none"/>
  <circle cx="63" cy="18" r="6" fill="currentColor" fillOpacity=".12"/>
  <path d="M60 16c0-1 2-2 3-2m-5 12-3 4m11-3-5 7M11 40h5m-7 5h4" strokeWidth="1.2"/>
 </svg>;
}

export const GAME_STAMPS:Record<GameId,{icon:StampArtwork;illustrated:true;shape:StampShape}>={
 catch:{icon:GiftBasket,illustrated:true,shape:'round'},
 spot:{icon:Glasshouse,illustrated:true,shape:'arch'},
 memory:{icon:MemoryCards,illustrated:true,shape:'ticket'},
 runner:{icon:ParadeLane,illustrated:true,shape:'shield'},
 pack:{icon:SnowJump,illustrated:true,shape:'oval'},
 snow:{icon:SnowballRack,illustrated:true,shape:'octagon'},
};
