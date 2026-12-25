// Assemble the generated 4x4 cels with one scale and a fixed foot anchor.
// Run from game with Node 24 and ffmpeg. Keep PNG originals in source.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const folder = resolve(root, 'public/assets/tonzong-outfits-v2');
const art = resolve(root, '../source/tonzong-outfits-v2/gestures');
const costumes = ['lantern', 'reindeer', 'scholar', 'ribbon'];
const size = 256;
const mid = values => values.sort((a,b) => a-b)[Math.floor(values.length / 2)];

function ffmpeg(args, input) {
  return execFileSync('ffmpeg', ['-v','error','-y',...args], {
    maxBuffer: 24 * 1024 * 1024, input, windowsHide:true
  });
}

function decode(path) {
  return ffmpeg(['-i',path,'-frames:v','1','-pix_fmt','rgba','-f','rawvideo','pipe:1']);
}

function encode(data, width, height, path, scale) {
  ffmpeg(['-f','rawvideo','-s',width+'x'+height,'-pix_fmt','rgba','-i','pipe:0',
    ...(scale?['-vf','scale='+scale+':-1:flags=lanczos']:[]),
    '-frames:v','1','-quality','88','-compression_level','6',path],data);
}

function bounds(rgba, width, index, name) {
  const cell = width / 4;
  // The two extended wands in the second row reach into the left gutter.
  const edges = name==='scholar' && index>=4 && index<8 ? [0,1,1.96,2.91,4] : [0,1,2,3,4];
  const x0 = Math.round(edges[index % 4] * cell);
  const y0 = Math.round(Math.floor(index / 4) * cell);
  const x1 = Math.round(edges[index % 4 + 1] * cell);
  const y1 = Math.round((Math.floor(index / 4) + 1) * cell);
  const bands = [];
  for (let y = y0; y < y1; y++) {
    const xs = [];
    for (let x = x0; x < x1; x++) {
      if (rgba[(y * width + x) * 4 + 3] >= 140) xs.push(x);
    }
    if (xs.length >= 6) bands.push({y, xs});
  }
  const top = bands[0].y, sole = bands.at(-1).y + 1;
  // Center under the hips. A swinging hand or lifted heel can extend far
  // beyond the planted legs and should never pull the whole sprite around.
  const anchor = mid(bands.filter(b=>b.y>sole-(sole-top)*.20 && b.y<sole-(sole-top)*.09)
    .map(b=>(b.xs[0]+b.xs.at(-1)+1)/2));
  const left = Math.min(...bands.map(b=>b.xs[0]));
  const right = Math.max(...bands.map(b=>b.xs.at(-1)))+1;
  if (top < y0+2 || sole > y1-2 || left < x0+2 || right > x1-2) throw Error('Check gutters at '+index);
  return {x0,y0,x1,y1,top,sole,anchor,left,right};
}

for (const name of costumes) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  const source = name==='scholar' ? resolve(art,'../scholar/gestures-glasses.png') : resolve(art,name+'.png');
  const header = readFileSync(source), width = header.readUInt32BE(16);
  if (width !== header.readUInt32BE(20)) throw Error('Square sheet expected');
  const pixels = decode(source);
  const boxes = Array.from({length:16},(_,i)=>bounds(pixels,width,i,name));
  const scale = 200 / mid(boxes.slice(0,12).map(b=>b.sole-b.top));
  const cell = Math.round(size/scale), stride = cell*4;
  const packed=Buffer.alloc(stride*stride*4);
  boxes.forEach((b,i)=>{
    const xOffset = i%4*cell + Math.round(cell/2-b.anchor);
    const yOffset = Math.floor(i/4)*cell + Math.round(cell*238/256-b.sole);
    if (b.left+xOffset-i%4*cell<3 || b.right+xOffset-i%4*cell>cell-3) throw Error(name+' overhang '+i);
    for(let y=b.y0;y<b.y1;y++)for(let x=b.x0;x<b.x1;x++){
      const src=(y*width+x)*4;
      const alpha=pixels[src+3];
      if(alpha<12)continue;
      const dst=((y+yOffset)*stride+x+xOffset)*4;
      pixels.copy(packed,dst,src,src+4);
    }
  });
  const target = resolve(folder,name,'gestures.webp');
  encode(packed,stride,stride,target,1024);
  const gestures=decode(target), wave=decode(resolve(folder,name,'wave.webp'));
  const preview=Buffer.alloc(size*size*4*4);
  [2,9,11,14].forEach((frame,column)=>{
    for(let y=0;y<size;y++){
      const start=((Math.floor(frame/4)*size+y)*4+frame%4)*size*4;
      (column?gestures:wave).copy(preview,(y*4+column)*size*4,start,start+size*4);
    }
  });
  encode(preview,1024,256,resolve(folder,name,'gestures-preview.webp'),512);
  console.log(name,'scale',scale.toFixed(3),'bytes',readFileSync(target).length);
}
