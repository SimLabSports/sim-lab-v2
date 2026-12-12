import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
// Bounded discovery of already-connected local datasets. No network collection,
// hidden API spending, schema changes or replacement of reviewed GCM models.
const nba=fs.existsSync('.cache/gcm/pattern-observations/nba-h2h-market.json')?'.cache/gcm/pattern-observations/nba-h2h-market.json':'.cache/gcm/nba-model-history.json';const datasets=[nba,'.cache/gcm/baseball_mlb-history.json','.cache/gcm/pattern-observations/nhl-h2h.json'].filter(p=>fs.existsSync(p));
for(const input of datasets){const output=execFileSync(process.execPath,['--experimental-strip-types','scripts/validate-pattern-history.mjs',input,'0.5','over','--publish'],{encoding:'utf8',maxBuffer:10000000});console.log(output);}
if(!datasets.length)console.log(JSON.stringify({status:'INSUFFICIENT_DATA',reason:'No preserved authentic connected NBA/MLB historical corpus is available. Exact-market observation arrays remain supported by validate-pattern-history.mjs.'}));
