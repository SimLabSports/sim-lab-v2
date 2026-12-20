import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {inspectHistoryRows,parseHistoryFile,digest} from '../src/lib/analytics/history-contract.ts';
const file=process.argv[2];if(!file)throw Error('Supply a private local CSV, JSON or ZIP path. This tool never imports records.');
const stat=fs.statSync(file);if(stat.size>50_000_000)throw Error('Archive exceeds the bounded 50 MB inspection size.');
if(path.extname(file).toLowerCase()==='.zip'){
 const command="Add-Type -AssemblyName System.IO.Compression.FileSystem; $z=[IO.Compression.ZipFile]::OpenRead($env:SIMLAB_ARCHIVE_PATH); try { $z.Entries | Select-Object -First 500 FullName,Length,CompressedLength | ConvertTo-Json -Compress } finally { $z.Dispose() }";
 const entries=JSON.parse(execFileSync('powershell.exe',['-NoProfile','-Command',command],{env:{...process.env,SIMLAB_ARCHIVE_PATH:path.resolve(file)},encoding:'utf8',stdio:['ignore','pipe','pipe']}));
 console.log(JSON.stringify({filename:path.basename(file),kind:'ZIP_INVENTORY_ONLY',entries,imported:0,note:'Inspect the actual CSV/JSON/SQLite contents before defining an explicit source mapping. No extraction or execution performed.'},null,2));
}else{
 const text=fs.readFileSync(file,'utf8'),format=path.extname(file).toLowerCase()==='.csv'?'csv':'json',rows=parseHistoryFile(text,format),r=inspectHistoryRows(rows);
 console.log(JSON.stringify({filename:path.basename(file),sha256:digest(text),rows:rows.length,columns:Object.keys(rows[0]??{}),individualEligible:r.accepted.length,kinds:r.accepted.reduce((a,r)=>(a[r.kind]=(a[r.kind]??0)+1,a),{}),errors:r.errors,imported:0},null,2));
}
