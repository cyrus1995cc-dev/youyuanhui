import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {constants,closeSync,openSync} from 'node:fs';
import {access,copyFile,mkdir,readFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline/promises';
import {setTimeout as wait} from 'node:timers/promises';
import {parseEnv} from 'node:util';

const root=fileURLToPath(new URL('../',import.meta.url));
process.chdir(root);
const windows=process.platform==='win32';
const running=new Set();
let stopping=false,shutdown;
const alive=child=>child.exitCode===null&&child.signalCode===null&&!!child.pid;

function start(command,args,options){
 const child=spawn(command,args,{cwd:root,...options});
 running.add(child);
 child.once('close',()=>running.delete(child));
 // A missing executable is handled by the command's close status.
 child.on('error',()=>{});
 return child;
}

function stop(){
 if(shutdown)return shutdown;
 stopping=true;
 const open=[...running].filter(alive);
 return shutdown=Promise.all(open.map(async child=>{
  const exited=once(child,'exit').catch(()=>{});
  if(child.connected)child.send('shutdown',()=>{});
  else child.kill('SIGTERM');
  const timer=setTimeout(()=>{if(alive(child))child.kill('SIGKILL');},6500);
  await exited;
  clearTimeout(timer);
 }));
}

async function chooseMode(){
 if(process.argv[2]==='--demo')return 'demo';
 if(process.argv[2]==='--production')return 'production';
 if(process.argv.length>2)throw new Error('请直接打开启动脚本，或使用 --demo / --production。');
 const prompt=createInterface({input:process.stdin,output:process.stdout});
 try{
  console.log('\n九吨圣诞游园会\n  1. 试玩（局域网，姓名登录）\n  2. 正式上线（员工邀请码）\n  0. 退出\n');
  for(;;){
   const answer=(await prompt.question('请选择：')).trim();
   if(answer==='0')return null;
   if(answer==='1')return 'demo';
   if(answer==='2')return 'production';
   console.log('请输入 1、2 或 0。');
  }
 }finally{prompt.close();}
}

function port(value,otherwise,name){
 const n=Number(value||otherwise);
 if(!Number.isInteger(n)||n<1||n>65535)throw new Error(name+' 必须在 1–65535 之间。');
 return n;
}

async function options(mode){
 let settings={};
 if(mode==='production'){
  let raw;
  try{raw=await readFile('.env.local','utf8');}
  catch(error){
   if(error.code!=='ENOENT')throw error;
   await copyFile('deploy/.env.example','.env.local',constants.COPYFILE_EXCL);
   throw new Error('已创建 runtime/.env.local。请填写正式 PostgreSQL 地址和管理密钥，保存后重新选择正式上线。');
  }
  settings=parseEnv(raw);
  let db;
  try{db=new URL(settings.DATABASE_URL);}catch{}
  if(!db||!['postgres:','postgresql:'].includes(db.protocol)||!db.hostname||db.pathname.length<2||settings.DATABASE_URL.includes('EXAMPLE_PASSWORD'))
   throw new Error('请在 runtime/.env.local 填写正式 PostgreSQL 的 DATABASE_URL。');
  if(!settings.ADMIN_KEY||settings.ADMIN_KEY==='REPLACE_WITH_RANDOM_SECRET')
   throw new Error('请在 runtime/.env.local 设置独立的随机 ADMIN_KEY。');
 }
 const read=name=>settings[name]??process.env[name];
 const api=port(read('PORT'),45570,'PORT'),realtime=port(read('REALTIME_PORT'),45571,'REALTIME_PORT'),web=port(read('WEB_PORT'),8092,'WEB_PORT');
 if(new Set([api,realtime,web]).size!==3)throw new Error('PORT、REALTIME_PORT、WEB_PORT 不能重复。');
 const webHost=process.env.CARNIVAL_CONTAINER==='1'?'0.0.0.0':read('WEB_HOST')||(mode==='production'?'127.0.0.1':'0.0.0.0');
 if(!['127.0.0.1','0.0.0.0'].includes(webHost))throw new Error('WEB_HOST 请填写 127.0.0.1 或 0.0.0.0。');
 const env={...process.env,...settings,NODE_ENV:mode==='production'?'production':'staging',HOST:'127.0.0.1',PORT:String(api),REALTIME_PORT:String(realtime),WEB_PORT:String(web)};
 if(mode==='demo'){delete env.DATABASE_URL;delete env.ADMIN_KEY;}
 return {api,realtime,web,webHost,env};
}

async function checkPort(number,host){
 const socket=createServer();
 try{socket.listen(number,host);await once(socket,'listening');}
 catch(error){
  if(error.code==='EADDRINUSE')throw new Error('端口 '+number+' 已被占用。请关闭对应的旧服务窗口，或调整配置中的端口。');
  throw error;
 }finally{if(socket.listening)await new Promise(resolve=>socket.close(resolve));}
}

async function dependencies(){
 try{await Promise.all(['node_modules/tsx/package.json','node_modules/vite/bin/vite.js','node_modules/fastify/package.json'].map(p=>access(p)));return;}
 catch{}
 console.log('首次启动：正在按锁文件安装依赖，请保持联网…');
 const {packageManager}=JSON.parse(await readFile('package.json','utf8'));
 if(!/^pnpm@\d+\.\d+\.\d+$/.test(packageManager))throw new Error('无法确认锁文件使用的 pnpm 版本。');
 const args=['--yes',packageManager,'install','--frozen-lockfile','--prod','--ignore-scripts'];
 const installer=windows
  ?start(process.env.ComSpec||'cmd.exe',['/d','/s','/c','npx '+args.join(' ')],{stdio:'inherit'})
  :start('npx',args,{stdio:'inherit'});
 const [status]=await once(installer,'close');
 if(status!==0)throw new Error('依赖安装失败，请检查 Node.js、npm 和网络后重试。');
}

function service(args,log,env){
 const fd=openSync(log,'a');
 try{return start(process.execPath,['--import','./scripts/shutdown.mjs',...args],{env,stdio:['ignore',fd,fd,'ipc']});}
 finally{closeSync(fd);}
}

async function ready(child,url,log,{anyStatus=false,json=false}={}){
 const end=Date.now()+35000;
 do{
  if(stopping)return null;
  if(!alive(child))throw new Error('服务提前退出，请查看 runtime/'+log+'。');
  try{
   const r=await fetch(url,{signal:AbortSignal.timeout(600)});
   if(r.ok||anyStatus)return json?await r.json():true;
  }catch{}
  await wait(220);
 }while(Date.now()<end);
 throw new Error('服务未在规定时间内就绪，请查看 runtime/'+log+'。');
}

for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>void stop());
if(process.send){
 process.on('message',value=>{if(value==='shutdown'){process.disconnect();void stop();}});
 process.channel?.unref();
}
try{
 if(Number(process.versions.node.split('.')[0])<24)throw new Error('请先安装 Node.js 24 或更高版本。');
 const mode=await chooseMode();
 if(mode){
  const {api,realtime,web,webHost,env}=await options(mode);
  await checkPort(api,'127.0.0.1');await checkPort(realtime,'127.0.0.1');await checkPort(web,webHost);
  await dependencies();
  if(!stopping){
   const logs='.local-data',appLog=logs+'/server.log',webLog=logs+'/web.log';
   await mkdir(logs,{recursive:true});
   console.log('正在启动游园会，请稍候…');
   const app=service(['--import','tsx','apps/server/index.ts'],appLog,env);
   const health=await ready(app,'http://127.0.0.1:'+api+'/api/health',appLog,{json:true});
   if(health?.demo!==(mode==='demo')&&!stopping)throw new Error('数据库的活动类型和启动模式不一致。正式上线请使用独立的正式 PostgreSQL；不会自动切换为试玩。');
   if(!stopping)await ready(app,'http://127.0.0.1:'+realtime+'/',appLog,{anyStatus:true});
   if(!stopping){
    const frontend=service(['node_modules/vite/bin/vite.js','preview','--config','vite.preview.config.ts','--host',webHost,'--port',String(web),'--strictPort'],webLog,env);
    const local='http://127.0.0.1:'+web;
    await ready(frontend,local+'/api/health',webLog,{json:true});
    if(!stopping){
     console.log('\n游园会已就绪（'+(mode==='production'?'正式上线':'试玩')+'）');
     console.log('本机访问：'+local+'/');
     console.log('管理后台：'+local+'/admin');
     console.log(webHost==='0.0.0.0'?'同事访问：把 127.0.0.1 换成服务器的局域网 IP。':'正式访问：请使用已配置的 HTTPS 反向代理地址。');
     console.log('请保持本窗口开启，按 Ctrl+C 停止服务。\n');
     const active=[app,frontend];
     const ended=await Promise.race(active.map((child,i)=>!alive(child)?i:once(child,'exit').then(()=>i)));
     if(!stopping)throw new Error('服务已退出，请查看 runtime/'+(ended===0?appLog:webLog)+'。');
    }
   }
  }
 }
}catch(error){
 if(!stopping){console.error('\n'+error.message);process.exitCode=1;}
}finally{await stop();}

