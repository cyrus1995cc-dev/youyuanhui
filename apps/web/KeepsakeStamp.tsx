import {useId,type ComponentType,type SVGProps} from 'react';

export type StampArtwork=ComponentType<SVGProps<SVGSVGElement>>;
export type StampShape='round'|'arch'|'ticket'|'shield'|'oval'|'octagon';
const FRAMES:Record<Exclude<StampShape,'round'|'oval'>,[string,string]>={
  arch:['M17 106V53a43 43 0 0 1 86 0v53Z','M22 101V53a38 38 0 0 1 76 0v48Z'],
  ticket:['M18 12h84v33a10 10 0 0 0 0 20v43H18V65a10 10 0 0 0 0-20Z','M23 17h74v24a15 15 0 0 0 0 28v34H23V69a15 15 0 0 0 0-28Z'],
  shield:['M60 9 105 26v43c0 19-20 32-45 42C35 101 15 88 15 69V26Z','M60 14 100 30v39c0 16-18 28-40 37-22-9-40-21-40-37V30Z'],
  octagon:['M35 10h50l25 25v50l-25 25H35L10 85V35Z','M37 15h46l22 22v46l-22 22H37L15 83V37Z'],
};

function StampFrame({shape,earned}:{shape:StampShape;earned:boolean}){
  const outer={fill:earned?'currentColor':'none',fillOpacity:.035,strokeWidth:earned?2.4:1,strokeDasharray:earned?undefined:'3 4'};
  if(shape==='round')return <><circle cx="60" cy="60" r={earned?50:48} {...outer}/>{earned&&<circle cx="60" cy="60" r="45.5" strokeWidth=".85"/>}</>;
  if(shape==='oval')return <><ellipse cx="60" cy="60" rx="50" ry="45" {...outer}/>{earned&&<ellipse cx="60" cy="60" rx="45" ry="40.5" strokeWidth=".85"/>}</>;
  return <><path d={FRAMES[shape][0]} {...outer}/>{earned&&<path d={FRAMES[shape][1]} strokeWidth=".85"/>}</>;
}

/** A decorative ink impression. The parent supplies the accessible status. */
export function KeepsakeStamp({icon:Icon,title,earned,index=0,illustrated=false,shape='round'}:{icon:StampArtwork;title:string;earned:boolean;index?:number;illustrated?:boolean;shape?:StampShape}){
  const id='stamp-'+useId().replaceAll(':','');
  return <svg className={`keepsake-stamp ink-${index%6} ${earned?'is-inked':'is-empty'}`} viewBox="0 0 120 120" aria-hidden="true" focusable="false">
    {earned&&<defs><mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="120">
      <rect width="120" height="120" fill="white"/>
      <path d="M21 27l5 2M90 20l-2 5M10 66l7-1M101 81l6 2M33 106l2-6M73 12l1 5M55 108h4M44 43l2 1M68 80h3" fill="none" stroke="black" strokeWidth="1.3" opacity=".6"/>
    </mask></defs>}
    <g mask={earned?`url(#${id})`:undefined} fill="none" stroke="currentColor">
      <StampFrame shape={shape} earned={earned}/>
      {earned&&(!illustrated?<>
        <path d="M27 28a46 46 0 0 1 66 0M27 92a46 46 0 0 0 66 0" strokeWidth="1.5" strokeDasharray="1 4"/>
        <path d="m20 55 1.7 3.3L25 60l-3.3 1.7L20 65l-1.7-3.3L15 60l3.3-1.7ZM100 55l1.7 3.3L105 60l-3.3 1.7L100 65l-1.7-3.3L95 60l3.3-1.7Z" fill="currentColor" stroke="none"/>
      </>:<path d="M43 32h5m24 0h5M42 100h3m30 0h3" strokeWidth="1"/>)}
      {illustrated?<Icon x="24" y="34" width="72" height="51"/>:<Icon x="44" y="42" width="32" height="32" strokeWidth="1.6"/>}
      <text x="60" y={illustrated?29:34} textAnchor="middle" className="stamp-microtype" fill="currentColor" stroke="none">{earned?'NINETON':'等待盖章'}</text>
      <text x="60" y={illustrated?96:91} textAnchor="middle" className={`stamp-title ${title.length>4?'is-long':''}`} fill="currentColor" stroke="none">{title}</text>
    </g>
  </svg>;
}
