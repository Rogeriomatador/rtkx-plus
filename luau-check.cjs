'use strict'
// Reads one Luau script and tells what will fail or hurt: names that exist nowhere, a function used before it is made,
// loops that freeze, server and client mixed up, remotes that trust the player, saves without pcall.
// It only reports what it can show in a row. No guess, so a clean script answers with nothing.
const path=require('node:path')
const GLOBALS=new Set(`_G _VERSION assert error getfenv getmetatable ipairs loadstring newproxy next pairs pcall print rawequal rawget rawlen rawset require select setfenv setmetatable tonumber tostring type typeof unpack xpcall collectgarbage gcinfo
bit32 buffer coroutine debug math os string table task utf8 vector integer shared script game workspace plugin Game Workspace Instance Enum CFrame Vector2 Vector3 Vector2int16 Vector3int16 Color3 BrickColor UDim UDim2 Rect Region3 Region3int16 Ray Random TweenInfo NumberRange NumberSequence NumberSequenceKeypoint ColorSequence ColorSequenceKeypoint PhysicalProperties RaycastParams OverlapParams PathWaypoint DateTime Faces Axes Font Content SharedTable FloatCurveKey RotationCurveKey CatalogSearchParams DockWidgetPluginGuiInfo Secret SecurityCapabilities AdReward
tick time elapsedTime wait spawn delay warn settings UserSettings stats printidentity version PluginManager DebuggerManager ypcall self`.split(/\s+/))
const YIELDS=/(?:^|[.:])(?:wait|Wait|WaitForChild|yield|InvokeServer|InvokeClient|GetAsync|SetAsync|UpdateAsync|IncrementAsync|RequestAsync|PostAsync|PlayLocalAudio|MoveTo|PromptPurchase|\w+Async|andThen|await|expect|sleep|delay)$/
// These never wait.
const PLAIN=/^(?:print|warn|error|assert|pairs|ipairs|next|select|type|typeof|tostring|tonumber|rawget|rawset|unpack|setmetatable|(?:math|table|string|os|utf8|bit32|buffer|debug)\.\w+|\w+\.new|.*:(?:GetChildren|GetDescendants|FindFirstChild\w*|IsA|Destroy|Clone|GetAttribute|SetAttribute|GetService|GetPlayers|FireServer|FireClient|FireAllClients|Lerp))$/
let loading
async function parser(){const {Parser,Language}=require('web-tree-sitter');await Parser.init();const p=new Parser();p.setLanguage(await Language.load(path.join(__dirname,'vendor','tree-sitter-luau.wasm')));return p}
// Newer than the grammar, as in relations.cjs. Same length, so every position stays.
const known=s=>s.replace(/^([ \t]*)((?:@\w+[ \t]*|@\[[^\]\n]*\][ \t]*)+)(?=(?:local[ \t]+)?function\b|\r?$)/gm,(_,a,b)=>a+' '.repeat(b.length)).replace(/^([ \t]*)((?:export[ \t]+)?type[ \t]+)(?=function[ \t]+\w)/gm,(_,a,b)=>a+' '.repeat(b.length))
const textOf=n=>n?.type==='string'?n.text.replace(/^(["'`])([\s\S]*)\1$/,'$2'):null
/* side: server | client | module | unknown. Gives {notes:[{row,level,text}], remotes, requires, exports, rows}. */
async function check(source,{side='unknown'}={}){
  const p=await (loading??=parser()),src=known(String(source).replace(/\r\n/g,'\n')),tree=p.parse(src),notes=[],remotes=[],requires=[],services=new Map(),values=new Map(),stores=new Set()
  if(!tree)throw Error('Parser interrupted')
  const say=(n,level,text)=>{const row=typeof n==='number'?n:n.startPosition.row+1;if(!notes.some(x=>x.text===text&&x.row===row))notes.push({row,level,text})}
  try{
    const root=tree.rootNode,written=new Set(),pending=[],kids=n=>n.namedChildren.filter(c=>c.type!=='comment')
    let broken=0
    if(root.hasError){const q=[root];while(q.length&&!broken){const n=q.shift();if(n.type==='ERROR'||n.isMissing){broken=n.startPosition.row+1;break}for(let i=0;i<n.childCount;i++){const c=n.child(i);if(c.hasError||c.isMissing||c.type==='ERROR')q.push(c)}}}
    if(broken){
      // The grammar can be older than the language. Say so only for shapes that are always wrong.
      const line=src.split('\n')[broken-1]??'';say(broken,'maybe','could not read from here on. Check the syntax near: '+line.trim().slice(0,80))
    }
    const scope=up=>({up,names:new Map()}),put=(s,name,row,o={})=>s.names.set(name,{row,...o}),find=(s,name)=>{for(;s;s=s.up){const v=s.names.get(name);if(v)return v}return null}
    // Values that say what a name is: a remote, a service, a module.
    const remote=n=>{ // ...:WaitForChild("Buy") / ....Buy / a local that holds one
      if(!n)return null;if(n.type==='identifier')return values.get(n.text)??null
      if(n.type==='function_call'){const f=n.childForFieldName('name');if(f?.type==='method_index_expression'&&/:(?:WaitForChild|FindFirstChild)$/.test(f.text)){const a=kids(n.childForFieldName('arguments')??n)[0];return textOf(a)}return null}
      if(n.type==='dot_index_expression')return n.text.split('.').at(-1);if(n.type==='bracket_index_expression')return textOf(kids(n).at(-1));return null
    }
    const EVENTS={FireServer:['send','server'],InvokeServer:['send','server'],FireClient:['send','client'],FireAllClients:['send','client'],InvokeClient:['send','client']},HEAR={OnServerEvent:'server',OnServerInvoke:'server',OnClientEvent:'client',OnClientInvoke:'client'}
    const hear=(n,fn)=>{const [,obj,ev]=/^([\s\S]*)\.(On(?:Server|Client)(?:Event|Invoke))$/.exec(n.text)??[];if(!ev)return;const name=remote(kids(n)[0])??obj.split(/[.:]/).at(-1);remotes.push({name,way:'hear',at:HEAR[ev],row:n.startPosition.row+1});if(HEAR[ev]==='server'&&fn?.type==='function_definition')trust(fn,name)}
    // What comes from a player can be anything.
    function trust(fn,name){
      const ps=kids(fn.childForFieldName('parameters')??fn).filter(c=>c.type==='parameter').map(c=>c.namedChild(0)?.text).filter(Boolean),given=ps.slice(1).filter(x=>x!=='...'&&x!=='_');if(!given.length)return
      const body=fn.childForFieldName('body')?.text??fn.text.replace(/^[^\n]*\n/,''),risky=x=>new RegExp('[-+*/%]=?\\s*'+x+'\\b|\\b'+x+'\\s*[-+*/%]|\\bfor\\b[^\\n]*,\\s*'+x+'\\s*(?:,|do\\b)|[^=~<>]=\\s*'+x+'\\b(?!\\s*(?:==|~=|and|or|<|>|\\())|(?:FindFirstChild|WaitForChild|SetAsync|TakeDamage)\\w*\\([^\\n]*\\b'+x+'\\b|\\b'+x+'[.:]\\w').test(body),tested=x=>new RegExp('\\b(?:type|typeof|tonumber|assert|tostring|math\\.\\w+|table\\.find|\\w*[Vv]alid\\w*|\\w*[Cc]heck\\w*|\\w*[Ss]anit\\w*|is\\w+|t\\.\\w+)\\s*\\([^)\\n]*\\b'+x+'\\b|\\b'+x+'\\s*(?:==|~=)|(?:==|~=)\\s*'+x+'\\b|\\b'+x+'\\s*[<>]').test(body)
      // Only what goes straight into a sum, a loop, a property or a search. What is handed to another function may be checked there.
      const loose=given.filter(x=>risky(x)&&!tested(x))
      if(loose.length)say(fn,'risk','remote '+name+' uses '+loose.join(', ')+' from the player without checking the type or the limits')
    }
    // A function of the script that runs one of its own parameters inside pcall protects what it is given: try(3, function() ... end).
    const guards=new Set(),holds=n=>{let own=null;for(let q=n.parent;q&&!own;q=q.parent)if(/^function_d/.test(q.type))own=q;if(own?.type!=='function_declaration')return;const first=kids(n.childForFieldName('arguments')??n)[0];if(first?.type==='identifier'&&kids(own.childForFieldName('parameters')??own).some(p=>(p.type==='identifier'?p:kids(p)[0])?.text===first.text))guards.add(own.childForFieldName('name')?.text)}
    if(/pcall/.test(src))for(const q=[root];q.length;){const n=q.pop();if(n.type==='function_call'&&/^x?pcall$/.test(n.childForFieldName('name')?.text??''))holds(n);q.push(...n.namedChildren)}
    const pcalled=n=>{for(let q=n.parent;q;q=q.parent){if(q.type!=='function_call')continue;const f=q.childForFieldName('name')?.text??'';if(/^x?pcall$/.test(f)||guards.has(f))return true}return false}
    function call(n){
      const f=n.childForFieldName('name'),name=f?.text??'',args=kids(n.childForFieldName('arguments')??n);if(!f)return
      if(name==='require'&&args[0])requires.push({text:args[0].text,name:remote(args[0])??args[0].text.split(/[.:]/).at(-1),row:n.startPosition.row+1})
      if(/^(wait|spawn|delay)$/.test(name))say(n,'hint','old '+name+'(): use task.'+name+'()')
      if(name==='Instance.new'&&args.length>1)say(n,'hint','Instance.new with a parent is slow: set the properties, then Parent last')
      if(f.type==='method_index_expression'){
        const m=name.split(':').at(-1),obj=kids(f)[0]
        if(EVENTS[m])remotes.push({name:remote(obj)??obj.text.split(/[.:]/).at(-1),way:'send',at:EVENTS[m][1],row:n.startPosition.row+1})
        if((m==='Connect'||m==='Once'||m==='connect')&&obj){if(m==='connect')say(n,'hint','old :connect(): use :Connect()');hear(obj,args[0])}
        if(/^(?:GetAsync|SetAsync|UpdateAsync|IncrementAsync|RemoveAsync|GetSortedAsync)$/.test(m)&&(/store|data|save/i.test(obj.text)||stores.has(obj.text))&&!pcalled(n))say(n,'risk',m+' without pcall: when Roblox fails, this script stops and the player can lose data')
        if(m==='GetService'){const s=textOf(args[0]);if(s){services.set(s,n.startPosition.row+1);if(side==='client'&&/^(?:ServerStorage|ServerScriptService|DataStoreService|MemoryStoreService)$/.test(s))say(n,'error',s+' does not work on the client');if(side==='server'&&/^(?:UserInputService|ContextActionService)$/.test(s))say(n,'risk',s+' does nothing on the server')}}
        if(side==='server'&&EVENTS[m]&&EVENTS[m][1]==='server')say(n,'error',m+' runs only on the client')
        if(side==='client'&&EVENTS[m]&&EVENTS[m][1]==='client')say(n,'error',m+' runs only on the server')
      }
    }
    const loopStops=b=>{const q=[b];while(q.length){const n=q.pop();if(/^(?:break|return)_statement$/.test(n.type))return true;if(n.type==='function_call'&&YIELDS.test(n.childForFieldName('name')?.text??''))return true;if(/^function_(?:definition|declaration)$/.test(n.type)&&n!==b)continue;for(const c of kids(n))q.push(c)}return false}
    const calls=b=>{const out=[],q=[b];while(q.length){const n=q.pop();if(n.type==='function_call')out.push(n.childForFieldName('name')?.text??'');if(!/^function_(?:definition|declaration)$/.test(n.type))q.push(...kids(n))}return out}
    const frozen=[]
    // Names, in the order in which Luau sees them.
    const use=(n,s)=>{const name=n.text;if(!find(s,name)&&!GLOBALS.has(name))pending.push({name,row:n.startPosition.row+1,s})}
    const block=(n,s)=>{for(const c of kids(n))walk(c,s)}
    function fn(n,s,method){const inner=scope(s);if(method)put(inner,'self',0);for(const q of kids(n.childForFieldName('parameters')??{namedChildren:[]}))if(q.type==='parameter'){const x=q.namedChild(0);if(x?.type==='identifier')put(inner,x.text,x.startPosition.row+1)}const b=n.childForFieldName('body');if(b)block(b,inner)}
    function walk(n,s){
      switch(n.type){
        case 'comment':case 'number':case 'type_definition':case 'attribute':return
        case 'string':for(const c of kids(n))if(c.type==='interpolation')block(c,s);return
        case 'identifier':return use(n,s)
        case 'variable_declaration':{
          const a=kids(n).find(c=>c.type==='assignment_statement'),q=a??n,names=kids(kids(q).find(c=>c.type==='variable_list')??{namedChildren:[]}).filter(c=>c.type==='identifier'),held=kids(kids(q).find(c=>c.type==='expression_list')??{namedChildren:[]})
          held.forEach(h=>walk(h,s));names.forEach((x,i)=>{put(s,x.text,x.startPosition.row+1,{fn:held[i]?.type==='function_definition'});const v=held[i]&&remote(held[i]);if(v)values.set(x.text,v);if(held[i]&&/:Get(?:Ordered|Global)?DataStore\(/.test(held[i].text))stores.add(x.text)});return
        }
        case 'assignment_statement':case 'update_statement':{
          const l=kids(kids(n).find(c=>c.type==='variable_list')??{namedChildren:[]}),r=kids(kids(n).find(c=>c.type==='expression_list')??{namedChildren:[]});r.forEach(h=>walk(h,s))
          l.forEach((x,i)=>{if(x.type==='identifier'){if(!find(s,x.text)){if(n.type==='update_statement')use(x,s);else if(!GLOBALS.has(x.text)){written.add(x.text);say(x,'hint','global '+x.text+': write local, or two scripts can mix it up')}}}else{walk(x,s);if(/\.On(?:Server|Client)Invoke$/.test(x.text))hear(x,r[i])}});return
        }
        case 'function_declaration':{
          const x=n.childForFieldName('name'),local=/^local\b/.test(n.text);if(x?.type==='identifier'){if(local)put(s,x.text,x.startPosition.row+1,{fn:true});else if(!find(s,x.text)){written.add(x.text);put(s,x.text,x.startPosition.row+1,{fn:true})}}else if(x)walk(kids(x)[0],s)
          return fn(n,s,x?.type==='method_index_expression')
        }
        case 'function_definition':return fn(n,s)
        case 'for_statement':{const inner=scope(s),h=kids(n)[0],l=h&&kids(h);if(h?.type==='for_numeric_clause'){l.slice(1).forEach(x=>walk(x,s));if(l[0])put(inner,l[0].text,0)}else if(h){l.filter(c=>c.type!=='variable_list').forEach(x=>block(x,s));kids(l.find(c=>c.type==='variable_list')??{namedChildren:[]}).forEach(x=>{if(x.type==='identifier')put(inner,x.text,0)})}const b=n.childForFieldName('body')??kids(n).find(c=>c.type==='block');if(b)block(b,inner);return}
        case 'while_statement':{const [c,b]=[kids(n)[0],kids(n).find(x=>x.type==='block')];if(c)walk(c,s);if(b){if((c?.type==='true'||c?.type==='number')&&!loopStops(b))frozen.push([n,calls(b)]);block(b,scope(s))}else if(c?.type==='true')say(n,'error','while true with nothing that waits: the game freezes');return}
        case 'repeat_statement':{const inner=scope(s),b=kids(n).find(x=>x.type==='block');if(b)block(b,inner);for(const x of kids(n))if(x!==b)walk(x,inner);return}
        case 'block':case 'do_statement':case 'else_statement':return block(n,scope(s))
        case 'if_statement':case 'elseif_statement':for(const c of kids(n))walk(c,s);return
        case 'dot_index_expression':{const o=kids(n)[0];if(side==='server'&&/(?:^|\.)LocalPlayer$/.test(n.text)&&/^(?:game\.)?Players\.LocalPlayer$/.test(n.text))say(n,'error','Players.LocalPlayer is nil on the server');if(o?.type==='function_call'&&/:FindFirstChild(?:OfClass|WhichIsA)?$/.test(o.childForFieldName('name')?.text??''))say(n,'risk',o.text.replace(/\s+/g,' ').slice(0,60)+' can be nil here: test it before .'+n.text.split('.').at(-1).slice(0,30));return o&&walk(o,s)}
        case 'method_index_expression':return kids(n)[0]&&walk(kids(n)[0],s)
        case 'field':{const c=kids(n),named=n.child(0)?.type==='identifier'&&n.child(1)?.text==='=';(named?c.slice(1):c).forEach(x=>walk(x,s));return}
        case 'cast_expression':case 'type_cast':case 'cast':return kids(n)[0]&&walk(kids(n)[0],s)
        case 'function_call':{call(n);const f=n.childForFieldName('name');if(f)walk(f,s);const a=n.childForFieldName('arguments');if(a)block(a,s);return}
        case 'ERROR':return
        default:if(/type/.test(n.type)&&n.type!=='type_instantiation')return;block(n,s)
      }
    }
    const top=scope(null);block(root,top)
    if(!broken){
      const by=new Map();for(const q of pending){if(written.has(q.name))continue;const later=find(q.s,q.name),k=q.name+(later?'|'+later.row:'');(by.get(k)??by.set(k,{...q,later,rows:[]}).get(k)).rows.push(q.row)}
      for(const q of by.values())say(q.row,'error',q.later?.row?q.name+' is used here but is only made at row '+q.later.row+': move it up':q.name+' does not exist in this script'+(q.rows.length>1?' (also rows '+q.rows.slice(1,5).join(', ')+')':''))
    }
    // A loop that calls a function of this script may wait inside it.
    const waits=new Set();{const q=[root];while(q.length){const n=q.pop();if(/^function_(?:declaration|definition)$/.test(n.type)&&n.childForFieldName('body')&&calls(n.childForFieldName('body')).some(c=>YIELDS.test(c))){const x=n.childForFieldName('name')?.text;if(x)waits.add(x.split(/[.:]/).at(-1))}q.push(...kids(n))}}
    for(const [n,all] of frozen){const c=all.filter(x=>!PLAIN.test(x));if(!c.some(x=>waits.has(x.split(/[.:]/).at(-1))))say(n,c.length?'risk':'error','while true with nothing that waits: the game freezes'+(c.length?', unless one of its calls waits':''))}
    const order={error:0,risk:1,maybe:2,hint:3};notes.sort((a,b)=>order[a.level]-order[b.level]||a.row-b.row)
    return {notes,remotes,requires,services:[...services.keys()],rows:src.split('\n').length}
  }finally{tree.delete()}
}
const sign={error:'ERROR',risk:'RISK',maybe:'?',hint:'hint'}
// Rows of one kind of hint are told once.
function report(notes,{hints=true}={}){const out=[],seen=new Map();for(const n of notes){if(n.level!=='hint'){out.push(n.row+' '+sign[n.level]+' '+n.text);continue}if(!hints)continue;const k=n.text.replace(/^global \w+/,'global');const l=seen.get(k);if(l)l.rows.push(n.row);else{const q={k:n.text,rows:[n.row]};seen.set(k,q);out.push(q)}}return out.map(x=>typeof x==='string'?x:x.rows.slice(0,6).join(',')+(x.rows.length>6?'…':'')+' hint '+x.k).join('\n')}
module.exports={check,report}
