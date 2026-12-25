/** Match the compact landscape CSS, independently of the desktop width cutoff. */
export function compactLandscape(width:number,height:number){return width>height&&height<=500;}

/** A held gesture belongs to its old coordinate system. Release it after a
 * viewport change, without remounting the board or restarting its challenge. */
export function onViewportChange(release:()=>void){
 window.addEventListener('resize',release);
 window.addEventListener('orientationchange',release);
 return()=>{window.removeEventListener('resize',release);window.removeEventListener('orientationchange',release);};
}
