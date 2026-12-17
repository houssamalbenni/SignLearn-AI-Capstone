import type {Plugin} from 'vite'
import {readFileSync,createReadStream,existsSync} from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
/** Candidate bytes are allowlisted on explicitly enabled local development servers; production builds exclude them. */
export function educationalPreview(enabled:boolean):Plugin{
 const root=path.resolve(import.meta.dirname,'..'),id='virtual:educational-preview',resolved='\0'+id
 let assets:unknown[]=[]
 const files=new Map<string,string>()
 if(enabled){
  const rows=JSON.parse(readFileSync(path.join(root,'content_candidates/phase10-3-preview-manifest.json'),'utf8')) as {id:string;path:string}[]
  assets=rows.filter(row=>existsSync(path.resolve(root,row.path))).map(row=>{
   const target=path.resolve(root,row.path)
   const extension=path.extname(target).toLowerCase()
   if(!target.startsWith(root+path.sep)||!/^assets\/signs\/(arabic|english)\//.test(row.path)||!/^[-a-z0-9.]+$/.test(row.id)||!['.png','.svg'].includes(extension))throw new Error('Unsafe preview asset')
   const src='/_educational-preview/'+createHash('sha256').update(row.id).digest('hex').slice(0,24)+path.extname(target);files.set(src,target)
   return {...row,src}
  })
 }
 return {name:'isolated-educational-preview',resolveId(source){if(source===id)return resolved},load(source){if(source===resolved)return `export const enabled=${enabled};export const assets=${JSON.stringify(assets)};`},configureServer(server){
  server.middlewares.use((req,res,next)=>{
   if(!req.url?.startsWith('/_educational-preview/'))return next()
   const file=files.get(req.url.split('?')[0]!)
   if(!file||!['GET','HEAD'].includes(req.method??'')){res.statusCode=404;res.end();return}
   res.setHeader('Content-Type',file.endsWith('.svg')?'image/svg+xml':file.endsWith('.png')?'image/png':'application/octet-stream');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store')
   if(req.method==='HEAD'){res.end();return}
   createReadStream(file).on('error',()=>{res.statusCode=500;res.end()}).pipe(res)
  })
 }}
}
