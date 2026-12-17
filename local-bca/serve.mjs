import http from 'node:http'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
const root=fileURLToPath(new URL('./app/',import.meta.url))
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'}
http.createServer(async(req,res)=>{
 try{
 if(!['localhost:5177','127.0.0.1:5177'].includes(req.headers.host)||req.method!=='GET')throw Error()
 const uri=decodeURIComponent(new URL(req.url,'http://localhost').pathname)
 const file=path.resolve(root,'.'+(path.extname(uri)?uri:'/index.html'))
 if(!file.startsWith(root)||!mime[path.extname(file)])throw Error()
 const data=await readFile(file)
 res.writeHead(200,{'Content-Type':mime[path.extname(file)],'Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; connect-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; frame-src 'self' blob:; frame-ancestors 'none'; form-action 'self'"});res.end(data)
 }catch{res.writeHead(404);res.end()}
}).listen(5177,'127.0.0.1',()=>console.log('Campus ERP sample portal at http://localhost:5177/preview/home'))

