'use strict'
// Research-only bounded replacement. Scope identity is local metadata, not
// authorization. Never infer that a client still has a body from a server hit.
function createReceiptRetention(policy){
 if(!['scope-fifo','protected'].includes(policy))throw Error('Unknown receipt retention policy')
 const entries=new Map(),scopes=new Map(),limit=8,protectedLimit=4
 function remove(key){const e=entries.get(key);if(!e)return;entries.delete(key);scopes.delete(e.scope)}
 function set(key,value,scope=key){
  const previous=scopes.get(scope),repeated=scopes.has(scope)
  if(entries.has(key)&&entries.get(key).scope!==scope)throw Error('Receipt key collision')
  if(repeated)remove(previous)
  entries.set(key,{value,scope,protected:policy==='protected'&&repeated});scopes.set(scope,key)
  if(policy==='protected'){
   const hot=[...entries].filter(([,e])=>e.protected)
   if(hot.length>protectedLimit)hot[0][1].protected=false
  }
  while(entries.size>limit){
   const victim=[...entries].find(([,e])=>!e.protected)??[...entries][0]
   remove(victim[0])
  }
 }
 return {get:key=>entries.get(key)?.value,has:key=>entries.has(key),set,
  replace(key,value){const e=entries.get(key);if(e)e.value=value},
  clear(){entries.clear();scopes.clear()},get size(){return entries.size}}
}
module.exports={createReceiptRetention}
