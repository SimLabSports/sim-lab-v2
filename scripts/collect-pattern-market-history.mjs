import fs from 'node:fs';
import path from 'node:path';
import {createHmac,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import plan from '../data/pattern-historical-plan.json' with {type:'json'};
import {loadLocalRuntimeEnv} from './local-runtime-env.mjs';
loadLocalRuntimeEnv();
const args=process.argv.slice(2),option=name=>{const i=args.indexOf(name);return i>=0?args[i+1]:undefined;},base=option('--base')??'https://sim-lab-v2.vercel.app',directory=option('--output')??'.cache/gcm/pattern-market-snapshots',cli=option('--vercel-cli');
if(!/^https:\/\/sim-lab-v2(?:-[a-z0-9]+-sim-lab-sports-projects)?\.vercel\.app$/.test(base))throw Error('Only the existing Sim Lab production or protected project Preview origin is permitted.');
if(!args.includes('--execute')){console.log(JSON.stringify({mode:'DRY_RUN',batchId:plan.batchId,snapshots:plan.snapshots.length,estimatedCredits:plan.estimatedCredits,maximumCredits:plan.maximumCredits,reason:'--execute requires an explicitly approved server-side historical allowance. No provider request made.'}));process.exit(0);}
if((process.env.SIMLAB_ADMIN_TOKEN?.length??0)<32)throw Error('Private administrator configuration is required; never paste it into command arguments.');
fs.mkdirSync(directory,{recursive:true});let completed=0;
for(const entry of plan.snapshots){
 const file=path.join(directory,entry.date+'.json');if(fs.existsSync(file)){const old=JSON.parse(fs.readFileSync(file,'utf8'));if(old.status===200&&old.data?.batchId===plan.batchId){completed++;continue;}}
 const payload=(Date.now()-5000)+'.'+randomBytes(24).toString('hex'),cookie='simlab_admin='+payload+'.'+createHmac('sha256',process.env.SIMLAB_ADMIN_TOKEN).update(payload).digest('hex'),body=JSON.stringify({date:entry.date,confirm:'FETCH_ONE_APPROVED_NBA_HISTORICAL_SNAPSHOT'});let result;
 if(cli){let raw;try{raw=execFileSync(process.execPath,[cli,'curl','/api/admin/recovery/historical','--deployment',base,'--scope','sim-lab-sports-projects','--','--silent','--request','POST','--header','Origin: '+base,'--header','Cookie: '+cookie,'--header','Content-Type: application/json','--data',body,'--write-out','\nHTTP_STATUS_%{http_code}'],{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:150000,maxBuffer:10000000});}catch{throw Error('Protected collection transport failed; credential-bearing arguments withheld.');}const [data,status]=raw.split('\nHTTP_STATUS_');result={status:Number(status),data:JSON.parse(data)};
 }else{const response=await fetch(base+'/api/admin/recovery/historical',{method:'POST',headers:{Origin:base,Cookie:cookie,'Content-Type':'application/json'},body,signal:AbortSignal.timeout(65000)});result={status:response.status,data:await response.json()};}
 fs.writeFileSync(file,JSON.stringify(result));if(result.status!==200){console.log(JSON.stringify({stopped:true,date:entry.date,http:result.status,completed,reason:result.data.error??'Verified archive unavailable.'}));process.exitCode=1;break;}completed++;if(completed%10===0||completed===plan.snapshots.length)console.log(JSON.stringify({completed,total:plan.snapshots.length}));
}
