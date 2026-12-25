import { useId, useState } from 'react';
import { ChevronDown, Copy, Download, Eye, Gift, Heart, Maximize2, Star, Ticket, UsersRound, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useOverlayFocus } from './overlay-focus.ts';
import { KeepsakeStamp } from './KeepsakeStamp.tsx';
import { PIECES, type Piece, type Profile, type GiftStock } from '../../packages/protocol.ts';

export const PUZZLE_ART='/assets/park-v12/puzzle-castle-fireworks-v1.webp';
// Each shared cut is traversed in reverse by its neighbour. The picture is
// always sampled in one 1600x1200 coordinate space, including protruding tabs.
export const PUZZLE_SHAPES=[
  'M0 0H800V275C800 287 816 291 826 281C882 243 882 357 826 319C816 309 800 313 800 325V600H400C388 600 384 616 394 626C432 682 318 682 356 626C366 616 362 600 350 600H0Z',
  'M800 0H1600V600H1200C1188 600 1184 584 1194 574C1232 532 1118 532 1156 574C1166 584 1162 600 1150 600H800V325C800 313 816 309 826 319C882 357 882 243 826 281C816 291 800 287 800 275Z',
  'M0 600H350C362 600 366 616 356 626C318 682 432 682 394 626C384 616 388 600 400 600H800V875C800 887 784 891 774 881C718 843 718 957 774 919C784 909 800 913 800 925V1200H0Z',
  'M800 600H1150C1162 600 1166 584 1156 574C1118 532 1232 532 1194 574C1184 584 1188 600 1200 600H1600V1200H800V925C800 913 784 909 774 919C718 957 718 843 774 881C784 891 800 887 800 875Z',
];
const CUTS='M800 0V275C800 287 816 291 826 281C882 243 882 357 826 319C816 309 800 313 800 325V875C800 887 784 891 774 881C718 843 718 957 774 919C784 909 800 913 800 925V1200M0 600H350C362 600 366 616 356 626C318 682 432 682 394 626C384 616 388 600 400 600H1150C1162 600 1166 584 1156 574C1118 532 1232 532 1194 574C1184 584 1188 600 1200 600H1600';
const PIECE_NAMES=['星光心愿','相聚时刻','满载心意','双旦惊喜'];
const PIECE_ICONS=[Star,UsersRound,Heart,Gift];
const CENTERS=[[385,295],[1200,285],[385,915],[1200,925]];
const CROPS=['-14 -14 895 705','785 -14 830 630','-14 585 830 630','720 530 895 685'];

export function PuzzlePicture({pieces,preview=false}:{pieces:Piece[];preview?:boolean}){
  const uid='puzzle-'+useId().replaceAll(':','');
  return <svg className={`puzzle-illustration ${preview?'is-preview':''}`} viewBox="0 0 1600 1200" role="img" aria-label={`圣诞城堡烟花与吨总的双旦纪念插画，${preview?'完整画面预览':`已收集 ${pieces.length}/4 块拼图`}`}>
    <defs>
      {(preview||pieces.length>0)&&<image id={`${uid}-art`} href={PUZZLE_ART} width="1600" height="1200" preserveAspectRatio="xMidYMid slice"/>}
      {PUZZLE_SHAPES.map((d,i)=><clipPath key={i} id={`${uid}-${i}`}><path d={d}/></clipPath>)}
    </defs>
    {PIECES.map((piece,i)=>{
      const collected=pieces.includes(piece),shown=collected||preview,[x,y]=CENTERS[i];
      return <g key={piece} className={`puzzle-piece piece-${i} ${collected?'collected':''}`} role="group" aria-label={`拼图 ${piece} · ${PIECE_NAMES[i]} · ${collected?'已收集':'未收集'}`}>
        <title>{`拼图 ${piece} · ${PIECE_NAMES[i]} · ${collected?'已收集':'未收集'}`}</title>
        <path d={PUZZLE_SHAPES[i]} fill={i%2?'#24574d':'#204e45'}/>
        {shown?<use className="puzzle-picture-art" href={`#${uid}-art`} clipPath={`url(#${uid}-${i})`}/>:<g className="puzzle-unfound" aria-hidden="true">
          <path d={`M${x-25} ${y-102}h17v-10a10 10 0 0 1 20 0v10h18v18h10a10 10 0 0 1 0 20h-10v18h-18v-10a10 10 0 0 0-20 0v10h-17Z`} fill="none" stroke="#d6ad68" strokeWidth="6"/>
          <text x={x} y={y+18} textAnchor="middle" fill="#fff6e5" fontSize="56">{piece}</text>
          <text x={x} y={y+100} textAnchor="middle" fill="#fff6e5" fontSize="63" letterSpacing="4">{PIECE_NAMES[i]}</text>
        </g>}
      </g>;
    })}
    <path d={CUTS} fill="none" stroke="#172b37" strokeOpacity=".6" strokeWidth="7"/>
    <path d={CUTS} fill="none" stroke="#f8e9c8" strokeOpacity=".78" strokeWidth="3"/>
    <rect x="2" y="2" width="1596" height="1196" rx="8" fill="none" stroke="#f5e0b1" strokeOpacity=".6" strokeWidth="4"/>
  </svg>;
}

export function PuzzleFragment({index}:{index:number}){
  const uid='fragment-'+useId().replaceAll(':','');
  return <svg className="puzzle-fragment-art" viewBox={CROPS[index]} aria-hidden="true">
    <defs><clipPath id={uid}><path d={PUZZLE_SHAPES[index]}/></clipPath></defs>
    <image href={PUZZLE_ART} width="1600" height="1200" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${uid})`}/>
    <path d={PUZZLE_SHAPES[index]} fill="none" stroke="#e9cd97" strokeWidth="7"/>
  </svg>;
}

export function PuzzleCollection({profile,demo,gifts,onCompose,onCheckEvent}:{profile:Profile;demo:boolean|undefined;gifts:GiftStock[];onCompose():Promise<void>;onCheckEvent():Promise<void>}){
  const [preview,setPreview]=useState(false),[expanded,setExpanded]=useState(false),[zoomed,setZoomed]=useState(false);
  const [drawing,setDrawing]=useState(false),[drawError,setDrawError]=useState('');
  const [copyNotice,setCopyNotice]=useState(''),[downloadNotice,setDownloadNotice]=useState(''),[downloading,setDownloading]=useState(false);
  const viewer = useOverlayFocus<HTMLDivElement>(()=>setExpanded(false),expanded);
  async function copyCode(){const code=profile.redemption?.code;if(!code)return;try{await navigator.clipboard.writeText(code);setCopyNotice(demo?'体验码已复制':'兑奖码已复制');}catch{setCopyNotice(demo?'请长按体验码复制':'请长按兑奖码复制');}}
  const complete=profile.pieces.length===4;
  const [checking,setChecking]=useState(false),[checkFailed,setCheckFailed]=useState(false);
  async function checkEvent(){
    if(checking)return;
    setChecking(true);setCheckFailed(false);
    try{await onCheckEvent();}catch{setCheckFailed(true);}finally{setChecking(false);}
  }
  async function draw(){if(drawing)return;setDrawing(true);setDrawError('');try{await onCompose();}catch(e){setDrawError(e instanceof Error?e.message:'合成未完成，请重试；已合成的结果不会重复抽取。');}finally{setDrawing(false);}}
  async function downloadPuzzle(){
    if(downloading)return;setDownloading(true);setDownloadNotice('');
    try{
      const source=viewer.current?.querySelector('svg.puzzle-illustration');if(!source)throw new Error('拼图还没有准备好');
      const copy=source.cloneNode(true) as SVGSVGElement;
      copy.setAttribute('width','1600');copy.setAttribute('height','1200');
      // A standalone SVG cannot load external images. Embed the artwork once
      // and let all collected pieces share it, just as they do in the viewer.
      const art=copy.querySelector('defs image');
      if(art){
        const response=await fetch(PUZZLE_ART,{cache:'force-cache'});if(!response.ok)throw new Error('插画暂时无法读取');
        const blob=await response.blob();
        const dataUrl=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(reader.error||new Error('图片读取失败'));reader.readAsDataURL(blob);});
        art.setAttribute('href',dataUrl);
      }
      const canvas=document.createElement('canvas');canvas.width=1600;canvas.height=1200;
      const svgUrl=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml;charset=utf-8'}));
      try{
        const rendered=new Image();rendered.src=svgUrl;await rendered.decode();
        canvas.getContext('2d')!.drawImage(rendered,0,0);
      }finally{URL.revokeObjectURL(svgUrl);}
      const output=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('图片导出失败')),'image/png'));
      const url=URL.createObjectURL(output),link=document.createElement('a');link.href=url;link.download=preview?'九吨双旦拼图完整预览.png':'九吨双旦拼图.png';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);setDownloadNotice('拼图已下载');
    }catch{setDownloadNotice('下载失败，请长按图片保存');}
    finally{setDownloading(false);}
  }
  return <div className={`holiday-collection ${complete?'is-complete':''}`}>
    {complete&&<button className="gift-jump" type="button" onClick={e=>{
      const target=e.currentTarget.parentElement?.querySelector('.keepsake-ticket');
      target?.querySelector('button')?.focus({preventScroll:true});
      target?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    }}><Gift size={17} aria-hidden="true"/>{profile.gift?demo===false?'查看礼物和兑奖码':'查看礼物详情':'4块已集齐，去合成礼物'}<ChevronDown size={18} aria-hidden="true"/></button>}
    <div className="puzzle-artwork">
      <div className="keepsake-heading">
        <span>{preview?'完整画面预览':'双旦纪念拼图'}</span>
        <b>{complete?'已集齐':`还差 ${4-profile.pieces.length} 块`}</b>
      </div>
      <div className="puzzle-board"><PuzzlePicture pieces={profile.pieces} preview={preview}/></div>
      <div className="puzzle-tools"><button type="button" onClick={()=>{setDownloadNotice('');setZoomed(false);setExpanded(true);}}><Maximize2 size={14}/>放大欣赏</button>{!complete&&<button type="button" aria-pressed={preview} onClick={()=>setPreview(!preview)}><Eye size={15}/>{preview?'返回收集进度':'预览完整画面'}</button>}</div>
      {preview&&<p className="keepsake-caption" role="status">预览不会改变收集进度</p>}
    </div>
    <div className="puzzle-record">
      {profile.gift&&profile.redemption?<section className={`redemption gift-result keepsake-ticket ${profile.redemption.redeemed?'is-redeemed':''}`} aria-label={demo===false?'我的双旦礼物兑奖券':'我的双旦礼物'}>
        <div className="ticket-main">
          <div className="ticket-heading"><span><Ticket size={17}/>{demo===false?'双旦礼物兑奖券':'双旦礼物'}</span>
            <small>{demo===undefined?'待确认':demo?'体验活动':profile.redemption.redeemed?'已领取':'待领取'}</small>
          </div>
          <h3>{profile.gift.name}</h3>
          <p>{demo===undefined?'礼物已保存。确认活动信息后可查看详情。':demo?'体验礼物仅作展示，不能领取实物。':profile.redemption.redeemed?'这份礼物已领取，祝你双旦快乐。':'合成结果已保存，请向工作人员出示此券。'}</p>
          <div className="ticket-owner"><span>持有人 <b>{profile.name}</b></span><Gift size={20}/></div>
        </div>
        <div className="ticket-stub">
          {demo===undefined?<><button className="copy-redemption" type="button" disabled={checking} onClick={()=>void checkEvent()}>{checking?'正在确认…':'重新确认活动信息'}</button>
            {checkFailed&&<p className="copy-notice" role="status">暂时无法确认，请检查网络后重试。</p>}</>:<>
            <div className="ticket-code-row"><div><span className="ticket-code-label">{demo?'体验码':'兑奖码'}</span><code>{profile.redemption.code}</code></div><button className="copy-redemption" type="button" aria-label={demo?'复制体验码':'复制兑奖码'} onClick={()=>void copyCode()}><Copy size={15}/>复制</button></div>
            {copyNotice&&<p className="copy-notice" role="status">{copyNotice}</p>}
            <div className="ticket-meta"><small>{demo?'仅供体验':profile.redemption.redeemed?'工作人员已核销':'领取时由工作人员核销'}</small><time dateTime={new Date(profile.gift.drawnAt).toISOString()}>{new Date(profile.gift.drawnAt).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})}</time></div>
          </>}
        </div>
      </section>:complete?<div className="gift-compose keepsake-ticket">
        <h3><Gift size={24} aria-hidden="true"/>拼图齐了，合成礼物吧</h3>
        <p>按剩余库存随机获得一份礼物。<br/>合成后结果固定，每人一份。</p>
        <button type="button" className="primary-button compose-gift-button" disabled={drawing} onClick={()=>void draw()}>{drawing?'正在合成，请稍候…':'合成我的双旦礼物'}</button>
        {drawError&&<p className="error-text" role="alert">{drawError}</p>}
      </div>:null}
      <section className="puzzle-stamp-page" aria-label="拼图收集记录">
        <div className="keepsake-section-heading"><span>拼图收集记录</span><small>已收集 {profile.pieces.length} / 4</small></div>
        <div className="puzzle-progress" role="progressbar" aria-label="拼图收集进度" aria-valuenow={profile.pieces.length} aria-valuemin={0} aria-valuemax={4}>
          {PIECES.map(piece=><span key={piece} className={profile.pieces.includes(piece)?'filled':''}/>)}
        </div>
        <ul className="puzzle-piece-list">{PIECES.map((piece,i)=>{const earned=profile.pieces.includes(piece);return <li key={piece} className={earned?'is-earned':''} aria-label={`${PIECE_NAMES[i]}，拼图 ${piece}，${earned?'已收集':'待收集'}`}><KeepsakeStamp icon={PIECE_ICONS[i]} title={PIECE_NAMES[i]} earned={earned} index={i}/><span className="puzzle-stamp-status">{earned?'已收集':'待收集'}</span></li>;})}</ul>
      </section>
      <p className="drop-progress-note">{complete?'已集齐，仍可畅玩全部游戏，后续不再掉落拼图。':'通关小游戏有机会获得拼图，同一摊位可以反复挑战。'}</p>
      {gifts.length>0&&<details className="gift-catalog"><summary>看看双旦礼物 · {gifts.length} 类</summary><p>按剩余份数随机合成，抽完的品类不再参与。</p>{gifts.map(g=><div key={g.id} className={g.remaining===0?'sold-out':''}><span>{g.name}</span><small>{g.remaining===0?'已合成完':`剩 ${g.remaining} 份`}</small></div>)}{demo&&<p>当前为预估清单，最终品类与份数以活动配置为准。</p>}</details>}
    </div>
    {expanded&&<div ref={viewer} className="puzzle-viewer" role="dialog" aria-modal="true" aria-label="双旦拼图大图">
      <div className="puzzle-viewer-header"><span>吨总的双旦礼物<small>{preview?'完整画面预览':`纪念拼图 · 已收集 ${profile.pieces.length}/4`}</small></span><button className="icon-button" type="button" aria-label="关闭拼图大图" onClick={()=>setExpanded(false)}><X size={23}/></button></div>
      <div className="puzzle-zoom-scroll"><div className={`puzzle-zoom-art ${zoomed?'is-zoomed':''}`}><PuzzlePicture pieces={profile.pieces} preview={preview}/></div></div>
      <div className="puzzle-viewer-footer"><div className="puzzle-viewer-footer-actions"><button type="button" aria-pressed={zoomed} onClick={()=>setZoomed(!zoomed)}>{zoomed?<ZoomOut size={18}/>:<ZoomIn size={18}/>} {zoomed?'查看完整构图':'放大画面细节'}</button><button type="button" onClick={()=>void downloadPuzzle()} disabled={downloading}><Download size={18}/>{downloading?'正在生成…':'下载拼图'}</button></div>{downloadNotice&&<p className="puzzle-download-notice" role="status">{downloadNotice}</p>}<p>{zoomed?'左右滑动，查看插画细节':'4:3 纪念插画 · 4 块拼图'}</p></div>
    </div>}
  </div>;
}
