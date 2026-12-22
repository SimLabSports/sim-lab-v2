import {finalApproval as decideFinalApproval} from './analytics/decisions.ts';
import {calculateMarketConsensus} from './analytics/market-consensus.ts';
import {combineAlignment} from './analytics/patterns.ts';
export type MarketKey = 'h2h' | 'spreads' | 'totals' | 'outrights';
export type Outcome = { name: string; price: number; point?: number; description?: string };
export type Market = { comparisonDrawRequired?:boolean; comparisonReason?:string; comparisonExpiresAt?:string; comparisonReviewStatus?:'VERIFIED'|'EXPIRED'|'UNREVIEWED'|'AMBIGUOUS'; comparisonClass?:string;comparisonSourceUrl?:string; settlementClass?:string;settlementSourceUrl?:string; key: string; last_update?: string; outcomes: Outcome[] };
export type Bookmaker = { provider?:'The Odds API'|'BettingPros'; key: string; title: string; last_update?: string; markets: Market[] };
export type Perspective={status?:import('./analytics/types').PerspectiveStatus;target?:string;statisticallyValidated?:boolean;modelId?:string|null;expiresAt?:string|null;key:string;name:string;selection:string|null;available:boolean;stale:boolean;source:string;detail:string};
export type LiveEvaluation={marketProviderCoverage?:{provider:string;status:string;usableBooks:number;reason:string;excluded:string[]}[];schemaVersion?:string;target?:string;finalApproval?:import('./analytics/types').FinalApproval;gca?:import('./analytics/types').AnalyticsSignal;alignmentClass?:import('./analytics/types').AlignmentClass;alignmentQualified?:boolean;alignmentReason?:string;missingPerspectives?:string[];opposingPerspectives?:string[];materialRisk?:boolean;riskClear?:boolean;fanaticsSelection?:string|null;marketConsensus?:import('./analytics/market-consensus').ConsensusPreview;pattern?:ReturnType<typeof import('./analytics/team-patterns').teamPatternAlignment>;uncertainty?:import('./gcm/decision-types').CalibrationBand|null;computedAt?:string;tracking?:{id?:string;inserted:boolean;error?:string};perspectives:Perspective[];selection:string|null;updated:string|undefined;stale:boolean;implied:number|null;evaluated:number;aligned:boolean;status:string;experts?:import('./research-types').ExpertConsensus;gcm?:import('./research-types').GcmEvaluation|null;probability?:number|null;edgePp?:number|null;candidateStatus?:string};
export type MarketEvent = { marketConsensusPreview?:Partial<Record<MarketKey,import('./gcm/alignment-v2').ConsensusPreview>>; id: string; sport_key: string; sport_title: string; commence_time: string; home_team: string | null; away_team: string | null; bookmakers: Bookmaker[]; intelligence?:Partial<Record<MarketKey,LiveEvaluation>> };
export type SportFeed = { key: string; title: string; group: string; description: string; hasOutrights: boolean; fetchedAt: string | null; error: string | null; events: MarketEvent[] };
export type MarketSnapshot = { source: string; bookmaker: string; capturedAt: string; sports: SportFeed[] };
export type MarketResponse = MarketSnapshot & { refreshMode: 'connector-snapshot' | 'automatic'; refreshIntervalSeconds: number | null; refreshError: string | null };
export const marketNames: Record<MarketKey, string> = { h2h: 'Moneyline', spreads: 'Spread', totals: 'Total', outrights: 'Futures' };
export const preferredSports = ['NFL', 'NBA', 'MLB', 'NHL', 'NCAAF', 'NCAAB', 'NCAAW', 'WNBA', 'Soccer', 'Tennis', 'MMA', 'Boxing', 'Cricket', 'Golf', 'Basketball', 'Hockey', 'Aussie Rules', 'Handball', 'Rugby'];

export function matchesCategory(sport: Pick<SportFeed, 'title' | 'group' | 'key'>, category: string) {
  if (category === 'All sports') return true;
  const prefixes:Record<string,string>={NFL:'americanfootball_nfl',NCAAF:'americanfootball_ncaaf',NCAAB:'basketball_ncaab',NCAAW:'basketball_wncaab',NBA:'basketball_nba',WNBA:'basketball_wnba',MLB:'baseball_mlb',NHL:'icehockey_nhl'};
  if(prefixes[category])return sport.key===prefixes[category] || sport.key.startsWith(prefixes[category]+'_');
  const groups: Record<string,string> = { Soccer:'Soccer', Tennis:'Tennis', MMA:'Mixed Martial Arts', Boxing:'Boxing', Cricket:'Cricket', Golf:'Golf', Basketball:'Basketball', Hockey:'Ice Hockey', 'Aussie Rules':'Aussie Rules', Handball:'Handball', Rugby:'Rugby' };
  if(category==='Rugby')return sport.group.startsWith('Rugby');
  return groups[category] ? sport.group===groups[category] : sport.title===category || sport.group===category;
}

export function impliedProbability(price: number): number | null {
  if (!Number.isFinite(price) || Math.abs(price) < 100) return null;
  return price > 0 ? 100 / (price + 100) * 100 : -price / (-price + 100) * 100;
}
export function formatOdds(price: number) { return price > 0 ? `+${price}` : `${price}`; }
export function isStale(timestamp: string | null | undefined, now = Date.now()) {
  const time = timestamp ? Date.parse(timestamp) : NaN;
  return !Number.isFinite(time) || now - time > 15 * 60 * 1000 || time > now + 60000;
}
// Compare only mutually exclusive moneyline/futures selections. A soccer draw is a real outcome.
export function marketFavorite(market?: Market): string | null {
  if (!market || !['h2h','outrights','spreads','totals'].includes(market.key) || market.outcomes.length < 2) return null;
  if(market.key==='spreads'&&(market.outcomes.length!==2||market.outcomes.some(o=>!Number.isFinite(o.point))||Math.abs(market.outcomes[0].point!+market.outcomes[1].point!)>0.00001))return null;
  if(market.key==='totals'&&(market.outcomes.length!==2||market.outcomes.some(o=>!Number.isFinite(o.point))||market.outcomes[0].point!==market.outcomes[1].point))return null;
  const probabilities = market.outcomes.map(outcome=>({name:outcome.name,probability:impliedProbability(outcome.price)}));
  if (probabilities.some(p=>p.probability===null)) return null;
  probabilities.sort((a,b)=>b.probability!-a.probability!);
  return probabilities[0].probability === probabilities[1].probability ? null : probabilities[0].name;
}
export function getBook(event: MarketEvent) { return event.bookmakers.find(book=>book.key==='fanatics'); }
export function getMarket(event: MarketEvent, key: MarketKey) { return getBook(event)?.markets.find(market=>market.key===key); }
export function formatEventTime(date: string) {
  if (!Number.isFinite(Date.parse(date))) return 'Time pending';
  return new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(date));
}
export function formatUpdated(date: string | null | undefined) {
  if (!date || !Number.isFinite(Date.parse(date))) return 'Not available';
  return new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(date))+' ET';
}
export function eventTitle(event: MarketEvent) {
  return event.home_team && event.away_team ? `${event.away_team} @ ${event.home_team}` : event.sport_title;
}
export function hasVerifiedAlignment(perspectives: {selection: string | null; available: boolean; stale: boolean}[]) {
  return perspectives.length===3 && perspectives.every(p=>p.available && !p.stale && !!p.selection && p.selection===perspectives[0].selection);
}

export function evaluateMarketAlignment(event:MarketEvent,key:MarketKey='h2h',now=Date.now()):LiveEvaluation {
 const published=event.intelligence?.[key];const market=getMarket(event,key),updated=market?.last_update??getBook(event)?.last_update,stale=isStale(updated,now);
 if(published?.schemaVersion==='simlab-analytics-3'){
  const alignment=combineAlignment(published.perspectives as import('./analytics/types').AnalyticsSignal[],{riskClear:published.riskClear===true&&!stale,materialRisk:published.materialRisk===true,now,target:published.target});
  const finalApproval=decideFinalApproval(alignment.selection,alignment,published.gcm??null,!!updated&&stale,now);
  const metricsFresh=!!published.gcm&&now<Date.parse(published.gcm.expiresAt)&&now<Date.parse(event.commence_time);
  return {...published,perspectives:alignment.perspectives,selection:alignment.selection??published.selection,stale,finalApproval,probability:metricsFresh?published.probability:null,edgePp:metricsFresh&&!stale?published.edgePp:null,evaluated:alignment.count,aligned:alignment.count===3,alignmentQualified:alignment.qualified,status:alignment.classification,alignmentClass:alignment.classification as import('./analytics/types').AlignmentClass,alignmentReason:alignment.reason,missingPerspectives:alignment.missing,opposingPerspectives:alignment.opposing,candidateStatus:finalApproval.status};
 }
 if(published?.schemaVersion==='simlab-analytics-2'){
  let gcm=published.gcm;
  if(gcm?.approval?.approved&&(stale||now>=Date.parse(gcm.approval.expiresAt)||now>=Date.parse(gcm.expiresAt))){const reason='GCM approval expired or the Fanatics execution quote is stale.';gcm={...gcm,status:'INCOMPLETE',eligibleForAlignment:false,probability:null,edgePp:null,uncertainty:null,approval:{...gcm.approval,approved:false,status:'INCOMPLETE',grade:null,category:null,reasons:[reason]}};}
  const perspectives=published.perspectives.filter(p=>['market','pattern','method'].includes(p.key)).map(p=>({...p,available:p.key==='method'?p.available&&gcm?.status==='APPROVED'&&gcm.approval?.approved===true:p.available,stale:p.stale||!!p.expiresAt&&now>=Date.parse(p.expiresAt)||now>=Date.parse(event.commence_time)}));
  const alignment=combineAlignment(perspectives as import('./analytics/types').AnalyticsSignal[],{riskClear:published.riskClear===true&&!stale,materialRisk:published.materialRisk===true,now});
  const metricsFresh=!stale&&!!gcm&&now<Date.parse(gcm.expiresAt)&&now<Date.parse(event.commence_time);
  return {...published,gcm,stale,perspectives,probability:metricsFresh?published.probability??null:null,edgePp:metricsFresh?published.edgePp??null:null,evaluated:alignment.count,aligned:alignment.qualified&&alignment.count===3,status:alignment.classification,alignmentClass:alignment.classification as import('./analytics/types').AlignmentClass,alignmentQualified:alignment.qualified,alignmentReason:alignment.reason,missingPerspectives:alignment.missing,opposingPerspectives:alignment.opposing};
 }
 const consensus=event.marketConsensusPreview?.[key]??calculateMarketConsensus(event,key,now,{requireReviewedComparison:true});const selection=consensus.selection??marketFavorite(market);const price=market?.outcomes.find(o=>o.name===selection)?.price;
 const perspectives=[{key:'market',name:'Market Consensus Alignment (MCA)',selection:consensus.selection,available:consensus.qualified,stale:!consensus.oldestQuoteAt||isStale(consensus.oldestQuoteAt,now),source:consensus.books.length+' comparable sportsbooks',detail:consensus.reason},{key:'pattern',name:'Pattern Recognition Alignment (PRA)',selection:null,available:false,stale:false,source:'PPR / TPR',detail:'Verified dated history and reviewed incremental pattern validation are required.'},{key:'method',name:'Green Check Alignment (GCA)',selection:null,available:false,stale:false,source:'Independent GCM',detail:'No current approved independent GCM assessment is stored.'}];
 const count=perspectives.filter(p=>p.available&&!p.stale).length;return {schemaVersion:'simlab-analytics-2',perspectives,selection,updated,stale,implied:price===undefined?null:impliedProbability(price),marketConsensus:consensus,evaluated:count,aligned:false,status:count?'INSUFFICIENT_ALIGNMENT':'NO_ALIGNMENT',alignmentClass:count?'INSUFFICIENT_ALIGNMENT':'NO_ALIGNMENT',alignmentQualified:false};
}
