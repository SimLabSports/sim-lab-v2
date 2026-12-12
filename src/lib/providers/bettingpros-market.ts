import 'server-only';
import {z} from 'zod';
import {createHash} from 'node:crypto';
import {database} from '../server/database';
import {bettingProsEventMatch,bettingProsRequest} from './bettingpros';
import {canonicalBook} from '../analytics/market-consensus';
import type {Bookmaker,MarketEvent} from '../markets';
const market=z.object({id:z.number(),slug:z.string(),period:z.string(),active:z.boolean().optional()});
const price=z.object({main:z.boolean(),active:z.boolean(),is_off:z.boolean(),updated:z.string().nullable(),cost:z.number().nullable(),line:z.number().nullable()});
const offer=z.object({event_id:z.number(),market_id:z.number(),active:z.boolean(),player_id:z.string().nullable().optional(),team_id:z.string().nullable().optional(),selections:z.array(z.object({participant:z.string().nullable(),active:z.boolean(),books:z.array(z.object({id:z.number(),lines:z.array(price)}))}))});

// Only original bookmaker lines enter MCA. Book 0 and every provider model,
// projection, recommendation and aggregate pick metric are excluded.
async function loadBettingProsMarketBooks(event:MarketEvent){
 const match=await bettingProsEventMatch(event);
 if(!['scheduled','not_started','created'].includes(match.event.status))throw Error('BettingPros event is not pregame.');
 const [bookPage,marketPage]=await Promise.all([bettingProsRequest('/books?location=MD'),bettingProsRequest('/markets?'+new URLSearchParams({sport:match.sport,market_category:'game-odds',market_period:'game'}))]);
 const books=z.array(z.object({id:z.number(),name:z.string()})).parse(bookPage.data.books);
 const ml=z.array(market).parse(marketPage.data.markets).filter(m=>m.slug==='moneyline'&&m.period==='game'&&m.active!==false);
 if(ml.length!==1)throw Error('BettingPros full-game moneyline market is not uniquely verified.');
 const result=await bettingProsRequest('/offers?'+new URLSearchParams({sport:match.sport,event_id:String(match.event.id),market_id:String(ml[0].id),location:'MD',live:'false',limit:'20',page:'1'}));
 const parsed=z.object({offers:z.array(offer),_pagination:z.object({total_pages:z.number()}).optional()}).parse(result.data);
 if((parsed._pagination?.total_pages??1)>1)throw Error('Exact-event BettingPros moneyline exceeds the bounded single-page offer scan.');
 const rows=parsed.offers.filter(o=>o.active&&o.event_id===match.event.id&&o.market_id===ml[0].id&&!o.player_id&&!o.team_id);
 if(rows.length!==1)return {bookmakers:[] as Bookmaker[],observedAt:result.observedAt,sourceUrl:result.sourceUrl,reason:'No unique active exact-event full-game moneyline offer returned.',excluded:[] as string[]};
 const excluded:string[]=[],bookmakers:Bookmaker[]=[];
 for(const b of books.filter(b=>b.id>0)){
  const sides=[{id:match.event.home,name:event.home_team},{id:match.event.visitor,name:event.away_team}];
  const quotes=sides.map(side=>{const selections=rows[0].selections.filter(s=>s.active&&s.participant===side.id);const found=selections.length===1?selections[0].books.filter(book=>book.id===b.id).flatMap(book=>book.lines.filter(l=>l.main&&l.active&&!l.is_off)):[];return found.length===1?{...found[0],name:side.name!}:null;});
  if(quotes.some(q=>!q)){excluded.push(b.name+': missing, off or ambiguous two-sided main quote.');continue;}
  // The documented dateTimeString can lack an offset. Such a timestamp is
  // retained as unavailable instead of assuming UTC or using retrieval time.
  if(quotes.some(q=>!q!.updated||!/(?:Z|[+-]\d{2}:\d{2})$/.test(q!.updated!))){excluded.push(b.name+': quote timezone is not explicit; cannot verify freshness.');continue;}
  if(quotes.some(q=>q!.cost===null||Math.abs(q!.cost!)<100||![0,1,null].includes(q!.line))){excluded.push(b.name+': invalid American cost or moneyline sentinel.');continue;}
  const updated=new Date(Math.min(...quotes.map(q=>Date.parse(q!.updated!))));if(!Number.isFinite(updated.getTime())){excluded.push(b.name+': invalid source timestamp.');continue;}
  bookmakers.push({key:canonicalBook(b.name),title:b.name,provider:'BettingPros',last_update:updated.toISOString(),markets:[{key:'h2h',last_update:updated.toISOString(),outcomes:quotes.map(q=>({name:q!.name,price:q!.cost!}))}]});
 }
 return {bookmakers,observedAt:result.observedAt,sourceUrl:result.sourceUrl,excluded,reason:bookmakers.length?'Original bookmaker quotes normalized; duplicate operators receive one vote.':'No original quotes with unambiguous timestamps qualified. Provider forecast metrics were not substituted.'};
}

const marketCacheKey=(event:MarketEvent)=>createHash('sha256').update('mca-bp-v1:'+JSON.stringify([event.id,event.sport_key,event.commence_time,event.home_team,event.away_team])).digest('hex');
export async function storedBettingProsMarketBooks(event:MarketEvent){try{const result=await database().query<{record:Awaited<ReturnType<typeof loadBettingProsMarketBooks>>}>('SELECT record FROM analytics_v2_provider_cache WHERE key=$1 AND expires_at>clock_timestamp()',[marketCacheKey(event)]);return result.rows[0]?.record??null;}catch{return null;}}
export async function bettingProsMarketBooks(event:MarketEvent){const result=await loadBettingProsMarketBooks(event);await database().query("INSERT INTO analytics_v2_provider_cache(key,provider,expires_at,record) VALUES($1,'BettingPros normalized MCA',clock_timestamp()+interval '5 minutes',$2) ON CONFLICT(key) DO UPDATE SET expires_at=EXCLUDED.expires_at,record=EXCLUDED.record",[marketCacheKey(event),JSON.stringify(result)]);return result;}
