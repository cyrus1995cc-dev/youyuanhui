// Small encounters reuse established relationships and never resolve a story
// choice for the player. Lines deliberately describe only the current moment.
export const RESIDENT_MOMENTS=[
 {a:'elf-0',b:'ginger-0',line:'松果：这段路也记进地图吧。焦糖：好，名字留给我来取。',gesture:'gift'},
 {a:'elf-1',b:'skater-0',line:'铃铛：这一拍，慢一点试试？小旋：好，我跟着你的节奏。',gesture:'music'},
 {a:'elf-2',b:'reindeer-3',line:'小枝：你看，这边的树影变了。森森：我再记一笔。',gesture:'star'},
 {a:'elf-4',b:'ginger-1',line:'薄荷：这块饼干配细丝带。曲奇：歪一点，也很可爱嘛。',gesture:'gift'},
 {a:'elf-3',b:'girl-0',line:'青豆：先确认箭头，再出发。小棠：嗯，这次你来带路。',gesture:'star'},
 {a:'elf-5',b:'reindeer-0',line:'栗子：我刚才主动问好了。木木：我听见了，慢慢来就很好。',gesture:'star'},
 {a:'ginger-8',b:'girl-3',line:'安安：这次也给你留个位置。奶盖：那我先把相机放好。',gesture:'gift'},
 {a:'ginger-0',b:'ginger-11',line:'糖霜：评语写好了吗？焦糖：温度刚好，笑声加分。',gesture:'gift'},
] as const;
