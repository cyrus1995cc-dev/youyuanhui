import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import express from 'express';
import {resolve} from 'node:path';
const original=resolve(import.meta.dirname,'../../christmas-carnival/public');
const local=resolve(import.meta.dirname,'public');
const proxy={'/api':{target:`http://127.0.0.1:${process.env.PORT||45570}`},'/realtime':{target:`http://127.0.0.1:${process.env.REALTIME_PORT||45571}`,ws:true,rewrite:(p:string)=>p.replace(/^\/realtime/,'')}};
function assets(){const attach=(server:any)=>{for(const prefix of ['/assets','/audio','/fonts']){server.middlewares.use(prefix,express.static(resolve(local,'.'+prefix)));server.middlewares.use(prefix,express.static(resolve(original,'.'+prefix)));}};return{name:'isolated-shared-assets',configureServer:attach,configurePreviewServer:attach};}
export default defineConfig({plugins:[react(),assets()],server:{host:'0.0.0.0',port:5199,strictPort:true,proxy},preview:{host:'0.0.0.0',port:8092,strictPort:true,proxy},build:{outDir:'dist/web',copyPublicDir:false,chunkSizeWarningLimit:1800}});
