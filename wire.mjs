#!/usr/bin/env node
/* Agent helper. No service, auto-install, or access to the conversation database. */
import {readFileSync,writeFileSync,renameSync,unlinkSync,statSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
import {parseArgs} from 'node:util'
import {parseDocument,isSeq} from 'yaml'
import {discover,endpoint,normalize} from './catalog.js'

const {values:opts,positionals}=parseArgs({allowPositionals:true,options:{
  profile:{type:'string'},mode:{type:'string'},context:{type:'string'},max:{type:'string'},
  clear:{type:'boolean'},help:{type:'boolean'},check:{type:'boolean'}
}})
if(opts.help || (!positionals.length&&!opts.clear)){
  console.log('node wire.mjs --profile <DSH profile directory> [--mode standard|reasoning|llama|router] [--context N] [--max N] [--check] Name=8000 Other=192.168.1.20:8001\nUse --clear alone with --profile to remove saved plugin settings.')
  process.exit(opts.help?0:1)
}
async function run(){
  if(!opts.profile || (opts.clear && positionals.length))throw Error('Specify one profile and either --clear or named servers.')
  const dir=resolve(opts.profile), file=join(dir,'cordis.patch.yml')
  const manifest=JSON.parse(readFileSync(join(dir,'package.json'),'utf8'))
  if(!opts.clear&&!manifest.dsh?.profile?.bundles?.includes('dsh-local-switcher'))throw Error('Enable dsh-local-switcher in this profile first.')
  const before=readFileSync(file,'utf8')
  function parse(text){
    // Unknown DSH tags such as !!js are never executed or re-serialized.
    const doc=parseDocument(text)
    if(doc.errors.length||!isSeq(doc.contents))throw Error('Expected a DSH profile patch sequence.')
    const rows=doc.contents.items.filter(it=>it?.get?.('id')==='local-inference')
    if(rows.length>1 || rows[0]?.get('name'))throw Error('Review the existing local-inference patch before wiring.')
    return {doc,item:rows[0]}
  }
  const {doc,item}=parse(before)
  const config=item?.get('config')?.toJS(doc,{maxAliasCount:10})??{}
  const rows=normalize(config.servers??[])
  const seen=new Set()
  for(const pair of positionals){
    const pos=pair.indexOf('=')
    if(pos<=0)throw Error('Use Name=port or Name=address.')
    const name=pair.slice(0,pos).trim(),url=endpoint(pair.slice(pos+1))
    if(seen.has(url))throw Error('Duplicate server address.')
    seen.add(url)
    const i=rows.findIndex(r=>r.url===url)
    const old=rows[i]
    const {models}=await discover(url)
    const prior=new Map(old?.models.map(m=>[m.id,m]))
    const merged=models.map(({estimated,...m})=>{
      if(estimated&&!prior.has(m.id)&&!opts.context)console.warn(name+' did not report a context length. Verify the 32K default.')
      const v=prior.get(m.id)??m
      prior.delete(m.id)
      return {...v,context:opts.context?Number(opts.context):v.context,max:opts.max?Number(opts.max):v.max}
    })
    const row={key:old?.key??randomUUID(),name,url,enabled:true,mode:opts.mode??old?.mode??'standard',models:[...merged,...prior.values()]}
    if(i<0)rows.push(row)
    else rows[i]=row
    console.log(name+' • '+url+' • '+models.length+' discovered')
  }
  const block=opts.clear?'':'- id: local-inference\n  config: '+JSON.stringify({...config,servers:normalize(rows)})+'\n'
  let start=before.length,end=start
  if(item){
    const index=doc.contents.items.indexOf(item)
    start=before.lastIndexOf('\n',item.range[0]-1)+1
    end=item.range[1]
    if(!/^-\s+$/.test(before.slice(start,item.range[0])))throw Error('Unsupported YAML layout. Use the plugin settings page.')
  }else if(!doc.contents.items.length){
    start=doc.contents.range[0];end=doc.contents.range[1]
  }else if(doc.contents.flow)throw Error('Use the plugin settings page for flow-style YAML profiles.')
  const after=before.slice(0,start)+(start&&!before.slice(0,start).endsWith('\n')?'\n':'')+
    (opts.clear&&doc.contents.items.length===1&&item?'[]\n':block)+before.slice(end)
  const check=parse(after)
  if(Boolean(check.item)===Boolean(opts.clear))throw Error('Could not verify profile edit.')
  if(opts.check){console.log('Validated without writing.');return}
  if(before===after){console.log('No changes.');return}
  const tmp=file+'.'+randomUUID()+'.tmp'
  try{
    writeFileSync(tmp,after,{flag:'wx',mode:statSync(file).mode,flush:true})
    if(readFileSync(file,'utf8')!==before)throw Error('Profile changed. Check the current settings and retry.')
    renameSync(tmp,file)
  }finally{try{unlinkSync(tmp)}catch{}}
  console.log(opts.clear?'Removed Local Switcher settings.':'Saved Local Switcher servers in the DSH profile.')
}
run().catch(e=>{console.error(e.message);process.exitCode=1})
