// These are full-event product scopes, never a fallback approval for unknown sports.
export function marketComparisonScope(sport:string,market:string){
 const blocked=(reason:string)=>({family:null,drawRequired:false,reason});
 if(!['h2h','spreads','totals'].includes(market))return blocked('Field futures, dead heats and partial-event products require a separate comparison review.');
 if(/(?:outright|winner|futures|3x3|esport|virtual|futsal)/i.test(sport))return blocked('This specialized competition is outside the reviewed full-event scope.');
 let family:string|null=null;
 if(/^americanfootball_(?:nfl|ncaaf|cfl|ufl)(?:_|$)/.test(sport))family='football';
 else if(sport.startsWith('basketball_'))family='basketball';
 else if(sport==='baseball_mlb')family='mlb';
 else if(/^icehockey_(?:nhl|ahl|pwhl)$/.test(sport))family='hockey_na';
 else if(sport.startsWith('soccer_'))family='soccer';
 else if(/^tennis_(?:atp|wta)_/.test(sport)){
  if(market!=='h2h')return blocked('Tennis game-versus-set handicap/total units are not verified by the featured feed. An explicit product-unit mapping is required.');
  family='tennis';
 }else if(sport.startsWith('mma_')||sport.startsWith('boxing_')){
  if(market!=='h2h')return blocked('Combat handicaps need a reviewed scoring definition; round totals have different exact-boundary settlement rules across the reviewed operators.');
  family='combat';
 }else if(sport.startsWith('handball_'))family='handball';
 else if(sport.startsWith('rugby')){
  if(market!=='spreads')return blocked('Rugby two-way winner and total markets can differ on extra time. Explicit period/outcome metadata and matching operator reviews are required.');
  family='rugby';
 }else if(sport.startsWith('cricket_'))return blocked('Cricket requires verified match format, draw/tie treatment and innings scope; the generic featured market does not establish these.');
 else if(sport.startsWith('aussierules_'))return blocked('Australian rules regulation/extra-time treatment differs across the reviewed operators. Three matching contracts are not verified.');
 else if(sport.startsWith('golf_'))return blocked('Current golf coverage is field futures; round/tournament head-to-head scope and dead-heat rules are not normalized.');
 if(!family)return blocked('No source-reviewed full-event comparison scope exists for this competition.');
 return {family,drawRequired:market==='h2h'&&['soccer','handball'].includes(family),reason:null};
}
