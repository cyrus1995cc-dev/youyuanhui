import { useEffect, useRef, useState } from 'react';
import { Download, Printer, RefreshCw, Search } from 'lucide-react';
import { api } from './api.ts';
import type { DrawRecord, EventInfo } from '../../packages/protocol.ts';
import {WinnerPrint,type WinnerList} from './WinnerPrint.tsx';

// getRandomValues is available on the HTTP LAN preview, unlike randomUUID.
function newGiftId(){return 'gift-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');}

export function GiftStockEditor({event,busy,onSave}:{event:EventInfo;busy:boolean;onSave(gifts:{id:string;name:string;total:number}[],paused:boolean):void}){
  // Background refreshes update allocations without replacing unsaved edits.
  const [edits,setEdits]=useState<Record<string,{name?:string;total?:number}>>({});
  const [added,setAdded]=useState<string[]>([]);
  const [pauseDraft,setPauseDraft]=useState<boolean|null>(null);
  const paused=pauseDraft??event.paused;
  const gifts=[...event.gifts,...added.filter(id=>!event.gifts.some(g=>g.id===id)).map(id=>({id,name:'新礼物',total:0,allocated:0,remaining:0}))]
    .map(g=>({...g,...edits[g.id]}));
  const edit=(id:string,patch:{name?:string;total?:number})=>setEdits(prev=>({...prev,[id]:{...prev[id],...patch}}));
  const total=gifts.reduce((n,g)=>n+g.total,0);
  const invalid=total>10000||gifts.some(g=>!g.name.trim()||!Number.isInteger(g.total)||g.total<g.allocated||g.total>10000);
  return <>
    <p className="gift-admin-note">当前按预估清单配置。总份数可调整，已合成份数与中奖记录会保留。每一份剩余实物等概率参与随机抽取。</p>
    <div className="admin-table gift-stock-table"><table><thead><tr><th>礼物名称</th><th>总份数</th><th>已合成</th><th>剩余</th></tr></thead><tbody>{gifts.map(g=><tr key={g.id}><td data-label="礼物名称"><input disabled={busy} aria-label={`${g.id} 礼物名称`} value={g.name} maxLength={100} onChange={e=>edit(g.id,{name:e.target.value})}/></td><td data-label="总份数"><input disabled={busy} type="number" aria-label={`${g.name} 总份数`} min={g.allocated} max={10000} value={g.total} onChange={e=>edit(g.id,{total:Number(e.target.value)})}/></td><td data-label="已合成">{g.allocated}</td><td data-label="剩余">{g.total-g.allocated}</td></tr>)}</tbody></table></div>
    <p className="gift-stock-total">礼物总计 <b>{total}</b> 份</p>
    <button className="text-button" type="button" disabled={busy||gifts.length>=100} onClick={()=>setAdded(list=>[...list,newGiftId()])}>添加礼物品类</button>
    <label className="check-label"><input type="checkbox" disabled={busy} checked={paused} onChange={e=>setPauseDraft(e.target.checked)}/>暂停新挑战与首次合成</label>
    {invalid&&<p className="error-text" role="alert">请填写礼物名称。各品类份数须为整数且不得低于已合成份数，所有礼物合计最多 10000 份。</p>}
    <button className="primary-button" disabled={busy||invalid} onClick={()=>onSave(gifts.map(({id,name,total})=>({id,name,total})),paused)}>保存礼物库存</button>
    {(pauseDraft!==null||added.length>0||Object.keys(edits).length>0)&&<button type="button" className="text-button" disabled={busy} onClick={()=>{setEdits({});setAdded([]);setPauseDraft(null);}}>撤销库存编辑</button>}
  </>;
}

export function GiftDrawRecords({event,adminKey}:{event:EventInfo;adminKey:string}){
  const [search,setSearch]=useState(''),[giftId,setGiftId]=useState(''),[records,setRecords]=useState<DrawRecord[]>([]),[notice,setNotice]=useState(''),[loading,setLoading]=useState(false),[page,setPage]=useState(0),[applied,setApplied]=useState({search:'',giftId:''});
  const [printList,setPrintList]=useState<WinnerList|null>(null);
  const latest=useRef(0);
  const submitted=useRef(applied);
  const changed=search.trim()!==applied.search||giftId!==applied.giftId;
  const [exporting,setExporting]=useState(false);
  async function load(filters={search:search.trim(),giftId}){
    const request=++latest.current;
    submitted.current=filters;
    setLoading(true);setNotice('');
    try{
      const result=await api<{records:DrawRecord[]}>('/admin/draws',filters,adminKey);
      if(request!==latest.current)return;
      setRecords(result.records);setApplied(filters);setPage(0);
    }catch(e){if(request===latest.current){submitted.current=applied;setNotice(e instanceof Error?e.message:'查询失败');}}
    finally{if(request===latest.current)setLoading(false);}
  }
  useEffect(()=>{void load(submitted.current);},[event.drawn,event.redeemed]);
  async function download(){setExporting(true);setNotice('');try{
    const result=await api<{csv:string;fileName:string}>('/admin/draws/export',applied,adminKey);
    const url=URL.createObjectURL(new Blob([result.csv],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download=result.fileName;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){setNotice(e instanceof Error?e.message:'导出失败');}finally{setExporting(false);}}
  async function previewPrint(){setExporting(true);setNotice('');try{
    const result=await api<{records:DrawRecord[]}>('/admin/draws',applied,adminKey);
    if(!result.records.length){setNotice('当前筛选没有中奖记录，请调整查询条件后再打印。');return;}
    setPrintList({records:result.records,search:applied.search,giftName:event.gifts.find(g=>g.id===applied.giftId)?.name||'',generatedAt:Date.now()});
  }catch(e){setNotice(e instanceof Error?e.message:'名单准备失败，请重试。');}finally{setExporting(false);}}
  return <section className="admin-section gift-records"><h2>礼物中奖记录<button className="icon-button" type="button" aria-label="刷新中奖记录" disabled={loading} onClick={()=>void load(submitted.current)}><RefreshCw size={18}/></button></h2>
    <p className="gift-admin-note">每人一条固定合成结果。姓名、员工账号、礼物、合成时间、兑奖码和核销状态会保存在后台。</p>
    <form className="gift-record-filters" onSubmit={e=>{e.preventDefault();void load();}}><label>姓名 / 礼物 / 兑奖码<input aria-label="查询中奖记录" value={search} maxLength={100} onChange={e=>setSearch(e.target.value)} placeholder="输入关键字"/></label><label>礼物品类<select aria-label="筛选礼物品类" value={giftId} onChange={e=>setGiftId(e.target.value)}><option value="">全部礼物</option>{event.gifts.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label><button className="secondary-button" disabled={loading}><Search size={16}/>查询</button></form>
    <div className="gift-record-actions"><span aria-live="polite">{loading||exporting?'正在准备名单…':changed?'条件已改，请先查询':`共 ${records.length} 条中奖记录`}</span><div className="gift-record-export-buttons"><button type="button" className="secondary-button" disabled={loading||exporting||changed||!records.length} onClick={()=>void download()}><Download size={18} aria-hidden="true"/>导出名单 CSV</button><button type="button" className="secondary-button" disabled={loading||exporting||changed||!records.length} onClick={()=>void previewPrint()}><Printer size={18} aria-hidden="true"/>打印核对名单</button></div></div>
    <p className="gift-record-export-help">按查询后显示的筛选条件导出全部结果，包含所有分页。CSV 可用 Excel 打开；打印版有签名核对栏，也可另存为 PDF。</p>
    <div className="admin-table"><table><thead><tr><th>员工姓名 / 账号</th><th>抽中礼物</th><th>合成时间</th><th>兑奖码</th><th>领取状态</th></tr></thead><tbody>{records.slice(page*50,(page+1)*50).map(r=><tr key={r.employee_id}><td data-label="员工姓名 / 账号">{r.name}<small className="record-account" title={r.employee_id}>{r.employee_id}</small></td><td data-label="抽中礼物">{r.gift_name}</td><td data-label="合成时间">{new Date(r.drawn_at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})}</td><td data-label="兑奖码">{r.code}</td><td data-label="领取状态">{r.redeemed_at?<><b>已领取</b><small className="record-account">{new Date(r.redeemed_at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})}</small></>:'待领取'}</td></tr>)}</tbody></table>{!records.length&&<p className="gift-admin-note">还没有符合条件的合成记录。</p>}</div>
    {records.length>50&&<div className="gift-record-actions"><button type="button" className="text-button" disabled={page===0} onClick={()=>setPage(page-1)}>上一页</button><span>{page+1} / {Math.ceil(records.length/50)}</span><button type="button" className="text-button" disabled={(page+1)*50>=records.length} onClick={()=>setPage(page+1)}>下一页</button></div>}
    {notice&&<p className="error-text" role="alert">{notice}</p>}
    {printList&&<WinnerPrint list={printList} onClose={()=>setPrintList(null)}/>}
  </section>;
}
