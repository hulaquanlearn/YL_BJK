import {build} from 'vite'
import vue from '@vitejs/plugin-vue'
import {fileURLToPath} from 'node:url'
import {writeFile,mkdir} from 'node:fs/promises'
const here=fileURLToPath(new URL('../',import.meta.url))
const tmp=fileURLToPath(new URL('../../.local/tmp-build/',import.meta.url))
await mkdir(tmp,{recursive:true})
process.env.TEMP=process.env.TMP=tmp
const out=new URL('../../output/electrical-lab/',import.meta.url)
const bundle=await build({root:here,configFile:false,plugins:[vue()],build:{
 write:false,copyPublicDir:false,cssCodeSplit:false,target:'chrome100',chunkSizeWarningLimit:1500,
 rollupOptions:{input:here+'src/components/electrical/main.mjs',output:{format:'iife',inlineDynamicImports:true}}
}})
const js=bundle.output.find(o=>o.type==='chunk').code.replaceAll('</script','<\\/script')
const css=bundle.output.find(o=>o.fileName.endsWith('.css')).source
await mkdir(out,{recursive:true})
await writeFile(new URL('电气实训室.html',out),`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>电气实训中心 · 电机启停与自保持</title><style>${css}</style></head><body><div id="app"></div><script>${js}</script></body></html>`)
