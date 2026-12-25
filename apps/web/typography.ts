export const PARK_FONT='"Carnival Sans", "PingFang SC", "Microsoft YaHei", sans-serif';
// Labels are rasterised by Phaser: load the local face before creating them.
export async function readyParkFont(){
  if(!document.fonts)return;
  await Promise.race([document.fonts.load('500 16px "Carnival Sans"','九吨圣诞游园会').catch(()=>[]),new Promise(resolve=>setTimeout(resolve,2500))]);
}
