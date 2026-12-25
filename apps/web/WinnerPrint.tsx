import {useEffect,useId,useState} from 'react';
import {createPortal} from 'react-dom';
import {Printer,X} from 'lucide-react';
import type {DrawRecord} from '../../packages/protocol.ts';
import {useOverlayFocus} from './overlay-focus.ts';
import './winner-print.css';

export type WinnerList={records:DrawRecord[];search:string;giftName:string;generatedAt:number};
const time=(value:number|null)=>value===null?'—':new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});

export function WinnerPrint({list,onClose}:{list:WinnerList;onClose():void}){
 const titleId=useId(),root=useOverlayFocus<HTMLDivElement>(onClose),[printing,setPrinting]=useState(false);
 useEffect(()=>{document.body.classList.add('winner-print-open');return()=>document.body.classList.remove('winner-print-open');},[]);
 const redeemed=list.records.filter(r=>r.redeemed_at!==null).length;
 async function print(){
  setPrinting(true);
  try{await document.fonts?.ready;window.print();}finally{setPrinting(false);}
 }
 return createPortal(<div className="winner-print-root" onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div className="winner-print-sheet" ref={root} role="dialog" aria-modal="true" aria-labelledby={titleId}>
   <div className="winner-print-toolbar"><div><strong id={titleId}>中奖名单打印预览</strong><p>A4 横向 · 自动分页 · 可在打印窗口另存为 PDF<br/>小屏可左右滑动查看完整名单</p></div><div><button className="winner-print-button" onClick={()=>void print()} disabled={printing}><Printer size={18} aria-hidden="true"/>{printing?'正在准备…':'打印 / 存为 PDF'}</button><button className="winner-print-close" aria-label="关闭打印预览" title="关闭打印预览" onClick={onClose}><X size={22} aria-hidden="true"/></button></div></div>
   <div className="winner-print-scroll"><article className="winner-print-paper">
    <header><p className="winner-print-brand">九吨圣诞游园会</p><h1>双旦礼物中奖核对名单</h1><p>生成时间：{time(list.generatedAt)}（北京时间）</p><p className="winner-print-filters">筛选范围：{list.giftName||'全部礼物'}{list.search?`；关键字：${list.search}`:'；全部中奖人员'}</p><p className="winner-print-counts">共 <b>{list.records.length}</b> 人　已领取 <b>{redeemed}</b> 人　待领取 <b>{list.records.length-redeemed}</b> 人</p></header>
    <table aria-label="中奖核对名单"><colgroup><col className="winner-col-number"/><col className="winner-col-name"/><col className="winner-col-gift"/><col className="winner-col-code"/><col className="winner-col-time"/><col className="winner-col-status"/><col className="winner-col-time"/><col className="winner-col-sign"/></colgroup><thead><tr>{['序号','员工姓名','抽中礼物','兑奖码','中奖时间','领取状态','核销时间','领取人签名 / 核对'].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{list.records.map((r,i)=><tr key={r.employee_id}><td>{i+1}</td><td>{r.name}</td><td>{r.gift_name}</td><td className="winner-print-code">{r.code}</td><td>{time(r.drawn_at)}</td><td>{r.redeemed_at!==null?'已领取':'待领取'}</td><td>{time(r.redeemed_at)}</td><td><span className="winner-signature" aria-label="空白签名栏"/></td></tr>)}</tbody></table>
    <footer><p>名单为生成时的记录快照，时间均为北京时间。现场请结合员工身份和兑奖码核对，避免同名误领。</p><p>纸质签名不会自动更新系统，请在后台完成核销。核对人：________________　日期：________________</p></footer>
   </article></div>
  </div>
 </div>,document.body);
}
