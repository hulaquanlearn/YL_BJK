import {bridge} from './bridge.mjs'
import fs from 'node:fs'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {workcell} from './cell.mjs'
globalThis.FileReader=class {async readAsArrayBuffer(b){this.result=await b.arrayBuffer();this.onloadend()}}
const {root}=await workcell(name=>new Uint8Array(fs.readFileSync('spare-parts-web-release/public/models/abb-irb6700/'+name+'.glb')).buffer)
root.updateMatrixWorld(true)
const gantry=bridge().root
for(const group of [gantry,root])group.traverse(o=>{o.userData={};if(o.material){o.material.userData={};for(const key in o.material)if(o.material[key]?.isTexture)o.material[key]=null}})
const glb=await new GLTFExporter().parseAsync([root,gantry,...[8.55,17.1].map(x=>{const obj=root.clone();obj.position.x=x;return obj}),...[-16,16].map(x=>{const obj=gantry.clone();obj.position.x=x;return obj})],{binary:true})
fs.writeFileSync('.local/brewing-line-v1/cell.glb',new Uint8Array(glb))
