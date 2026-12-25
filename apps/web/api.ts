import {gameRulesVersion} from '../../packages/rules.ts';
import {retryAdmission,transientAdmissionStatus} from '../../packages/admission-retry.ts';
import type { Challenge, EventInfo, GameId, Profile, Action,GiftDraw,DropResult,RoundRecord } from '../../packages/protocol.ts';
const sessionKey='jiudun-carnival-remake-session';
let token='';
// Some embedded browsers reject access to the storage object itself.
try {token=localStorage.getItem(sessionKey)||'';} catch {}
export function getToken() { return token; }
export function setToken(value:string) {
  const previous=token;
  token=value;
  try {
    if(value)localStorage.setItem(sessionKey,value);
    // A 401 for this tab must not erase a newer login from another tab.
    else if(localStorage.getItem(sessionKey)===previous)localStorage.removeItem(sessionKey);
  } catch { /* The current page keeps its in-memory session. */ }
}
export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); this.name = 'ApiError'; }
}
// Older embedded browsers support AbortController but lack AbortSignal.timeout.
// Keep the deadline active while reading the response body, too.
export async function fetchJson(url:string, options:RequestInit, timeoutMs:number) {
  const fallback=typeof AbortSignal.timeout==='function'?null:new AbortController();
  const signal=fallback?.signal??AbortSignal.timeout(timeoutMs);
  const timer=fallback?setTimeout(()=>fallback.abort(),timeoutMs):undefined;
  try {
    const response=await fetch(url,{...options,signal});
    const value=await response.json().catch(error=>{
      if(signal.aborted)throw error;
      return null;
    });
    return {response,value};
  } catch(error) {
    if(signal.aborted)throw new DOMException('请求超时','TimeoutError');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
export async function api<T>(path: string, body?: unknown, adminKey?: string): Promise<T> {
  let result;
  try { result = await fetchJson('/api' + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(adminKey ? { 'x-admin-key': adminKey } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) },15000); }
  catch(error) { throw new ApiError(error instanceof DOMException&&error.name==='TimeoutError'?408:0,'连接暂时中断，请检查网络后重试。'); }
  const {response,value:data}=result;
  if(data==null)throw new ApiError(response.ok ? 502 : response.status, '服务暂时无响应，请稍后重试。');
  if (!response.ok) throw new ApiError(response.status, data.error || '网络开小差了，请稍后重试'); return data as T;
}
const recoverAdmission=<T,>(request:()=>Promise<T>)=>retryAdmission(request,error=>error instanceof ApiError&&transientAdmissionStatus(error.status));
export const getEvent = () => recoverAdmission(()=>api<EventInfo>('/event'));
export const getProfile = () => recoverAdmission(()=>api<Profile>('/me'));
export function openSession(entry:{name:string}|{invite:string}){
  if('invite' in entry)return recoverAdmission(()=>api<{token:string;profile:Profile}>('/login',entry));
  // getRandomValues is available on a plain HTTP LAN address too.
  const attempt=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
  return recoverAdmission(()=>api<{token:string;profile:Profile}>('/demo-login',{...entry,attempt}));
}
export const composeGift=()=>api<GiftDraw>('/gifts/compose',{});
export const startChallenge = (game: GameId, practice = false) => api<Challenge>('/challenges/start', { game, practice,resumable:true,rulesVersion:gameRulesVersion(game) });
export const finishChallenge = (id: string, actions: Action[]) => api<{ record?:RoundRecord; passed: boolean; score: number; target: number; piece: string | null; drop?:DropResult|null; message: string; demo: boolean }>(`/challenges/${id}/finish`, { actions });
