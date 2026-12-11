import fs from 'node:fs';
import {validatePatternHistory} from '../src/lib/analytics/pattern-validation.ts';
const [file,line,side]=process.argv.slice(2);
if(!file||!line||!['over','under'].includes(side)){console.error('Usage: node --experimental-strip-types scripts/validate-pattern-history.mjs authentic-history.json exact-line over|under');process.exit(1);}
const report=validatePatternHistory(JSON.parse(fs.readFileSync(file,'utf8')),Number(line),side);
console.log(JSON.stringify(report,null,2));
