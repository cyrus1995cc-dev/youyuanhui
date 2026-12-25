import {Component,type ReactNode} from 'react';
import {TreePine} from 'lucide-react';

export function AdminRecovery({failed=false}:{failed?:boolean}){
 return <main className="world-recovery">
  <div role={failed?'alert':'status'}>
   <h2>{failed?'管理台暂时无法打开':'正在打开管理台…'}</h2>
   <p>{failed?'请检查网络连接后重试。':'如果等待时间过长，可以重新载入。'}</p>
   <button type="button" className="primary-button" onClick={()=>location.reload()}>重新载入管理台</button>
  </div>
 </main>;
}

export class RecoveryBoundary extends Component<{children:ReactNode},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return{failed:true};}
 render(){
  if(!this.state.failed)return this.props.children;
  if(location.pathname.startsWith('/admin'))return <AdminRecovery failed/>;
  return <main className="phone-shell"><div className="world-recovery" role="alert"><div><TreePine size={32}/><h2>小镇稍作休息</h2><p>页面遇到了问题，请重新载入后继续游园。</p><p>已确认的拼图和礼物记录会保留。</p><button className="primary-button" onClick={()=>location.reload()}>重新载入园区</button></div></div></main>;
 }
}
