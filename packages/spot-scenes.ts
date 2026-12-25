// Coordinates are in the normalized 1200 × 700 painted pair. Each region
// contains one edited EXISTING detail; the same metadata drives hit testing,
// hints, asset preparation, and visual validation.
export const SPOT_SCENES = [
  {id:'room',title:'九吨冬日小屋',differences:[
    {label:'松枝上的蝴蝶结',region:[550,0,135,115]},
    {label:'书桌台灯的灯罩',region:[438,210,85,83]},
    {label:'红靠枕上的花纹',region:[550,397,110,93]},
    {label:'沙发抱枕的格纹',region:[0,395,137,123]},
    {label:'左下礼盒的缎带',region:[0,554,118,146]},
  ]},
  {id:'workshop',title:'圣诞玩具工坊',differences:[
    {label:'中央吊灯的灯罩',region:[543,77,113,75]},
    {label:'右窗帘的流苏',region:[731,237,52,68]},
    {label:'左侧抽屉的把手',region:[281,402,58,32]},
    {label:'桌下玩具鼓的鼓身',region:[590,402,118,87]},
    {label:'高处木马的鞍垫',region:[1100,97,64,63]},
  ]},
  {id:'station',title:'雪夜列车驿站',differences:[
    {label:'左上松枝的缎带',region:[208,8,108,83]},
    {label:'左壁灯的玻璃',region:[411,123,37,72]},
    {label:'火车浮雕的烟羽',region:[548,363,50,45]},
    {label:'右侧行李箱的皮面',region:[1080,365,120,147]},
    {label:'地毯中央的纹样',region:[486,522,228,108]},
  ]},
  {id:'cafe',title:'暖暖可可屋',differences:[
    {label:'遮阳篷的中间条纹',region:[640,59,53,71]},
    {label:'高处瓷壶的花纹',region:[747,130,78,64]},
    {label:'沙发靠垫的图案',region:[187,332,64,72],source:'cafe-repair'},
    {label:'吧台中间的可可豆雕饰',region:[530,382,160,126]},
    {label:'右侧铜壶的圆形浮雕',region:[1083,166,67,79],source:'cafe-repair'},
  ]},
  {id:'greenhouse',title:'冬日玻璃花房',differences:[
    {label:'中央松枝的蝴蝶结',region:[554,23,98,90]},
    {label:'玻璃罩里的小植物',region:[351,283,94,111]},
    {label:'右上吊灯的玻璃',region:[1048,54,70,99]},
    {label:'桌下花盆的颜色',region:[705,404,54,48]},
    {label:'右侧浇水壶的壶嘴',region:[960,410,73,78]},
  ]},
  {id:'observatory',title:'极光观星室',differences:[
    {label:'穹顶飞马的翅膀',region:[289,8,91,80]},
    {label:'桌上台灯的灯罩',region:[326,264,114,68]},
    {label:'左侧小凳子的坐垫',region:[146,398,104,49]},
    {label:'书桌中央的罗盘雕饰',region:[545,404,111,99],source:'observatory-repair'},
    {label:'地毯下缘的月亮',region:[545,614,104,62]},
  ]},
  {id:'music',title:'铃铛音乐小厅',differences:[
    {label:'上方右边的金铃',region:[609,16,58,61]},
    {label:'大提琴的琴孔',region:[92,355,63,105]},
    {label:'琴凳的绒面坐垫',region:[460,431,273,45]},
    {label:'钢琴右边的踏板',region:[610,515,34,37]},
    {label:'架上圆号的喇叭口',region:[1010,244,69,76]},
  ]},
  {id:'bakery',title:'姜饼烘焙坊',differences:[
    {label:'左侧吊灯的灯罩',region:[303,49,105,66]},
    {label:'中央花环的蝴蝶结',region:[596,88,79,83]},
    {label:'第四块悬挂饼干的形状',region:[651,233,43,50]},
    {label:'右侧烤炉里的炉火',region:[1100,214,100,113]},
    {label:'柜门姜饼人的胸前装饰',region:[581,419,49,72]},
  ]},
] as const;

export function spotPoints(scene:number){return SPOT_SCENES[scene].differences.map(({region:[x,y,w,h]})=>({x:(x+w/2)/1200,y:(y+h/2)/700}));}
