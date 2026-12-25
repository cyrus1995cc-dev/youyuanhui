import type Phaser from 'phaser';
import {COSTUMES,costumeAsset,costumeIndex,costumeTexture,defaultCostume,validCostume} from '../../packages/costumes.ts';
export {COSTUMES,costumeAsset,costumeIndex,costumeTexture,defaultCostume} from '../../packages/costumes.ts';

let active=0;
export const activeCostume=()=>active;
export const activateCostume=(index:number)=>{active=costumeIndex(index);};
export const costumeStorageKey=(employee:string)=>`carnival-costume-v1:${employee}`;
export function readCostume(employee:string){try{const raw=localStorage.getItem(costumeStorageKey(employee));if(raw!==null&&validCostume(Number(raw)))return Number(raw);}catch{}return defaultCostume(employee);}
export function saveCostume(employee:string,index:number){activateCostume(index);try{localStorage.setItem(costumeStorageKey(employee),String(active));}catch{/* This visit still retains the choice. */}}
export const activeCostumeAsset=(part:string)=>costumeAsset(active,part);
export function preloadCostumes(scene:Phaser.Scene){
  for(const part of ['walk','idle']){
    scene.load.spritesheet(costumeTexture(active,part),costumeAsset(active,part),{frameWidth:256,frameHeight:256});
  }
}
