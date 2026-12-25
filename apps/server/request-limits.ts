// Offices and reverse proxies may share a single address. One successful
// challenge makes five calls including the profile and stock refreshes.
// Use only Fastify's registered patterns, never arbitrary URLs or challenge IDs.
function budget(route:string|undefined){
  switch(route){
    case '/api/login':case '/api/demo-login':return 'login';
    case '/api/event':case '/api/me':
    case '/api/challenges/start':case '/api/challenges/:id/clock':case '/api/challenges/:id/finish':
    case '/api/gifts/compose':case '/api/admin/redeem':return route;
    default:return route?.startsWith('/api/admin/')?'admin':'other';
  }
}
const minute=60_000;
export class CarnivalRequestLimits{
  private entries=new Map<string,{at:number;count:number}>();
  allow(ip:string,route:string|undefined,now=Date.now()){
    const group=budget(route),key=group+'|'+ip;
    let entry=this.entries.get(key);
    if(!entry||now-entry.at>=minute){
      entry={at:now,count:0};
      this.entries.set(key,entry);
    }
    return ++entry.count<=(group==='login'?1000:5000);
  }
  clean(now=Date.now()){
    for(const [key,entry] of this.entries)if(now-entry.at>=minute)this.entries.delete(key);
  }
}
