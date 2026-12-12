import 'server-only';
import {z} from 'zod';
import {providerJson,ProviderError} from '../server/provider-http';
import {participantKey,sameStart} from '../event-identity';
import type {MarketEvent} from '../markets';
import type {ResearchInput} from '../research-types';
const team=z.object({teamId:z.number(),teamCity:z.string(),teamName:z.string()});
const scheduled=z.object({leagueSchedule:z.object({gameDates:z.array(z.object({games:z.array(z.object({gameId:z.string(),gameDateTimeUTC:z.string(),gameStatus:z.number(),homeTeam:team,awayTeam:team}))}))})});
const player=z.object({personId:z.number(),name:z.string(),status:z.enum(['ACTIVE','INACTIVE']),starter:z.string(),notPlayingReason:z.string().optional()});
const box=z.object({game:z.object({gameId:z.string(),gameTimeUTC:z.string(),gameStatus:z.number(),homeTeam:team.extend({players:z.array(player)}),awayTeam:team.extend({players:z.array(player)})})});
const full=(t:z.infer<typeof team>)=>t.teamCity+' '+t.teamName;
export async function enrichNbaGameAvailability(event:MarketEvent,input:ResearchInput):Promise<ResearchInput>{
 if(event.sport_key!=='basketball_nba'||!input.pregame)return input;
 const result:ResearchInput={...input,evidence:[...input.evidence],gaps:[...input.gaps],availabilityFacts:[...(input.availabilityFacts??[])]};
 try{
  const scheduleUrl='https://cdn.nba.com/static/json/staticData/scheduleLeagueV2_1.json',schedule=await providerJson({provider:'NBA official game schedule',cacheKey:'nba-game-availability:schedule',url:scheduleUrl,headers:{Referer:'https://www.nba.com/'},ttl:300000,validate:v=>scheduled.parse(v)});
  const matches=schedule.leagueSchedule.gameDates.flatMap(d=>d.games).filter(g=>participantKey(full(g.homeTeam))===participantKey(input.home)&&participantKey(full(g.awayTeam))===participantKey(input.away)&&sameStart(g.gameDateTimeUTC,event.commence_time));if(matches.length!==1||matches[0].gameStatus!==1)throw Error('Exact scheduled NBA game identity unavailable.');
  const target=matches[0],url='https://cdn.nba.com/static/json/liveData/boxscore/boxscore_'+target.gameId+'.json',source=await providerJson({provider:'NBA official game roster',cacheKey:'nba-game-roster:'+target.gameId,url,headers:{Referer:'https://www.nba.com/'},ttl:120000,validate:v=>({data:box.parse(v),observedAt:new Date().toISOString()})}),g=source.data.game;
  if(g.gameId!==target.gameId||g.gameStatus!==1||!sameStart(g.gameTimeUTC,event.commence_time)||g.homeTeam.teamId!==target.homeTeam.teamId||g.awayTeam.teamId!==target.awayTeam.teamId)throw Error('Official game roster identity or pregame state changed.');
  for(const [side,name]of [['homeTeam',input.home],['awayTeam',input.away]] as const){const card=g[side],starters=card.players.filter(p=>p.starter==='1'&&p.status==='ACTIVE'),complete=starters.length===5&&card.players.length>=8&&new Set(card.players.map(p=>p.personId)).size===card.players.length;
   const id='nbagame'+(result.evidence.length+1);result.evidence.push({id,entity:name,metric:'official event active/inactive roster',value:`${card.players.filter(p=>p.status==='ACTIVE').length} active; ${card.players.filter(p=>p.status==='INACTIVE').length} inactive; ${starters.length} named starters; ${complete?'complete starting unit':'starting unit unconfirmed'}`,sourceUrl:url,observedAt:source.observedAt,period:'Exact official NBA game '+g.gameId+'; roster eligibility is separate from expected minutes and injury-impact modeling.'});
   for(const p of card.players){const base={eventId:event.id,sport:event.sport_key,team:name,playerId:String(p.personId),player:p.name,sourceUrl:url,observedAt:source.observedAt,evidenceId:id,scope:'EXACT_EVENT' as const,complete};result.availabilityFacts!.push({...base,kind:p.status==='ACTIVE'?'GAME_ACTIVE':'GAME_INACTIVE',status:p.status==='ACTIVE'&&complete?'AVAILABLE':p.status==='INACTIVE'?'CONFIRMED':'REPORTED'});if(p.starter==='1')result.availabilityFacts!.push({...base,kind:'LINEUP',status:complete?'CONFIRMED':'PROJECTED'});
    result.availabilityFacts!.push({...base,kind:/SUSPEN/i.test(p.notPlayingReason??'')?'SUSPENSION':'INJURY',status:p.status==='ACTIVE'&&complete?'AVAILABLE':/INJURY|SUSPEN/i.test(p.notPlayingReason??'')?'UNAVAILABLE':'REPORTED'});
   }
  }
 }catch(e){result.gaps.push(e instanceof ProviderError?'Official NBA game-active roster is not currently retrievable ('+e.code+'); final roster may not yet be published or source access may be blocked. No API key or availability clearance is inferred.':'Official NBA game roster could not be uniquely verified; no active/inactive or starting-unit clearance used.');}
 return result;
}
