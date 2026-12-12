export {calculateMarketConsensus,type ConsensusPreview} from '../analytics/market-consensus.ts';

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
 const mean=scores.length?scores.reduce((sum,n)=>sum+n,0)/scores.length:null,sorted=[...scores].sort((a,b)=>a-b),median=sorted.length?(sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.ceil((sorted.length-1)/2)])/2:null;
 const deviation=mean===null?null:Math.sqrt(scores.reduce((sum,n)=>sum+(n-mean)**2,0)/scores.length);
 return {mean,median,standardDeviation:deviation,line,side,observations:scores.length,outcomes,windows,runs,transitions,currentRun:runs[runs.length-1]??null,validatedPredictiveSignal:false as const};
}
