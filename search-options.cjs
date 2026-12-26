'use strict'
// Match segments separated by / with **, or code points with * and ?.
// Only the latest star needs to backtrack. No platform-dependent case folding.
function wildcard(values,parts,star,one){
  let i=0,j=0,retry=-1,start=0
  while(i<values.length){
    if(parts[j]===star){retry=j++;start=i}
    else if(j<parts.length&&one(values[i],parts[j])){i++;j++}
    else if(retry>=0){j=retry+1;i=++start}
    else return false
  }
  while(parts[j]===star)j++
  return j===parts.length
}
function segment(value,part){
  if(typeof part==='string')return value===part
  return wildcard(Array.from(value),part,'*',(c,p)=>p==='?'||p===c)
}

// A small, portable subset of globs. Never expand a user pattern into a path.
function glob(pattern,name){
  if(pattern===undefined)return null
  if(typeof pattern!=='string'||!pattern.trim()||pattern.length>256||
     !pattern.isWellFormed()||/[\\:\0\r\n!{}[\]()]/.test(pattern)||
     pattern.split('/').some(p=>!p||p==='.'||p==='..'||(p.includes('**')&&p!=='**')))
    throw Error(name+': relative glob using /, *, ** or ? (max 256 characters)')
  const parts=pattern.split('/').map(p=>p!=='**'&&/[*?]/.test(p)?Array.from(p):p)
  if(parts.length===1)return rel=>parts[0]==='**'||segment(rel.slice(rel.lastIndexOf('/')+1),parts[0])
  return rel=>wildcard(rel.split('/'),parts,'**',segment)
}
function fileFilter({include,exclude}){
  const allow=glob(include,'include'),deny=glob(exclude,'exclude')
  // Only prune literal directory prefixes. Wildcards are matched on files.
  const prefix=include?.split(/[*?]/,1)[0]??''
  const folder=prefix.slice(0,prefix.lastIndexOf('/')+1)
  const skip=exclude?.endsWith('/**')&&!/[*?]/.test(exclude.slice(0,-3))?exclude.slice(0,-3):null
  return {
    descend(dir){
      return dir!==skip&&(!folder||folder.startsWith(dir+'/')||(dir+'/').startsWith(folder))
    },
    accepts(rel){return (!allow||allow(rel))&&!deny?.(rel)}
  }
}
function parseSearchArgs(args){
  const options={},positional=[],alternatives=[]
  for(let i=0;i<args.length;i++){
    const arg=args[i]
    if(!arg.startsWith('--')){positional.push(arg);continue}
    const key=arg.slice(2)
    if(key==='count'&&!options.countOnly){options.countOnly=true;continue}
    if(key==='auto'&&!options.view){options.view='auto';continue}
    if(key==='or'&&args[i+1]!==undefined){alternatives.push(args[++i]);continue}
    if(!['include','exclude','stamp','offset'].includes(key)||options[key]!==undefined||
       !args[i+1]||args[i+1].startsWith('--'))throw Error('Unknown, repeated or incomplete project-find option: '+arg)
    options[key]=args[++i]
  }
  if(positional.length>3||(positional.length===3&&options.offset!==undefined))
    throw Error('Use [LIMIT] [TOKENS] [OFFSET] and specify offset only once')
  const [limit,budget,offset=options.offset]=positional
  delete options.offset
  const numeric=s=>s===undefined?undefined:Number(s)
  return {limit:numeric(limit),budget:numeric(budget),offset:numeric(offset),options,alternatives}
}
module.exports={fileFilter,parseSearchArgs}
