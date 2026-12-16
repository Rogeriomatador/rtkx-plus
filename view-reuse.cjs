'use strict'
const {createHash}=require('node:crypto')
const digest=text=>createHash('sha256').update(text).digest('hex')
// Remember only successful, actually delivered views, for this snapshot's lifetime.
// The response is regenerated from fresh input before any comparison. Only the
// server's leading ID is excluded. IDs inside source text remain significant.
function checkView(doc,old,args,text){
  const prefix='{"id":"'+doc.id+'",'
  const json=text.startsWith(prefix)
  if(!json&&!text.startsWith(doc.id+' '))return false
  const body=text.slice(json?prefix.length:doc.id.length)
  const hash=digest((json?'json:':'text:')+body)
  const options=Object.keys(args).filter(k=>!['op','file','source','params','since'].includes(k)).sort()
  const key=digest(JSON.stringify(options.map(k=>[k,args[k]])))
  const equal=old?.scope===doc.scope&&old?.type===doc.type&&old?.views?.get(key)===hash
  const views=doc.views??=new Map()
  views.delete(key)
  if(views.size>=32)views.delete(views.keys().next().value)
  views.set(key,hash)
  return equal
}
module.exports={checkView}
