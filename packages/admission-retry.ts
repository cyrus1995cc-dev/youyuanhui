/** Retry only brief transport/gateway failures, and spread retries so the
 * entire arrival wave cannot hit the front door a second time together. */
export async function retryAdmission<T>(run:()=>Promise<T>,transient:(error:unknown)=>boolean,onRetry?:()=>void):Promise<T>{
 try{return await run();}catch(error){
  if(!transient(error))throw error;
  onRetry?.();
  await new Promise(resolve=>setTimeout(resolve,500+Math.random()*1150));
  return run();
 }
}

export function transientAdmissionStatus(status:number){
 return status===0||status===502||status===503||status===504;
}

export function transientRoomJoin(error:unknown){
 if(!(error instanceof Error))return false;
 const code=(error as Error&{code?:number|string}).code;
 return typeof code==='number'?(code===1006||transientAdmissionStatus(code)):
  code==='ECONNREFUSED'||code==='ECONNRESET'||code==='UND_ERR_SOCKET'||
  error.name==='MatchMakeError'&&code===undefined&&(!error.message||/fetch|network|load failed/i.test(error.message));
}
