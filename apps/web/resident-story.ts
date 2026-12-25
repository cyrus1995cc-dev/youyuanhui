import {RESIDENT_CAST,type ResidentProfile} from './resident-cast.ts';
import {STORY_ARCS,STORY_BEATS,STORY_PLANS,type StoryBeat,type StoryGate} from './resident-story-data.ts';

export type ResidentMemory={version:1;read:string[];choices:Record<string,string>};
export type StoryAction={type:'read';id:string}|{type:'choose';id:string;choice:string};
const beats=new Map(STORY_BEATS.map(b=>[b.id,b]));
export const emptyResidentMemory=():ResidentMemory=>({version:1,read:[],choices:{}});
export const residentMemoryKey=(employeeId:string)=>`jiudun-resident-stories-v1:${encodeURIComponent(employeeId)}`;
export function storyToken(memory:ResidentMemory,token:string):boolean{
  if(!token.startsWith('choice:'))return memory.read.includes(token);
  const [,id,choice]=token.split(':');
  return choice?memory.choices[id]===choice:!!memory.choices[id];
}
export function storyGate(memory:ResidentMemory,gate?:StoryGate){
  return !gate||((!gate.all||gate.all.every(t=>storyToken(memory,t)))&&(!gate.any||gate.any.some(t=>storyToken(memory,t))));
}
export function storyAvailable(beat:StoryBeat,memory:ResidentMemory){
  return storyGate(memory,beat.gate)&&(!beat.until||!memory.read.includes(beat.until));
}
export function residentBeats(npc:string,memory:ResidentMemory){return STORY_BEATS.filter(b=>b.npc===npc&&storyAvailable(b,memory));}
const afterToken=(beat:StoryBeat)=>`after:${beat.id}`;
function hasAfter(beat:StoryBeat,memory:ResidentMemory){return !!beat.after&&memory.read.includes(STORY_ARCS[beat.arc].ending);}
export function storyWasRead(beat:StoryBeat,memory:ResidentMemory){
  return memory.read.includes(hasAfter(beat,memory)?afterToken(beat):beat.id)&&(!beat.choices||!!memory.choices[beat.id]);
}
export function residentHasNews(npc:string,memory:ResidentMemory){return residentBeats(npc,memory).some(b=>!storyWasRead(b,memory));}
export function advanceResidentStory(memory:ResidentMemory,action:StoryAction):ResidentMemory{
  const beat=beats.get(action.id);
  if(!beat||!storyAvailable(beat,memory))return memory;
  if(action.type==='read'){
    const missing=[beat.id,...hasAfter(beat,memory)?[afterToken(beat)]:[]].filter(id=>!memory.read.includes(id));
    return missing.length?{...memory,read:[...memory.read,...missing]}:memory;
  }
  if(!memory.read.includes(beat.id)||memory.choices[beat.id]||!beat.choices?.some(c=>c.id===action.choice))return memory;
  return {...memory,choices:{...memory.choices,[beat.id]:action.choice}};
}
// Replaying only reachable actions discards unknown, malformed or out-of-order saves.
// A later legitimate prerequisite can still unlock a saved action on the next pass.
export function parseResidentMemory(raw:string|null):ResidentMemory{
  try{
    const value:unknown=JSON.parse(raw||'null');
    if(!value||typeof value!=='object'||!('version'in value)||value.version!==1)return emptyResidentMemory();
    const data=value as {read?:unknown;choices?:unknown},saved=new Set(Array.isArray(data.read)?data.read.filter((s):s is string=>typeof s==='string'):[]);
    const requested=new Set([...saved].filter(s=>beats.has(s)));
    const choices=data.choices&&typeof data.choices==='object'?data.choices as Record<string,unknown>:{};
    let memory=emptyResidentMemory();
    for(let pass=0;pass<STORY_BEATS.length;pass++){
      const before=memory;
      for(const beat of STORY_BEATS){
        // Historical facts stay valid after their visible topic has retired.
        // Do not infer that an updated after-line was read from an old base ID.
        if(!requested.has(beat.id)||!storyGate(memory,beat.gate))continue;
        if(!memory.read.includes(beat.id))memory={...memory,read:[...memory.read,beat.id]};
        const choice=Object.hasOwn(choices,beat.id)?choices[beat.id]:undefined;
        if(typeof choice==='string'&&!memory.choices[beat.id]&&beat.choices?.some(c=>c.id===choice))memory={...memory,choices:{...memory.choices,[beat.id]:choice}};
      }
      if(memory===before)break;
    }
    const after=STORY_BEATS.filter(b=>hasAfter(b,memory)&&memory.read.includes(b.id)&&saved.has(afterToken(b))).map(afterToken);
    return after.length?{...memory,read:[...memory.read,...after]}:memory;
  }catch{return emptyResidentMemory();}
}
export function storyPlan(arc:StoryBeat['arc'],memory:ResidentMemory){
  const id=`${arc}-choice`,choice=memory.choices[id];return STORY_PLANS[id]?.[choice]||'';
}
export function storyLine(beat:StoryBeat,memory:ResidentMemory){
  const choice=beat.choices?.find(c=>c.id===memory.choices[beat.id]);
  if(choice)return choice.reply;
  const finished=memory.read.includes(STORY_ARCS[beat.arc].ending);
  const line=finished&&beat.after?beat.after:beat.line;
  return beat.id===STORY_ARCS[beat.arc].ending?`${line} ${storyPlan(beat.arc,memory)}`:line;
}

export type VoiceField='opening'|'again'|'topic'|'story'|'answer'|'reply'|'secret'|'wish';
export type ResidentStoryStage='initial'|'understood'|'planned';
export function residentStoryStage(arc:StoryBeat['arc'],memory:ResidentMemory):ResidentStoryStage{
  return memory.read.includes(STORY_ARCS[arc].ending)?'planned':memory.read.includes(`${arc}-choice`)?'understood':'initial';
}
// Understanding an explanation and confirming a plan are different moments.
// Every displayed question, response and greeting uses the same stage.
const voice:Record<string,{arc:StoryBeat['arc'];before?:Partial<Record<VoiceField,string>>;understood?:Partial<Record<VoiceField,string>>;after?:Partial<Record<VoiceField,string>>}>={
  'elf-1':{arc:'music',before:{again:'叮，又见面了！借耳朵用一下：开头空两拍，你听着会不会太长？',story:'我给开头空了两拍，麦芽入场就不用赶，小旋的转身也得重新接。谱上圈了半天，还没跟他们当面讲。糟糕，小旋已经去加练了。',answer:'听上去像个临时乐队了',reply:'乐队？连名字都还没有呢。我先把这两拍解释清楚，免得他们以为是我写漏了。'},after:{again:'叮，传话辛苦啦！办法记在谱角上了，这次不会漏看。',topic:'下一次试拍，你准备怎样安排？',story:'先把小旋和麦芽叫到一块儿，照商量的办法试开头。我敲起拍，小旋接转身。要是又卡住，谁都别先滑走——谱子还在我这儿呢。',answer:'记得把改谱的原因也讲讲',reply:'对，差点又只顾着敲。先解释两句，再敲两下。这回顺序记住了。'}},
  'skater-0':{arc:'music',before:{opening:'看我——差一点点！我是小旋。铃铛把音乐放慢了，我这下转身突然不知道该踩哪拍。',story:'会啊。音乐一慢，我就猜是不是自己拖后腿，想练漂亮了再去找铃铛。结果越练越急。麦芽刚才叫我，我都没停稳就滑走了。',answer:'先去问问铃铛为什么改吧',reply:'行，我先停一下。再多转十圈，也猜不出他谱子里在想什么。'},understood:{again:'原来是麦芽的入场！我刚才还在拿自己的转身较劲，白着急一场。',story:'那两拍是给麦芽入场的，不是在嫌我转得慢。我还得找铃铛试开头。麦芽下次叫我，我保证先刹住，别又把话落在身后。',answer:'那下次先站稳了听他说',reply:'知道啦，先刹住。再和铃铛说我哪一下接不上，总比蒙着头一直转强。'},after:{opening:'我是小旋。下次试拍的开头商量好了，现在先把我这一下转身练稳！',again:'来啦！下次试拍有办法了，我先把这一小段练稳。',topic:'下一次试拍，你还会紧张吗？',story:'有一点。下次排练我要盯住开头，等麦芽说完再转。泡泡还约我比谁先站稳——她练完都要问我晃了几下，盯得也太仔细了。',answer:'你也可以让泡泡先等一下',reply:'那不行，比赛归比赛，我还想赢她呢。排练时我会等麦芽，这两件事得分开算。'}},
  'ginger-13':{arc:'music',before:{opening:'一、二、三……等一下。我是麦芽，铃铛留给我的开头两拍，我还想再听一遍。',again:'你来啦。我数到这里就容易急，先停一下，再来。',story:'开头两拍我总想多听一遍。铃铛放慢了，可我还没跟小旋说。她练得那么急，我一喊她，就担心自己又耽误她练习。',answer:'就告诉她，是开头这两拍',reply:'开头这两拍……嗯，这么说就行。我原本在心里排了好长一段，反而开不了口。'},after:{again:'一、二、三……这回先说话，再数拍。差点又反过来了。',topic:'下一次试拍，你准备先说什么？',story:'“开头两拍，我想再听一遍。”就这一句，我先练熟。小旋肯停下来听，我总得把声音说大一点，别又让铃铛替我喊。',answer:'这句话已经很清楚了',reply:'那我就不改了。改来改去又该忘词，明明我是来练拍子的。'}},
  'ginger-8':{arc:'photo',before:{answer:'拍照的人也想留一张吧？',reply:'想……我想问安安。名单只写我负责拍摄，没写站哪。要是有位置，靠边一点就好，中间的灯太亮。',secret:'相册里朋友都拍全了，我只有半顶帽子。想问安安要不要拍我，开口却变成了“今天的光真好”，还顺手替她拍了一张。'},understood:{again:'那一行原来只是分工呀。我正在看相机能放哪里，别一不小心又把我裁掉。',answer:'先挑个你喜欢的位置',reply:'我想靠边，帽子别挡着栗子。相机怎么放，还得和安安对一下，我可不想大家倒数时才跑进画面。',secret:'我给相册空出了一整页，连照片的边框都画了。安安说有我的位置后，我才发现自己一直把这页翻得很快。'},after:{again:'你看这边，围巾边上有一圈暖光。等拍合照时，我想站差不多的位置。',answer:'这次记得把整顶帽子拍进去',reply:'帽子、围巾，还有鞋。让我也挑剔一次构图吧，毕竟难得轮到我站进去。',secret:'那页空白还等着合照。我在页角画了整顶帽子，画完又补了两只鞋，这回可不能只剩一半。'}},
  'girl-3':{arc:'photo',before:{story:'我在名单上写了“奶盖负责拍摄”，还想问她站哪儿，转头就忙着找阿鹿画邀请票了。她刚才只点了点头。糟糕，她不会以为没自己的份吧？',answer:'那就去问问奶盖吧',reply:'我去问问奶盖。先把她想站的位置记下来，这次可不能只写“负责拍摄”四个字。'},after:{again:'回来啦！奶盖的拍法记好了，栗子的位置还得问他自己。',topic:'接下来怎样准备合照？',story:'合照还在准备。我先问奶盖和栗子站哪儿，再摆相机。倒数前我也得找个地方放手——每次都靠奶盖提醒我抓住围巾。',answer:'你也别忙得忘记站进去',reply:'差点忘了，我也在名单上！安排完就把名单收起来，这回不拿着它挡脸。'}},
  'ginger-1':{arc:'cookies',understood:{again:'原来小酥怕长角碰碎！早说呀，我都快跟那只托盘赌气了。',story:'薄荷连歪小熊都能包好，九角星肯定也有办法。小酥怕的是拿起来碰碎。糖霜把薄荷备的纸托带来了，我去找小酥比一下。九个角，一个都不想掰。',answer:'去找糖霜拿宽纸托',reply:'走，拿九角星当尺子比一比。小酥要是再只说“还没摆好”，我可得追问到底哪儿没摆好。'},after:{again:'九个角还在，一个没少！接下来就看我和小酥怎么摆了。',story:'糖霜把纸托带过来了，我想和小酥试着摆一回。他要拿得稳，我要九个角都露出来。还有一件事没谈拢：他到底肯不肯承认它可爱？',answer:'先摆稳，再让他认真看看',reply:'可以。等他看完，记得提醒他别只点评托盘。我想听的是饼干！'}},
  'ginger-7':{arc:'cookies',after:{again:'这回先说：我怕饼干碰碎。好了，解释完再去看托盘，顺序没反。'}},
  'elf-0':{arc:'route',understood:{again:'快逛、慢逛、歇脚……都记下了！不过我现在有三张纸，得请小棠帮我并成一张。',story:'青豆要少绕，冬眠要歇脚，小棠要看得懂。我的星星得挪挪，不能在主路上挤成一团。小绒说，再画下去就像一碗面了。',answer:'主路画清楚，星星放旁边',reply:'对！把这三张纸带给小棠看看。先别折，焦糖已经在背面写了三个点心名字。'},after:{again:'探险搭档！星星先搬到纸边上了，路总算能看清一点。',topic:'新的地图草稿准备怎么画？',story:'小棠准备让青豆和冬眠先试走，小绒再整理草稿。我把想留的惊喜另记一张——纸能多用几张，路可不能让大家多绕几圈。',answer:'那焦糖的甜点名字怎么办？',reply:'先留着当小注！但“热乎乎”不能当箭头。否则大家走到城堡，还得问我饼干在哪儿。'}},
  'elf-3':{arc:'route',after:{again:'我知道——先问一句，你要快逛还是慢逛？这回没抢着带路。'}},
  'ginger-9':{arc:'route',after:{story:'下回和小角散步，我先把本子放口袋。他总在等我写完，等得灯都看了三遍。回来想写他那部分，我会先念给他听，免得他又说“哪有这么夸张”。',answer:'小角愿意让你把这些写进去吗？',reply:'我会问他的。布丁那几页还不给看，我就把书签夹在外头，不能因为自己好奇就翻过去。'}},
};
export function residentVoice(npc:string,field:VoiceField,memory:ResidentMemory,fallback:string){
  const v=voice[npc];if(!v)return fallback;
  const stage=residentStoryStage(v.arc,memory);
  return (stage==='planned'?v.after?.[field]:undefined)
    ??(stage!=='initial'?v.understood?.[field]:undefined)??v.before?.[field]??fallback;
}
export function residentDialogue(npc:string,memory:ResidentMemory):ResidentProfile{
  const p=RESIDENT_CAST[npc];
  const result={...p};
  for(const field of ['opening','again','topic','story','answer','reply','secret','wish'] as const)result[field]=residentVoice(npc,field,memory,p[field]);
  const fact=residentPersonalFact(npc,memory);
  if(fact)result.story=storyLine(fact,memory);
  return result;
}
// These personal stories contain the same complete facts as their festival topic.
// Hearing them through either menu counts, without granting an unseen fact.
const personalFacts:Record<string,string>={'elf-1':'music-bell','skater-0':'music-spin','ginger-13':'music-malt','girl-3':'photo-anna'};
export function residentPersonalFact(npc:string,memory:ResidentMemory){
  const beat=beats.get(personalFacts[npc]);return beat&&storyAvailable(beat,memory)?beat:undefined;
}
