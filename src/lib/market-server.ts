import 'server-only';
import { z } from 'zod';
import type { MarketEvent, MarketResponse, SportFeed } from './markets';
import { providerJson, ProviderError } from './server/provider-http';
import {calculateMarketConsensus} from './gcm/alignment-v2';
import {sharedProviderFetch} from './analytics/provider-cache';
import {recordQuotes} from './analytics/storage';
import {withReviewedMarketScopes,withReviewedComparisons} from './analytics/settlement-reviews';
const TTL=60000;
const outcomeSchema=z.object({name:z.string(),price:z.number().refine(n=>Math.abs(n)>=100),point:z.number().optional(),description:z.string().optional()});
const eventSchema=z.object({id:z.string(),sport_key:z.string(),sport_title:z.string(),commence_time:z.string().datetime(),home_team:z.string().nullable(),away_team:z.string().nullable(),bookmakers:z.array(z.object({key:z.string(),title:z.string(),last_update:z.string().optional(),markets:z.array(z.object({key:z.string(),last_update:z.string().optional(),outcomes:z.array(outcomeSchema)}))}))});
const catalogSchema=z.array(z.object({key:z.string(),title:z.string(),group:z.string(),description:z.string(),has_outrights:z.boolean(),active:z.boolean()}));
const root=globalThis as typeof globalThis & {simlabLiveFeeds?:Map<string,{feed:SportFeed;expires:number}>};
const feeds=root.simlabLiveFeeds??=new Map();
const privateBooks=new Map<string,{books:MarketEvent['bookmakers'];expires:number}>();
export const sourceBookmakers=(event:MarketEvent,market:import('./markets').MarketKey='h2h')=>{const value=privateBooks.get(event.id+':'+market);return value&&value.expires>Date.now()?value.books:event.bookmakers;};
function oddsRequest<T>(pathname:string,parameters:Record<string,string>,validate:(data:unknown)=>T,ttl=TTL):Promise<T>{
 const key=process.env.ODDS_API_KEY;
 if(!key)throw new ProviderError('The Odds API','MISSING_CREDENTIAL','ODDS_API_KEY is not configured on the website server. The ChatGPT connector cannot supply this credential.',503);
 const url=new URL(`https://api.the-odds-api.com/v4/${pathname}`);for(const [name,value]of Object.entries(parameters))url.searchParams.set(name,value);
 const fetchValue=async()=>{const response=await fetch(url,{headers:{'x-api-key':key},cache:'no-store',signal:AbortSignal.timeout(15000)});if(!response.ok)throw new ProviderError('The Odds API',response.status===429?'RATE_LIMIT':'ACCESS_DENIED',`The Odds API returned HTTP ${response.status}; no replacement odds used.`);const value=validate(await response.json());return {value,actualCredits:response.headers.get('x-requests-last')===null?undefined:Number(response.headers.get('x-requests-last')),remainingCredits:response.headers.get('x-requests-remaining')===null?undefined:Number(response.headers.get('x-requests-remaining'))};};
 if(pathname==='sports')return providerJson({provider:'The Odds API',cacheKey:'odds:v2:catalog',url:url.toString(),headers:{'x-api-key':key},ttl,validate});
 const credits=pathname.endsWith('/scores')?2:Math.max(1,(parameters.regions?.split(',').length??1)*(parameters.markets?.split(',').length??1));
 return sharedProviderFetch({provider:'The Odds API',key:pathname+':'+JSON.stringify(parameters),ttlSeconds:Math.ceil(ttl/1000),credits,dailyLimit:Math.min(10000,Math.max(6,Number(process.env.ODDS_DAILY_CREDIT_LIMIT)||180)),load:fetchValue});

}
export async function getMarketData(sportKey='all',market:import('./markets').MarketKey='h2h'):Promise<MarketResponse>{
 const base:MarketResponse={source:'The Odds API',bookmaker:'fanatics',capturedAt:new Date().toISOString(),sports:[],refreshMode:'automatic',refreshIntervalSeconds:60,refreshError:null};
 try{
  const catalog=await oddsRequest('sports',{},data=>catalogSchema.parse(data),21600000);
  const active=catalog.filter(item=>item.active&&item.group!=='Politics');
  if(sportKey==='soccer')sportKey=active.find(item=>item.key==='soccer_epl')?.key||active.find(item=>item.group==='Soccer'&&!item.has_outrights)?.key||'soccer_unavailable';
  if(sportKey==='golf')sportKey=active.find(item=>item.group==='Golf'&&item.has_outrights)?.key||'golf_unavailable';
  const aliases:Record<string,string>={cricket:'cricket_',basketball:'basketball_',icehockey:'icehockey_',aussierules:'aussierules_',handball:'handball_',rugby:'rugby'};
  if(aliases[sportKey])sportKey=active.find(item=>item.key.startsWith(aliases[sportKey])&&!item.has_outrights)?.key||sportKey+'_unavailable';
  if(sportKey==='tennis')sportKey=active.find(item=>item.group==='Tennis'&&!item.has_outrights)?.key||'tennis_unavailable';
  if(sportKey!=='all'&&!active.some(item=>item.key===sportKey))throw new ProviderError('The Odds API','SPORT_UNAVAILABLE','This league is not active in the provider catalog.',404);
  const selected=sportKey==='all'?active:active.filter(item=>item.key===sportKey);
  // The all-sports board requests the catalog and current cached feeds only. Specific leagues refresh on demand.
  for(const item of selected){
   const requested=item.has_outrights?'outrights':market;const feedKey=item.key+':'+requested;const current=feeds.get(feedKey);
   let feed:SportFeed={key:item.key,title:item.title,group:item.group,description:item.description,hasOutrights:item.has_outrights,fetchedAt:null,error:null,events:[]};
   if(current&&current.expires>Date.now())feed=current.feed;
   else if(sportKey!=='all'){
    try{
     const consensusRegions=process.env.GCM_MARKET_CONSENSUS_REGIONS?.trim()||'us,us2';
     if(consensusRegions.split(',').some(r=>!['us','us2'].includes(r)))throw Error('Only reviewed US preview regions us,us2 are enabled.');
     const scope:Record<string,string>=consensusRegions?{regions:consensusRegions}:{bookmakers:'fanatics'};
     const events=await oddsRequest(`sports/${encodeURIComponent(item.key)}/odds`,{...scope,markets:requested,oddsFormat:'american',dateFormat:'iso'},data=>z.array(eventSchema).parse(data));
     // No sportsbook substitution; source timestamps govern individual quote freshness.
     const now=Date.now();
     const normalized=events.map(event=>withReviewedComparisons(withReviewedMarketScopes({...event,bookmakers:event.bookmakers.map(book=>({...book,provider:'The Odds API' as const}))} as MarketEvent,now),now));
     for(const event of normalized){privateBooks.set(event.id+':'+requested,{books:event.bookmakers,expires:now+TTL});await recordQuotes(event);}
     feed={...feed,events:normalized.map(event=>({...event,marketConsensusPreview:{h2h:calculateMarketConsensus(event,'h2h',now,{requireReviewedComparison:true}),spreads:calculateMarketConsensus(event,'spreads',now,{requireReviewedComparison:true}),totals:calculateMarketConsensus(event,'totals',now,{requireReviewedComparison:true})},bookmakers:event.bookmakers.filter(book=>book.key==='fanatics')})),fetchedAt:new Date().toISOString()};
     feeds.set(feedKey,{feed,expires:Date.now()+TTL});
    }catch(error){feed.error=error instanceof Error?error.message:'Provider retrieval failed.';base.refreshError=feed.error;}
   }
   base.sports.push(feed);
  }
  // Keep the complete live catalog for controls, while only the requested league consumes odds credits.
  if(sportKey!=='all')for(const item of active.filter(item=>item.key!==sportKey)){
   const cached=feeds.get(item.key+':'+(item.has_outrights?'outrights':market));
   base.sports.push(cached&&cached.expires>Date.now()?cached.feed:{key:item.key,title:item.title,group:item.group,description:item.description,hasOutrights:item.has_outrights,fetchedAt:null,error:null,events:[]});
  }
 }catch(error){base.refreshError=error instanceof Error?error.message:'Market provider unavailable.';}
 return base;
}
export async function getLiveEvent(id:string,sport:string,market:import('./markets').MarketKey='h2h'){
 if(!/^[a-z0-9_]+$/.test(sport)||!/^[a-zA-Z0-9_-]+$/.test(id))throw new ProviderError('The Odds API','INVALID_EVENT','Invalid event identity.',400);
 const data=await getMarketData(sport,market);if(data.refreshError)throw new ProviderError('The Odds API','UNAVAILABLE',data.refreshError,503);
 const feed=data.sports.find(item=>item.key===sport);const event=feed?.events.find(item=>item.id===id);
 if(!event||!feed)throw new ProviderError('The Odds API','EVENT_NOT_FOUND','This event is no longer offered in the current provider feed.',404);
 return {event,feed,mode:data.refreshMode};
}

export async function getSettledScores(sport:string){if(!/^[a-z0-9_]+$/.test(sport))throw Error('Invalid sport.');return oddsRequest(`sports/${sport}/scores`,{daysFrom:'3',dateFormat:'iso'},data=>z.array(z.object({id:z.string(),sport_key:z.string(),commence_time:z.string(),home_team:z.string(),away_team:z.string(),completed:z.boolean(),last_update:z.string().nullable(),scores:z.array(z.object({name:z.string(),score:z.string()})).nullable()})).parse(data),600000);}

export async function oddsAccess(){
 if(!process.env.ODDS_API_KEY)return {configured:false,status:'NOT_CONFIGURED',checkedAt:new Date().toISOString()};
 try{const response=await fetch('https://api.the-odds-api.com/v4/sports',{headers:{'x-api-key':process.env.ODDS_API_KEY},cache:'no-store',signal:AbortSignal.timeout(10000)});if(!response.ok)return {configured:true,status:'UNAVAILABLE',httpStatus:response.status,checkedAt:new Date().toISOString()};const catalog=catalogSchema.parse(await response.json());const header=(name:string)=>{const raw=response.headers.get(name);return raw!==null&&Number.isFinite(Number(raw))?Number(raw):null;};return {configured:true,status:'VERIFIED',httpStatus:response.status,checkedAt:new Date().toISOString(),quotaFreeProbe:true,remainingCredits:header('x-requests-remaining'),usedCredits:header('x-requests-used'),lastRequestCredits:header('x-requests-last'),sports:catalog.filter(s=>s.active).map(s=>({key:s.key,title:s.title,group:s.group,futures:s.has_outrights})),limits:'Active catalog and authentication verified. Priced events, Fanatics coverage and props require separate successful exact-market requests.'};}catch{return {configured:true,status:'UNAVAILABLE',checkedAt:new Date().toISOString(),reason:'Odds authentication/catalog probe failed or returned an unsupported response.'};}
}

export async function getPlayerPropOdds(event:MarketEvent){
 const market=event.sport_key==='basketball_nba'?'player_rebounds':event.sport_key==='icehockey_nhl'?'player_shots_on_goal':null;if(!market)throw Error('Only documented NBA rebounds and NHL shots-on-goal props are mapped.');
 const result=await oddsRequest(`sports/${event.sport_key}/events/${event.id}/odds`,{bookmakers:'fanatics',markets:market,oddsFormat:'american',dateFormat:'iso'},data=>eventSchema.parse(data),60000);
 if(result.id!==event.id||result.sport_key!==event.sport_key||result.home_team!==event.home_team||result.away_team!==event.away_team||Date.parse(result.commence_time)!==Date.parse(event.commence_time))throw Error('Player prop response event identity differs.');return {eventId:event.id,sport:event.sport_key,market,source:'The Odds API',bookmakers:result.bookmakers.filter(b=>b.key==='fanatics'),retrievedAt:new Date().toISOString()};
}
