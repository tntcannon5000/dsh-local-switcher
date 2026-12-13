window.__ModuleLoader__.load({
  id:'dsh-local-switcher',
  factory(require){
    const R=require('react'),h=R.createElement
    const {Button}=require('@deepseek-ai/dsh-client-ui-primitives')
    const button=(label,onClick,disabled=false,variant='outline')=>h(Button,{size:'sm',variant,disabled,onClick,type:'button'},label)
    const modes=[['standard','OpenAI compatible'],['reasoning','OpenAI with reasoning'],['llama','llama.cpp · Qwen reasoning'],['router','Local model router']]
    const text=(label,value,change,props={})=>h('label',{className:'li-field'},label,h('input',{value,onChange:e=>change(e.target.value),...props}))
    const check=(label,checked,change)=>h('label',{className:'li-check'},h('input',{type:'checkbox',checked,onChange:e=>change(e.target.checked)}),label)
    async function api(method,body={}){
      const resp=await fetch('/api/local-inference/'+method,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)})
      if(!resp.ok)throw Error('Could not reach the DSH host.')
      const result=await resp.json()
      if(!result.ok)throw Error(result.message)
      return result.value
    }
    const css=`
      .local-inf{color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.5;max-width:760px;min-width:0;container-type:inline-size}
      .local-inf *{box-sizing:border-box}
      .local-inf .li-stack{display:flex;flex-direction:column;gap:10px;min-width:0}
      .local-inf .li-line{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
      .local-inf .li-between{justify-content:space-between}
      .local-inf h3{font-size:16px;font-weight:600;margin:0}
      .local-inf p,.local-inf small,.local-inf .li-field{margin:0;color:var(--dsw-alias-label-secondary);font-size:13px;overflow-wrap:anywhere}
      .local-inf .li-server{margin:14px 0;padding:15px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;min-width:0}
      .local-inf .li-field{display:grid;gap:5px;flex:1;min-width:90px}
      .local-inf input:not([type=checkbox]),.local-inf select{color:var(--dsw-alias-label-primary);background:transparent;font:inherit;font-size:14px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;height:34px;width:100%;padding:0 9px;min-width:0;outline-offset:2px}
      .local-inf option{background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#202020)}
      .local-inf .li-check{display:inline-flex;align-items:center;gap:7px;cursor:pointer;font-size:13px;overflow-wrap:anywhere;min-width:0}
      .local-inf input[type=checkbox]{margin:0;cursor:pointer;accent-color:var(--dsw-alias-interactive-primary,#4d6bfe)}
      .local-inf .li-delete{border:0;color:var(--dsw-alias-label-secondary);background:transparent;cursor:pointer;font-size:13px;padding:3px 0}
      .local-inf .li-delete:hover{color:#e05252}
      .local-inf .li-model{border-top:1px solid var(--dsw-alias-border-l1);padding-top:9px}
      .local-inf summary{cursor:pointer;overflow-wrap:anywhere;font-size:13px;min-width:0;line-height:22px}
      .local-inf summary:hover{color:var(--dsw-alias-label-secondary)}
      .local-inf .li-model[open]>summary{margin-bottom:10px}
      .local-inf .li-grid{display:grid;grid-template-columns:minmax(100px,1fr) minmax(135px,1.7fr) auto;align-items:end;gap:10px}
      .local-inf .li-footer{justify-content:flex-end;margin-top:16px}
      .local-inf .li-footer small{margin-right:auto}
      .local-inf [role=alert]{color:var(--dsw-alias-danger-primary,#cd4848)}
      @container(max-width:510px){.local-inf .li-grid{grid-template-columns:1fr auto}.local-inf .li-grid label:first-child{grid-column:1/-1}.local-inf .li-server{padding:12px}}
      @container(max-width:330px){.local-inf .li-grid{grid-template-columns:1fr}}
    `
    function Server({row,edit,remove,setWorking}){
      const [busy,setBusy]=R.useState(false),[note,setNote]=R.useState(''),[err,setErr]=R.useState('')
      const set=patch=>{setNote('');setErr('');edit({...row,...patch})}
      function model(i,patch){set({models:row.models.map((m,n)=>i===n?{...m,...patch}:m)})}
      async function find(){
        setBusy(true);setWorking(true);setErr('');setNote('')
        try{
          const data=await api('discover',{url:row.url})
          const current=new Map(row.models.map(m=>[m.id,m]))
          const ids=new Set(data.models.map(m=>m.id))
          const kept=row.models.filter(m=>!ids.has(m.id))
          const estimated=data.models.some(m=>m.estimated&&!current.has(m.id))
          set({url:data.url,models:[...data.models.map(({estimated,...m})=>current.get(m.id)||m),...kept]})
          setNote('Found '+data.models.length+(data.models.length===1?' model.':' models.')+(kept.length?' Kept '+kept.length+' previously listed.':'')+(estimated?' Check the 32K default for models with no reported context limit.':''))
        }catch(e){setErr(e.message)}
        finally{setBusy(false);setWorking(false)}
      }
      return h('fieldset',{className:'li-server li-stack',disabled:busy},
        h('div',{className:'li-line li-between'},check('Enabled',row.enabled,v=>set({enabled:v})),
          h('button',{className:'li-delete',type:'button',onClick:remove},'Remove server')),
        h('div',{className:'li-grid'},
          text('Name',row.name,v=>set({name:v}),{placeholder:'llama.cpp',maxLength:60}),
          text('Address or port',row.url,v=>set({url:v}),{placeholder:'8000 or 192.168.1.10:8000',spellCheck:false}),
          button(busy?'Checking…':'Find models',find,!row.url.trim()||busy)),
        h('label',{className:'li-field'},'Request format',h('select',{value:row.mode,onChange:e=>set({mode:e.target.value})},
          modes.map(([id,label])=>h('option',{key:id,value:id},label)))),
        err&&h('p',{role:'alert'},err),note&&h('p',{role:'status'},note),
        h('div',{className:'li-line li-between'},h('small',null,'Models in picker · '+row.models.filter(m=>m.enabled).length),
          button('Add manually',()=>set({models:[...row.models,{id:'',name:'',context:32768,max:4096,vision:false,enabled:true}]}))),
        row.models.map((m,i)=>h('details',{className:'li-model',key:i,ref:el=>{if(el&&!m.id)el.open=true}},
          h('summary',null,m.name||m.id||'New model',!m.enabled&&h('small',null,' · Hidden')),
          h('div',{className:'li-stack'},
            text('Model ID',m.id,v=>model(i,{id:v}),{spellCheck:false}),
            text('Picker name',m.name,v=>model(i,{name:v}),{placeholder:m.id}),
            h('div',{className:'li-line'},
              text('Context tokens',m.context,v=>model(i,{context:Number(v)}),{type:'number',min:512}),
              text('Max output tokens',m.max,v=>model(i,{max:Number(v)}),{type:'number',min:1})),
            m.context-m.max<20000&&h('small',null,'This window may be too small for chats with many tools. Use a lighter preset or increase the context on the server first.'),
            h('div',{className:'li-line li-between'},check('Show in picker',m.enabled,v=>model(i,{enabled:v})),
              check('Images',m.vision,v=>model(i,{vision:v})),
              h('button',{type:'button',className:'li-delete',onClick:()=>set({models:row.models.filter((_,n)=>n!==i)})},'Remove model'))))))
    }
    function Settings(){
      const [saved,setSaved]=R.useState(),[rows,setRows]=R.useState([]),[busy,setBusy]=R.useState(false)
      const [err,setErr]=R.useState(''),[status,setStatus]=R.useState('')
      function load(data){setSaved(data);setRows(data.rows)}
      R.useEffect(()=>{let active=true;api('settings').then(d=>{if(active)load(d)}).catch(e=>{if(active)setErr(e.message)});return()=>{active=false}},[])
      function edit(next){setRows(next);setErr('');setStatus('')}
      const changed=saved&&JSON.stringify(rows)!==JSON.stringify(saved.rows)
      async function save(){
        setBusy(true);setErr('')
        try{load(await api('save',{rows,revision:saved.revision}));setStatus('Saved. The model picker is up to date.')}
        catch(e){setErr(e.message)}
        finally{setBusy(false)}
      }
      if(!saved)return h('p',{role:err?'alert':'status'},err||'Loading servers…')
      return h('section',{className:'local-inf','aria-label':'Local inference servers'},h('style',null,css),
        h('div',{className:'li-stack'},
          h('div',{className:'li-line li-between'},h('h3',null,'Inference servers'),
            button('Add server',()=>edit([...rows,{key:crypto.randomUUID(),name:'',url:'',mode:'standard',enabled:true,models:[]}]),busy)),
          h('p',null,'Enter a local port or a trusted LAN address. Find the models you want, then save to show them under Local Switcher in chat.')),
        h('fieldset',{disabled:busy,style:{border:0,padding:0,margin:0,minWidth:0}},
          rows.map((row,i)=>h(Server,{row,key:row.key,edit:r=>edit(rows.map((v,n)=>i===n?r:v)),remove:()=>edit(rows.filter((_,n)=>i!==n)),setWorking:setBusy}))),
        err&&h('p',{role:'alert'},err),
        h('div',{className:'li-line li-footer'},rows.length>1&&h('button',{type:'button',className:'li-delete',disabled:busy,onClick:()=>edit([])},'Clear servers'),
          h('small',{role:'status'},status||(changed?'Unsaved changes':'')),
          changed&&button('Discard',()=>edit(saved.rows),busy),button('Save',save,busy||!changed,'primary')))
    }
    return {inject:['slots','connection'],apply(ctx){
      ctx.slots.inject('plugins.bundle.config',()=>ctx.slots.register({name:'plugins.bundle.config',key:'dsh-local-switcher'},Settings))
    }}
  }
})
