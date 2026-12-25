export const GREETING_MAX_LENGTH=24;
export const GREETING_COOLDOWN_MS=5000;
export const GREETING_RADIUS=600;
export const GREETINGS=[
 {id:'wave',text:'嗨，一起逛逛！',label:'一起逛逛',note:'找个伴，慢慢走'},
 {id:'heart',text:'双旦快乐',label:'双旦快乐',note:'送你一份节日心意'},
 {id:'clap',text:'太棒啦！',label:'太棒啦',note:'为身边的好运喝彩'},
 {id:'gift',text:'好运接住！',label:'好运接住',note:'下一份惊喜属于你'},
] as const;
export type GreetingRequest=typeof GREETINGS[number]['id']|{text:string};
export type GreetingMessage={id:string;name:string;value:string;text?:string};
const segmenter=new Intl.Segmenter('zh-CN',{granularity:'grapheme'});
export function greetingLength(text:string){return Array.from(segmenter.segment(text)).length;}
export function greetingPreview(text:string,measure:(text:string)=>number,width=144){
 const lines:string[]=[''];let truncated=false;
 for(const {segment}of segmenter.segment(text)){
  const last=lines.length-1;if(measure(lines[last]+segment)<=width){lines[last]+=segment;continue;}
  if(lines.length<2){lines.push(segment);continue;}
  truncated=true;const parts=Array.from(segmenter.segment(lines[last]),p=>p.segment);
  while(parts.length&&measure(parts.join('')+'…')>width)parts.pop();lines[last]=parts.join('')+'…';break;
 }
 return {text:lines.join('\n'),truncated};
}
export function greetingText(value:unknown):{value:string;text:string}|null{
 if(typeof value==='string'){const preset=GREETINGS.find(p=>p.id===value);return preset?{value:preset.id,text:preset.text}:null;}
 if(!value||typeof value!=='object'||!('text' in value)||typeof value.text!=='string'||value.text.length>256)return null;
 const text=value.text.normalize('NFC').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();
 return text&&greetingLength(text)<=GREETING_MAX_LENGTH?{value:'custom',text}:null;
}
