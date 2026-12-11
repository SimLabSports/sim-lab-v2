import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateMarketConsensus,summarizeOrderedResults} from '../src/lib/gcm/alignment-v2.ts';
const now=Date.parse('2026-12-10T12:00:00Z');
const stamp=new Date(now-60000).toISOString();
const quote=(key,home,away,point=undefined,time=stamp,marketKey='h2h')=>({key,title:key,markets:[{key:marketKey,last_update:time,outcomes:[{name:'Home',price:home,point},{name:'Away',price:away,point:point===undefined?undefined:-point}]}]});
const event=(books)=>({id:'fixture',sport_key:'basketball_nba',sport_title:'NBA',home_team:'Home',away_team:'Away',commence_time:new Date(now+3600000).toISOString(),bookmakers:books});
test('consensus can disagree with Fanatics, normalizes each book, excludes stale data and duplicates',()=>{
 const result=calculateMarketConsensus(event([quote('fanatics',-120,110),quote('a',140,-160),quote('b',150,-170),quote('b',150,-170),quote('stale',-500,300,undefined,new Date(now-1800000).toISOString())]),'h2h',now);
 assert.equal(result.status,'AVAILABLE');assert.equal(result.selection,'Away');assert.equal(result.books.length,3);assert.equal(result.supporters,2);
 assert.ok(Math.abs(result.probabilities.reduce((sum,x)=>sum+x.probability,0)-100)<1e-8);
});
test('no Fanatics, stale Fanatics, fewer books, no majority, and started events fail closed',()=>{
 assert.equal(calculateMarketConsensus(event([quote('a',-150,130)]),'h2h',now).status,'INCOMPLETE');
 assert.equal(calculateMarketConsensus(event([quote('fanatics',-150,130),quote('a',-150,130)]),'h2h',now).status,'INCOMPLETE');
 assert.equal(calculateMarketConsensus(event([quote('fanatics',-110,-110),quote('a',-150,130),quote('b',130,-150)]),'h2h',now).status,'INCOMPLETE');
 assert.equal(calculateMarketConsensus({...event([quote('fanatics',-150,130)]),commence_time:stamp},'h2h',now).status,'INCOMPLETE');
});
test('only exact spreads count and state variants collapse to a family',()=>{
 const result=calculateMarketConsensus(event([quote('fanatics',-130,110,-2,stamp,'spreads'),quote('a',-130,110,-2,stamp,'spreads'),quote('hardrockbet',-140,120,-2,stamp,'spreads'),quote('hardrockbet_fl',-140,120,-2,stamp,'spreads'),quote('wrong',-130,110,-3,stamp,'spreads')]),'spreads',now);
 assert.equal(result.status,'AVAILABLE');assert.equal(result.books.length,3);assert.ok(!result.books.includes('wrong'));
});
test('pattern features preserve order, distinguish pushes, and never claim a validated signal',()=>{
 const p=summarizeOrderedResults([2,3,1,2,4,0,2,2,3,1],1.5,'over');
 assert.equal(p.windows[1].hits,7);assert.equal(p.windows[3].complete,false);assert.equal(p.currentRun.outcome,'MISS');assert.equal(p.validatedPredictiveSignal,false);
 const push=summarizeOrderedResults([3,2,1],2,'over');assert.equal(push.windows[0].pushes,1);assert.equal(push.windows[0].hitRate,0.5);
});
