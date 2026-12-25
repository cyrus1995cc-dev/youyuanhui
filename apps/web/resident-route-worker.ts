import {residentRoamPlan} from './resident-roaming.ts';
import type {ResidentRouteJob} from './resident-route-planner.ts';
self.onmessage=(event:MessageEvent<ResidentRouteJob>)=>{
 const job=event.data;
 try{self.postMessage({id:job.id,path:residentRoamPlan(...job.args)});}catch{self.postMessage({id:job.id,path:[]});}
};
