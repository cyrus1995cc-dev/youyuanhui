export const MAP_ART = '/assets/remake-v3/overview.webp';
export const MAP_THUMBNAIL = '/assets/remake-v3/overview-thumbnail-v1.webp';
import {STALL_HOSTS} from './stall-hosts.ts';
export const NPC_PORTRAITS = STALL_HOSTS.map(host=>`${host.asset}${host.id}-portrait.webp`);
export const NPC_TEXTURES = STALL_HOSTS.map(host=>host.key+'-idle');
