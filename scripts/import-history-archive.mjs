import fs from 'node:fs';
import path from 'node:path';
import {createHmac,randomBytes} from 'node:crypto';
import {loadLocalRuntimeEnv} from './local-runtime-env.mjs';
import {inspectHistoryRows,parseHistoryFile} from '../src/lib/analytics/history-contract.ts';
const args=process.argv.slice(2),file=args[0],option=name=>args[args.indexOf(name)+1];
if(!file)throw Error('Usage: import-history-archive.mjs private.csv|json [--execute --source reviewed-source-id --origin https://owned-app]');
const format=path.extname(file).toLowerCase()==='.csv'?'csv':'json',content=fs.readFileSync(file,'utf8'),rows=parseHistoryFile(content,format),inspection=inspectHistoryRows(rows);
if(!args.includes('--execute')){console.log(JSON.stringify({dryRun:true,rows:rows.length,eligible:inspection.accepted.length,errors:inspection.errors,stored:0},null,2));process.exit();}
const sourceId=option('--source'),origin=args.includes('--origin')?option('--origin'):'https://sim-lab-v2.vercel.app';
if(!sourceId||!/^https:\/\/sim-lab-v2(?:-[a-z0-9]+-sim-lab-sports-projects)?\.vercel\.app$|^http:\/\/(localhost|127\.0\.0\.1):3000$/.test(origin))throw Error('Reviewed source ID and existing owned SIM LABS origin required.');
loadLocalRuntimeEnv();const token=process.env.SIMLAB_ADMIN_TOKEN;if(!token||token.length<32)throw Error('Private owner authentication is not configured locally. Never paste it in source or command arguments.');
const payload=`${Date.now()-1000}.${randomBytes(24).toString('hex')}`,cookie=`${payload}.${createHmac('sha256',token).update(payload).digest('hex')}`;
try{const r=await fetch(origin+'/api/admin/history',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:'simlab_admin='+cookie},body:JSON.stringify({sourceId,filename:path.basename(file),format,content,dryRun:false}),redirect:'error',signal:AbortSignal.timeout(65000)});
 const result=await r.json();console.log(JSON.stringify({http:r.status,...result},null,2));if(!r.ok)process.exitCode=1;
}catch{console.error('Authenticated import did not complete. Check the owner session, protected Preview access and audit history before retrying. Credentials and archive contents were not printed.');process.exitCode=1;}
