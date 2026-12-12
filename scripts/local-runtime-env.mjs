import fs from 'node:fs';
import path from 'node:path';
import {parseEnv} from 'node:util';
import nextEnv from '@next/env';

export const usableValue=value=>typeof value==='string'&&!!value.trim()&&!/^(?:\[SENSITIVE\]|\*+|REDACTED|YOUR[_ -]|REPLACE[_ -])/i.test(value)&&!value.includes('[YOUR-');
const fallbackFiles=['.env.credentials.local','.env.admin.local','.env.sportsapipro.local'];
// Next's standard precedence remains authoritative. Custom private files only
// fill genuinely missing local values; masked Vercel exports never become keys.
export function loadLocalRuntimeEnv(directory=process.cwd(),development=true){
 nextEnv.loadEnvConfig(directory,development,{info(){},error(){}});
 const loaded=[];
 for(const file of fallbackFiles){const location=path.join(directory,file);if(!fs.existsSync(location))continue;const parsed=parseEnv(fs.readFileSync(location,'utf8'));
  for(const [name,value]of Object.entries(parsed))if(/^[A-Z][A-Z0-9_]*$/.test(name)&&!usableValue(process.env[name])&&usableValue(value)){process.env[name]=value;loaded.push(name);}
 }
 return {loadedNames:[...new Set(loaded)]};
}
