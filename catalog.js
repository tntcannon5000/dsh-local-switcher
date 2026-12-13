import {isIP} from 'node:net'
import {createHash} from 'node:crypto'

function check(ok,message) { if(!ok) throw new Error(message) }
function field(value,what,limit=120) {
  check(typeof value==='string' && value.trim() && value.length<=limit && !/[\u0000-\u001f\u007f]/.test(value),'Enter a valid '+what+'.')
  return value.trim()
}
export function endpoint(value) {
  let raw=field(value,'server address',400)
  if(/^\d{1,5}$/.test(raw)) raw='127.0.0.1:'+raw
  if(!raw.includes('://'))raw='http://'+raw
  let u
  try{ u=new URL(raw) }catch{throw Error('Enter a port or an address such as 192.168.1.10:8000.')}
  check(['http:','https:'].includes(u.protocol) && !u.username && !u.password && !u.search && !u.hash &&
    !/[\s\\@%]/.test(raw) && !raw.includes('..') && u.port!=='0','Use an HTTP or HTTPS base URL without credentials or query parameters.')
  if(u.hostname==='localhost')u.hostname='127.0.0.1'
  const host=u.hostname.replace(/^\[|\]$/g,'')
  const local=isIP(host)===4 && /^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host)
  check(local || host==='::1' || (isIP(host)===6 && /^f[cd]/i.test(host)),'Use localhost or a private network IP address.')
  const path=u.pathname.replace(/\/+$/,'').replace(/\/(?:models|chat\/completions)$/,'')
  check(/^[/\w.~:-]*$/.test(path),'Use a simple API base path.')
  return u.origin+(path || '/v1')
}
function int(value,def){
  return Number.isSafeInteger(value) && value>=1 && value<=16777216 ? value : def
}
export function normalize(input) {
  check(Array.isArray(input)&&input.length<=64,'Use up to 64 servers.')
  const urls=new Set(), ids=new Set(), names=new Set()
  return input.map((item,i)=>{
    const url=endpoint(item.url)
    const key=field(item.key||createHash("sha256").update(url).digest("hex").slice(0,16),'server ID')
    check(/^[a-zA-Z0-9_-]{1,64}$/.test(key) && !ids.has(key),'Server IDs must be unique.')
    ids.add(key)
    check(!urls.has(url),'This address is already listed.')
    urls.add(url)
    const name=field(item.name,'server name',60)
    check(!names.has(name.toLowerCase()),'Give each server a different name.')
    names.add(name.toLowerCase())
    const mode=item.mode??'standard'
    check(['standard','reasoning','llama','router'].includes(mode),'Unknown request format.')
    const enabled=item.enabled!==false
    check(Array.isArray(item.models) && item.models.length<=512,'Invalid model list.')
    const seen=new Set()
    const models=item.models.map(m=>{
      const id=field(m.id,'model ID',512)
      check(!seen.has(id),'Duplicate model on '+name+'.')
      seen.add(id)
      const context=int(m.context??32768,0)
      check(context>=512,'Set a context length of at least 512 tokens.')
      const max=int(m.max??Math.min(context,4096),0)
      check(max && max<context,'Leave room for input by setting output below the context window.')
      return {id,name:field(m.name||id,'model name',512),context,max,enabled:m.enabled!==false,vision:m.vision===true}
    })
    check(!enabled||models.some(m=>m.enabled),'Find or add a model for '+name+', or disable that server.')
    return {key,name,url,mode,enabled,models}
  })
}
export async function discover(value,signal) {
  const url=endpoint(value)
  let result
  try{
    const timeout=AbortSignal.timeout(6500)
    const res=await fetch(url+'/models',{redirect:'error',signal:signal?AbortSignal.any([signal,timeout]):timeout,
      headers:{Accept:'application/json',Authorization:'Bearer local'}})
    if(!res.ok){await res.body?.cancel();throw Error('HTTP '+res.status)}
    const buffers=[]
    let bytes=0
    for await(const piece of res.body){
      bytes+=piece.length
      if(bytes>2097152)throw Error('Too large')
      buffers.push(piece)
    }
    result=JSON.parse(Buffer.concat(buffers).toString('utf8'))
  }catch(e){
    if(/^HTTP \d+$/.test(e.message))throw Error('Model discovery returned '+e.message+'. Check the address or add a model manually.')
    throw Error('Could not read the model list. Check the server and port or enter a model ID manually.')
  }
  check(Array.isArray(result?.data),'Expected an OpenAI model list from /models.')
  const unique=new Map()
  for(const m of result.data){
    if(typeof m?.id!=='string'||!m.id.trim())continue
    const id=field(m.id,'model ID',512)
    const reported=int(m.context_length??m.context_window??m.meta?.n_ctx??m.max_model_len,0)
    const context=reported||32768
    const max=Math.min(Math.floor(context/2),int(m.max_output_tokens,4096))
    unique.set(id,{id,name:typeof m.name==='string'&&m.name.trim()?m.name:id,context,max,enabled:true,
      estimated:!reported,vision:m.architecture?.input_modalities?.includes?.('image')===true})
  }
  check(unique.size>0&&unique.size<=512,'The server must return between 1 and 512 models.')
  return {url,models:[...unique.values()]}
}
export function pickerId(row,m,legacy) {
  // Only the original, explicitly migrated router can use the old unqualified IDs.
  if(legacy && row.key===legacy.key && row.url===legacy.url && legacy.ids?.includes(m.id))return m.id
  return 'local-'+createHash('sha256').update(JSON.stringify([row.key,row.url,m.id])).digest('hex').slice(0,24)
}
