import type { DrawRecord } from '../../packages/protocol.ts';
const timestamp=(value:number|null)=>value===null?'':new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
function cell(value:unknown){
  let text=String(value??'');
  // Employee-provided names must remain text when opened in Excel.
  if(/^[\s]*[=+\-@]/.test(text)||/^[\t\r\n]/.test(text))text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
}
export function drawsCsv(rows:DrawRecord[]){
  const data=[['员工账号','员工姓名','礼物编号','抽中礼物','合成时间（北京时间）','兑奖码','领取状态','核销时间（北京时间）'],...rows.map(r=>[r.employee_id,r.name,r.gift_id,r.gift_name,timestamp(r.drawn_at),r.code,r.redeemed_at?'已领取':'待领取',timestamp(r.redeemed_at)])];
  return '\ufeff'+data.map(row=>row.map(cell).join(',')).join('\r\n');
}
