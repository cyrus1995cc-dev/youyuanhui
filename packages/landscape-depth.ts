// Occlusion silhouettes traced from the painted terrain, in its 1254px source
// coordinates. Only vegetation/stonework is redrawn above actors; paving stays
// below them. Ground-plane depth is the plant's root or wall's front base.
const scale=4400/1254;
export const LANDSCAPE_DEPTH = [
  {id:'north-garden-fir',base:485,points:[[420,285],[455,270],[481,325],[477,345],[497,372],[480,390],[502,426],[478,447],[494,470],[452,490],[391,468],[379,450],[404,425],[389,404],[409,376],[398,355],[419,330]]},
  {id:'lake-pines',base:520,points:[[775,305],[805,292],[833,340],[824,360],[852,398],[830,412],[850,451],[822,467],[835,495],[800,522],[754,514],[733,488],[749,458],[731,435],[754,409],[744,389],[770,360],[756,343]]},
  {id:'west-plaza-pines',base:665,points:[[339,545],[367,534],[390,576],[381,590],[410,615],[399,634],[418,648],[391,670],[347,664],[319,647],[336,623],[324,609],[346,583],[335,566]]},
  {id:'central-front-planter',base:770,points:[[454,714],[489,715],[522,728],[554,731],[576,741],[574,756],[547,772],[513,767],[480,757],[455,748],[445,732]]},
  {id:'central-front-east-planter',base:762,points:[[655,724],[682,711],[719,709],[748,719],[762,732],[751,748],[725,760],[695,768],[667,760],[649,745]]},
  {id:'south-center-firs',base:1052,points:[[689,840],[720,813],[748,856],[741,877],[778,917],[765,936],[797,982],[773,1000],[789,1022],[763,1054],[719,1056],[677,1031],[659,1010],[682,983],[665,958],[694,926],[679,902],[708,878]]},
  {id:'left-stage-garden',base:900,points:[[412,743],[437,721],[457,753],[450,770],[481,797],[469,818],[493,853],[472,871],[482,892],[442,913],[402,902],[383,881],[399,855],[386,834],[410,806],[398,785],[418,765]]},
].map(p=>({id:p.id,depth:p.base*scale,points:p.points.map(([x,y])=>({x:x*scale,y:y*scale})),bounds:{left:Math.min(...p.points.map(p=>p[0]))*scale,right:Math.max(...p.points.map(p=>p[0]))*scale,top:Math.min(...p.points.map(p=>p[1]))*scale,bottom:Math.max(...p.points.map(p=>p[1]))*scale}}));
