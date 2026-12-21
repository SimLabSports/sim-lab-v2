import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluatePatterns,combineAlignment} from '../src/lib/analytics/patterns.ts';
import {validatePatternHistory} from '../src/lib/analytics/pattern-validation.ts';
import {paperReturn,gradeGameSelection,summarizePaperPerformance} from '../src/lib/analytics/performance.ts';
import {calculateMarketConsensus} from '../src/lib/analytics/market-consensus.ts';
import {parseHistoryFile,inspectHistoryRows,normalizeHistoryRow,historyEventId,historyEntityId} from '../src/lib/analytics/history-contract.ts';
import {ownerArchiveBatch,ownerArchiveRows} from '../src/lib/analytics/owner-archive-contract.ts';
const now=Date.parse('2026-12-11T12:00:00Z'),stamp=new Date(now-60000).toISOString();
const book=(key,scope)=>({key,title:key,markets:[{key:'h2h',last_update:stamp,settlementClass:scope,settlementSourceUrl:scope?'https://example.org/rules':undefined,outcomes:[{name:'A',price:-150},{name:'B',price:130}]}]});
const event=books=>({id:'unit',sport_key:'basketball_nba',home_team:'A',away_team:'B',commence_time:new Date(now+3600000).toISOString(),bookmakers:books});
test('personal archive revisions are idempotent and cannot become model observations',()=>{
 const batch={archiveSha256:'a'.repeat(64),filename:'SIM_LABS_Outcomes_test.zip',expectedRecords:1,manifest:{format:'SIM_LABS_OWNER_OUTCOMES_V1',integrity:'ok',manifestVerified:true,source:'OWNER_SUPPLIED_PERSONAL_LEDGER',sections:{draft_selections:1},limitations:['Test fixture only']},rows:[{section:'draft_selections',rowId:'test-draft',record:{selection:'TEST ONLY',model_eligible:true}}]};
 const valid=ownerArchiveBatch.parse(batch),a=ownerArchiveRows(valid),b=ownerArchiveRows(valid);assert.equal(a[0].id,b[0].id);assert.equal(a[0].model_eligible,false);
 assert.notEqual(ownerArchiveRows({...valid,rows:[{...valid.rows[0],record:{selection:'CORRECTED TEST ONLY'}}]})[0].id,a[0].id);
 assert.equal(ownerArchiveBatch.safeParse({...batch,rows:[{...batch.rows[0],section:'simlab_history_sources'}]}).success,false);
});
test('archive inspection rejects aggregates, invented times and retrospective pregame prices',()=>{
 const row={kind:'OUTCOME',eventId:'test-game',sport:'icehockey_nhl',league:'NHL',season:'2026',startedAt:'2026-12-01T00:00:00Z',observedAt:'2026-12-02T00:00:00Z',availableAt:'2026-12-01T03:00:00Z',home:'Team A',away:'Team B',entityId:'id',entity:'Player',entityKind:'PLAYER',market:'player_saves',actualValue:28,resultVerified:true,sourceUrl:'https://example.org/final',period:'FULL_EVENT',completion:'NORMAL'};
 const r=inspectHistoryRows([row,{...row,kind:'AGGREGATE'},{...row,observedAt:'2026-12-02 00:00:00'},{...row,kind:'PRICE',bookmaker:'fanatics',odds:-120}],Date.parse('2026-12-03T00:00:00Z'));
 assert.equal(r.accepted.length,1);assert.equal(r.errors.length,3);
 assert.equal(historyEventId(row),historyEventId({...row,eventId:'different-provider-id'}));assert.equal(historyEntityId(row),'player:icehockey_nhl:id');
 assert.throws(()=>normalizeHistoryRow({...row,availableAt:'2026-11-30T00:00:00Z'}));
});
test('archive CSV preserves quoted values and refuses ambiguous schemas',()=>{
 assert.deepEqual(parseHistoryFile('entity,actualValue,sourceUrl\n"Last, First",28,https://example.org/result\n','csv'),[{entity:'Last, First',actualValue:28,sourceUrl:'https://example.org/result'}]);
 assert.throws(()=>parseHistoryFile('entity,entity\nA,A','csv'));assert.throws(()=>parseHistoryFile('entity\n"unclosed','csv'));
});
test('market diagnostics distinguish expired reviews, stale quotes and insufficient operators',()=>{
 const expired=event(['fanatics','fanduel','draftkings'].map(b=>{const x=book(b);x.markets[0].comparisonReviewStatus='EXPIRED';return x;}));
 assert.equal(calculateMarketConsensus(expired,'h2h',now,{requireReviewedComparison:true}).diagnostic,'EXPIRED_REVIEW');
 assert.equal(calculateMarketConsensus(event([book('fanatics')]),'h2h',now).diagnostic,'INSUFFICIENT_COVERAGE');
 assert.equal(calculateMarketConsensus(event([book('fanatics')]),'h2h',now+1200000).diagnostic,'STALE_DATA');
});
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
