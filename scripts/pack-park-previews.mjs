// node --import tsx scripts/pack-park-previews.mjs
// Make compact, frame-aligned copies of the existing art. Originals stay intact.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {COSTUMES,costumeTexture,costumeAsset} from '../packages/costumes.ts';
import {parkAsset} from '../apps/web/park-architecture-art.ts';
import {STALL_HOSTS} from '../apps/web/stall-hosts.ts';
import {RESIDENT_ART_GROUPS,RESIDENT_ART_FRAME,RESIDENT_ART_PATH} from '../apps/web/resident-roster.ts';
import {ICE_SKATING_KINDS} from '../apps/web/ice-skating.ts';
import {BAND_KINDS,RENEWAL_ASSET} from '../apps/web/park-renewal-layout.ts';
import {PARK_BUILDINGS} from '../packages/park.ts';

const root=resolve(import.meta.dirname,'..');
const out=resolve(root,'public/assets/park-entry-v1');
mkdirSync(out,{recursive:true});
const files=[];
const options={windowsHide:true,maxBuffer:32*1024*1024};
function sourceFile(url){
  const own=resolve(root,'public/.'+url);
  return existsSync(own)?own:resolve(root,'../../christmas-carnival/public/.'+url);
}
function convert(args,input){
  return execFileSync('ffmpeg',['-v','error','-y',...args],{...options,input});
}
function add(key,url,size,frame=0){
  const file=sourceFile(url);
  const dims=execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=p=0',file],options);
  const [width,height]=String(dims).trim().split(',').map(Number);
  if(!width||!height||(frame&&(width%frame||height%frame)))throw Error('Bad dimensions: '+url);
  const scale=Math.min(1,size/(frame||Math.max(width,height)));
  const w=Math.round(width*scale),h=Math.round(height*scale);
  files.push({key,url,frame,width,height,w,h});
}
for(const {texture} of PARK_BUILDINGS) add(texture,parkAsset(texture),texture==='castle'?384:260);
for(const key of ['ferris-wheel','ferris-stand','ferris-cabin','carousel-base','carousel-canopy','carousel-horse','carousel-column','bench']){
  add(key,parkAsset(key),key==='ferris-wheel'?320:200);
}
add('winter-ice-rink','/assets/remake-v2/rink.webp',320);
add('park-station',RENEWAL_ASSET+'station.webp',144);
add('park-north-snow-mountains-v1','/assets/remake-v3/north-snow-mountains-v1.webp',480);
for(const {id,key,asset} of STALL_HOSTS){
  for(const part of ['idle','wave']) add(key+'-'+part,asset+id+'-'+part+'.webp',40,256);
}
for(const key of BAND_KINDS)add('band-'+key,RENEWAL_ASSET+'band-'+key+'.webp',40,256);
for(const kind of ICE_SKATING_KINDS)add('ice-skating-'+kind,'/assets/ice-skating-v1/'+kind+'-skate.webp',40,256);
// Four residents used to share a 60-frame sheet. Retain all 15 full-size
// frames per resident without downloading the three unrelated neighbours.
// Releases already contain these split sheets and need no authoring masters.
for(const [group,ids] of Object.entries(RESIDENT_ART_GROUPS)){
  const master=sourceFile(RESIDENT_ART_PATH+group+'.webp');
  for(const [index,id] of ids.entries()){
    const url=RESIDENT_ART_PATH+id+'-steps.webp';
    if(existsSync(master)){
      const h=3*RESIDENT_ART_FRAME;
      convert(['-i',master,'-vf','crop=iw:'+h+':0:'+h*index,'-quality','95','-compression_level','6',resolve(root,'public/.'+url)]);
    }
    add('resident-cast-'+id,url,36,RESIDENT_ART_FRAME);
  }
}
for(const index of COSTUMES.keys()){
  for(const part of ['idle','walk','wave','cocoa','skate']){
    add(costumeTexture(index,part),costumeAsset(index,part),40,256);
  }
}
// Reuse rows of similar height. Two transparent pixels separate the sheets.
const width=2048,rows=[],items={};
let height=0;
for(const {key,w,h,...info} of files.sort((a,b)=>b.h-a.h)){
  let row=rows.find(row=>row.x+w<=width);
  if(!row){
    row={x:0,y:height};
    rows.push(row);
    height+=h+2;
  }
  items[key]={x:row.x,y:row.y,w,h,...info};
  row.x+=w+2;
}
if(height>2048)throw Error('Exceeds mobile atlas size: '+height);
const pixels=Buffer.alloc(width*height*4);
for(const {x,y,w,h,url} of Object.values(items)){
  const raw=convert(['-i',sourceFile(url),'-vf','scale='+w+':'+h+':flags=lanczos','-frames:v','1','-pix_fmt','rgba','-f','rawvideo','pipe:1']);
  if(raw.length!==w*h*4)throw Error(url);
  for(let n=0;n<h;n++)raw.copy(pixels,((n+y)*width+x)*4,n*w*4,(n+1)*w*4);
}
const atlas=resolve(out,'preview.webp');
convert(['-f','rawvideo','-s',width+'x'+height,'-pix_fmt','rgba','-i','pipe:0','-frames:v','1','-quality','63','-compression_level','6',atlas],pixels);
const version=createHash('sha256').update(readFileSync(atlas)).digest('hex').slice(0,12);
writeFileSync(resolve(root,'apps/web/park-previews.json'),JSON.stringify({version,items},null,2)+'\n');
console.log({width,height,bytes:readFileSync(atlas).length,count:files.length});
// Retain sufficient texels for the tiny cart, including high-density displays.
for(const [name,url,size,quality] of [['cart',parkAsset('cart'),400,88],['ground','/assets/remake-v3/ground-wide-v1.webp',896,68]]){
  const path=resolve(out,name+'.webp');
  convert(['-i',sourceFile(url),'-frames:v','1','-vf','scale='+size+':-2:flags=lanczos','-quality',String(quality),path]);
  console.log(name,readFileSync(path).length);
}
