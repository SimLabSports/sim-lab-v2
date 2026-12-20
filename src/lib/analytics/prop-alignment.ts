import {combineAlignment} from './patterns.ts';
import {perspectiveNames} from './decisions.ts';
import type {AnalyticsSignal,FinalApproval} from './types';
import type {evaluatePatterns} from './patterns';

export function propAlignment(input:{eventId:string;sport:string;playerId:string;marketId:number;line:number;side:'over'|'under';historyCount:number;datedHistory:boolean;pattern?:ReturnType<typeof evaluatePatterns>},now=Date.now()){
 const target=JSON.stringify({eventId:input.eventId,sport:input.sport,entityId:input.playerId,market:input.marketId,period:'FULL_EVENT',line:input.line});
 const missing={available:false,stale:false,target,status:'INSUFFICIENT_DATA' as const,selection:null};
 const signals:AnalyticsSignal[]=[
  {...missing,key:'market',name:perspectiveNames.market,source:'BettingPros original prop offer',detail:'At least three distinct fresh sportsbooks with both sides at this exact player line and reviewed comparison basis are required. A single Fanatics/consensus quote does not qualify.'},
  {...missing,key:'pattern',name:perspectiveNames.pattern,source:'Private verified player history',available:input.pattern?.qualified===true,selection:input.pattern?.selection??null,statisticallyValidated:input.pattern?.qualified===true,modelId:input.pattern?.modelId??null,detail:input.pattern?.reason??(!input.datedHistory?`${input.historyCount} returned values lack dated event identities. Exact chronological cutoff, role continuity and held-out significance/baseline validation cannot be verified.`:'A reviewed exact-player-market pattern or statistical baseline and current role/availability proof are required.')},
  {...missing,key:'method',name:perspectiveNames.method,source:'Independent prop model',detail:'No reviewed player-prop probability/uncertainty model with verified current workload and availability inputs is deployed. Game moneyline forecasts are not transferred to this prop.'},
 ];
 const alignment=combineAlignment(signals,{riskClear:false,materialRisk:false,now,target,selection:input.side==='over'?'Over':'Under'});
 const finalApproval:FinalApproval={status:'INSUFFICIENT_DATA',approved:false,selection:alignment.selection,grade:null,category:null,reasons:['Player props remain research-only until exact-line multi-book coverage, dated historical validation, current availability/workload, reviewed independent prop model and final Fanatics value/settlement checks qualify.'],gates:[]};
 return {...alignment,target,finalApproval};
}
