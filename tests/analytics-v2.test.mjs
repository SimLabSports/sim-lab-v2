import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluatePatterns,combineAlignment} from '../src/lib/analytics/patterns.ts';
import {validatePatternHistory} from '../src/lib/analytics/pattern-validation.ts';
import {paperReturn,gradeGameSelection,summarizePaperPerformance} from '../src/lib/analytics/performance.ts';
import {calculateMarketConsensus} from '../src/lib/analytics/market-consensus.ts';
const now=Date.parse('2026-12-11T12:00:00Z'),stamp=new Date(now-60000).toISOString();
const book=(key,scope)=>({key,title:key,markets:[{key:'h2h',last_update:stamp,settlementClass:scope,settlementSourceUrl:scope?'https://example.org/rules':undefined,outcomes:[{name:'A',price:-150},{name:'B',price:130}]}]});
const event=books=>({id:'unit',sport_key:'basketball_nba',home_team:'A',away_team:'B',commence_time:new Date(now+3600000).toISOString(),bookmakers:books});
test('market references retain shares but require reviewed matching settlement for a live vote',()=>{
 const r=calculateMarketConsensus(event([book('fanatics'),book('draftkings'),book('fanduel')]),'h2h',now,{requireReviewedSettlement:true});
 assert.equal(r.status,'AVAILABLE');assert.equal(r.qualified,false);assert.equal(r.probabilities.length,2);
 const good=calculateMarketConsensus(event([book('fanatics','NBA_FULL_OT'),book('draftkings','NBA_FULL_OT'),book('fanduel','NBA_FULL_OT')]),'h2h',now,{requireReviewedSettlement:true});assert.equal(good.qualified,true);
 const conflict=calculateMarketConsensus(event([book('fanatics','NBA_FULL_OT'),book('draftkings','REGULATION'),book('fanduel','NBA_FULL_OT')]),'h2h',now,{requireReviewedSettlement:true});assert.equal(conflict.qualified,false);
});
test('cross-provider operator aliases never increase consensus weight',()=>{
 const r=calculateMarketConsensus(event([book('fanatics'),book('fanaticssportsbook'),book('draftkings')]),'h2h',now);assert.equal(r.books.length,2);assert.equal(r.qualified,false);
});
const obs=Array.from({length:8},(_,i)=>({eventId:'game'+i,entityId:'player',entity:'Player',sport:'basketball_nba',market:'rebounds',value:i%4===3?1:3,startedAt:new Date(now-(10-i)*86400000).toISOString(),settledAt:new Date(now-(10-i)*86400000+7200000).toISOString(),observedAt:stamp,sourceUrl:'https://example.org/result',season:'2026'}));
const pattern=observations=>evaluatePatterns({sport:'basketball_nba',market:'rebounds',entityId:'player',entity:'Player',selection:'Over',line:2,side:'over',eventStart:new Date(now+3600000).toISOString(),asOf:new Date(now).toISOString(),observations});
test('repeated three-hit one-miss history is descriptive, incomplete 20 remains incomplete',()=>{
 const r=pattern(obs);assert.equal(r.qualified,false);assert.equal(r.summary.windows.at(-1).complete,false);assert.ok(r.cycleCandidates.some(c=>c.period===4));assert.deepEqual(r.missIntervals,[4]);assert.equal(r.missContext[0].minutes,null);
});
test('conflicts, future results and duplicate events cannot improve pattern evidence',()=>{
 const r=pattern([...obs,obs[0],{...obs[1],value:99},{...obs[2],eventId:'future',settledAt:new Date(now+1).toISOString()}]);assert.equal(r.observations.length,7);assert.deepEqual(r.conflictingEvents,['game1']);assert.equal(r.qualified,false);
});
const signals=()=>['market','pattern','method'].map(key=>({key,name:key,selection:'A',available:true,stale:false,source:'verified',detail:'',statisticallyValidated:key!=='market',modelId:key!=='market'?key+'-independent':null}));
test('qualified conditional/full agreement requires independent statistical support and cleared risk',()=>{
 const s=signals();assert.equal(combineAlignment(s,{riskClear:true,materialRisk:false,now}).classification,'FULL_ALIGNMENT');s[1].available=false;assert.equal(combineAlignment(s,{riskClear:true,materialRisk:false,now}).classification,'CONDITIONAL_ALIGNMENT');assert.equal(combineAlignment(s,{riskClear:false,materialRisk:false,now}).qualified,true);assert.equal(combineAlignment(s,{riskClear:true,materialRisk:true,now}).qualified,false);
 s[1].available=true;s[1].modelId=s[2].modelId;assert.equal(combineAlignment(s,{riskClear:true,materialRisk:false,now}).count,1);
});
test('opposition is distinct from a missing vote; reused perspective rejected',()=>{
 const s=signals();s[1].selection='B';const r=combineAlignment(s,{riskClear:true,materialRisk:false,now});assert.equal(r.count,2);assert.deepEqual(r.opposing,['pattern']);assert.deepEqual(r.missing,[]);assert.equal(combineAlignment([s[0],s[0],s[2]],{riskClear:true,materialRisk:false,now}).qualified,false);
});
test('expired evidence is missing and cannot vote or be labeled opposition',()=>{
 const s=signals();s[1].expiresAt=stamp;s[1].selection='B';const r=combineAlignment(s,{riskClear:true,materialRisk:false,now});assert.equal(r.count,2);assert.deepEqual(r.missing,['pattern']);assert.deepEqual(r.opposing,[]);
});
test('review metadata alone cannot produce a predictive pattern approval',()=>{
 const observations=Array.from({length:30},(_,i)=>({...obs[0],eventId:'r'+i,startedAt:new Date(now-(40-i)*86400000).toISOString(),settledAt:new Date(now-(40-i)*86400000+7200000).toISOString()}));
 const r=evaluatePatterns({sport:'basketball_nba',market:'rebounds',entityId:'player',entity:'Player',selection:'Over',line:2,side:'over',eventStart:new Date(now+3600000).toISOString(),asOf:new Date(now).toISOString(),observations,contextVerified:true,review:{id:'metadata',modelId:'metadata',sport:'basketball_nba',market:'rebounds',entityScope:'PLAYER',line:2,selectionRule:'EXACT_LINE_OVER',trainingSamples:1000,holdoutSamples:200,trainedBefore:'2024-01-01T00:00:00Z',calibratedBefore:'2024-06-01T00:00:00Z',holdoutThrough:'2025-01-01T00:00:00Z',expiresAt:'2027-01-01T00:00:00Z',brier:.1,baselineBrier:.2,logLoss:.3,baselineLogLoss:.6,incrementalEvidence:true,sourceUrl:'https://example.org/review'}});assert.equal(r.qualified,false);assert.equal(r.predictiveProbability,null);
});
test('paper returns distinguish price, pushes, voids and three-way draws',()=>{
 assert.equal(paperReturn('HIT',150),1.5);assert.equal(paperReturn('MISS',-150),-1);assert.equal(paperReturn('PUSH',null),null);assert.equal(paperReturn('VOID',-150),0);
 assert.equal(gradeGameSelection({market:'h2h',selection:'A',home:'A',away:'B',homeScore:1,awayScore:1,line:null,threeWay:true}),'MISS');
 assert.equal(gradeGameSelection({market:'h2h',selection:'Draw',home:'A',away:'B',homeScore:1,awayScore:1,line:null,threeWay:true}),'HIT');
});
test('paper reporting freezes first pregame assessment and withholds unverifiable ROI/CLV',()=>{
 const row={assessmentId:'a',eventId:'g',sport:'basketball_nba',market:'h2h',line:null,entityId:null,assessedAt:new Date(now).toISOString(),eventStart:new Date(now+3600000).toISOString(),settledAt:new Date(now+10800000).toISOString(),component:'method',modelVersion:'v1',selection:'A',outcome:'MISS',price:null,probability:60,probabilityKind:'VALIDATED_MODEL',closingPrice:-150,closingLine:null,closingVerified:false,closingObservedAt:null};
 const r=summarizePaperPerformance([row,{...row,assessmentId:'b',assessedAt:new Date(now+1000).toISOString(),outcome:'HIT'},{...row,assessmentId:'late',eventId:'late',assessedAt:row.settledAt}]);assert.equal(r.assessments,1);assert.equal(r.misses,1);assert.equal(r.simulatedROI,null);assert.equal(r.meanPriceCLV,null);assert.equal(r.excluded,1);
});
test('chronological pattern validation requires authentic disjoint samples and never publishes approval',()=>{
 assert.equal(validatePatternHistory(obs,2,'over').status,'INSUFFICIENT_DATA');assert.throws(()=>validatePatternHistory([...obs,obs[0]],2,'over'),/Duplicate/);
 const history=Array.from({length:1200},(_,i)=>({...obs[0],eventId:'h'+i,startedAt:new Date(now-(1202-i)*86400000).toISOString(),settledAt:new Date(now-(1202-i)*86400000+7200000).toISOString(),value:i%4===3?1:3}));const r=validatePatternHistory(history,2,'over');assert.equal(r.approved,false);assert.equal(r.counts.holdout,240);assert.ok(r.predictions.every(p=>Date.parse(p.at)>=Date.parse(r.cutoffs.calibratedBefore)));
});

test('market diagnostics distinguish expired reviews, stale quotes and insufficient operators',()=>{
 const expired=event(['fanatics','fanduel','draftkings'].map(b=>{const x=book(b);x.markets[0].comparisonReviewStatus='EXPIRED';return x;}));
 assert.equal(calculateMarketConsensus(expired,'h2h',now,{requireReviewedComparison:true}).diagnostic,'EXPIRED_REVIEW');
 assert.equal(calculateMarketConsensus(event([book('fanatics')]),'h2h',now).diagnostic,'INSUFFICIENT_COVERAGE');
 assert.equal(calculateMarketConsensus(event([book('fanatics')]),'h2h',now+1200000).diagnostic,'STALE_DATA');
});

import {marketComparisonScope} from '../src/lib/analytics/market-comparison-scope.ts';
test('all-sport MCA routing keeps product and period exclusions explicit',()=>{
 for(const sport of ['americanfootball_nfl','americanfootball_ncaaf','basketball_wnba','basketball_euroleague','baseball_mlb','icehockey_ahl','soccer_epl','handball_germany_bundesliga'])for(const market of ['h2h','spreads','totals'])assert.ok(marketComparisonScope(sport,market).family,sport+':'+market);
 assert.equal(marketComparisonScope('handball_germany_bundesliga','h2h').drawRequired,true);
 for(const [sport,market] of [['tennis_atp_wimbledon','spreads'],['boxing_boxing','totals'],['mma_mixed_martial_arts','totals'],['cricket_test_match','h2h'],['aussierules_afl','h2h'],['rugby_league_nrl','totals'],['golf_pga_championship','outrights'],['soccer_futsal','h2h'],['unknown_league','h2h']]){
  const scope=marketComparisonScope(sport,market);assert.equal(scope.family,null);assert.ok(scope.reason);
 }
});
test('regulation three-way markets require the draw and exact half-point lines exclude split payoffs',()=>{
 const books=['fanatics','fanduel','espnbet'].map(key=>{const b=book(key);b.markets[0].comparisonDrawRequired=true;return b;});
 const handball={...event(books),sport_key:'handball_germany_bundesliga'};
 assert.match(calculateMarketConsensus(handball,'h2h',now).reason,/outcome set/);
 for(const b of books)b.markets[0].outcomes.push({name:'Draw',price:500});
 assert.equal(calculateMarketConsensus(handball,'h2h',now).qualified,true);
 const spreads=event(['fanatics','fanduel','espnbet'].map(key=>({key,title:key,markets:[{key:'spreads',last_update:stamp,outcomes:[{name:'A',price:-120,point:-.25},{name:'B',price:100,point:.25}]}]})));
 assert.match(calculateMarketConsensus(spreads,'spreads',now).reason,/quarter-line/);
 for(const b of spreads.bookmakers)for(const o of b.markets[0].outcomes)o.point*=2;
 assert.equal(calculateMarketConsensus(spreads,'spreads',now).qualified,true);
});
