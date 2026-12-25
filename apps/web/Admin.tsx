import { useState } from 'react';
import { ArrowLeft, Gift, LockKeyhole, RefreshCw, Ticket } from 'lucide-react';
import { api, ApiError } from './api.ts';
import type { EventInfo } from '../../packages/protocol.ts';
import { GiftDrawRecords,GiftStockEditor } from './GiftOperations.tsx';
import {DropOperations} from './DropOperations.tsx';
type Summary = { event: EventInfo; participants: number; people: { id: string; name: string; pieces: number; code: string | null; redeemed_at: number | null }[] };
function Participants({summary,busy,onRefresh}:{summary:Summary;busy:boolean;onRefresh():void}){
  const [page,setPage]=useState(0);
  const pageSize=50,totalPages=Math.max(1,Math.ceil(summary.people.length/pageSize));
  const current=Math.min(page,totalPages-1);
  return <section className="admin-section participants">
    <h2>参与与兑奖记录<button className="icon-button" disabled={busy} onClick={onRefresh} aria-label="刷新参与记录"><RefreshCw size={19}/></button></h2>
    <div className="gift-record-actions"><span>共 {summary.participants} 人</span>
      {totalPages>1&&<>
        <button className="text-button" disabled={!current} onClick={()=>setPage(current-1)}>上一页</button>
        <span aria-live="polite">{current+1} / {totalPages}</span>
        <button className="text-button" disabled={current>=totalPages-1} onClick={()=>setPage(current+1)}>下一页</button>
      </>}
    </div>
    <div className="admin-table"><table><thead><tr><th>员工</th><th>拼图</th><th>兑奖状态</th></tr></thead>
      <tbody>{summary.people.slice(current*pageSize,(current+1)*pageSize).map(p=><tr key={p.id}>
        <td>{p.name}</td><td>{p.pieces}/4</td><td>{p.redeemed_at?'已领取':p.code||(p.pieces===4?'待合成':'集图中')}</td>
      </tr>)}</tbody>
    </table></div>
  </section>;
}
export function Admin() {
  const [stockVersion,setStockVersion]=useState(0);
  const [key, setKey] = useState(''), [summary, setSummary] = useState<Summary | null>(null), [code, setCode] = useState(''), [name, setName] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false), [invite, setInvite] = useState('');
  async function run(fn: () => Promise<void>) { if(busy)return;setBusy(true); setNotice(''); try { await fn(); } catch (e) { setNotice(e instanceof Error ? e.message : '请求未完成'); } finally { setBusy(false); } }
  async function refresh() { const result = await api<Summary>('/admin/summary', undefined, key); setSummary(result); }
  // A failed follow-up read must not turn a confirmed handover into a failed one.
  async function confirmed(message:string){
    setNotice(message);
    try{await refresh();}
    catch{setNotice(message+'。列表未更新，请刷新参与记录。');}
  }
  async function saveStock(gifts:{id:string;name:string;total:number}[],paused:boolean){
    const result=await api<{ok:boolean}>('/admin/gifts',{gifts,paused},key);
    if(result.ok!==true)throw new Error('暂时无法确认库存是否保存，请刷新参与记录后核对。');
    // Commit the draft even if the following summary request is interrupted.
    setSummary(previous=>{
      if(!previous)return previous;
      const event=previous.event;
      const saved=gifts.map(g=>{
        const allocated=event.gifts.find(old=>old.id===g.id)?.allocated??0;
        return {...g,name:g.name.trim(),allocated,remaining:g.total-allocated};
      });
      const total=saved.reduce((sum,g)=>sum+g.total,0);
      return {...previous,event:{...event,gifts:saved,paused,total,available:Math.max(0,total-event.active)}};
    });
    setStockVersion(v=>v+1);
    await confirmed('礼物库存已保存，已有中奖结果会保留');
  }
  async function redeem(){
    if(!window.confirm('确认已核对员工身份，并准备交付礼物？'))return;
    await run(async()=>{
      try{
        const result=await api<{name:string;giftName:string|null;alreadyRedeemed:boolean}>('/admin/redeem',{code:code.trim()},key);
        if(typeof result.alreadyRedeemed!=='boolean'||!result.name||(!result.alreadyRedeemed&&!result.giftName))
          throw new ApiError(502,'核销结果不完整');
        setCode('');
        const gift=result.giftName||'礼物';
        await confirmed(result.alreadyRedeemed?`${result.name}的${gift}已领取，请勿重复发放`:`${result.name}核销成功，请交付${gift}`);
      }catch(error){
        if(error instanceof ApiError&&(error.status===0||error.status===408||error.status>=500)){
          setNotice('未收到核销确认。请用原兑奖码查询中奖记录，核实后再发放礼物。');
          return;
        }
        throw error;
      }
    });
  }
  return <main className="admin-shell"><header><a href="/"><ArrowLeft size={20}/>返回游园会</a><span className="brand">NINETON</span></header><p className="eyebrow">CHRISTMAS CARNIVAL · OPERATIONS</p><h1>游园会管理台</h1><p className="admin-description">活动库存、员工邀请与现场兑奖</p>
    {!summary ? <form className="admin-login" onSubmit={e => { e.preventDefault(); void run(refresh); }}><LockKeyhole size={30}/><h2>管理员入口</h2><label htmlFor="admin-key">管理密钥</label><input id="admin-key" type="password" disabled={busy} value={key} onChange={e => setKey(e.target.value)} placeholder="输入部署时配置的管理密钥"/><button className="primary-button" disabled={busy || !key}>{busy ? '正在验证…' : '进入管理台'}</button><p>本地开发密钥保存在项目 .local-data 目录。</p></form> : <>
      {summary.event.demo && <div className="admin-demo">当前操作的是体验活动，所有礼物与兑奖记录均为测试数据。</div>}
      {summary.event.total===0&&<div className="admin-demo stock-warning" role="alert">
        <strong>当前集图名额为 0</strong>
        <p>新玩家通关后不会掉落拼图。请先核对各类礼物份数，保存库存后再开放集图。</p>
      </div>}
      <div className="admin-stats"><div><span>已合成 / 礼物总数</span><b>{summary.event.drawn}<small> / {summary.event.gifts.reduce((n,g)=>n+g.total,0)}</small></b></div><div><span>保留集图资格</span><b>{summary.event.active}</b></div><div><span>已核销</span><b>{summary.event.redeemed}</b></div></div>
      <section className="admin-section"><h2><Gift size={21}/>分品类礼物库存</h2><GiftStockEditor key={stockVersion} event={summary.event} busy={busy} onSave={(gifts,paused)=>void run(()=>saveStock(gifts,paused))}/></section>
      <GiftDrawRecords event={summary.event} adminKey={key}/>
      {summary.event.dropPolicy&&<DropOperations policy={summary.event.dropPolicy} adminKey={key} busy={busy} onSave={policy=>void run(async()=>{await api('/admin/drops',policy,key);await confirmed('掉落规则已保存，新挑战使用新规则，已有进度保留');})}/>}
      <section className="admin-section"><h2><Ticket size={21}/>现场核销</h2>
        <label htmlFor="redeem-code">员工出示的兑奖码</label>
        <input id="redeem-code" value={code} disabled={busy} onChange={e=>{setCode(e.target.value);setNotice('');}} placeholder="JD-XXXXXXXXXXXX"/>
        <button className="primary-button" disabled={busy||!code.trim()} onClick={()=>void redeem()}>确认核销</button>
      </section>
      <section className="admin-section"><h2>创建员工邀请</h2>
        <label htmlFor="employee-name">员工姓名</label>
        <input id="employee-name" value={name} disabled={busy} onChange={e=>{setName(e.target.value);setInvite('');}} placeholder="请输入员工姓名"/>
        <button className="secondary-button" disabled={busy||!name.trim()} onClick={()=>void run(async()=>{
          const result=await api<{invite:string}>('/admin/invite',{name},key);
          setInvite(result.invite);setName('');await confirmed('邀请码已生成');
        })}>生成专属邀请码</button>
        {invite&&<p className="invite-result">请通过公司内部渠道分发<code>{invite}</code></p>}
      </section>
      <Participants summary={summary} busy={busy} onRefresh={()=>void run(refresh)}/>
    </>}{notice && <div className="admin-notice" role="status">{notice}</div>}</main>;
}
