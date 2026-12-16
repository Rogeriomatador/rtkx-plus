'use strict'
// Count ordinary o200k_base tokens only (equivalent to encode(text, [], [])).
// Read the public vocabulary export. Latin-1 keys are a one-to-one view of
// UTF-8 bytes, including tokens that end inside a Unicode code point.
let vocabulary
function load(){
  const {bpe_ranks,pat_str}=require('js-tiktoken/ranks/o200k_base')
  const ranks=new Map()
  let maxBytes=0
  for(const line of bpe_ranks.split('\n')){
    if(!line)continue
    const fields=line.split(' ')
    const start=Number(fields[1])
    if(fields[0]!=='!'||!Number.isInteger(start))throw Error('Unexpected o200k_base vocabulary')
    for(let i=2;i<fields.length;i++){
      const key=Buffer.from(fields[i],'base64').toString('latin1')
      ranks.set(key,start+i-2)
      maxBytes=Math.max(maxBytes,key.length)
    }
  }
  if(ranks.size!==199998)throw Error('Unexpected o200k_base vocabulary size')
  return {ranks,maxBytes,pattern:pat_str}
}

// A candidate's priority is rank first, then its original byte offset.
// Removed pairs can stay in the heap until popped: pending records the only
// live rank for each position. A merge changes at most its two neighbors.
function mergeLength(bytes,{ranks,maxBytes}){
  const n=bytes.length
  const next=new Uint32Array(n+1),prev=new Int32Array(n+1),pending=new Uint32Array(n)
  // n-1 initial pairs. Each successful pop adds at most two and removes one.
  const heap=new Float64Array(2*n)
  let length=0,total=n
  function offer(i){
    const middle=next[i]
    pending[i]=0
    if(middle===n)return
    const end=next[middle]
    if(end-i>maxBytes)return
    const rank=ranks.get(bytes.slice(i,end))
    if(rank===undefined)return
    pending[i]=rank+1
    const key=rank*n+i
    let pos=length++
    while(pos>0){
      const parent=(pos-1)>>>1
      if(heap[parent]<=key)break
      heap[pos]=heap[parent]
      pos=parent
    }
    heap[pos]=key
  }
  for(let i=n-1;i>=0;i--){
    next[i]=i+1
    prev[i+1]=i
    offer(i)
  }
  while(length){
    const key=heap[0],last=heap[--length]
    let pos=0
    while(2*pos+1<length){
      let child=2*pos+1
      if(child+1<length&&heap[child+1]<heap[child])child++
      if(heap[child]>=last)break
      heap[pos]=heap[child]
      pos=child
    }
    heap[pos]=last
    const left=key%n
    if(!pending[left]||(pending[left]-1)*n+left!==key)continue
    const right=next[left]
    pending[right]=0
    next[left]=next[right]
    prev[next[left]]=left
    total--
    if(left)offer(prev[left])
    offer(left)
  }
  return total
}

function tokenCount(text){
  if(typeof text!=='string')throw Error('Expected text for token count')
  const vocab=vocabulary??=load()
  const re=new RegExp(vocab.pattern,'gu')
  // Only this call can reuse its own short pieces. Never retain source text.
  const cache=new Map()
  let tokens=0,match
  while((match=re.exec(text))){
    const piece=match[0]
    let length=cache.get(piece)
    if(length===undefined){
      const bytes=/[^\x00-\x7f]/.test(piece)?Buffer.from(piece).toString('latin1'):piece
      if(bytes.length===1||vocab.ranks.has(bytes))length=1
      else length=mergeLength(bytes,vocab)
      if(piece.length<=96&&cache.size<1024)cache.set(piece,length)
    }
    tokens+=length
  }
  return tokens
}
module.exports={tokenCount}
