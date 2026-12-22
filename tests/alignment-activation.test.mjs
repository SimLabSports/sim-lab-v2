import test from 'node:test';
import assert from 'node:assert/strict';
import {combineAlignment,evaluatePatterns} from '../src/lib/analytics/patterns.ts';
import {alignmentTarget,finalApproval} from '../src/lib/analytics/decisions.ts';
import {greenCheckPerspective} from '../src/lib/analytics/gca.ts';
import {calculateMarketConsensus} from '../src/lib/analytics/market-consensus.ts';
import {propAlignment} from '../src/lib/analytics/prop-alignment.ts';
import {normalizeBettingProsHistory} from '../src/lib/analytics/bettingpros-history.ts';
import {evaluateAvailability} from '../src/lib/availability.ts';
import {validatePatternHistory} from '../src/lib/analytics/pattern-validation.ts';
const now=Date.parse('2026-12-11T18:00:00Z'),at=new Date(now-60000).toISOString(),expires=new Date(now+300000).toISOString();
const event={id:'unit-event',sport_key:'basketball_nba',home_team:'A',away_team:'B',commence_time:new Date(now+3600000).toISOString(),bookmakers:[]};
const target=alignmentTarget(event,'h2h');
const signals=()=>['market','pattern','method'].map(key=>({key,name:key,target,selection:'A',available:true,stale:false,source:'unit fixture',detail:'',expiresAt:expires,statisticallyValidated:key!=='market',modelId:key!=='market'?key+'-independent':null}));

test('availability requires game-specific active coverage and never treats a roster or projected lineup as clearance',()=>{
 const facts=['A','B'].flatMap(team=>Array.from({length:8},(_,i)=>({eventId:event.id,sport:event.sport_key,team,player:'Player '+i,playerId:String(i),kind:'ROSTER',status:'REPORTED',sourceUrl:'https://example.test/roster',observedAt:at,evidenceId:team+i,scope:'TEAM_ROSTER'})));
 const input={eventId:event.id,sport:event.sport_key,startTime:event.commence_time,home:'A',away:'B',facts,now};assert.equal(evaluateAvailability(input).status,'INCOMPLETE');assert.ok(evaluateAvailability(input).gates.every(g=>g.status==='UNKNOWN'));
 const full=['A','B'].flatMap(team=>[...Array.from({length:8},(_,i)=>['GAME_ACTIVE','INJURY','EXPECTED_MINUTES',...(i<5?['LINEUP']:[])].map(kind=>({eventId:event.id,sport:event.sport_key,team,player:'Player '+i,playerId:String(i),kind,status:['INJURY','GAME_ACTIVE'].includes(kind)?'AVAILABLE':'CONFIRMED',value:kind==='EXPECTED_MINUTES'?30:undefined,complete:true,sourceUrl:'https://example.test/exact-game',observedAt:at,evidenceId:team+kind+i,scope:'EXACT_EVENT'}))).flat(),...['START_INTERVAL_HOURS','LINEUP_CHANGE'].map(kind=>({eventId:event.id,sport:event.sport_key,team,kind,status:'CONFIRMED',value:kind==='START_INTERVAL_HOURS'?48:0,sourceUrl:'https://example.test/exact-game',observedAt:at,evidenceId:team+kind,scope:'EXACT_EVENT'}))]);
 assert.equal(evaluateAvailability({...input,facts:full}).status,'CLEAR');assert.equal(evaluateAvailability({...input,facts:full.map(f=>({...f,observedAt:new Date(now-3600000).toISOString()}))}).status,'INCOMPLETE');
 const conflict={...full[0],kind:'INJURY',status:'UNAVAILABLE'};assert.equal(evaluateAvailability({...input,facts:[...full,conflict]}).status,'BLOCKED');
 assert.equal(evaluateAvailability({...input,facts:full.map(f=>f.kind==='LINEUP'?{...f,status:'PROJECTED'}:f)}).gates.find(g=>g.kind==='lineup').status,'UNKNOWN');
});
test('hockey and baseball require a confirmed sport-specific starter rather than a generic lineup count',()=>{
 for(const [sport,count,kind]of [['icehockey_nhl',6,'GOALIE'],['baseball_mlb',9,'PITCHER']]){const facts=['A','B'].flatMap(team=>Array.from({length:count},(_,i)=>({eventId:event.id,sport,team,playerId:String(i),kind:'LINEUP',status:'CONFIRMED',sourceUrl:'https://example.test/lineup',observedAt:at,evidenceId:team+i,scope:'EXACT_EVENT'})));const input={eventId:event.id,sport,startTime:event.commence_time,home:'A',away:'B',facts,now};assert.equal(evaluateAvailability(input).gates[0].status,'UNKNOWN');const specialist=['A','B'].map(team=>({...facts[0],team,kind,status:'CONFIRMED'}));assert.equal(evaluateAvailability({...input,facts:[...facts,...specialist]}).gates[0].status,'CLEAR');}
});
test('future outcomes cannot change a frozen pattern model and missing archived prices cannot pass its benchmark gate',()=>{
 const history=Array.from({length:600},(_,i)=>({eventId:'validation-'+i,entityId:'unit-team',entity:'Unit Team',sport:'basketball_nba',market:'h2h',value:i%4===3?0:1,startedAt:new Date(now-(602-i)*86400000).toISOString(),settledAt:new Date(now-(602-i)*86400000+7200000).toISOString(),observedAt:at,sourceUrl:'https://example.test/completed',availabilityBasis:'OFFICIAL_COMPLETION_BOUND'}));
 const a=validatePatternHistory(history,.5,'over'),changed=history.map((r,i)=>i>580?{...r,value:1-r.value}:r),b=validatePatternHistory(changed,.5,'over');assert.deepEqual(a.model,b.model);assert.deepEqual(a.predictions.slice(0,90),b.predictions.slice(0,90));assert.equal(a.gates.marketBenchmark,false);assert.equal(a.validationStatus,'REJECTED');
 const duplicated=history.flatMap(r=>[r,{...r,entityId:'opponent',startedAt:new Date(Date.parse(r.startedAt)+1000).toISOString()}]);assert.throws(()=>validatePatternHistory(duplicated,.5,'over'),/Conflicting start times/);
});

test('BettingPros historical scores require exact completed participants, outcome and pregame availability',()=>{
 const row={id:10,sport:'NBA',scheduled:'2026-12-01T18:00:00Z',season:2026,status:'closed',home:'A',visitor:'B',participants:[{id:'A',name:'A'},{id:'B',name:'B'}],results:{outcomes:[{label:'event',winner:'A',scores:[{participant:'A',score:110},{participant:'B',score:100}]}]}};
 const input={page:{events:[row]},providerSport:'NBA',sport:'basketball_nba',teamId:'A',teamName:'A',eventStart:'2026-12-12T22:00:00Z',observedAt:'2026-12-12T17:00:00Z',sourceUrl:'https://api.bettingpros.com/v3/events?sport=NBA',corroborating:[]};
 const valid=normalizeBettingProsHistory(input);assert.equal(valid.rows.length,1);assert.equal(valid.rows[0].scored,110);assert.equal(valid.rows[0].settledAt,input.observedAt);
 for(const changed of [{...row,status:'live'},{...row,sport:'NHL'},{...row,scheduled:'2026-12-13T18:00:00Z'},{...row,results:{outcomes:[{...row.results.outcomes[0],winner:'B'}]}}])assert.equal(normalizeBettingProsHistory({...input,page:{events:[changed]}}).rows.length,0);
 assert.equal(normalizeBettingProsHistory({...input,page:{events:[row,row]}}).rows.length,1);
});
test('timezone-less BettingPros history needs independently matching dated results rather than an invented timezone',()=>{
 const row={id:10,sport:'NBA',scheduled:'2026-12-01 18:00:00',season:2026,status:'closed',home:'A',visitor:'B',participants:[{id:'A',name:'A'},{id:'B',name:'B'}],results:{outcomes:[{label:'event',winner:'A',scores:[{participant:'A',score:110},{participant:'B',score:100}]}]}};
 const input={page:{events:[row]},providerSport:'NBA',sport:'basketball_nba',teamId:'A',teamName:'A',eventStart:'2026-12-12T22:00:00Z',observedAt:'2026-12-12T17:00:00Z',sourceUrl:'https://api.bettingpros.com/v3/events?sport=NBA',corroborating:[]};
 assert.equal(normalizeBettingProsHistory(input).rows.length,0);
 const result=normalizeBettingProsHistory({...input,corroborating:[{entity:'A',entityId:'espn-1',startedAt:'2026-12-01T18:00:00Z',scored:110,allowed:100}]});assert.equal(result.rows.length,1);assert.equal(result.rows[0].entityId,'espn-1');
});
test('three qualifying perspectives remain aligned when final pricing is poor',()=>{
 const alignment=combineAlignment(signals(),{riskClear:false,materialRisk:false,now,target});assert.equal(alignment.count,3);assert.equal(alignment.classification,'FULL_ALIGNMENT');assert.equal(alignment.qualified,true);
 const result=finalApproval('A',alignment,{expiresAt:expires,approval:{expiresAt:expires,candidates:[{selection:'A',approved:false,gates:[{key:'positive_value',status:'FAIL',reason:'Negative verified price edge.'}]}]}},false,now);assert.equal(result.status,'BLOCKED');assert.equal(result.approved,false);assert.equal(alignment.count,3);
});
test('same event names with a different line cannot create a second vote',()=>{
 const s=signals();s[1].target='different-line';s[2].available=false;const r=combineAlignment(s,{riskClear:true,materialRisk:false,now,target});assert.equal(r.count,1);assert.equal(r.perspectives.find(p=>p.key==='pattern').status,'BLOCKED');
});
test('a one-to-one split is one supporting vote and one opposing vote, not zero evidence',()=>{
 const s=signals();s[1].selection='B';s[2].available=false;const r=combineAlignment(s,{riskClear:false,materialRisk:false,now,target});assert.equal(r.selection,'A');assert.equal(r.count,1);assert.equal(r.perspectives[1].status,'OPPOSED');assert.equal(r.perspectives[2].status,'INSUFFICIENT_DATA');
});
test('conditional agreement preserves opposition and requires final contradiction review',()=>{
 const s=signals();s[0].selection='B';const r=combineAlignment(s,{riskClear:true,materialRisk:false,now,target});assert.equal(r.count,2);assert.equal(r.classification,'CONDITIONAL_ALIGNMENT');assert.deepEqual(r.opposing,['market']);const decision=finalApproval('A',r,null,false,now);assert.equal(decision.approved,false);assert.equal(decision.gates.find(g=>g.key==='contradiction_review').status,'MISSING');
});
const statisticalKeys=['event_state','research','source_integrity','data_completeness','known_risks','model_validation','lineup','injuries','workload','environment','integrity','supporting_evidence','sport_performance','calibrated_estimate'];
const research={eventId:event.id,sport:event.sport_key,market:'h2h',line:null,selection:'A',status:'LEAN_ONLY',expiresAt:expires,modelVersion:'unit-independent-model',explanation:'Unit fixture',input:{startTime:event.commence_time,home:'A',away:'B',retrievedAt:at,evidence:[],verifications:[]}};
const approval={candidates:[{selection:'A',modelVersion:'independent-v1',gates:[...statisticalKeys.map(key=>({key,status:'PASS',reason:'Unit test pass'})),{key:'current_price',status:'MISSING',reason:'Fanatics not offered.'},{key:'positive_value',status:'FAIL',reason:'Bad price'},{key:'settlement',status:'MISSING',reason:'Action contract unverified'}]}]};
test('GCA statistical qualification does not require Fanatics availability or positive value',()=>{
 const r=greenCheckPerspective(event,'h2h',research,approval,now);assert.equal(r.available,true);assert.equal(r.status,'ALIGNED');assert.equal(r.statisticallyValidated,true);
});
test('GCA missing calibration, unresolved injury and expired evidence never qualify',()=>{
 for(const [key,state,status]of [['model_validation','MISSING','INSUFFICIENT_DATA'],['injuries','FAIL','BLOCKED']]){const copy=structuredClone(approval);copy.candidates[0].gates.find(g=>g.key===key).status=state;const r=greenCheckPerspective(event,'h2h',research,copy,now);assert.equal(r.available,false);assert.equal(r.status,status);}
 const stale=greenCheckPerspective(event,'h2h',{...research,expiresAt:at},approval,now);assert.equal(stale.status,'STALE');assert.equal(stale.available,false);
});
test('MCA normal-completion comparison and final sportsbook settlement are independent',()=>{
 const books=['fanatics','fanduel','espnbet'].map(key=>({key,title:key,markets:[{key:'h2h',comparisonClass:'NBA_FULL_GAME_OT_NORMAL_COMPLETION',comparisonSourceUrl:'https://example.org/rules',last_update:at,outcomes:[{name:'A',price:-150},{name:'B',price:130}]}]}));
 const r=calculateMarketConsensus({...event,bookmakers:books},'h2h',now,{requireReviewedComparison:true});assert.equal(r.qualified,true);assert.equal(r.settlementVerified,false);assert.equal(r.comparisonVerified,true);assert.equal(r.books.length,3);
 books[2].markets[0].comparisonClass='REGULATION_ONLY';const mismatch=calculateMarketConsensus({...event,bookmakers:books},'h2h',now,{requireReviewedComparison:true});assert.equal(mismatch.qualified,false);
});
test('exact-line descriptive means and medians are calculated without a green prediction',()=>{
 const observations=[1,2,3,4,10].map((value,i)=>({eventId:'past'+i,entityId:'p',entity:'Player',sport:'basketball_nba',market:'rebounds',value,startedAt:new Date(now-(10-i)*86400000).toISOString(),settledAt:new Date(now-(10-i)*86400000+7200000).toISOString(),observedAt:at,sourceUrl:'https://example.org/actual'}));
 const p=evaluatePatterns({sport:'basketball_nba',market:'rebounds',entityId:'p',entity:'Player',selection:'Over',line:2.5,side:'over',eventStart:event.commence_time,asOf:new Date(now).toISOString(),observations});assert.equal(p.summary.mean,4);assert.equal(p.summary.median,3);assert.equal(p.qualified,false);assert.equal(p.summary.windows[3].complete,false);
});
test('stale Fanatics execution price cannot veto three other fresh market sources',()=>{
 const quote=(key,time)=>({key,title:key,markets:[{key:'h2h',last_update:time,outcomes:[{name:'A',price:-150},{name:'B',price:130}]}]});
 const r=calculateMarketConsensus({...event,bookmakers:[quote('fanatics',new Date(now-3600000).toISOString()),quote('a',at),quote('b',at),quote('c',at)]},'h2h',now);assert.equal(r.qualified,true);assert.deepEqual(r.books,['a','b','c']);
});
test('conflicting simultaneous operator quotes are a market integrity block',()=>{
 const quote=(key,price=-150)=>({key,title:key,markets:[{key:'h2h',last_update:at,outcomes:[{name:'A',price},{name:'B',price:price===-150?130:210}]}]});
 const r=calculateMarketConsensus({...event,bookmakers:[quote('fanatics'),{...quote('fanatics',-250),provider:'BettingPros'},quote('a'),quote('b'),quote('c')]},'h2h',now);assert.equal(r.qualified,false);assert.equal(r.integrityIssues.length,1);assert.ok(!r.books.includes('fanatics'));
});
test('reviewed PRA baseline can qualify, but only for its trained entity and verified current context',()=>{
 const observations=Array.from({length:30},(_,i)=>({eventId:'past'+i,entityId:'p',entity:'Player',sport:'basketball_nba',market:'rebounds',value:i%4===0?1:3,startedAt:new Date(now-(40-i)*86400000).toISOString(),settledAt:new Date(now-(40-i)*86400000+7200000).toISOString(),observedAt:at,sourceUrl:'https://example.org/unit-fixture'}));
 const review={entityIds:['p'],id:'unit-reviewed-baseline',modelId:'unit-baseline',sport:'basketball_nba',market:'rebounds',entityScope:'PLAYER',line:2.5,selectionRule:'EXACT_LINE_OVER',trainingSamples:400,holdoutSamples:120,trainedBefore:'2024-01-01T00:00:00Z',calibratedBefore:'2024-06-01T00:00:00Z',holdoutThrough:'2025-01-01T00:00:00Z',expiresAt:'2027-01-01T00:00:00Z',brier:.18,baselineBrier:.22,logLoss:.5,baselineLogLoss:.6,qualifyingBaseline:true,incrementalEvidence:false,sourceUrl:'https://example.org/unit-review',predictor:{kind:'CALIBRATED_PERFORMANCE_BASELINE',rate:.7,sample:400,calibration:{intercept:0,slope:1},minimumProbability:.6}};
 const input={sport:'basketball_nba',market:'rebounds',entityId:'p',entity:'Player',selection:'Over',line:2.5,side:'over',eventStart:event.commence_time,asOf:new Date(now).toISOString(),observations,contextVerified:true,review};
 assert.equal(evaluatePatterns(input).qualified,true);assert.equal(evaluatePatterns({...input,contextVerified:false}).qualified,false);assert.equal(evaluatePatterns({...input,review:{...review,entityIds:['another-player']}}).qualified,false);
});
test('undated prop history and a single quote never become PRA/GCA votes',()=>{
 const p=propAlignment({eventId:'e',sport:'icehockey_nhl',playerId:'p',marketId:321,line:2.5,side:'over',historyCount:10,datedHistory:false},now);assert.equal(p.count,0);assert.equal(p.finalApproval.approved,false);assert.ok(p.perspectives.every(s=>s.status==='INSUFFICIENT_DATA'));const other=propAlignment({eventId:'e',sport:'icehockey_nhl',playerId:'q',marketId:321,line:2.5,side:'over',historyCount:10,datedHistory:false},now);assert.notEqual(p.target,other.target);
});

import {patternContextStatus} from '../src/lib/analytics/pattern-context.ts';
test('PRA current context requires exact identity and fresh underlying citations, not only a fresh clearance',()=>{
 const input={eventId:event.id,sport:event.sport_key,startTime:event.commence_time,home:'A',away:'B',pregame:true,lineupConfirmed:true,injuriesVerified:true,evidence:[{id:'fact',sourceUrl:'https://example.test/current',observedAt:at}],verifications:['lineup','injuries','workload','integrity'].map(kind=>({kind,status:'CLEAR',observedAt:at,evidenceIds:['fact']}))};
 assert.equal(patternContextStatus(event,input,now).qualified,true);
 assert.equal(patternContextStatus(event,{...input,eventId:'other'},now).qualified,false);
 assert.equal(patternContextStatus(event,{...input,evidence:[{...input.evidence[0],observedAt:new Date(now-1800000).toISOString()}]},now).qualified,false);
 assert.equal(patternContextStatus(event,{...input,verifications:[...input.verifications,{...input.verifications[0],status:'BLOCKED'}]},now).qualified,false);
 assert.equal(patternContextStatus(event,{...input,evidence:[...input.evidence,...input.evidence]},now).qualified,false);
});
test('confirmed game-inactive participants conflict with an active starting unit even without injury labels',()=>{
 const fact={eventId:event.id,sport:event.sport_key,team:'A',player:'Player',sourceUrl:'https://example.test/current',observedAt:at,evidenceId:'fact',scope:'EXACT_EVENT'};
 const r=evaluateAvailability({eventId:event.id,sport:event.sport_key,startTime:event.commence_time,home:'A',away:'B',now,facts:[{...fact,kind:'GAME_ACTIVE',status:'AVAILABLE',complete:true},{...fact,kind:'GAME_INACTIVE',status:'CONFIRMED'}]});
 assert.equal(r.status,'BLOCKED');assert.ok(r.gates.every(g=>g.status==='BLOCKED'));
});
