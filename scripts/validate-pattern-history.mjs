import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {validatePatternHistory} from '../src/lib/analytics/pattern-validation.ts';
import {participantKey} from '../src/lib/event-identity.ts';
const [file,lineArg,side,...flags]=process.argv.slice(2),line=Number(lineArg);
if(!file||lineArg===undefined||!Number.isFinite(line)||!['over','under'].includes(side)){console.error('Usage: node --experimental-strip-types scripts/validate-pattern-history.mjs authentic-history.json exact-line over|under [--publish]');process.exit(1);}
const raw=fs.readFileSync(file,'utf8'),input=JSON.parse(raw),inputSha256=createHash('sha256').update(raw).digest('hex');
let observations=input;
if(!Array.isArray(input)){
 if(!['basketball_nba','baseball_mlb'].includes(input.sport)||!Array.isArray(input.games))throw Error('An observation array or preserved official NBA/MLB history corpus is required.');
 const at=input.collectedAt??input.createdAt;if(!Number.isFinite(Date.parse(at)))throw Error('Original collection timestamp missing.');
 observations=input.games.flatMap(g=>{
  const nba=input.sport==='basketball_nba',home=nba?g.home:g.homeName,away=nba?g.away:g.awayName,a=nba?g.homePoints:g.homeScore,b=nba?g.awayPoints:g.awayScore;
  if(!home||!away||![a,b].every(Number.isFinite)||!g.id||!g.sourceUrl?.startsWith(nba?'https://cdn.nba.com/static/json/liveData/playbyplay/':'https://statsapi.mlb.com/api/v1/schedule?')||nba&&!g.sourceUrl.endsWith('playbyplay_'+g.id+'.json'))throw Error('Official historical identity or provenance mismatch.');
  return [[home,away,a,b,'home'],[away,home,b,a,'away']].map(([entity,opponent,scored,allowed,homeAway])=>({eventId:String(g.id),entityId:'team:'+input.sport+':'+participantKey(entity),entity,opponent,sport:input.sport,market:'h2h',value:scored>allowed?1:scored===allowed?.5:0,startedAt:g.startTime,settledAt:g.availableAt,observedAt:at,sourceUrl:g.sourceUrl,season:String(g.season),homeAway,availabilityBasis:'OFFICIAL_COMPLETION_BOUND'}));
 });
 if(line!==.5)throw Error('The official completed-score corpus adapter currently exports moneyline wins at line 0.5 only. Exact archived spread, total and prop observations must be supplied explicitly.');
}
const report=validatePatternHistory(observations,line,side),engineVersion='pra-chronological-3',id=createHash('sha256').update(engineVersion+':'+inputSha256+':'+line+':'+side).digest('hex'),createdAt=new Date().toISOString(),scope=report.scope;
const review=report.validationStatus==='VALIDATED'?{id:'pra-'+id,modelId:'pra-'+id,sport:scope.sport,market:scope.market,entityScope:['h2h','spreads','totals'].includes(scope.market)?'TEAM':'PLAYER',entityIds:scope.entityIds,line,selectionRule:report.selectionRule,trainedBefore:report.cutoffs.trainedBefore,calibratedBefore:report.cutoffs.calibratedBefore,holdoutThrough:report.cutoffs.holdoutThrough,expiresAt:new Date(Date.now()+30*86400000).toISOString(),trainingSamples:report.independentCounts.train,holdoutSamples:report.independentCounts.holdout,holdoutIndependentEvents:report.independentCounts.holdout,brier:report.holdout.brier,baselineBrier:Math.min(report.baselines.constant.brier,report.baselines.recent10.brier),logLoss:report.holdout.logLoss,baselineLogLoss:Math.min(report.baselines.constant.logLoss,report.baselines.recent10.logLoss),incrementalEvidence:true,sourceUrl:'https://github.com/SimLabSports/sim-lab-v2/blob/main/data/pattern-validation/'+id+'.json',predictor:report.model,validation:{status:'VALIDATED',inputSha256,calibrationError:report.calibration.error,stabilityPassed:report.gates.stability,marketCompared:report.gates.marketBenchmark,bins:report.calibration.bins}}:null;
const {predictions,...summary}=report,artifact={id,engineVersion,inputSha256,createdAt,sport:scope.sport,market:scope.market,line,selectionRule:'EXACT_LINE_'+side.toUpperCase(),status:report.validationStatus,reason:report.reason,failedGates:report.failedGates??[],summary,review};
fs.mkdirSync('.cache/gcm/pattern-validation',{recursive:true});const output=path.join('.cache/gcm/pattern-validation',id+'.json');fs.writeFileSync(output,JSON.stringify({...report,inputSha256,engineVersion},null,2));
if(flags.includes('--publish')){
 const registryFile='data/pattern-validation-results.json',registry=fs.existsSync(registryFile)?JSON.parse(fs.readFileSync(registryFile,'utf8')):[];
 if(!Array.isArray(registry))throw Error('Existing validation registry must be preserved as an array.');
 if(!registry.some(a=>a.id===id)){fs.mkdirSync('data/pattern-validation',{recursive:true});const target='data/pattern-validation/'+id+'.json';fs.writeFileSync(target,JSON.stringify(artifact,null,2)+'\n',{flag:'wx'});registry.push(artifact);fs.writeFileSync(registryFile,JSON.stringify(registry,null,2)+'\n');}
}
console.log(JSON.stringify({id,inputSha256,observations:observations.length,status:artifact.status,independentCounts:report.independentCounts??null,holdout:report.holdout??null,calibrationError:report.calibration?.error??null,marketBenchmark:report.marketBenchmark??null,failedGates:artifact.failedGates,reason:report.reason,artifactStored:flags.includes('--publish'),livePatternPublished:!!review,reportFile:output},null,2));
