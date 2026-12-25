import {useId,useLayoutEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Check,Compass,Heart,MessageCircle,Music2,X} from 'lucide-react';
import {useOverlayFocus} from './overlay-focus.ts';
import {residentGame,residentPlace,type ResidentIdentity} from './residents.ts';
import type {GameInfo} from '../../packages/protocol.ts';
import {RESIDENT_CAST} from './resident-cast.ts';
import {isActiveResident,residentArt} from './resident-roster.ts';
import {STORY_ARCS,STORY_BEATS} from './resident-story-data.ts';
import {residentBeats,residentHasNews,residentDialogue,residentPersonalFact,storyWasRead,storyLine,type ResidentMemory,type StoryAction} from './resident-story.ts';
import {residentRelations} from './resident-relationships.ts';
import './residents.css';

type Topic='hello'|'thought'|'reply'|'game'|'place'|'secret'|'friends'|'wish'|'festival'|'beat';
export function ResidentConversation({person,memory,onStory,onClose,onGame,onPlace,onFriend}:{person:ResidentIdentity;memory:ResidentMemory;onStory(action:StoryAction):void;onClose():void;onGame(game:GameInfo):void;onPlace(point:{x:number;y:number;title:string}):void;onFriend(id:string):void}){
  const [topic,setTopic]=useState<Topic>('hello'),[friendIndex,setFriendIndex]=useState(0),[beatId,setBeatId]=useState('');
  const element=useOverlayFocus<HTMLElement>(onClose),titleId=useId(),game=residentGame(person),place=residentPlace(person);
  const profile=residentDialogue(person.id,memory),friends=residentRelations(person.id,memory).filter(f=>isActiveResident(f.id)),friend=friends[friendIndex%friends.length],friendName=friend?RESIDENT_CAST[friend.id].name:'';
  const intro=person.visits>1?profile.again:profile.opening;
  const available=residentBeats(person.id,memory),news=residentHasNews(person.id,memory),beat=STORY_BEATS.find(b=>b.id===beatId);
  const selected=beat?.choices?.find(c=>c.id===memory.choices[beat.id]);
  const lastPage=useRef(topic+beatId+String(!!selected));
  useLayoutEffect(()=>{
    const page=topic+beatId+String(!!selected);if(lastPage.current===page)return;lastPage.current=page;
    element.current?.querySelector<HTMLElement>('.resident-line')?.focus({preventScroll:true});
    if(element.current)element.current.scrollTop=0;
  },[topic,beatId,!!selected]);
  const line=topic==='hello'?(person.introducedBy?`你是${person.introducedBy}介绍来的朋友呀！${intro}`:intro)
    :topic==='thought'?profile.story
    :topic==='reply'?profile.reply
    :topic==='game'?person.tip:topic==='secret'?profile.secret
    :topic==='wish'?`这个双旦，我想${profile.wish}。不用一下子实现，今天先朝它走一小步就好。`
    :topic==='friends'?(friend?.line??'我们下次在小镇上再相遇吧。'):topic==='festival'?'开园小演出还在筹备，大家各有一点小心事。想听哪一件？不赶时间，路过聊两句也好。'
    :topic==='beat'&&beat?storyLine(beat,memory):profile.placeText;
  function go(next:Topic){
    if(next==='thought'){const fact=residentPersonalFact(person.id,memory);if(fact)onStory({type:'read',id:fact.id});}
    setTopic(next);if(element.current)element.current.scrollTop=0;
  }
  function openBeat(id:string){setBeatId(id);onStory({type:'read',id});go('beat');}
  const home=<button data-topic="home" onClick={()=>go('hello')}><ArrowLeft size={15}/><span>再聊点别的吧</span></button>;
  return <div className="overlay sheet-overlay resident-dialogue-overlay" onPointerDown={e=>{if(e.target===e.currentTarget)onClose();}}><section ref={element} className="resident-conversation" role="dialog" aria-modal="true" aria-labelledby={titleId} data-resident-dialogue={person.id}>
    <header><button className="icon-button resident-close" aria-label="结束聊天" onClick={onClose}><X size={20}/></button><div className="resident-portrait"><img src={residentArt(person.id)?.portrait} alt=""/></div><div><p>偶遇一位小镇朋友</p><h2 id={titleId}>{person.name}<small>小镇居民</small></h2><span>{profile.role} · {profile.trait.split('，')[0]}</span></div></header>
    {topic==='beat'&&beat&&<p className="resident-story-caption"><Music2 size={13}/>{STORY_ARCS[beat.arc].title}</p>}
    <div className="resident-line" key={topic+beatId+String(!!selected)} tabIndex={-1} aria-live="polite"><MessageCircle size={17}/><p>“{line}”</p></div>
    <div className="resident-answers">
      {(topic==='hello'||topic==='reply')&&<>
        <button data-topic="festival" className="resident-festival" onClick={()=>go('festival')}><Music2 size={16}/><span>聊聊开园的小演出{news&&<small>有新话题</small>}</span><ArrowRight size={15}/></button>
        <button data-topic="story" onClick={()=>go('thought')}><Heart size={16}/><span>{profile.topic}</span><ArrowRight size={15}/></button>
        <button data-topic="friends" onClick={()=>go('friends')}><MessageCircle size={16}/><span>和我说说你认识的人吧</span><ArrowRight size={15}/></button>
        <button data-topic="recommend" onClick={()=>go('game')}><Compass size={16}/><span>有什么好玩的推荐吗？</span><ArrowRight size={15}/></button>
        <button data-topic="secret" onClick={()=>go('secret')}><span>再说件我不知道的小事吧</span><ArrowRight size={15}/></button>
      </>}
      {topic==='festival'&&<>
        {available.map(b=><button key={b.id} data-story={b.id} onClick={()=>openBeat(b.id)}><span><small className="resident-arc">{STORY_ARCS[b.arc].title}</small>{b.label}</span>{storyWasRead(b,memory)?<Check size={15} aria-label="聊过的话题"/>:<i className="resident-news-dot" aria-label="新话题"/>}</button>)}
        {home}<p className="resident-story-note">随心闲聊 · 不影响拼图和领奖<br/>听听不同朋友的想法，回来也许有新话题。</p>
      </>}
      {topic==='beat'&&beat&&<>
        {beat.choices&&!selected&&beat.choices.map(c=><button key={c.id} data-story-choice={c.id} className="resident-go" onClick={()=>onStory({type:'choose',id:beat.id,choice:c.id})}><MessageCircle size={16}/><span>{c.label}</span><ArrowRight size={15}/></button>)}
        {selected&&<p className="resident-choice-record"><Check size={13}/>你提议：{selected.label}</p>}
        {beat.links?.filter(isActiveResident).map(id=><button key={id} data-story-person={id} onClick={()=>onFriend(id)}><Compass size={16}/><span>去听听{RESIDENT_CAST[id].name}的想法</span><ArrowRight size={15}/></button>)}
        <button data-topic="festival-back" onClick={()=>go('festival')}><ArrowLeft size={15}/><span>还有什么开园近况？</span></button>{home}
      </>}
      {topic==='thought'&&<><button data-topic="respond" onClick={()=>go('reply')}><Heart size={16}/><span>{profile.answer}</span><ArrowRight size={15}/></button><button onClick={()=>go('friends')}><span>也和我说说你认识的人吧</span><ArrowRight size={15}/></button></>}
      {topic==='friends'&&friend&&<><p className="resident-relation"><Heart size={13}/>{person.name}与{friendName} · {friend.label}</p><button data-friend={friend.id} className="resident-go" onClick={()=>onFriend(friend.id)}><Compass size={16}/><span>去找{friendName}聊聊</span><ArrowRight size={15}/></button>{friends.length>1&&<button data-topic="next-friend" onClick={()=>setFriendIndex(i=>(i+1)%friends.length)}><span>还认识谁？<small className="resident-friend-count">{friendIndex%friends.length+1} / {friends.length}</small></span><ArrowRight size={15}/></button>}{home}</>}
      {topic==='friends'&&!friend&&home}
      {topic==='secret'&&<><button onClick={()=>go('wish')}><span>这个双旦，你有什么小心愿？</span><Heart size={15}/></button><button onClick={()=>go('hello')}><span>我还想和你聊聊</span><MessageCircle size={15}/></button></>}
      {topic==='wish'&&<><button onClick={()=>go('place')}><span>愿你慢慢实现！你喜欢去哪里？</span><ArrowRight size={15}/></button><button onClick={()=>go('friends')}><span>也介绍一位你认识的朋友吧</span><MessageCircle size={15}/></button></>}
      {topic==='game'&&<><button className="resident-go" onClick={()=>onGame(game)}><Compass size={16}/><span>好，去{game.npc}的摊位看看</span><ArrowRight size={15}/></button><button onClick={()=>go('hello')}><span>我还想和你聊聊</span><MessageCircle size={15}/></button></>}
      {topic==='place'&&<><button className="resident-go" onClick={()=>onPlace(place)}><Compass size={16}/><span>带我去{place.title}</span><ArrowRight size={15}/></button>{home}</>}
    </div><button className="text-button resident-goodbye" onClick={onClose}>下次见，继续逛逛</button><p className="resident-farewell">{profile.goodbye}</p>
  </section></div>;
}
