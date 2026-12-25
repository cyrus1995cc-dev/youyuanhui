import {residentRoamPlan} from './resident-roaming.ts';
import type {Point} from './residents.ts';
export type ResidentRouteJob={id:number;args:Parameters<typeof residentRoamPlan>};

// One in-flight route, no backlog. Rendering and walking never wait for BFS.
// A failed/unsupported Worker uses the same deterministic planner once, and
// disposal invalidates every callback before terminating the worker.
export class ResidentRoutePlanner{
 private worker:Worker|null=null;private serial=0;private disposed=false;
 private pending:{job:ResidentRouteJob;done:(path:Point[])=>void}|null=null;
 private timer:ReturnType<typeof setTimeout>|undefined;
 get busy(){return this.pending!==null;}
 constructor(){
  try{this.worker=new Worker(new URL('./resident-route-worker.ts',import.meta.url),{type:'module'});this.worker.onmessage=event=>{const pending=this.pending;if(!pending||pending.job.id!==event.data.id||this.disposed)return;this.pending=null;clearTimeout(this.timer);pending.done(event.data.path);};this.worker.onerror=event=>{event.preventDefault();this.fallback();};}catch{this.worker=null;}
 }
 plan(args:ResidentRouteJob['args'],done:(path:Point[])=>void){
  if(this.disposed||this.pending)return false;
  const job={id:++this.serial,args};this.pending={job,done};
  if(this.worker){this.timer=setTimeout(()=>this.fallback(),5000);try{this.worker.postMessage(job);}catch{this.fallback();}}
  else this.timer=setTimeout(()=>this.fallback(),0);
  return true;
 }
 private fallback(){
  this.worker?.terminate();this.worker=null;clearTimeout(this.timer);
  const pending=this.pending;this.pending=null;if(this.disposed||!pending)return;
  pending.done(residentRoamPlan(...pending.job.args));
 }
 destroy(){this.disposed=true;this.pending=null;clearTimeout(this.timer);this.worker?.terminate();this.worker=null;}
}
