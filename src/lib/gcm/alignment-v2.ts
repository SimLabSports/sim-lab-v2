import type {Bookmaker,Market,MarketEvent,MarketKey} from '../markets';

export type ConsensusPreview={
 status:'AVAILABLE'|'INCOMPLETE';selection:string|null;books:string[];
 probabilities:{selection:string;probability:number}[];supporters:number;
 oldestQuoteAt:string|null;reason:string;
};
// Research-only: no claim of predictive calibration or independent bookmaker origins.
const normalized=(s:string)=>s.trim().toLowerCase().replace(/\s+/g,' ');
const probability=(price:number)=>Number.isFinite(price)&&Math.abs(price)>=100
 ?price>0?100/(100+price):(-price)/(100-price):null;
const quoteTime=(book:Bookmaker,market:Market)=>Date.parse(market.last_update??book.last_update??'');
const fresh=(time:number,now:number)=>Number.isFinite(time)&&time<=now+60000&&now-time<=900000;
const family=(key:string)=>key.startsWith('hardrockbet_')?'hardrockbet':key;
const eligible=(key:string)=>!/(?:_ex(?:_|$)|_dfs(?:_|$))/.test(key)&&!['matchbook','smarkets','kalshi','polymarket','polymarket_us','novig','prophetx','betopenly','limitless','fliff','rebet','prizepicks','underdog','pick6','parlayplay'].includes(key);
const incomplete=(reason:string,books:string[]=[],probabilities:ConsensusPreview['probabilities']=[],supporters=0,oldestQuoteAt:string|null=null):ConsensusPreview=>({status:'INCOMPLETE',selection:null,books,probabilities,supporters,oldestQuoteAt,reason});
export function calculateMarketConsensus(event:MarketEvent,key:MarketKey,now=Date.now()):ConsensusPreview{
 if(key==='outrights')return incomplete('Futures require a reviewed complete-field comparator.');
 const start=Date.parse(event.commence_time);
 if(!Number.isFinite(start)||now>=start)return incomplete('This preview supports pregame markets only.');
 const fanatics=event.bookmakers.find(b=>b.key==='fanatics');
 const reference=fanatics?.markets.find(m=>m.key===key);
 if(!fanatics||!reference||!fresh(quoteTime(fanatics,reference),now))return incomplete('No fresh exact Fanatics reference market.');
 const expected=key==='totals'?['over','under']:[event.home_team,event.away_team,...(key==='h2h'&&event.sport_key.startsWith('soccer_')?['Draw']:[])].map(x=>normalized(x??''));
 if(expected.some(x=>!x)||new Set(expected).size!==expected.length)return incomplete('Market participants cannot be identified uniquely.');
 const names=reference.outcomes.map(o=>normalized(o.name));
 if(names.length!==expected.length||new Set(names).size!==names.length||!expected.every(n=>names.includes(n)))return incomplete('Fanatics outcome set is incomplete or ambiguous.');
 if(key!=='h2h'&&reference.outcomes.some(o=>!Number.isFinite(o.point)))return incomplete('Fanatics line is missing.');
 if(key==='h2h'&&reference.outcomes.some(o=>o.point!==undefined))return incomplete('Moneyline contains unexpected line values.');
 if(key==='totals'&&reference.outcomes[0].point!==reference.outcomes[1].point)return incomplete('Fanatics total is not a matched two-sided line.');
 if(key==='spreads'&&reference.outcomes[0].point!==-reference.outcomes[1].point!)return incomplete('Fanatics spread is not a matched two-sided line.');
 const matching=new Map<string,{book:string;time:number;p:number[]}>();
 for(const book of event.bookmakers){
  if(!eligible(book.key))continue;
  const markets=book.markets.filter(m=>m.key===key);
  if(markets.length!==1)continue;
  const market=markets[0],time=quoteTime(book,market);
  if(!fresh(time,now)||market.outcomes.length!==names.length||new Set(market.outcomes.map(o=>normalized(o.name))).size!==names.length)continue;
  const outcomes=reference.outcomes.map(ref=>market.outcomes.find(o=>normalized(o.name)===normalized(ref.name)&&o.point===ref.point));
  if(outcomes.some(o=>!o))continue;
  const raw=outcomes.map(o=>probability(o!.price));
  if(raw.some(p=>p===null))continue;
  const sum=raw.reduce<number>((acc,p)=>acc+(p??0),0);if(sum<=0)continue;
  const id=family(book.key),previous=matching.get(id);
  if(!previous||time>previous.time||(time===previous.time&&book.key<previous.book))matching.set(id,{book:book.key,time,p:raw.map(p=>p!/sum*100)});
 }
 const quotes=[...matching.values()],books=quotes.map(q=>q.book).sort();
 if(quotes.length<3)return incomplete('Fewer than three fresh comparable sportsbook quotes; threshold is provisional.',books);
 const probabilities=reference.outcomes.map((o,i)=>({selection:o.name,probability:quotes.reduce((sum,q)=>sum+q.p[i],0)/quotes.length})).sort((a,b)=>b.probability-a.probability);
 const favorite=probabilities[0],index=reference.outcomes.findIndex(o=>o.name===favorite.selection);
 const supporters=quotes.filter(q=>q.p.every((p,i)=>i===index||q.p[index]>p+1e-8)).length;
 const oldestQuoteAt=new Date(Math.min(...quotes.map(q=>q.time),quoteTime(fanatics,reference))).toISOString();
 if(favorite.probability-probabilities[1].probability<=1e-8||supporters<=quotes.length/2)return incomplete('No strict majority for the same highest-probability outcome.',books,probabilities,supporters,oldestQuoteAt);
 return {status:'AVAILABLE',selection:favorite.selection,books,probabilities,supporters,oldestQuoteAt,reason:'Equal-weight mean of each comparable book’s margin-normalized outcome shares. Push-capable markets are conditional on no push. Not a calibrated forecast or a GCM approval.'};
}

export type PatternResult='HIT'|'MISS'|'PUSH';
// Scores must already be verified chronological completed results before the evaluated event.
// This deliberately produces descriptive features, not a prediction or a green approval.
export function summarizeOrderedResults(scores:readonly number[],line:number,side:'over'|'under'){
 if(!Number.isFinite(line)||scores.some(s=>!Number.isFinite(s)))throw Error('Invalid score or line.');
 const outcomes:PatternResult[]=scores.map(s=>s===line?'PUSH':(side==='over'?s>line:s<line)?'HIT':'MISS');
 const windows=[5,10,15,20].map(size=>{const sample=outcomes.slice(-size),hits=sample.filter(r=>r==='HIT').length,misses=sample.filter(r=>r==='MISS').length;return {size,available:sample.length,complete:sample.length===size,hits,misses,pushes:sample.length-hits-misses,hitRate:hits+misses?hits/(hits+misses):null};});
 const runs:{outcome:PatternResult;length:number}[]=[];
 const transitions:Record<string,{samples:number;nextHits:number;nextMisses:number;nextPushes:number}>={};
 for(const outcome of outcomes){
  const previous=runs[runs.length-1];
  if(previous&&previous.outcome!=='PUSH'){
   const key=previous.outcome+':'+previous.length;
   const counts=transitions[key]??={samples:0,nextHits:0,nextMisses:0,nextPushes:0};
   counts.samples++;if(outcome==='HIT')counts.nextHits++;else if(outcome==='MISS')counts.nextMisses++;else counts.nextPushes++;
  }
  if(previous?.outcome===outcome)previous.length++;else runs.push({outcome,length:1});
 }
 return {line,side,observations:scores.length,outcomes,windows,runs,transitions,currentRun:runs[runs.length-1]??null,validatedPredictiveSignal:false as const};
}
