import 'server-only';
import {z} from 'zod';
import {getMarketData,getLiveEvent} from '../market-server';
import {getStatistics} from '../providers/statistics';
import {inspectBettingPros} from '../providers/bettingpros';
import {bettingProsProps} from '../providers/bettingpros-props';
import {intelligence} from '../server/intelligence';
import {storedProviderRecoveryHealth} from '../server/provider-recovery-health';
import {paperPerformance} from '../analytics/tracking';
import {quoteHistory} from '../analytics/storage';
import {reviewedModelInventory} from '../gcm/reviewed-models';
import {database} from '../server/database';
const sport=z.string().max(80).regex(/^[a-z0-9_]+$/),id=z.string().max(100).regex(/^[a-zA-Z0-9_-]+$/),market=z.enum(['h2h','spreads','totals']);
const eventArgs=z.object({sport,eventId:id}).strict();
const marketArgs=z.object({sport,eventId:id,market}).strict();
export async function callReadTool(name:string,args:unknown){
 if(name==='get_provider_health'){z.object({}).strict().parse(args);return storedProviderRecoveryHealth();}
 if(name==='get_sports'){z.object({}).strict().parse(args);const data=await getMarketData('all');return {source:data.source,sports:data.sports.map(s=>({key:s.key,title:s.title,group:s.group,futures:s.hasOutrights})),error:data.refreshError};}
 if(name==='get_events'||name==='get_live_odds'){const parsed=z.object({sport}).strict().parse(args),data=await getMarketData(parsed.sport),feed=data.sports.find(s=>s.key===parsed.sport);return {source:data.source,feed,error:data.refreshError};}
 if(name==='get_fanatics_odds'){const a=eventArgs.parse(args),{event}=await getLiveEvent(a.eventId,a.sport);return {eventId:event.id,start:event.commence_time,home:event.home_team,away:event.away_team,fanatics:event.bookmakers.find(b=>b.key==='fanatics')??null};}
 if(name==='get_player_props'){const a=eventArgs.extend({sport:z.enum(['basketball_nba','icehockey_nhl'])}).parse(args),{event}=await getLiveEvent(a.eventId,a.sport);return bettingProsProps(event,a.sport==='basketball_nba'?157:321,2);}
 if(name==='get_bettingpros_data'){const a=z.object({sport:z.enum(['NBA','NFL','NHL','MLB','WNBA','NCAAB','NCAAF','SOCCER','UFC','GOLF']),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>Number.isFinite(Date.parse(v+'T00:00:00Z')))}).strict().parse(args);return inspectBettingPros(a.sport,a.date);}
 if(name==='get_statistics'){const a=eventArgs.parse(args),{event}=await getLiveEvent(a.eventId,a.sport);return getStatistics(event);}
 if(name==='get_green_check'||name==='compare_markets'){const a=marketArgs.parse(args),{event}=await getLiveEvent(a.eventId,a.sport,a.market);const result=await intelligence(event,a.market);return name==='get_green_check'?result:{eventId:event.id,market:a.market,marketConsensus:result.marketConsensus,fanaticsSelection:result.fanaticsSelection,finalApproval:result.finalApproval};}
 if(name==='get_market_history'){const a=marketArgs.parse(args);return quoteHistory(a.eventId,a.sport,a.market);}
 if(name==='get_performance'){z.object({}).strict().parse(args);return paperPerformance();}
 if(name==='get_models'){z.object({}).strict().parse(args);return {checkedAt:new Date().toISOString(),models:reviewedModelInventory(),limits:'An expired or unreviewed model cannot supply a validated probability or approval. No model was trained or changed by this read.'};}
 if(name==='get_api_usage'){z.object({}).strict().parse(args);const result=await database().query("SELECT provider,count(*)::int AS requests,sum(COALESCE(actual_credits,reserved_credits))::int AS credits,min(remaining_credits) AS lowestObservedRemainingCredits,max(created_at) AS lastCapturedAt FROM analytics_v2_provider_usage WHERE created_at>=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' GROUP BY provider");const legacy=await database().query("SELECT action,count(*)::int AS requests FROM intelligence_audit WHERE action IN ('bettingpros_request','sportsapipro_request','gcm_scan_admitted') AND created_at>=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' GROUP BY action");return {checkedAt:new Date().toISOString(),window:'UTC_DAY',sharedProviders:result.rows,admissions:legacy.rows,limits:'Original header observations and application admission counts only; null remaining allowance is not zero.'};}
 throw Error('UNKNOWN_READ_TOOL');
}
