// A request can stay pending without firing an error (e.g. a dropped Wi-Fi).
// Bound decoding as well as downloading so every loading screen can recover.
export function decodeImage(src:string,timeout=15000,signal?:AbortSignal):Promise<HTMLImageElement>{
 const image=new Image();image.decoding='async';image.src=src;
 return new Promise((resolve,reject)=>{
  let settled=false;
  const clean=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);};
  const abort=()=>{if(settled)return;settled=true;clean();image.src='';reject(new DOMException('Image loading cancelled','AbortError'));};
  const timer=setTimeout(()=>{if(settled)return;settled=true;clean();image.src='';reject(new Error('图片加载超时，请检查网络后重试。'));},timeout);
  if(signal?.aborted){abort();return;}signal?.addEventListener('abort',abort,{once:true});
  image.decode().then(()=>{if(settled)return;settled=true;clean();resolve(image);},error=>{if(settled)return;settled=true;clean();reject(error);});
 });
}
