import fs from 'node:fs';
import path from 'node:path';
import {createHmac,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {loadLocalRuntimeEnv} from './local-runtime-env.mjs';
const args=process.argv.slice(2),directory=args[0];
if(!directory)throw Error('Supply the private prepared archive directory. Default is inspection only; --execute writes owner-ledger records, never model observations.');
const root=path.resolve(directory),meta=JSON.parse(fs.readFileSync(path.join(root,'batches.json'),'utf8'));
if(!Number.isInteger(meta.count)||meta.count<1||meta.count>1000)throw Error('Invalid bounded batch index.');
if(!args.includes('--execute')){console.log(JSON.stringify({dryRun:true,batches:meta.count,records:meta.records,modelEligible:0}));process.exit();}
const at=args.indexOf('--origin'),origin=at>=0?args[at+1]:'https://sim-lab-v2.vercel.app';
if(!/^https:\/\/sim-lab-v2(?:-[a-z0-9-]+-sim-lab-sports-projects)?\.vercel\.app$|^http:\/\/(localhost|127\.0\.0\.1):3000$/.test(origin))throw Error('Existing owned SIM LABS origin required.');
loadLocalRuntimeEnv();const token=process.env.SIMLAB_ADMIN_TOKEN;if(!token||token.length<32)throw Error('Private local owner authentication is unavailable.');
const payload=`${Date.now()-1000}.${randomBytes(24).toString('hex')}`,cookie=`simlab_admin=${payload}.${createHmac('sha256',token).update(payload).digest('hex')}`;
let vc;
if(args.includes('--vercel-cli')){const cache=path.join(process.env.LOCALAPPDATA??'', 'npm-cache/_npx');vc=fs.readdirSync(cache).map(d=>path.join(cache,d,'node_modules/vercel/dist/vc.js')).find(fs.existsSync);if(!vc)throw Error('Authenticated Vercel CLI is not available.');}
let inserted=0;
for(let i=0;i<meta.count;i++){
 const file=path.join(root,'batch-'+String(i).padStart(3,'0')+'.json');let status,result;
 try{
  if(vc){const raw=execFileSync(process.execPath,[vc,'curl','/api/admin/history/archive','--deployment',origin,'--scope','sim-lab-sports-projects','--','--silent','--request','POST','--header','Origin: '+origin,'--header','Cookie: '+cookie,'--header','Content-Type: application/json','--data-binary','@'+file,'--write-out','\nHTTP_STATUS_%{http_code}'],{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:90000,maxBuffer:200000});const parts=raw.split('\nHTTP_STATUS_');result=JSON.parse(parts[0]);status=Number(parts[1]);}
  else{const response=await fetch(origin+'/api/admin/history/archive',{method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json'},body:fs.readFileSync(file,'utf8'),redirect:'error',signal:AbortSignal.timeout(65000)});status=response.status;result=await response.json();}
 }catch{throw Error('Owner archive transport failed; no credentials or private batch contents were printed. Retry only after checking import status.');}
 if(status!==200)throw Error('Owner archive rejected the batch (HTTP '+status+'). Check the owner session, manifest and reviewed migration.');
 inserted+=result.inserted;console.log(JSON.stringify({batch:i+1,total:meta.count,inserted:result.inserted,records:result.records,complete:result.complete,modelEligible:result.modelEligible}));
}
console.log(JSON.stringify({completed:true,inserted,modelEligible:0}));
