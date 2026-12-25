// Handwritten, optional local stories. No award or shared-world state is changed.
export type StoryGate={all?:string[];any?:string[]};
export type StoryChoice={id:string;label:string;reply:string};
export type StoryBeat={id:string;arc:StoryArc;npc:string;previousSpeaker?:string;label:string;line:string;gate?:StoryGate;until?:string;choices?:StoryChoice[];links?:string[];after?:string};
export type StoryArc='music'|'photo'|'cookies'|'route';
export const STORY_ARCS:Record<StoryArc,{title:string;ending:string}>={
  music:{title:'那一拍留给谁',ending:'music-plan'},photo:{title:'镜头外的位置',ending:'photo-plan'},
  cookies:{title:'九角星也能上桌',ending:'cookies-plan'},route:{title:'不催人的游园图',ending:'route-plan'},
};
export const STORY_BEATS:StoryBeat[]=[
  {id:'music-bell',arc:'music',npc:'elf-1',label:'出场曲为什么放慢了？',line:'叮——这里空两拍。麦芽入场总要多听一遍，我就把开头放慢了。小旋的转身也得重新接，可我还没跟她讲，她已经跑去加练。你见到她，帮我问问她在急什么？',until:'music-plan',links:['skater-0','ginger-13']},
  {id:'music-spin',arc:'music',npc:'skater-0',label:'今天怎么一直加练？',line:'新谱子慢了，我就想，坏了，是不是最后那个转身拖了后腿？想练好了再去问铃铛，越练越接不上。麦芽刚才叫我，我一着急，连刹车都没刹稳就走了。',until:'music-choice',links:['elf-1','ginger-13']},
  {id:'music-malt',arc:'music',npc:'ginger-13',label:'你刚才想对小旋说什么？',line:'我想说……开头慢下来的那两拍，是给我入场用的。铃铛让我多听一遍，可我怕小旋觉得我耽误她。等她歇口气再讲吧，结果她又滑走了。我这句话还没找到落脚的地方。',until:'music-plan',links:['skater-0','elf-1']},
  {id:'music-choice',arc:'music',npc:'skater-0',label:'下一次碰头，怎么试开头？',line:'麦芽也以为我在怪他？我刚才只想着自己的转身，真没听见。行，下次先停稳了再说。铃铛的开头，我俩该从哪儿试起？',gate:{all:['music-bell','music-spin','music-malt']},until:'music-plan',choices:[
    {id:'count',label:'先一起数拍，再接转身',reply:'好，我先站稳，听麦芽把拍子数完，再接转身。一起出发总比我先滑走强！你见到铃铛，替我问问这个开头能不能试一遍？'},
    {id:'solo',label:'各试一小段，再合到一起',reply:'行！我先给铃铛看哪一下转不过来，也让麦芽试他的入场。别一听开拍就全挤上去。能请你把这个办法告诉铃铛吗？'},
  ],links:['elf-1','ginger-13']},
  {id:'music-plan',arc:'music',npc:'elf-1',label:'小旋想和大家重新碰个拍',line:'叮，收到！下次把小旋和麦芽叫到一块儿，先解释为什么空两拍，再照这个办法试。我把它写在谱角上——上回写背面，翻过去就忘了。',gate:{all:['choice:music-choice']},links:['skater-0','ginger-13']},
  {id:'music-spin-after',arc:'music',npc:'skater-0',label:'下次试拍，你还着急吗？',line:'还有一点急。不过下次先问麦芽准备好没，我再转。泡泡倒好，说我们可以比谁先稳住，连等拍子也要比。我可没答应让她赢啊！',gate:{all:['music-plan']},links:['skater-2','ginger-13']},
  {id:'music-malt-after',arc:'music',npc:'ginger-13',label:'这次准备怎样开口？',line:'我先说“这里还想多听一遍”。就这一句，不在心里排长篇了。悠悠说她可以陪我慢数，我想等下次试拍时也叫上她，得先问问她。',gate:{all:['music-plan']},links:['skater-3','skater-0']},
  {id:'music-cheer',arc:'music',npc:'ginger-5',label:'开园演出，你负责加油？',line:'我负责把欢呼送到市集那头！铃铛却说起拍先别喊。我以为又嫌我嗓门大，泡泡说他是在等麦芽入场。那我得找铃铛问准了，究竟哪一拍能喊？',after:'下次先举手，等大家站稳再喊。还得让铃铛给我个眼神，别光眨眼——上次我以为他眼睛进雪了。泡泡那边还是老规矩，起步安静。',links:['elf-1','skater-2']},
  {id:'music-rival',arc:'music',npc:'skater-2',label:'你和小旋谁更厉害？',line:'她转得好，我起步快，这题可不能只问我。不过这回演出我不计时，先比谁能把别人的一段听完。悠悠说我们连安静都要比赛。她这话，我暂时没法反驳。',after:'下次和小旋比谁先站稳。她等麦芽的时候我不算，那是排练！悠悠想再慢练一圈，我就看完再约她，免得她说我只会催发令。',links:['skater-0','skater-3']},
  {id:'music-slow',arc:'music',npc:'skater-3',label:'慢练的人怎样一起演出？',line:'再试一圈嘛。泡泡想让我快点，我一快就顾不上脚。麦芽倒能陪我从第一拍慢慢数，我们数到哪儿就练到哪儿。他好像有句话没跟小旋说，你去问问他？',after:'麦芽下次想自己开口，我就陪他再数一遍。可可还替我记着火车经过几圈。练累了我也想坐着看一圈——这圈不算练习，别替我记。',links:['ginger-13','skater-2']},
  {id:'music-clock',arc:'music',npc:'ginger-10',label:'演出一定要像火车一样准时吗？',line:'我给铃铛排了张准点表，他往里面加了两个停顿。我问停顿写几点，他笑了，可颂也笑了。行吧，集合时间我能管，曲子里面的时间，还是让他们自己数。',after:'下一次只报集合时间，拍子让铃铛来。悠悠练到第几圈我照常记，她说今天哪圈是在休息，也会补一笔，不然数据不准。',links:['elf-1','ginger-3']},
  {id:'photo-anna',arc:'photo',npc:'girl-3',label:'开园合照的名单写好了吗？',line:'名单上这行“奶盖负责拍摄”是我写的。我还想问她愿意站哪里，一转头又忙着找阿鹿画邀请票。奶盖看完只点头，她不会以为自己只能站在相机后面吧？',until:'photo-plan',links:['ginger-8','reindeer-1','elf-5']},
  {id:'photo-camera',arc:'photo',npc:'ginger-8',label:'合照里也有你的位置吗？',line:'名单上写我负责拍摄。嗯，灯的位置我都看好了。只是……偶尔也想有张拍全的自己，又怕问了安安，像是不肯帮忙。栗子也站在镜头外，我都没好意思先问他。',until:'photo-choice',links:['girl-3','elf-5','reindeer-0']},
  {id:'photo-chestnut',arc:'photo',npc:'elf-5',label:'你想站进合照吗？',line:'想站进去。我刚才又退了半步，怕挡着奶盖取景。木木说先别退，问一句就知道了。可奶盖自己也站在外面……那我该先问她站哪，还是问我能不能站？',until:'photo-plan',links:['ginger-8','reindeer-0']},
  {id:'photo-choice',arc:'photo',npc:'ginger-8',label:'相机怎么放，你也能入镜？',line:'原来“负责拍摄”只是分工呀。栗子也想拍，那我就选个靠边的位置，帽子别挡着他。相机这边，你帮我想想，怎样安排不至于倒数时满场跑？',gate:{all:['photo-anna','photo-camera','photo-chestnut']},until:'photo-plan',choices:[
    {id:'timer',label:'放稳相机，定时一起拍',reply:'我想试这个。先把相机放稳，挑好位置，再倒数。安安得帮忙看一下画面，别又只拍到我半顶帽子。你帮我跟她说一声？'},
    {id:'extra',label:'你先拍，再请安安替你拍',reply:'这个我更熟。我先拍大家，再请安安拍我和愿意留下的朋友。栗子要是想一起就问问他，别替他答应。能把这个办法告诉安安吗？'},
  ],links:['girl-3','elf-5']},
  {id:'photo-plan',arc:'photo',npc:'girl-3',label:'奶盖选好了合照的办法',line:'好，我先找奶盖和栗子认一下位置，再摆相机。邀请票上也让阿鹿留一格给大家自己填。我连奶盖的名字都写了两遍，偏偏没把“你也来拍”当面讲出来。',gate:{all:['choice:photo-choice']},links:['ginger-8','elf-5','reindeer-1']},
  {id:'photo-camera-after',arc:'photo',npc:'ginger-8',label:'这次相册准备留哪一页？',line:'相册留了一页，这次要放完整的一张。我想问栗子愿不愿意站旁边，帽子和鞋都得拍进去。等照片拍好，小绒说还想看看我会选什么边框。',gate:{all:['photo-plan']},links:['elf-5','girl-2']},
  {id:'photo-chestnut-after',arc:'photo',npc:'elf-5',label:'这次想自己选位置吗？',line:'我想靠边，能看见木木就好。我会自己跟安安讲，木木只陪我过去。甜甜说她也要试着说一句“我喜欢这个”，我们约好下次见面检查谁先说出来。',gate:{all:['photo-plan']},links:['ginger-8','ginger-12']},
  {id:'photo-wood',arc:'photo',npc:'reindeer-0',label:'栗子还在犹豫，你怎么办？',line:'陪他站一会儿。他想拍，就自己跟安安说。我不替他报名字。安安怕漏下人，问得有点快，我会跟她讲，让栗子想一想。',after:'栗子在练“我想站这儿”。我陪他走过去就好。他要是卡住，我就等一会儿，别抢着替他说完。其实那句话，我也跟着练了两遍。',links:['elf-5','girl-3']},
  {id:'photo-ticket',arc:'photo',npc:'reindeer-1',label:'邀请票为什么有一格空白？',line:'这一格给收票的人自己填位置。安安说名字别漏，糖霜说字太多了。我留的小星星也被她圈起来了——我们还在谈，到底删字还是删星星。',after:'我想把“站哪里，由你选”放正面。糖霜答应留下那颗星，我就删掉绕了三圈的说明。布丁那张得亲手给他，背面我还想多画一点。',links:['girl-3','ginger-11','ginger-4']},
  {id:'photo-album',arc:'photo',npc:'ginger-4',label:'每一张小票都能写进故事吗？',line:'阿鹿的票当然收好。太妃想把我的收藏写进故事，我还没答应。有几张纸条我只想自己看，冬眠从不问里面写什么，就坐旁边等我翻完。',after:'新邀请票会收进册子，旧纸条还是夹在里面。我准备跟太妃说，那几页先不讲。他要是好奇，我可以给他看封面——封面还是我贴得最整齐的地方。',links:['ginger-9','reindeer-5','reindeer-1']},
  {id:'photo-art',arc:'photo',npc:'girl-2',label:'照片和画，谁更像朋友？',line:'奶盖拍光，我爱画没说完的表情。上回画同一个背影，她嫌我留得太空，我嫌她拍得太清。最后一人做一张，谁也别拿橡皮擦改对方的。松果的地图倒是有地方让我留白。',after:'我想画奶盖按快门前犹豫的样子，得先问她愿不愿意。她要是只肯给我画帽子也行，那我就画一顶特别大的，留整张纸给它。',links:['ginger-8','elf-0','reindeer-3']},
  {id:'cookies-cookie',arc:'cookies',npc:'ginger-1',label:'九角星饼干怎么没上托盘？',line:'九角星，我特意多捏了几个角！小酥把它搁到一边，说托盘没摆好。我听着就像嫌它歪。焦糖当然说好看，他连烤焦的边都能夸。我还是想听小酥亲口说。',until:'cookies-choice',links:['ginger-7','ginger-0','ginger-11']},
  {id:'cookies-neat',arc:'cookies',npc:'ginger-7',label:'为什么先把九角星放在旁边？',line:'不是嫌它歪！看，长角都伸出托盘了，拿的时候一碰就断。我刚才只说“没摆好”，曲奇扭头就走。糖霜提醒我，标签得写拿法，我也该把后半句说完。你要看纸托，可以找她。',until:'cookies-plan',links:['ginger-1','ginger-11']},
  {id:'cookies-ribbon',arc:'cookies',npc:'ginger-11',previousSpeaker:'elf-4',label:'九角星该用哪种纸托？',line:'薄荷留了宽窄两种纸托，请我带来。要保住九个角，先用宽的试试吧。我会在标签上写清楚从哪边拿，剩下的让曲奇和小酥一起试。',after:'宽的、窄的纸托都在我这儿，等曲奇和小酥来试。标签我只写拿法，省得大家读了半天，还是一把捏在长角上。',links:['ginger-1','ginger-7']},
  {id:'cookies-choice',arc:'cookies',npc:'ginger-1',label:'保留九个角，怎么摆得稳？',line:'怕碰碎就早说嘛！那是我误会了。可九个角不能少，这是九吨的星星。糖霜把纸托带来了，我们拿什么办法跟小酥试一回？',gate:{all:['cookies-cookie','cookies-neat','cookies-ribbon']},until:'cookies-plan',choices:[
    {id:'two',label:'分成两盘，写清怎么拿',reply:'行，一盘九角星，一盘小方块，各留够位置。让小酥看看哪边要垫纸托，别光盯着我多出来的角。你帮我叫他来商量？'},
    {id:'blind',label:'先不报名字，请朋友试吃',reply:'好啊，先不说谁烤的，只问味道和好不好拿。可别弄成投票淘汰九角星！你问问小酥，愿不愿意一起备这场小试吃？'},
  ],links:['ginger-7','ginger-12']},
  {id:'cookies-plan',arc:'cookies',npc:'ginger-7',label:'曲奇想保留九个角，也想听你说',line:'那就一起试。先声明，我怕的是碰碎，没让她掰掉角。我会把托盘空出来，请糖霜把纸托拿过来。曲奇要是又问可不可爱……先把饼干放稳，我再看。',gate:{all:['choice:cookies-choice']},links:['ginger-1','ginger-11']},
  {id:'cookies-cookie-after',arc:'cookies',npc:'ginger-1',label:'你们还会比谁的点心更好吗？',line:'当然要比！我想让小酥承认九角星可爱，他想让我拿饼干别只捏最尖的角。两件事都能谈。不过下回他皱眉，我得问一句到底在看我，还是看托盘。',gate:{all:['cookies-plan']},links:['ginger-7','ginger-0']},
  {id:'cookies-cocoa',arc:'cookies',npc:'ginger-0',label:'你的试吃评价可靠吗？',line:'曲奇做的我都爱夸，这点糖霜已经记了三次。她说评语得有甜度、口感，不能全是“我朋友真棒”。好，我重写。不过麦芽问的只有一句：排练后有热的喝吗？',after:'下一次先写甜度，再写脆不脆，最后一栏才许写曲奇的名字。糖霜订的规矩。我的朋友评语也不扔，单独留一页，反正纸还有。',links:['ginger-1','ginger-11','ginger-13']},
  {id:'cookies-label',arc:'cookies',npc:'ginger-11',label:'小卡片也能让大家少误会吗？',line:'薄荷要写“轻拿长角”，我赞成，四个字够了。阿鹿在卡边画星星，又添了一圈花。我俩得分清这是点心卡还是邀请函，冬眠看见长篇说明已经开始揉眼睛了。',after:'点心卡写名字和拿法，邀请票留填位置的空格。阿鹿的星星保住了，我的长说明没保住。删完一看，倒真比原来清楚。',links:['elf-4','reindeer-1','reindeer-5']},
  {id:'cookies-magic',arc:'cookies',npc:'ginger-6',label:'你的魔术道具怎么跑到点心桌上了？',line:'见证奇迹——先别吃！那颗是道具，刚才差点混进曲奇的盘子，已经收口袋了。她让我以后单独装袋。奶糖负责鼓掌，茸茸负责看穿，但得等我演完再看穿。',after:'道具装好小袋，曲奇来检查，茸茸坐前排。奶糖得等我把结尾说完才鼓掌，否则一喊，我又忘了糖藏在哪只手。你要看也先别说破。',links:['ginger-1','ginger-5','reindeer-2']},
  {id:'cookies-observer',arc:'cookies',npc:'reindeer-2',label:'观察细节会不会让人紧张？',line:'小酥问长角怎么拿，我比了两个手势，他以为我要挑毛病。我只是手痒想解题。得先问他要不要试，跟猜糖豆的魔术一样，开头不能抢在他前面。',after:'下回小酥想试拿法我再伸手，别吓得他以为我要掰饼干。糖豆的魔术可以猜，但要演完再猜。他特意在这条下面画了三道线，我记住了。',links:['ginger-7','ginger-6']},
  {id:'cookies-new',arc:'cookies',npc:'ginger-12',label:'第一次试吃也需要勇气吗？',line:'曲奇问我喜欢哪块，我又想说“都可以”。朵朵就指着两盘问，喜欢脆的还是软的？这样我会选。栗子说他也怕答错，我俩准备先练习把自己的那一块说出来。',after:'下次我就说“我喜欢脆一点的”。这一句先练好，不加“不过都可以”。栗子也要练，我俩约好见面先问好，再检查谁又把答案吞回去了。',links:['girl-4','elf-5','ginger-1']},
  {id:'cookies-coach',arc:'cookies',npc:'girl-4',label:'你会替甜甜选哪块点心？',line:'我不替她选。我会问脆一点还是软一点，这种问题她答得出来。小酥还想列三条推荐，我说先留着，甜甜一看见三条，就又要认真半天。',after:'下一次让甜甜自己挑，我负责拿纸托。泡泡那边可不能这样问，她会说两盘都要，还要加一轮比赛。陪这两个朋友，我得带两套办法。',links:['ginger-7','ginger-12','skater-2']},
  {id:'route-map',arc:'route',npc:'elf-0',label:'惊喜地图是不是绕得太远？',line:'我把亮灯的角落全圈成星星了，青豆照着一走，说怎么又回来了？小绒愿意画，可她问这张图是给人看全，还是给人走顺。我看着这颗星也舍不得，那颗也舍不得。',until:'route-choice',links:['elf-3','girl-0','girl-2']},
  {id:'route-fast',arc:'route',npc:'elf-3',label:'最快的路线就最好吗？',line:'我知道最快的路——这次真的看过箭头！想带大家直奔演出，小角却说他和太妃要慢走。小棠让我先问大家去哪，别一张嘴就“跟我来”。我刚才差点又喊了。',until:'route-plan',links:['girl-0','reindeer-4','elf-0']},
  {id:'route-sign',arc:'route',npc:'girl-0',label:'你会怎样整理这张游园图？',line:'松果的星星挤在一块，青豆的箭头从中间穿过去，第一次来哪看得懂。冬眠还要找歇脚处。我得先把主路理清，安安那种大伙一起集合的办法，不能画满整张图。',until:'route-plan',links:['reindeer-5','elf-0','girl-3']},
  {id:'route-rest',arc:'route',npc:'reindeer-5',label:'不去挤演出，也算参加吗？',line:'算。我想找个不挡路、还能看见灯的地方坐会儿，小棠已经记下了。暖暖比我更该歇，她还在问我冷不冷。你碰见她，就问她想去哪儿，别又给她派一条围巾。',until:'route-plan',links:['girl-0','girl-1']},
  {id:'route-choice',arc:'route',npc:'elf-0',label:'这张图怎样画，才不会绕晕？',line:'我数清了：青豆要快，冬眠要歇脚，小棠要看得懂。小绒说再塞字，图就成毛线球了。你帮我挑个画法，我拿去给小棠看？星星我先挪纸边上。',gate:{all:['route-map','route-fast','route-sign','route-rest']},until:'route-plan',choices:[
    {id:'split',label:'分快逛、慢逛两条路线',reply:'好！快逛把箭头画清，慢逛再看灯和小惊喜。两条别交叉成麻花，得请小棠把关。你帮我拿去问问她？'},
    {id:'stops',label:'一条主路，另标歇脚和绕逛点',reply:'行，主路先画直观，歇脚和绕逛点放旁边。小绒总算不用拿一根线画完全园了。能把这张提议带给小棠看看吗？'},
  ],links:['girl-0','girl-2']},
  {id:'route-plan',arc:'route',npc:'girl-0',label:'松果有了新的画图提议',line:'我记下了，下一次先请青豆和冬眠各试走一遍，看看哪里还要改，再给小绒整理草稿。安安的集合点也要说准，歇够再会合，总比大家站在岔口找人强。',gate:{all:['choice:route-choice']},links:['elf-0','elf-3','reindeer-5']},
  {id:'route-map-after',arc:'route',npc:'elf-0',label:'舍得删掉地图上的星星了吗？',line:'星星先搬到草稿边上，一颗也没扔。等青豆和冬眠试走，再看怎么添回去。焦糖还想给每站起点心名，我得盯着他，不能把所有箭头都写成“热乎乎”。',gate:{all:['route-plan']},links:['girl-2','ginger-0']},
  {id:'route-fast-after',arc:'route',npc:'elf-3',label:'这次你准备怎么带路？',line:'先问你快逛还是慢逛，再看箭头。小角想和太妃一起走，我就告诉他们在哪会合。至于太妃要记多久，得问他的小本子——那个可不归向导管。',gate:{all:['route-plan']},links:['reindeer-4','ginger-9']},
  {id:'route-rest-after',arc:'route',npc:'reindeer-5',label:'休息的人会不会错过朋友？',line:'错过这一段，下段再见。小棠把歇脚写进计划，我不用边走边解释了。布丁说想带小册子来坐会儿，我给他留旁边。册子归他翻，灯归我看。',gate:{all:['route-plan']},links:['ginger-4','girl-1']},
  {id:'route-tree',arc:'route',npc:'elf-2',label:'树也能当路标吗？',line:'松果想把“歪帽子”画进地图，我挺高兴，可第一次来的人哪知道它是树。森森说先画枝条轮廓。你看这儿，顶上向左弯的那枝，认这个比认名字快。',after:'我准备选两棵轮廓明显的给小绒画，名字小小写在边上。歪帽子不能当唯一的路标，可我也舍不得让它连名字都没有。',links:['elf-0','reindeer-3','girl-2']},
  {id:'route-shadow',arc:'route',npc:'reindeer-3',label:'用树影认路可靠吗？',line:'小绒说影子会挪，不能拿来当箭头。确实，刚画完就长了。树的轮廓留在地图上，影子我另外画。肉桂要看，阿鹿也想印在票背面，我得多留两张纸。',after:'地图用树的轮廓，影子留在画里。阿鹿还想做张树影小票，我会先问布丁收不收；他的小册子已经鼓起来，可别让他为了收一张票又换本子。',links:['girl-2','elf-2','ginger-2','reindeer-1']},
  {id:'route-wait',arc:'route',npc:'reindeer-4',label:'等朋友会不会耽误行程？',line:'青豆怕赶不上，我想陪太妃看完这段灯。他写东西一低头，走着走着就落后。木木说不如先问他要不要一起走。我也是，站这儿等半天，却还没开口邀他。',after:'下次先问太妃要不要结伴，再跟青豆说在哪会合。小本子能不能先收起来，我也会当面问。总说“顺手等一下”，他可能真以为我只是没事站着。',links:['elf-3','reindeer-0','ginger-9']},
  {id:'route-notes',arc:'route',npc:'ginger-9',label:'故事一定要把每件小事都写下来吗？',line:'后来呢……你看，我一聊就想记。肉桂让我留空白，布丁的几页又不肯公开，那几页当然不写。小角约我不带本子走一趟，我都答应了，手还在摸口袋。',after:'下次先陪小角走，回来再记我看见的。布丁那几页夹着不动，肉桂没写完的诗也不给他续。他上次说我续的那句，听着像节目单。',links:['ginger-2','ginger-4','reindeer-4']},
  {id:'route-morning',arc:'route',npc:'ginger-3',label:'守时的人也能慢慢逛吗？',line:'可可想给散步列时刻表。我说见面准时就行，看灯不用也掐表。飞絮还想早到给我惊喜。别告诉她我知道了，我会按时到，看看她这回能不能先找到围巾。',after:'我准时到，快慢见面再说。飞絮爱晚灯，我爱早雪，可以分两次看。她要再说围巾找不着，我就提醒她昨晚答应放哪儿了。',links:['ginger-10','skater-1']},
  {id:'route-scarf',arc:'route',npc:'skater-1',label:'看灯和等朋友，怎样都顾上？',line:'暖暖把围巾补得好亮，可颂远远就能认出我。结果我一抬头看灯，又忘了时间。下次得提前到，让可颂选第一段路，我先不跟灯跑。',after:'下次先看约定时间，提前到路口，再慢慢看灯。围巾我今晚就放好。可颂要是问怎么这么早，我可得装得自然点，不能先把惊喜讲出来。',links:['ginger-3','girl-1']},
  {id:'route-warm',arc:'route',npc:'girl-1',label:'这次散步也给自己留时间了吗？',line:'飞絮的围巾补好了，我刚想再添两针，冬眠问还不歇？肉桂也递了半句诗过来。先等等，我得把针收进盒子，别说着说着又开工。然后再选去看灯，还是坐一会儿。',after:'下一次散步不带针线盒。冬眠想坐就坐，我想看灯就去，围巾掉了一针明天也能补。肉桂如果又来半句诗，倒可以边走边听。',links:['reindeer-5','ginger-2','skater-1']},
  {id:'route-poem',arc:'route',npc:'ginger-2',label:'演出介绍词为什么还没写完？',line:'太妃想把每位朋友的来历都写进演出介绍，我写两句就想停。他说没讲完，我说后面留给大家自己聊。森森画的树影刚给我一点灵感，暖暖说这句值得留下。删哪句，还真难。',after:'介绍词先留一句，其他故事让大家路上慢慢听。太妃还想加一段，我把纸递给他另一面。这回一人一面，先别互相划掉。',links:['ginger-9','reindeer-3','girl-1']},
  {id:'cross-photo-music',arc:'music',npc:'elf-1',label:'你也想请奶盖来听试拍？',line:'奶盖总在找光的位置，我想请她下次来听试拍，站哪儿她自己挑。她选拍照办法时那么认真，让我想起麦芽起拍前要多听一遍。叮——我这次会先问准备好没，再敲。',gate:{all:['music-plan','photo-plan']},links:['ginger-8','girl-3']},
  {id:'cross-ticket-label',arc:'cookies',npc:'ginger-11',label:'阿鹿的星星，最后留下了吗？',line:'留下了，邀请票上一颗，点心标签上不画。阿鹿不太服气，后来发现不画星星也能多留一格写拿法。我俩总算没把邀请函贴到饼干盘上。',gate:{all:['cookies-plan','photo-plan']},links:['reindeer-1','elf-4']},
  {id:'cross-route-photo',arc:'route',npc:'girl-0',label:'歇脚的人，怎么赶上合照？',line:'我准备和安安把会合的地方说准，冬眠歇够了再过去。合照那边奶盖会先问谁要拍。我可不想一边指路，一边拿着名单沿路找帽子。',gate:{all:['route-plan','photo-plan']},links:['girl-3','reindeer-5','ginger-8']},
  {id:'cross-cocoa-break',arc:'cookies',npc:'ginger-0',label:'下次排练，你准备什么热饮？',line:'给麦芽留杯热的，给曲奇也留一杯。至于甜度，我得先问，不能因为自己爱甜就加满。品鉴单收起来，这次请客，谁也不用喝完还帮我写评语。',gate:{all:['cookies-plan','music-plan']},links:['ginger-13','ginger-1']},
  {id:'encore',arc:'photo',npc:'girl-3',label:'筹备清单还剩哪些事？',line:'剩的可不少：铃铛要试拍，奶盖要摆相机，曲奇还在护着九个角，松果那张图还等试走。我把清单收好了。等他们忙完再拍合照，别拍成每个人手里都抱着一摞纸。',gate:{all:['music-plan','photo-plan','cookies-plan','route-plan']},links:['elf-1','ginger-1','elf-0']},
];

// Choice-specific follow-ups are used both on the confirmation and on return visits.
export const STORY_PLANS:Record<string,Record<string,string>>={
  'music-choice':{count:'下次准备先一起数拍，再接小旋的转身。麦芽起拍前可以多听一遍。',solo:'下次先各试一小段，把各自难住的地方讲清楚，再合起来。'},
  'photo-choice':{timer:'奶盖想先放稳相机，选好位置，再用定时拍摄一起入镜。',extra:'奶盖想先认真给大家拍照，再请安安替她和愿意入镜的朋友另留一张。'},
  'cookies-choice':{two:'准备分两盘留位，写清拿取方法，九角星和小方块都保留。',blind:'准备邀请几位朋友做一次小试吃，先不署名，只问口味和好不好拿，再一起摆盘。'},
  'route-choice':{split:'草稿准备分快逛和慢逛两条读图路线，再请朋友试走。',stops:'草稿准备保留一条清楚主线，另外标出休息和绕逛点，再请朋友试走。'},
};
