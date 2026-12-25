import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, Camera, Check, ChevronDown, ChevronRight, CircleHelp, Compass, Gift, Heart, Map, MessageCircle, Puzzle, Snowflake, Sparkles, Ticket, TreePine, Users, WandSparkles, X } from 'lucide-react';
import { GAMES, GIFT_HOUSE_TITLE, LANDMARKS, WORLD_SIZE, WORLD_SPAWN, PIECES, type Challenge, type EventInfo, type GameInfo, type GameId, type Profile } from '../../packages/protocol.ts';
import { ApiError, getEvent, getProfile, getToken, setToken, startChallenge, composeGift } from './api.ts';
import type { WorldController, Wayfinding } from './world.ts';
import { MiniGame, type GameResult } from './MiniGame.tsx';
import { MAP_ART, MAP_THUMBNAIL, NPC_PORTRAITS } from './assets.ts';
import { mergeProfile, nextStall, nextOuting,allStallsCompleted } from './journey.ts';
import { ChallengeBrief, TourGuideProgress } from './tour-experience.tsx';
import { JourneyReward } from './JourneyReward.tsx';
import { PuzzleCollection } from './PuzzleCollection.tsx';
import { useOverlayFocus } from './overlay-focus.ts';
import { junctionDestinations, directionTo, type Attraction, type ParkJunction } from './park-discovery.ts';
import {ParkMusic,AudioButtons} from './ParkMusic.tsx';
import {GateEntry,GateArrival} from './GateEntrance.tsx';
import {AdminRecovery} from './RecoveryBoundary.tsx';
import {SECRET_SPOTS,WISHES,type SecretSpot} from './park-secrets.ts';
import {ResidentConversation} from './ResidentConversation.tsx';
import type {ResidentIdentity} from './residents.ts';
import {Passport,usePassport} from './Passport.tsx';
import {PhotoKeepsake} from './PhotoKeepsake.tsx';
import {photoSpotAt} from './photo-composition.ts';
import {TourCompletion} from './TourCompletion.tsx';
import type {SecretId} from './park-secrets.ts';
import {GreetingPanel} from './GreetingPanel.tsx';
import {useResidentStory} from './use-resident-story.ts';
import {onViewportChange} from './viewport.ts';
import {FestiveBlessing,nextBlessing} from './FestiveBlessing.tsx';
import {readCostume,saveCostume,activateCostume,COSTUMES} from './costumes.ts';
import './park-discovery.css';

type Panel = 'passport' | 'photo' | 'guide' | 'puzzle' | 'emotes' | 'help' | 'souvenir' | null;
// The park never needs the operations console or its print styles.
const Admin=lazy(()=>import('./Admin.tsx').then(({Admin})=>({default:Admin})));
const GameIcons = [Gift, Compass, Heart, Sparkles, Ticket, Snowflake];
const slowEntry='园区准备时间较长，请检查网络后重新载入。';
export function App() {
  const [event, setEvent] = useState<EventInfo | null>(null), [profile, setProfile] = useState<Profile | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [attempt,setAttempt]=useState(0);
  const [musicGame,setMusicGame]=useState<GameId|null>(null),[entering,setEntering]=useState(false);
  const updateProfile=useCallback((incoming:Profile)=>setProfile(previous=>mergeProfile(previous,incoming)),[]);
  useEffect(() => {
    if(location.pathname.startsWith('/admin'))return;
    let cancelled=false;setLoading(true);setError('');
    void Promise.allSettled([getEvent(),getToken()?getProfile():Promise.resolve(null)]).then(([activity,session])=>{
      if(cancelled)return;
      if(activity.status==='fulfilled')setEvent(activity.value);else setError('活动信息还没加载好，请检查网络后重试。');
      if(session.status==='fulfilled')setProfile(session.value);
      else if(session.reason instanceof ApiError&&session.reason.status===401){setToken('');setError('入场凭证已失效，请重新进入。');}
      else setError('暂时连不上网络，入场信息已保留，请重新连接。');
      setLoading(false);
    });
    return()=>{cancelled=true;};
  }, [attempt]);
  if (location.pathname.startsWith('/admin')) return <Suspense fallback={<AdminRecovery/>}><Admin/></Suspense>;
  return <><ParkMusic game={musicGame} controls={false}/>{!profile?<GateEntry event={event} loading={loading} error={error} restoring={!!getToken()} onRetry={()=>setAttempt(n=>n+1)} onLogin={p=>{setEntering(true);updateProfile(p);}}/>:<Village profile={profile} event={event} onProfile={updateProfile} onEvent={setEvent} entering={entering} onEntered={()=>setEntering(false)} onMusicGame={setMusicGame}/>}</>;
}


function Village({ profile, event, onProfile, onEvent,entering,onEntered,onMusicGame }: { profile: Profile; event: EventInfo | null; onProfile(p: Profile): void; onEvent(e: EventInfo): void;entering:boolean;onEntered():void;onMusicGame(g:GameId|null):void }) {
  const root = useRef<HTMLDivElement>(null), controller = useRef<WorldController | null>(null), [online, setOnline] = useState(1), [status, setStatus] = useState('正在进入游园会…'), [near, setNear] = useState<GameInfo | null>(null), [dialogue, setDialogue] = useState<GameInfo | null>(null), [panel, setPanel] = useState<Panel>(null), [challenge, setChallenge] = useState<Challenge | null>(null), [result, setResult] = useState<GameResult | null>(null), [busy, setBusy] = useState(false), [notice, setNotice] = useState('');
  const noticeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const starting=useRef(false),practiceRound=useRef(false);
  const [replayError,setReplayError]=useState('');
  const [area, setArea] = useState('游乐园大门'), [worldReady,setWorldReady]=useState(false);
  const [worldIssue,setWorldIssue]=useState('');
  const [loadPercent,setLoadPercent]=useState(0);
  const entryStarted=useRef(Date.now());
  const [moving,setMoving]=useState(false),[walkingHud,setWalkingHud]=useState(false);
  const [wideView,setWideView]=useState(false);
  const [miniExpanded,setMiniExpanded]=useState(()=>matchMedia('(min-width:900px) and (min-height:501px)').matches);
  useEffect(()=>{const compact=matchMedia('(orientation:landscape) and (max-height:500px)');const collapse=()=>{if(compact.matches)setMiniExpanded(false);};compact.addEventListener('change',collapse);return()=>compact.removeEventListener('change',collapse);},[]);
  useEffect(()=>{if(moving){setWalkingHud(true);return;}const timer=setTimeout(()=>setWalkingHud(false),700);return()=>clearTimeout(timer);},[moving]);
  const [wayfinding,setWayfinding]=useState<Wayfinding|null>(null), [returnTo,setReturnTo]=useState<GameInfo|null>(null);
  const [attraction,setAttraction]=useState<Attraction|null>(null),[photoSpot,setPhotoSpot]=useState<ReturnType<typeof photoSpotAt>>(null),[junction,setJunction]=useState<ParkJunction|null>(null),[lightShows,setLightShows]=useState<Record<string,number>>({});
  const [secret,setSecret]=useState<SecretSpot|null>(null),[wishOpen,setWishOpen]=useState(false),[secretMessage,setSecretMessage]=useState(''),[seated,setSeated]=useState(false),[skating,setSkating]=useState(false);
  const secretTimer=useRef<ReturnType<typeof setTimeout>>(undefined);
  const [blessing,setBlessing]=useState(''),lastBlessing=useRef(''),blessingTimer=useRef<ReturnType<typeof setTimeout>>(undefined);
  const revealBlessing=useCallback(()=>{clearTimeout(blessingTimer.current);blessingTimer.current=setTimeout(()=>{lastBlessing.current=nextBlessing(lastBlessing.current);setBlessing(lastBlessing.current);},matchMedia('(prefers-reduced-motion: reduce)').matches?0:520);},[]);
  const [residentNear,setResidentNear]=useState<ResidentIdentity|null>(null),[resident,setResident]=useState<ResidentIdentity|null>(null);
  const passport=usePassport(profile.id);
  const [costume,setCostume]=useState(()=>{const chosen=readCostume(profile.id);activateCostume(chosen);return chosen;});
  const changeCostume=(index:number)=>{setCostume(index);saveCostume(profile.id,index);controller.current?.setCostume(index);notify(`已换上${COSTUMES[index].name}`);};
  const {memory:residentMemory,advance:advanceResident}=useResidentStory(profile.id);
  const storyMemoryRef=useRef(residentMemory);storyMemoryRef.current=residentMemory;
  const closeResident=()=>{setResident(null);controller.current?.endTalk();};
  const tellSecret=useCallback((value:string)=>{setSecretMessage(value);clearTimeout(secretTimer.current);secretTimer.current=setTimeout(()=>setSecretMessage(''),4200);},[]);
  const stagePlaying=(lightShows.stage||0)>Date.now();
  const wand=stagePlaying&&secret?.id==='stage';
  const giftPlaying=secret?.id==='gift'&&(lightShows.gift||0)>Date.now();
  const snowPlaying=!!secret?.id.startsWith('snow-')&&(lightShows[secret.id]||0)>Date.now();
  const castlePlaying=secret?.id==='castle'&&(lightShows.castle||0)>Date.now();
  const wishPlaying=secret?.id==='wish'&&(lightShows.tree||0)>Date.now();
  const secretPlaying=snowPlaying||giftPlaying||castlePlaying||wishPlaying;
  const lightsPlaying=!!attraction&&(lightShows[attraction.id]||0)>Date.now();
  const atWheel=attraction?.id==='ferris';
  const lightHint=lightsPlaying
    ? (atWheel&&!wideView?'远景看全貌':attraction.hint)
    : (atWheel?'轻点看灯光秀':attraction?.title);
  const [hasExplored,setHasExplored]=useState(()=>{try{return !!sessionStorage.getItem('carnival-controls-seen');}catch{return false;}});
  const recommended=nextStall(profile,controller.current?.getPosition()||WORLD_SPAWN,result?returnTo?.id:undefined);
  const outing=nextOuting(profile,passport.memory,controller.current?.getPosition()||WORLD_SPAWN);
  const followOuting=()=>{setPanel(null);setResult(null);if(!outing)return;if(outing.kind==='game')controller.current?.navigate(outing.game);else if(outing.kind==='secret')controller.current?.discover(outing.id);else setPanel('photo');};
  const overlay = !!(panel || dialogue || challenge || result || entering || junction || wishOpen || blessing || resident || worldIssue);
  const photoAvailable=!overlay&&!wayfinding&&!skating&&photoSpot;
  const secondaryPhoto=photoAvailable&&(near||secret||attraction||residentNear);
  const overlayState=useRef(overlay);overlayState.current=overlay;
  const explore=()=>{setHasExplored(true);try{sessionStorage.setItem('carnival-controls-seen','1');}catch{/* Keep the hint dismissed for this visit. */}};
  useEffect(()=>{if(wayfinding&&!hasExplored)explore();},[!!wayfinding,hasExplored]);
  const notify = useCallback((message: string) => { setNotice(message); clearTimeout(noticeTimer.current); noticeTimer.current = setTimeout(() => setNotice(''), 3200); }, []);
  useEffect(()=>{if(dialogue){clearTimeout(noticeTimer.current);setNotice('');}},[dialogue?.id]);
  useEffect(()=>{
    // Count visible time without progress, not total time on a slow network.
    setWorldIssue(issue=>issue===slowEntry?'':issue);
    if(worldReady)return;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const check=()=>{
      clearTimeout(timer);
      if(!document.hidden)timer=setTimeout(()=>setWorldIssue(issue=>issue||slowEntry),35000);
    };
    check();
    document.addEventListener('visibilitychange',check);
    return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',check);};
  },[worldReady,loadPercent]);
  useEffect(() => { let cancelled = false; let world: WorldController | null = null; void import('./world.ts').then(({ WorldController }) => { if (cancelled || !root.current) return; world = new WorldController(root.current, { onWideView:setWideView,onLoadProgress:setLoadPercent,onUnavailable:setWorldIssue,onMoving:setMoving,onStatus: setStatus, onOnline: setOnline, onNear: setNear, onNpc: setDialogue, onEmote: notify, onArea: setArea, onReady:()=>setWorldReady(true),onRoute:setWayfinding,onAttraction:setAttraction,onPhotoSpot:setPhotoSpot,onAttractionPlay:(id,until)=>setLightShows(previous=>({...previous,[id]:until})),onJunction:setJunction,onSecretNear:setSecret,onSecretMessage:tellSecret,onGiftBlessing:revealBlessing,onWish:()=>setWishOpen(true),onSitting:setSeated,onSkating:setSkating,onResidentNear:setResidentNear,onDiscovery:passport.discover,onResident:p=>{passport.meet(p.id);setResident(p);} }, getToken(),profile.id,profile.name); controller.current = world;world.setStory(storyMemoryRef.current); void world.boot().catch(()=>setWorldIssue('地图未能载入，请检查网络后重新载入园区。')); world.setPaused(overlayState.current); }).catch(() => setWorldIssue('地图未能载入，请重新载入园区。')); return () => { cancelled = true; world?.destroy(); clearTimeout(noticeTimer.current);clearTimeout(secretTimer.current);clearTimeout(blessingTimer.current); }; }, []);
  useEffect(() => { controller.current?.setPaused(overlay); }, [overlay]);
  useEffect(()=>{if(panel==='emotes')controller.current?.scene?.prepareGestures();},[panel,costume]);
  useEffect(()=>{controller.current?.setStory(residentMemory);},[residentMemory,worldReady]);
  useEffect(()=>onMusicGame(challenge?.game||null),[challenge?.game,onMusicGame]);
  useEffect(()=>{
    // Do not compete with the initial textures or block API calls behind
    // their downloads. Catch up after a slow entry, staggered per user.
    if(!worldReady)return;
    let disposed=false,pending=false,timer:ReturnType<typeof setTimeout>|undefined;
    let due=Math.max(Date.now(),entryStarted.current+18000)+Math.random()*2000;
    const schedule=()=>{
      clearTimeout(timer);
      if(disposed||document.hidden||pending)return;
      timer=setTimeout(refresh,Math.max(0,due-Date.now()));
    };
    async function refresh(){
      if(disposed||document.hidden||pending)return;
      pending=true;
      due=Date.now()+20000;
      await Promise.allSettled([
        getProfile().then(value=>{if(!disposed)onProfile(value);}),
        getEvent().then(value=>{if(!disposed)onEvent(value);}),
      ]);
      pending=false;
      schedule();
    }
    schedule();
    document.addEventListener('visibilitychange',schedule);
    return()=>{disposed=true;clearTimeout(timer);document.removeEventListener('visibilitychange',schedule);};
  },[onProfile,onEvent,worldReady]);
  useEffect(()=>{const expiries=Object.values(lightShows);if(!expiries.length)return;const timer=setTimeout(()=>setLightShows(previous=>Object.fromEntries(Object.entries(previous).filter(([,until])=>until>Date.now()))),Math.max(0,Math.min(...expiries)-Date.now()));return()=>clearTimeout(timer);},[lightShows]);
  async function start(practice: boolean,target:GameInfo|null=dialogue) {
    if(!target||starting.current)return;starting.current=true;setBusy(true);setReplayError('');
    try{const c=await startChallenge(target.id,practice);practiceRound.current=practice;setReturnTo(target);setChallenge(c);setDialogue(null);setResult(null);}
    catch(e){const message=e instanceof Error?e.message:'暂时没能开启挑战';setReplayError(message);notify(message);}
    finally{starting.current=false;setBusy(false);}
  }
  function finished(value: GameResult) {
    const piece=PIECES.find(p=>p===value.piece);
    onProfile({...profile,pieces:piece&&!profile.pieces.includes(piece)?[...profile.pieces,piece]:profile.pieces,completed:value.passed&&!challenge?.practice&&returnTo?[...new Set([...profile.completed,returnTo.id])]:profile.completed,dropProgress:value.drop?.progress||profile.dropProgress});
    setChallenge(null);setResult(value);
    void getProfile().then(onProfile).catch(()=>notify('成绩已保存，完整兑奖资料会在网络恢复后更新。'));
    void getEvent().then(onEvent).catch(()=>{});
  }
  const composing=useRef<Promise<void>|null>(null);
  function compose(){
    // Closing and reopening the sheet should join the same in-flight draw.
    return composing.current??=requestGift().finally(()=>{composing.current=null;});
  }
  async function requestGift(){
    try{
      const draw=await composeGift();
      if(!draw?.gift||!draw.redemption?.code)throw new ApiError(502,'合成结果不完整');
      onProfile({...profile,gift:draw.gift,redemption:draw.redemption});
    }catch(error){
      if(!(error instanceof ApiError)||(error.status!==0&&error.status!==408&&error.status<500))throw error;
      // A lost response can follow a committed draw. Read back without reposting.
      const fresh=await getProfile().catch(()=>null);
      if(fresh?.id!==profile.id||!fresh.gift||!fresh.redemption?.code)
        throw new Error('暂时无法确认合成结果。网络恢复后可重试，已合成的礼物不会重复抽取。');
      onProfile(fresh);
    }
    void getEvent().then(onEvent).catch(()=>{});
  }
  return <main data-view={wideView?'far':'near'} className={`phone-shell village-shell ${walkingHud&&!overlay?'is-walking':''}`}><div ref={root} className="world" aria-label="可以探索的圣诞游园会地图"/>{!worldReady && <div className="world-loading" role="status"><TreePine size={30}/><p>正在点亮圣诞小镇…{loadPercent>0&&loadPercent<100?' '+loadPercent+'%':''}</p></div>}{entering&&<GateArrival progress={loadPercent} ready={worldReady&&status==='已连接'} onComplete={onEntered}/>}{worldIssue&&!challenge&&<div className="world-recovery" role="alertdialog" aria-label="恢复游园画面" aria-modal="true"><div><TreePine size={32}/><h2>小镇稍作休息</h2><p>{worldIssue}</p><p>已确认的拼图和礼物记录会保留。</p><button className="primary-button" onClick={()=>location.reload()}>重新载入园区</button></div></div>}{!challenge&&<AudioButtons/>}
    {!challenge && <><div className="world-vignette"/><header className="village-header">
        <div className="park-heading">
          <h1>九吨圣诞游园会</h1>
          <div className="park-presence">
            {status==='已连接'&&<span>{area}</span>}
            <span role="status"><i className={status==='已连接'?'live-dot':'live-dot waiting'}/>{status==='已连接'?`${online} 人在园`:status}</span>
          </div>
        </div>
        <button className="round-button" aria-label="查看游园说明" onClick={()=>setPanel('help')}><CircleHelp size={22}/></button>
      </header>
      {secondaryPhoto&&photoSpot&&<button type="button" className="photo-shortcut" data-photo-spot={photoSpot.id} aria-label={`在${photoSpot.title}合影`} onClick={()=>setPanel('photo')}><Camera size={17}/>合影</button>}
      {!overlay && !wayfinding && !near && !attraction && !secret && !residentNear && !photoSpot && !skating && (recommended ? <button className="featured-stall" data-game={recommended.id} onClick={()=>controller.current?.navigate(recommended)}><Gift size={17}/><span>{recommended.id==='catch'?GIFT_HOUSE_TITLE:recommended.npc+'的摊位'}<small>{profile.pieces.length===0?`试试${recommended.title}`:`下一块拼图 · 已集 ${profile.pieces.length}/4`}</small></span><ChevronRight size={15}/></button> : outing?<button className="featured-stall post-gift-stall" onClick={followOuting}><Compass size={17}/><span>{outing.title}<small>{outing.detail}</small></span><ChevronRight size={15}/></button>:<button className="featured-stall collection-ready" onClick={()=>setPanel('puzzle')}><Gift size={19}/><span>4块拼图已集齐<small>{profile.gift?'查看礼物和兑奖码':'合成一份双旦礼物'}</small></span><ChevronRight size={15}/></button>)}
      {!overlay && wayfinding?.showStatus && <div className="wayfinding">
        <Compass size={17} aria-hidden="true"/>
        <span><span className="route-summary"><strong role="status">{wayfinding.title}</strong><time>{wayfinding.seconds?'约 '+wayfinding.seconds+' 秒':'即将到达'}</time></span>
        <i role="progressbar" aria-label="带路进度" aria-valuenow={Math.round(wayfinding.progress*100)}><b style={{width:Math.round(wayfinding.progress*100)+'%'}}/></i></span>
        <button className="icon-button" aria-label="停止自动带路" onClick={()=>controller.current?.cancelRoute()}><X size={17}/></button>
      </div>}
      <div className={`mini-map-tools ${miniExpanded?'is-expanded':''}`}>
        <div className="view-presets" role="group" aria-label="镜头距离">
          <button aria-pressed={!wideView} onClick={()=>controller.current?.setWideView(false)}>近景</button>
          <button aria-pressed={wideView} onClick={()=>controller.current?.setWideView(true)}>远景</button>
        </div>
        <button type="button" className="mini-map-toggle" aria-label={miniExpanded?'收起小地图':'展开小地图'} aria-expanded={miniExpanded} aria-controls={miniExpanded?'park-mini-preview':undefined} onClick={()=>setMiniExpanded(v=>!v)}>
          {miniExpanded?<ChevronDown size={17}/>:<Map size={17}/>}{miniExpanded?'收起':'小地图'}
        </button>
        {miniExpanded&&<div id="park-mini-preview" className="mini-map-preview"><ParkOverview controller={controller} route={wayfinding} compact/></div>}
      </div>
      {near && !overlay && !wayfinding && !skating && secret?.id!=='gift' && <button className="near-prompt" aria-label={`和${near.npc}聊聊`} onClick={() => setDialogue(near)}><MessageCircle size={20}/><span>{near.npc}<small>{near.title}</small></span><ChevronRight size={18}/></button>}
      {photoAvailable&&!secondaryPhoto&&photoSpot&&<button className="near-prompt attraction-prompt photo-prompt" data-photo-spot={photoSpot.id} onClick={()=>setPanel('photo')}><Camera size={20}/><span>在{photoSpot.title}合影<small>与附近伙伴一起入镜</small></span><ChevronRight size={18}/></button>}
      {!overlay && !wayfinding && !near && !secret && !skating && attraction && <button className="near-prompt attraction-prompt" data-attraction={attraction.id} disabled={lightsPlaying} onClick={()=>controller.current?.interact(attraction.id)}>
        {lightsPlaying?<Check size={20}/>:<Sparkles size={20}/>}
        <span>{!lightsPlaying?attraction.action:atWheel?'摩天轮已点亮':attraction.id==='tree'?'心愿已点亮':'灯光秀正在播放'}
        <small>{lightsPlaying&&!atWheel?'星光正在绽放':lightHint}</small></span>{!lightsPlaying&&<ChevronRight size={18}/>} 
      </button>}
      {!overlay&&skating&&<button className="near-prompt attraction-prompt" data-skating onClick={()=>controller.current?.discover('skate')}><Sparkles size={20}/><span>下冰，回到入口<small>左右转向，上快下慢</small></span><ChevronRight size={18}/></button>}
      {!overlay&&!skating&&!wayfinding&&(!near||secret?.id==='gift')&&secret&&
        <button className={`near-prompt attraction-prompt${wand?' stage-wand-prompt':''}`} data-secret={secret.id}
          disabled={secretPlaying} onClick={()=>wand?controller.current?.waveGlowstick():controller.current?.discover(secret.id)}>
          {wand?<WandSparkles size={21}/>:secretPlaying?<Check size={20}/>:<Sparkles size={20}/>}
          <span>{wand?'挥动荧光棒':castlePlaying?'城堡秀进行中':wishPlaying?'心愿已点亮':giftPlaying?'收到一张祝福卡':snowPlaying?'雪人给你一个拥抱':secret.id==='cocoa'&&seated?'喝好了，继续逛逛':secret.action}
            <small>{wand?'连点可持续挥舞':castlePlaying?(wideView?'看烟花绽放':'远景看全貌'):wishPlaying?'星光正汇成祝福':giftPlaying?'愿每一份期待都有回应':snowPlaying?'欢迎来圣诞游园会':secret.id==='cocoa'&&seated?'推摇杆也能起身':secret.hint}</small>
          </span>
          {!wand&&!secretPlaying&&<ChevronRight size={18}/>}
        </button>}
      {!overlay&&!skating&&!wayfinding&&!near&&!secret&&!attraction&&residentNear&&<button className="near-prompt resident-prompt" data-resident={residentNear.id} onClick={()=>controller.current?.talk(residentNear.id)}><MessageCircle size={20}/><span>和{residentNear.name}打个招呼<small>{residentNear.personality}</small></span><ChevronRight size={18}/></button>}
      <div className="world-controls"><Joystick onMove={(x, y) => { if((x||y)&&!hasExplored)explore();if (controller.current) controller.current.input = { x, y }; }}/>{!hasExplored&&!wayfinding&&!secretMessage&&!skating&&!wand&&<div className="control-note"><span>推摇杆，或轻点小路</span></div>}</div>
      {!overlay&&<div className="desktop-control-note"><span><kbd>W A S D</kbd> / <kbd>↑ ← ↓ →</kbd> 移动</span><span>点击小路自动前往 · 滚轮拉近或拉远</span></div>}
      <nav className="bottom-nav" aria-label="游园工具"><button onClick={() => setPanel('guide')}><Map size={22}/><span>游园地图</span></button><span className="nav-divider"/><button className="puzzle-nav" aria-label="我的拼图" onClick={() => setPanel('puzzle')}><Puzzle size={24}/><span>我的拼图</span><b aria-hidden="true">{profile.pieces.length}/4</b></button><span className="nav-divider"/><button onClick={() => setPanel('emotes')}><MessageCircle size={22}/><span>遇见伙伴</span></button></nav></>}
    {blessing&&<FestiveBlessing line={blessing} onClose={()=>setBlessing('')}/>}
    {notice && panel!=='emotes' && <div className="toast" role="status">{notice}</div>}
    {resident&&<ResidentConversation key={resident.id} person={resident} memory={residentMemory} onStory={advanceResident} onClose={closeResident} onGame={game=>{closeResident();controller.current?.navigate(game);}} onPlace={place=>{closeResident();controller.current?.visit(place);}} onFriend={id=>{const from=resident.name;closeResident();controller.current?.findResident(id,from);}}/>}
    {secretMessage&&!overlay&&<div className="secret-message" role="status"><Sparkles size={14}/><span>{secretMessage}</span></div>}
    {wishOpen&&<Sheet className="wish-sheet" eyebrow="A WISH FOR THE WINTER" title="把心愿交给星星" subtitle="选一份心愿，看星光汇成 Merry Christmas" onClose={()=>setWishOpen(false)}><div className="wish-options">{WISHES.map(value=><button key={value} onClick={()=>{const ok=controller.current?.wish(value);setWishOpen(false);if(!ok)tellSecret('请再靠近一点心愿树，星星在等你。');}}><Sparkles size={21}/><strong>{value}</strong><small>{value==='健康'?'元气满满，平安常在':value==='顺利'?'所行皆坦途，所盼皆可期':'每天都有一点小确幸'}</small></button>)}</div><p className="sheet-footnote">心愿只为你的冬夜点亮，不消耗拼图或礼物</p></Sheet>}

    {dialogue && !challenge && <Modal onClose={() => {if(!starting.current)setDialogue(null);}} className={`npc-modal ${dialogue.id === 'catch' ? 'tonzong-dialogue gift-lobby' : ''}`}>
      {dialogue.id==='catch' && <div className="gift-lobby-backdrop" aria-hidden="true"/>}
      <div className="npc-portrait"><img src={NPC_PORTRAITS[GAMES.findIndex(g => g.id === dialogue.id)]} alt={dialogue.npc}/></div>
      <h2>{dialogue.npc}</h2>
      <div className="npc-details"><p className="npc-intro">“{dialogue.intro}”</p>
      {dialogue.id!=='catch'&&<ChallengeBrief game={dialogue}/>}
      {dialogue.id==='catch' && <div className="gift-rules"><span><img src="/assets/park-v9/gift-red.webp" alt="红色好礼盒"/><b>+10</b><small>好礼接稳</small></span><span><img src="/assets/park-v9/gift-bad.webp" alt="灰色坏礼盒"/><b>−20</b><small>坏礼躲开</small></span><span><ClockBadge/><b>35 秒</b><small>180 分达标</small></span></div>}
      <div className="dialogue-prize"><Puzzle size={20}/><span>{profile.pieces.length === 4 ? '拼图已集齐，可以继续畅玩，后续不再掉落拼图' : event?.available === 0 && !profile.allocation ? '奖励名额已满，仍然可以自由体验' : '通关随机掉落拼图，可重复挑战'}</span></div></div>
      <div className="npc-actions"><button className="primary-button" onClick={() => void start(false)} disabled={busy}>{busy ? '正在准备…' : `开始${dialogue.title}`}<ArrowRight size={19}/></button><button className="text-button" onClick={() => void start(true)} disabled={busy}>先练习一下</button></div>
    </Modal>}
    {junction && <Sheet className="junction-guide" eyebrow="FOLLOW A LITTLE WONDER" title={junction.title} subtitle="按你当前的位置指路，选一站我会带你走过去" onClose={()=>setJunction(null)}><div className="junction-destinations">{junctionDestinations(junction).map(destination=>{const direction=directionTo(controller.current?.getPosition()||junction.anchor,destination);return <button key={destination.id} data-destination={destination.id} disabled={!direction.reachable} onClick={()=>{setJunction(null);if(destination.game)controller.current?.navigate(destination.game);else controller.current?.visit(destination);}}><i aria-hidden="true">{direction.arrow}</i><span><strong>{destination.title}</strong><small>{destination.subtitle} · {direction.text}</small></span><ChevronRight size={17}/></button>;})}</div><p className="sheet-footnote">箭头表示起步方向 · 展开小地图可查看路线</p></Sheet>}
    {panel==='guide'&&<Sheet className="tour-guide" title="游园地图" subtitle="点选地图上的地点，自动带路。" onClose={()=>setPanel(null)}>
      <div className="guide-actions">
        <div className="guide-tools">
          <button onClick={()=>setPanel('passport')}><Ticket size={20}/>我的游园护照</button>
          <button onClick={()=>setPanel('photo')}><Camera size={19}/>合影留念</button>
        </div>
        <TourGuideProgress profile={profile} next={recommended} outing={outing} onOuting={followOuting}
          onNext={()=>{if(recommended){setPanel(null);controller.current?.navigate(recommended);}else setPanel('puzzle');}}/>
      </div>
      {profile.pieces.length===4&&allStallsCompleted(profile)&&<button type="button" className="passport-souvenir" onClick={()=>setPanel('souvenir')}><Ticket size={24}/><span><strong>查看游园纪念</strong><small>六个游戏已通关 · 可保存图片</small></span><ChevronRight size={17}/></button>}
      <div className="guide-attractions">
        <ParkOverview controller={controller} route={wayfinding} completed={profile.completed}
          onGame={g=>{setPanel(null);controller.current?.navigate(g);}}
          onLandmark={p=>{setPanel(null);controller.current?.visit(p);}}/>
        <p className="overview-legend"><i/>我在这里 <span>数字对应摊位，勾号表示已通关</span></p>
        <div className="stall-list">{GAMES.map((g,i)=>{
          const Icon=GameIcons[i],complete=profile.completed.includes(g.id);
          return <button key={g.id} className="stall-item" onClick={()=>{setPanel(null);controller.current?.navigate(g);}}>
            <span className="stall-number">0{i+1}</span><span className="stall-symbol"><Icon size={22}/></span>
            <span className="stall-copy"><strong>{g.title}</strong><small>{g.tag} · 约 {g.duration} 秒{complete?' · 已通关，可再挑战':''}</small></span>
            {complete?<Check size={19}/>:<ChevronRight size={19}/>}
          </button>;
        })}</div>
      </div>
      <h3 className="guide-scenic-title">顺路逛逛小镇</h3>
      <button type="button" className="tour-program-card" onClick={()=>{setPanel(null);controller.current?.visit(LANDMARKS.find(p=>p.id==='castle')!);}}>
        <Sparkles size={22}/><span><strong>城堡烟花秀</strong><small>每 10 分钟开演一次 · 持续 36 秒</small></span><ChevronRight size={17}/>
      </button>
      <div className="landmark-shortcuts">
        <button data-gate-guide onClick={()=>{setPanel(null);controller.current?.visit({...LANDMARKS.find(p=>p.id==='gate')!,title:'游乐园大门'});}}>游乐园大门<ChevronRight size={14}/></button>
        {LANDMARKS.filter(p=>p.id!=='gate').map(p=><button key={p.id} onClick={()=>{setPanel(null);controller.current?.visit(p);}}>{p.title}<ChevronRight size={14}/></button>)}
      </div>
      <details className="secret-guide">
        <summary><Sparkles size={16}/>隐藏惊喜<span>去看看</span></summary>
        <p>选一站，我会带你走近。小火车会在站台等候，点车头听它鸣笛。</p>
        <div>{SECRET_SPOTS.map(p=><button key={p.id} data-secret-guide={p.id} onClick={()=>{setPanel(null);controller.current?.discover(p.id,true);}}><span>{p.title}<small>{p.hint}</small></span><ChevronRight size={15}/></button>)}</div>
      </details>
      <p className="sheet-footnote">{profile.pieces.length===4?'拼图已集齐 · 继续畅玩不再掉片':'通关随机掉落拼图碎片 · 每个摊位都可反复挑战'}<br/>在线人数只统计正在游园的伙伴</p>
    </Sheet>}
    {panel==='passport'&&<Sheet className="passport-sheet" title="游园护照" subtitle="认识的朋友和沿途发现" onClose={()=>setPanel(null)}><Passport onKeepsake={()=>setPanel('souvenir')} costume={costume} onCostume={changeCostume} profile={profile} memory={passport.memory} story={residentMemory} onPhoto={()=>setPanel('photo')} onGame={g=>{setPanel(null);controller.current?.navigate(g);}} onSecret={id=>{setPanel(null);controller.current?.discover(id as SecretId,true);}} onResident={id=>{setPanel(null);controller.current?.findResident(id,'游园护照');}}/></Sheet>}
    {panel==='souvenir'&&<Sheet className="souvenir-sheet" title="游园纪念" subtitle="你的名字与游园足迹" onClose={()=>setPanel(null)}><TourCompletion profile={profile} memory={passport.memory} story={residentMemory} onPhoto={()=>setPanel('photo')}/></Sheet>}
    {panel==='photo'&&<Sheet className="photo-sheet" title="合影留念" subtitle="大门 · 心愿树 · 摩天轮 · 城堡" onClose={()=>setPanel(null)}><PhotoKeepsake name={profile.name} world={controller.current} onVisit={p=>{setPanel(null);controller.current?.visit(p);notify(`到${p.title}后，点「合影」拍照。`);}}/></Sheet>}
    {panel === 'puzzle' && <Sheet className="holiday-sheet" title="拼图与礼物" subtitle="集齐4块不同拼图，合成1份双旦礼物" onClose={() => setPanel(null)}><PuzzleCollection profile={profile} demo={event?.demo} gifts={event?.gifts||[]} onCompose={compose} onCheckEvent={()=>getEvent().then(onEvent)}/></Sheet>}
    {panel==='emotes'&&<GreetingPanel
      onClose={()=>setPanel(null)}
      lastSent={controller.current?.greetingAt||0}
      connected={status==='已连接'}
      costume={costume}
      gesturesEnabled={!seated&&!skating&&!wayfinding}
      onGesture={action=>controller.current?.gesture(action)??false}
      onSend={value=>controller.current?.emote(value)??false}
    />}
    {panel === 'help' && <Sheet title="游园小指南" subtitle="逛园、玩游戏、集拼图" onClose={() => setPanel(null)}><div className="help-copy">
      <section className="help-block"><h3>01　怎么走</h3><p><span className="touch-instructions">用左下角摇杆，或轻点小路。</span><span className="pc-instructions">用 WASD 或方向键走路，鼠标滚轮拉近或拉远。</span>在右上角手动切换近景和远景。在游园地图选地点就能自动前往，展开小地图可看完整路线。</p></section>
      <section className="help-block"><h3>02　怎么玩</h3><p>靠近摊位，点击店主开始挑战。点击小镇居民可以聊天。游园地图里的「隐藏惊喜」能带你去抱雪人、滑冰、喝可可或听演出。</p></section>
      <section className="help-block"><h3>03　怎么兑礼</h3><p>有集图资格时，正式通关可获得拼图。轮空和重复合计最多出现一次，集齐 4 张后到「我的拼图」合成礼物。每人限领一份，凭兑奖码领取。</p></section>
      <section className="help-block"><h3>04　临时离开怎么办</h3><p>小游戏可暂停，累计最多 60 秒。回来点「继续本局」；超时或刷新后需要重开，拿到的拼图会保留。</p></section>
      <p className="music-credit">音乐与音效可分别开关。<a href="/audio/carnival-v2/credits.html" target="_blank" rel="noreferrer">曲目与授权署名</a></p>
    </div></Sheet>}
    {challenge && <MiniGame key={challenge.id} challenge={challenge} onClose={() => { setChallenge(null); void getProfile().then(onProfile).catch(()=>notify('连接恢复后会自动更新游园进度。')); }} onResult={finished}/>}
    {result && <Modal onClose={() => {if(!starting.current)setResult(null);}} className="result-modal"><JourneyReward result={result} profile={profile} returnTo={returnTo} next={recommended} busy={busy} replayError={replayError} outing={outing} onOuting={followOuting} onContinue={()=>{setResult(null);if(result.piece&&profile.pieces.length===4&&!profile.gift)setPanel('puzzle');}} onCollection={()=>{setResult(null);setPanel('puzzle');}} onNext={()=>{setResult(null);if(recommended)controller.current?.navigate(recommended);}} onReplay={()=>void start(practiceRound.current,returnTo)} onRules={()=>{setResult(null);setReplayError('');setDialogue(returnTo);}}/></Modal>}
  </main>;
}

function ClockBadge(){return <span className="clock-badge"><span>35</span></span>;}
function ParkOverview({ controller, route, compact = false, completed = [], onGame, onLandmark }: { controller: React.RefObject<WorldController | null>; route:Wayfinding|null; compact?: boolean; completed?: string[]; onGame?(game: GameInfo): void; onLandmark?(point: typeof LANDMARKS[number]): void }) {
  const [current, setPosition] = useState({ ...WORLD_SPAWN });
  useEffect(() => {
    if(route)return;
    const update = () => {
      if(document.hidden||!controller.current)return;
      const next=controller.current.getPosition();
      setPosition(prev=>prev.x===next.x&&prev.y===next.y?prev:next);
    };
    update();const timer = setInterval(update, 400);return () => clearInterval(timer);
  }, [controller,!!route]);
  const position=route?.points[0]??current,goal=route?.points.at(-1);
  const points=route?.points.map(p=>p.x+','+p.y).join(' ');
  const path=goal&&<svg className="overview-route" viewBox={`0 0 ${WORLD_SIZE} ${WORLD_SIZE}`} aria-hidden="true">
    <polyline points={points} stroke="#fff5db" strokeWidth={compact?4:7}/>
    <polyline points={points} stroke="#126451" strokeWidth={compact?2:4}/>
    <circle cx={goal.x} cy={goal.y} r={compact?172:90} fill="#ffda80" stroke="#714020" strokeWidth={1.5}/>
  </svg>;
  const style = (p: { x: number; y: number }) => ({ left: `${p.x / WORLD_SIZE * 100}%`, top: `${p.y / WORLD_SIZE * 100}%` });
  const pins:Record<string,string>={castle:'城堡',ferris:'摩天轮',carousel:'旋转木马',rink:'溜冰场',tree:'心愿树'};
  return <div className={`park-overview ${compact?'compact':''}`}>
    <img src={compact?MAP_THUMBNAIL:MAP_ART} alt={compact?'':'九吨圣诞游园会全园地图'}/>
    {path}
    {GAMES.map((g,i)=>compact?<span key={g.id} className="overview-pin tiny" style={style(g)}/>:
      <button key={g.id} data-stall={g.id} style={style(g)} className={`overview-pin ${completed.includes(g.id)?'complete':''}`} aria-label={`前往${g.npc}`} title={g.title} onClick={()=>onGame?.(g)}>
        <span>{completed.includes(g.id)?<Check size={16}/>:`0${i+1}`}</span>
      </button>)}
    {!compact&&LANDMARKS.filter(p=>pins[p.id]).map(p=>
      <button key={p.id} className="landmark-pin" style={style(p)} data-pin={p.id} onClick={()=>onLandmark?.(p)} aria-label={`逛逛${p.title}`}>
        <span>{pins[p.id]}</span>
      </button>)}
    <span className="position-pin" style={style(position)} aria-label="我的当前位置"/>
  </div>;
}

function Joystick({ onMove }: { onMove(x: number, y: number): void }) {
  const [position, setPosition] = useState({ x: 0, y: 0 }), pointer = useRef<number | null>(null), callback = useRef(onMove); callback.current = onMove;
  const release = useCallback(() => { pointer.current = null; setPosition({ x: 0, y: 0 }); callback.current(0, 0); }, []);
  useEffect(() => { const hidden = () => { if (document.hidden) release(); }; const unwatch=onViewportChange(release);window.addEventListener('blur', release); document.addEventListener('visibilitychange', hidden); return () => { unwatch();window.removeEventListener('blur', release); document.removeEventListener('visibilitychange', hidden); }; }, [release]);
  const move = (e: React.PointerEvent<HTMLDivElement>) => { const rect = e.currentTarget.getBoundingClientRect(), dx = e.clientX - rect.left - rect.width / 2, dy = e.clientY - rect.top - rect.height / 2, length = Math.hypot(dx, dy); if (length < 5) { setPosition({ x: 0, y: 0 }); callback.current(0, 0); return; } const distance = Math.max(32, length), x = dx / distance, y = dy / distance; setPosition({ x: x * 27, y: y * 27 }); callback.current(x, y); };
  return <div className="joystick" role="group" aria-label="移动摇杆，拖动控制方向" onPointerDown={e => { if (pointer.current !== null || !e.isPrimary) return; pointer.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={e => { if (pointer.current === e.pointerId) move(e); }} onPointerUp={e => { if (pointer.current === e.pointerId) release(); }} onPointerCancel={e => { if (pointer.current === e.pointerId) release(); }} onLostPointerCapture={e => { if (pointer.current === e.pointerId) release(); }}><i/><span style={{ transform: `translate(${position.x}px,${position.y}px)` }}><Compass size={22}/></span></div>;
}
function Modal({ children, onClose, className = '' }: { children: React.ReactNode; onClose(): void; className?: string }) { const element = useOverlayFocus<HTMLElement>(onClose); return <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}><section ref={element} className={`modal ${className}`} role="dialog" aria-modal="true"><div className="modal-toolbar"><button className="modal-close icon-button" onClick={onClose} aria-label="关闭弹窗"><X size={21}/></button></div>{children}</section></div>; }
function Sheet({ title, subtitle, children, onClose, className='', eyebrow='' }: { title: string; subtitle: string; children: React.ReactNode; onClose(): void;className?:string;eyebrow?:string }) {
  const element = useOverlayFocus<HTMLElement>(onClose), titleId = useId(), drag = useRef<{id:number;y:number;at:number}|null>(null), [offset,setOffset] = useState(0);
  return <div className="overlay sheet-overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}><section ref={element} className={`sheet ${className} ${offset?'is-dragging':''}`} style={offset?{transform:`translateY(${offset}px)`}:undefined} role="dialog" aria-modal="true" aria-labelledby={titleId}>
    <div className="sheet-toolbar" aria-label="向下拖动收起面板" onPointerDown={e=>{if(!e.isPrimary||(e.target as Element).closest('button'))return;drag.current={id:e.pointerId,y:e.clientY,at:performance.now()};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(drag.current?.id===e.pointerId)setOffset(Math.max(0,e.clientY-drag.current.y));}} onPointerUp={e=>{if(drag.current?.id!==e.pointerId)return;const delta=Math.max(0,e.clientY-drag.current.y),speed=delta/Math.max(1,performance.now()-drag.current.at);drag.current=null;setOffset(0);if(delta>80||(delta>35&&speed>.65))onClose();}} onPointerCancel={()=>{drag.current=null;setOffset(0);}} onLostPointerCapture={()=>{drag.current=null;setOffset(0);}}><div className="sheet-handle"/><button className="modal-close icon-button" onClick={onClose} aria-label="关闭面板"><X size={21}/></button></div>
    {eyebrow&&<p className="eyebrow">{eyebrow}</p>}<h2 id={titleId}>{title}</h2><p className="sheet-subtitle">{subtitle}</p>{children}</section></div>;
}

