import type Phaser from 'phaser';
// Destroying the whole Game does not emit Scene shutdown in Phaser. Both
// paths must release async uploads, DOM listeners and external timers once.
export function onSceneDispose(scene:Phaser.Scene,cleanup:()=>void){
 let done=false;
 const dispose=()=>{if(done)return;done=true;scene.events.off('shutdown',dispose);scene.events.off('destroy',dispose);cleanup();};
 scene.events.once('shutdown',dispose);scene.events.once('destroy',dispose);
 return dispose;
}
