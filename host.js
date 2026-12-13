import z from '@deepseek-ai/schemastery'
import {PiAiAdapter} from '@deepseek-ai/dsh-llm-pi-ai'
import {resolveImageAttachmentAccess} from '@deepseek-ai/dsh-llm'
import * as protocol from './protocol.js'
import {normalize,discover,pickerId} from './catalog.js'

export const name='local-inference'
export const inject=['llm','settings']
const modelSchema=z.object({id:z.string().required(),name:z.string(),context:z.number(),max:z.number(),enabled:z.boolean(),vision:z.boolean()})
const serverSchema=z.object({
  key:z.string(),name:z.string().required(),url:z.string().required(),mode:z.string(),
  enabled:z.boolean(),models:z.array(modelSchema).default([])
})
export const Config=z.object({
  servers:z.array(serverSchema).default([]).volatile(),
  legacy:z.object({provider:z.string(),key:z.string(),url:z.string(),ids:z.array(z.string())})
})
const displayName='Local Switcher'


function snapshot(provider,settings){
  const models=[],routes=new Map()
  for(const row of settings.rows){
    if(!row.enabled)continue
    for(const m of row.models){
      if(!m.enabled)continue
      const id=pickerId(row,m,settings.legacy)
      const reasoning=row.mode!=='standard'
      const levels={minimal:null,low:'low',medium:'medium',high:'high',xhigh:'xhigh',max:null}
      if(row.mode!=='router'||m.id!==settings.legacy?.ids?.[0])levels.off='none'
      const model={provider,id,name:m.name+' · '+row.name,baseUrl:row.url,api:'openai-completions',
        input:m.vision?['text','image']:['text'],reasoning,contextWindow:m.context,maxTokens:m.max,
        cost:{input:0,output:0,cacheRead:0,cacheWrite:0},
        ...(reasoning?{thinkingLevelMap:levels}:{}),
        compat:row.mode==='router'?{}:{maxTokensField:'max_tokens',supportsStore:false,supportsDeveloperRole:false}}
      models.push(model)
      routes.set(id,{model,backend:m.id,mode:row.mode})
    }
  }
  function send(method,model,context,options){
    const route=routes.get(model.id)
    if(!route)throw Error('The selected local model is unavailable.')
    // Keep stable picker IDs in DSH history. Only translate at the wire boundary.
    return protocol[method](model,context,{...options,
      fetch:(input,init)=>fetch(input,{...init,redirect:'error'}),
      onPayload(params){
        params.model=route.backend
        if(route.mode==='llama'){
          const effort=params.reasoning_effort
          delete params.reasoning_effort
          params.chat_template_kwargs={...params.chat_template_kwargs,...(
            !effort||effort==='none'?{enable_thinking:false}:{reasoning_effort:effort})}
        }
        return params
      }})
  }
  const piProvider={id:provider,name:displayName,
    auth:{apiKey:{name:displayName,resolve:async()=>({auth:{apiKey:'local'},source:displayName})}},
    getModels:()=>models,
    stream:(...args)=>send('stream',...args),
    streamSimple:(...args)=>send('streamSimple',...args)}
  return new Map([[provider,{provider,displayName,piProvider,transport:'sse',streamIdleTimeoutMs:300000,
    maxRequestImageBytes:24*1024*1024,maxRequestImages:20,imageOffloadCountQuantum:4,
    requestImagePixelBudget:4194304,requestImageMaxBytes:5*1024*1024,
    modelErrors:new Map(),configuredMaxTokens:new Map(models.map(m=>[m.id,m.maxTokens]))}]])
}

export function apply(ctx,config){
  const ns=ctx.fiber.entry?.options.id??name
  ctx.effect(()=>ctx.settings.configure({auto:false},ctx.fiber))
  const provider=config.legacy?.provider==='ninfer'?'ninfer':'local-inference'
  const rows=()=>normalize(config.servers.get())
  let profiles=snapshot(provider,{rows:rows(),legacy:config.legacy})
  const adapter=new PiAiAdapter({
    profiles:()=>profiles,resolveApiKey:async()=>'local',
    resolveAttachments:()=>ctx.get('attachments'),
    resolveImageAccess:(attachments,ref)=>resolveImageAttachmentAccess(attachments,
      hostPath=>ctx.get('fs')?.processPathFromHostPath(hostPath),ref)
  })
  const registration=ctx.llm.registerAdapter([provider],adapter)
  ctx.on('internal/config',(fiber,next)=>{
    const original=next()
    if(fiber.entry?.options?.name!=='@deepseek-ai/dsh-compaction-basic' && fiber.runtime?.name!=='BasicCompactionEngine')return original
    const policies=[...(original?.modelPolicies??[])]
    for(const model of profiles.get(provider).piProvider.getModels()){
      if(model.contextWindow-model.maxTokens>(original?.headroomTokens??65536))continue
      if(policies.some(p=>p.provider===provider&&p.model===model.id))continue
      const reserve=Math.max(1,Math.floor((model.contextWindow-model.maxTokens)/8))
      policies.push({provider,model:model.id,headroomTokens:reserve,maxTokens:Math.min(model.maxTokens,reserve)})
    }
    return {...original,modelPolicies:policies}
  },{global:true})
  const current=()=>({
    rows:rows(),revision:ctx.settings.describe().find(item=>item.ns===ns)?.revision
  })
  let previous=JSON.stringify(rows())
  function refresh(){
    const updated=rows()
    const signature=JSON.stringify(updated)
    if(previous===signature)return
    profiles=snapshot(provider,{rows:updated,legacy:config.legacy})
    previous=signature
    registration.replace([provider])
  }
  ctx.on('loader/volatile-update',refresh)
  const save=async payload=>{
    if(!Number.isInteger(payload.revision))throw Error('Reopen the plugin before saving.')
    await ctx.settings.update(ns,{servers:normalize(payload.rows)},payload.revision)
    refresh()
    return current()
  }
  ctx.inject(['connection'],scope=>{
    for(const [action,fn] of Object.entries({settings:current,save,discover:({url},signal)=>discover(url,signal)})){
      const dispose=scope.connection.fetch.register({
        path:'/api/local-inference/'+action,methods:['POST'],requestBody:'buffered',
        fetch:async req=>{
          try{
            if(!req.headers.get('content-type')?.includes('application/json'))throw Error('Expected JSON.')
            const value=await fn(await req.json(),req.signal)
            return Response.json({ok:true,value})
          }catch(e){
            const message=e.code?'Could not access settings. Check the server configuration file.':e.message
            return Response.json({ok:false,message})
          }
        }
      })
      scope.effect(()=>dispose)
    }
  })
}
