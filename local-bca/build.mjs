import {build} from 'vite'
import {readFileSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const demo=readFileSync('local-bca/sample-bca.js','utf8')
const outDir=path.resolve('local-bca/app')

await build({configFile:false,envFile:false,esbuild:{jsx:'automatic'},plugins:[{name:'local-only',enforce:'pre',transform(s,id){
 if(id.endsWith('/src/lib/supabase.ts'))return demo
 if(id.includes('/src/'))return s.replaceAll('localStorage','sessionStorage')
}}],build:{outDir,emptyOutDir:true}})
