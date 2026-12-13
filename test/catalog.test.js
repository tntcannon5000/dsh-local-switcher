import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import {endpoint,discover,pickerId,normalize} from '../catalog.js'
const row={key:'serverA',name:'Primary',url:'8000',models:[{id:'model'}]}
test('port, localhost, LAN and paths',()=>{
  assert.equal(endpoint('8000'),'http://127.0.0.1:8000/v1')
  assert.equal(endpoint('localhost:8000/v1/'),'http://127.0.0.1:8000/v1')
  assert.equal(endpoint('192.168.1.5:8800/v1/models'),'http://192.168.1.5:8800/v1')
  assert.equal(endpoint('https://[::1]:8000/api/v1/chat/completions'),'https://[::1]:8000/api/v1')
})
test('invalid, public, credential-bearing, metadata and non-http destinations rejected',()=>{
  for(const url of ['0','65536','https://8.8.8.8','https://user:test@127.0.0.1:8000','169.254.169.254:80','file:///C:/','localhost:9000?key=q','http://example.org','127.0.0.1:8/../'])assert.throws(()=>endpoint(url))
})
test('duplicate server, invalid limits and duplicate model validation',()=>{
  assert.throws(()=>normalize([row,{...row,name:'B',key:'b',url:'localhost:8000/v1'}]))
  assert.throws(()=>normalize([{...row,models:[{id:'m',context:8192,max:8192}]}]))
  assert.throws(()=>normalize([{...row,models:[{id:'m'},{id:'m'}]}]))
  assert.equal(normalize([{...row,models:[],enabled:false}])[0].enabled,false)
})
test('same model on two endpoints is distinct, labels are editable, existing IDs can be preserved',()=>{
  const [a,b]=normalize([row,{...row,key:'serverB',name:'Secondary',url:'8001'}])
  const m=a.models[0]
  assert.notEqual(pickerId(a,m),pickerId(b,m))
  assert.equal(pickerId(a,m),pickerId({...a,name:'New name'},m))
  const legacy={key:a.key,url:a.url,ids:[m.id]}
  assert.equal(pickerId(a,m,legacy),m.id)
  assert.notEqual(pickerId({...a,url:b.url},m,legacy),m.id)
})
test('model discovery handles duplicates, reported context, empty lists and redirects',async t=>{
  let requests=0
  const srv=http.createServer((req,res)=>{
    requests++
    if(req.url==='/bad/models'){res.writeHead(302,{Location:'/v1/models'});res.end();return}
    if(req.url==='/empty/models'){res.end('{"data":[]}');return}
    res.end(JSON.stringify({data:[{id:'same'},{id:'same',meta:{n_ctx:98304}},{id:'other'}]}))
  })
  await new Promise(resolve=>srv.listen(0,'127.0.0.1',resolve))
  t.after(()=>srv.close())
  const base='http://127.0.0.1:'+srv.address().port
  const {models}=await discover(base)
  assert.equal(models.length,2)
  assert.equal(models[0].context,98304)
  assert.equal(models[1].estimated,true)
  await assert.rejects(discover(base+'/empty'))
  await assert.rejects(discover(base+'/bad'))
  assert.equal(requests,3)
})
