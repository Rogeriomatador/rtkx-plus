'use strict'
// Lists of Studio objects (search_game_tree) as an indented tree. Studio repeats the whole path, the parent and the name in
// every object. Here each name is written once under its parent. Nothing is lost: any other field stays, as it came.
const LEAST=1200,SAME=3,OWN=new Set(['parentName','fullPath','name','className','childSummary','unexploredChildCount','children'])
const word=s=>/^[^\s,:=×"]+(?: [^\s,:=×"]+)*$/.test(s)&&!s.includes(' = ')?s:JSON.stringify(s)
// "5 children (5 Motor6D)" says the number twice.
function inside(o){
  const m=/^(\d+) child(?:ren)? \((.+)\)$/.exec(o.childSummary??''),n=o.unexploredChildCount
  const said=m&&Number(m[1])===n?'('+m[2]+')':o.childSummary!==undefined||n!==undefined?JSON.stringify({childSummary:o.childSummary,unexploredChildCount:n}):''
  const rest=Object.fromEntries(Object.entries(o).filter(([k])=>!OWN.has(k)))
  return (said?' '+said:'')+(Object.keys(rest).length?' '+JSON.stringify(rest):'')
}
function tree(text){
  if(typeof text!=='string'||text.length<LEAST)return null
  const note=/^(?:Note: [^\n]*\n\s*)+(?=\[)/.exec(text)?.[0]??''
  let list
  try{list=JSON.parse(text.slice(note.length))}catch{return null}
  if(!Array.isArray(list)||list.length<8)return null
  const top={kids:new Map()},at=new Map()
  for(const o of list){
    if(!o||typeof o!=='object'||typeof o.fullPath!=='string'||typeof o.name!=='string'||typeof o.className!=='string'||o.children!==undefined)return null
    const up=o.fullPath===o.name?'':o.fullPath.endsWith('.'+o.name)?o.fullPath.slice(0,-o.name.length-1):null
    if(up===null||o.parentName!==undefined&&up&&!(up===o.parentName||up.endsWith('.'+o.parentName)))return null
    // Objects with the same path, class and fields are counted. Studio gives them no other mark.
    const own=o.className+'\0'+inside(o)
    const n=at.get(o.fullPath+'\0'+own)
    if(n){n.times++;continue}
    const node={name:o.name,kind:o.className,more:inside(o),times:1,up,kids:[]}
    at.set(o.fullPath+'\0'+own,node)
    if(!at.has(o.fullPath))at.set(o.fullPath,node)
  }
  const roots=[]
  for(const [k,n] of at)if(k.includes('\0')){const p=n.up&&at.get(n.up);(p?p.kids:roots).push(n)}
  const kinds=n=>n.kids.map(k=>k.name+'\0'+k.kind+'\0'+k.more+'\0'+k.times+'\0'+kinds(k)).join('\n')
  const out=[],first=new Map()
  function list1(nodes,pad){
    for(let i=0;i<nodes.length;){
      const n=nodes[i]
      // Neighbours of the same class with nothing inside share one row.
      if(!n.kids.length&&!n.more){
        let j=i;while(j<nodes.length&&!nodes[j].kids.length&&!nodes[j].more&&nodes[j].kind===n.kind)j++
        out.push(pad+n.kind+': '+nodes.slice(i,j).map(x=>word(x.name)+(x.times>1?' ×'+x.times:'')).join(', '));i=j;continue
      }
      const head=pad+word(n.name)+' = '+n.kind+n.more+(n.times>1?' ×'+n.times:''),what=kinds(n),before=what.split('\n').length>=SAME?first.get(what):undefined
      if(before)out.push(head+' · same objects as '+word(before))
      else{out.push(head);if(n.kids.length){first.set(what,n.name);list1(n.kids,pad+' ')}}
      i++
    }
  }
  const by=new Map();for(const n of roots){if(!by.has(n.up))by.set(n.up,[]);by.get(n.up).push(n)}
  for(const [p,nodes] of by){if(p)out.push('in '+p);list1(nodes,p?' ':'')}
  const said=note.replace(/\s+$/,'')+(note?'\n':'')+out.join('\n')
  return said.length<text.length*.75?{text:said,objects:list.length}:null
}
const about=f=>'RTKX tree: all '+f.objects+' objects, each name once under its parent, as "Class: names" or "name = Class (children not listed)". ×N: that many with the same path.\n'
module.exports={tree,about,LEAST}
