// Build the upstream v0.2.0 overlay, not a reconstruction. The bridge is the
// only browser-specific substitution for the application's preload API.
import {spawnSync} from 'node:child_process';
import {mkdtempSync,cpSync,rmSync,readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const commit='0de0dea0c709f6df1d91e219239c8cc4b5c66de9';
const inputs=['demo.html','bridge.js','web-demo.css'];
const output=join(root,'public','native-demo');
const hash=createHash('sha256').update(commit).update(readFileSync(fileURLToPath(import.meta.url)));
for(const f of inputs)hash.update(readFileSync(join(root,'native-demo',f)));
const stamp=hash.digest('hex');
try { if(readFileSync(join(output,'build.txt'),'utf8')===stamp)process.exit(0); } catch{}
const temp=mkdtempSync(join(tmpdir(),'quiet-helper-demo-'));
function run(command,args,cwd,extra={}) {
 const r=spawnSync(command,args,{cwd,env:{...process.env,...extra},stdio:'inherit',shell:process.platform==='win32'&&command==='npm'});
 if(r.status!==0)throw Error(command+' failed with status '+r.status,{cause:r.error});
}
try {
 run('git',['clone','--quiet','--depth','1','--branch','v0.2.0','https://github.com/develop-mdv/Quiet-Helper.git','app'],temp);
 const app=join(temp,'app');
 const actual=spawnSync('git',['rev-parse','HEAD'],{cwd:app,encoding:'utf8'}).stdout.trim();
 if(actual!==commit)throw Error('Unexpected Quiet Helper source revision');
 run('npm',['ci','--ignore-scripts','--no-audit','--no-fund'],app,{ELECTRON_SKIP_BINARY_DOWNLOAD:'1'});
 const renderer=join(app,'src','renderer');
 for(const f of inputs)cpSync(join(root,'native-demo',f),join(renderer,f));
 writeFileSync(join(app,'browser-vite.config.mjs'),`
  import {defineConfig} from 'vite';
  import react from '@vitejs/plugin-react';
  import {resolve} from 'node:path';
  export default defineConfig({root:resolve('src/renderer'),base:'./',plugins:[react()],
    resolve:{alias:{'@shared':resolve('src/shared')}},
    build:{outDir:resolve('demo-dist'),emptyOutDir:true,target:'es2022',assetsInlineLimit:0,rollupOptions:{input:resolve('src/renderer/demo.html')}}});
 `);
 run(process.execPath,['node_modules/vite/bin/vite.js','build','--config','browser-vite.config.mjs'],app);
 const dist=join(app,'demo-dist');
 renameSync(join(dist,'demo.html'),join(dist,'index.html'));
 writeFileSync(join(dist,'build.txt'),stamp);
 rmSync(output,{recursive:true,force:true});mkdirSync(output,{recursive:true});
 cpSync(dist,output,{recursive:true});
} finally {rmSync(temp,{recursive:true,force:true});}
