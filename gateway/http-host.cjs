'use strict'
// Experimental stateless, single-operator loopback HTTP transport for a trusted tunnel.
// Not a public web server or OAuth implementation. Never proxy the approval port.
const http=require('node:http')
const {timingSafeEqual}=require('node:crypto')
async function startHttp({port,secret,handle}){
  if(!Number.isInteger(port)||port<0||port>65535||typeof secret!=='string'||!/^[a-f0-9]{64}$/i.test(secret))throw Error('Use a 64-hex random RTKX_GATEWAY_TOKEN and valid port')
  const expected=Buffer.from('Bearer '+secret)
  let host
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    const end=(status,error)=>{if(res.headersSent){res.destroy();return}res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify({error}))}
    if(req.headers.host!==host||req.url!=='/mcp'||req.headers.origin!==undefined)return end(403,'Forbidden')
    const auth=Buffer.from(req.headers.authorization??'')
    if(auth.length!==expected.length||!timingSafeEqual(auth,expected)){res.setHeader('WWW-Authenticate','Bearer');return end(401,'Unauthorized')}
    if(req.method!=='POST'){res.setHeader('Allow','POST');return end(405,'Stateless POST only')}
    if(req.headers['content-type']?.split(';')[0].trim()!=='application/json')return end(415,'JSON only')
    try{
      let size=0;const chunks=[]
      for await(const chunk of req){size+=chunk.length;if(size>65536)return end(413,'Request too large');chunks.push(chunk)}
      let body
      try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return end(400,'Invalid JSON')}
      if(!body||typeof body!=='object'||Array.isArray(body))return end(400,'Single JSON-RPC message only')
      await handle(req,res,body)
    }catch{return end(500,'Transport error')}
  })
  server.requestTimeout=15000;server.headersTimeout=5000;server.maxConnections=16
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve)})
  host='127.0.0.1:'+server.address().port
  return {url:'http://'+host+'/mcp',close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections()})}
}
function sdkHandler(session,diagnostics,firewall){
  const {makeServer}=require('./host.cjs')
  const {StreamableHTTPServerTransport}=require('@modelcontextprotocol/sdk/server/streamableHttp.js')
  return async(req,res,body)=>{
    const server=makeServer(session,diagnostics,firewall),transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true})
    try{await server.connect(transport);await transport.handleRequest(req,res,body)}
    finally{await server.close()}
  }
}
module.exports={startHttp,sdkHandler}
