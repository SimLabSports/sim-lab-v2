import 'server-only';
import {database} from '../server/database';
import {digest} from './history-contract';
import {validatePatternHistory} from './pattern-validation';
import {historyPermission,permanentPatternHistory} from './history-store';
import type {PatternReview} from './types';
export async function privatePatternReviews(sport:string){
 const r=await database().query<{record:{review:PatternReview|null}}>(`SELECT DISTINCT ON (v.market,v.exact_line,v.direction) v.record FROM simlab_history_validations v JOIN simlab_history_sources s ON s.id=v.source_id WHERE v.sport=$1 AND s.modeling_allowed AND s.storage_allowed AND s.verified_at<=clock_timestamp() AND v.sport=ANY(s.sports) AND v.market=ANY(s.markets) AND s.expires_at>clock_timestamp() ORDER BY v.market,v.exact_line,v.direction,v.created_at DESC`,[sport]);
 return r.rows.flatMap(r=>r.record.review&&Date.parse(r.record.review.expiresAt)>Date.now()?[r.record.review]:[]);
}
export async function validatePrivateHistory(input:{sourceId:string;sport:string;market:string;line:number;side:'over'|'under'}){
 const permission=await historyPermission(input.sourceId);if(!permission.modeling_allowed||!permission.sports.includes(input.sport)||!permission.markets.includes(input.market))throw Error('Current modeling permission for this exact scope is required.');
 const {observations,conflicts}=await permanentPatternHistory({sport:input.sport,market:input.market,before:new Date().toISOString(),line:input.line,side:input.side,sourceId:input.sourceId});
 if(!observations.length)return {status:'INSUFFICIENT_DATA',stored:false,reason:'No licensed dated individual outcomes are available for this exact scope.',conflicts};
 const report=validatePatternHistory(observations,input.line,input.side),engineVersion='pra-chronological-3',inputSha256=digest(observations),id=digest([engineVersion,inputSha256,input.line,input.side]),createdAt=new Date().toISOString();
 const ready=report.validationStatus==='VALIDATED'&&report.cutoffs&&report.independentCounts&&report.holdout&&report.baselines&&report.calibration&&report.gates&&report.model;
 const review:PatternReview|null=ready?{id,modelId:id,sport:input.sport,market:input.market,entityScope:['h2h','spreads','totals','team_totals'].includes(input.market)?'TEAM':'PLAYER',entityIds:report.scope.entityIds,line:input.line,selectionRule:'EXACT_LINE_'+input.side.toUpperCase(),trainedBefore:report.cutoffs.trainedBefore!,calibratedBefore:report.cutoffs.calibratedBefore!,holdoutThrough:report.cutoffs.holdoutThrough!,expiresAt:new Date(Date.now()+30*86400000).toISOString(),trainingSamples:report.independentCounts.train,holdoutSamples:report.independentCounts.holdout,holdoutIndependentEvents:report.independentCounts.holdout,brier:report.holdout.brier!,baselineBrier:Math.min(report.baselines.constant.brier!,report.baselines.recent10.brier!),logLoss:report.holdout.logLoss!,baselineLogLoss:Math.min(report.baselines.constant.logLoss!,report.baselines.recent10.logLoss!),incrementalEvidence:true,sourceUrl:'https://sim-lab-v2.vercel.app/admin',predictor:{...report.model!,kind:'FROZEN_BINARY_CONTEXT'},validation:{status:'VALIDATED',inputSha256,calibrationError:report.calibration.error!,stabilityPassed:report.gates.stability,marketCompared:report.gates.marketBenchmark,bins:report.calibration.bins}}:null;
 const {predictions,...summary}=report,artifact={id,inputSha256,createdAt,engineVersion,status:report.validationStatus,reason:report.reason,failedGates:report.failedGates??[],review,summary,conflicts};
 const saved=await database().query<{record:typeof artifact}>(`INSERT INTO simlab_history_validations(id,source_id,sport,market,exact_line,direction,input_sha256,engine_version,status,record) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING RETURNING record`,[id,input.sourceId,input.sport,input.market,input.line,input.side,inputSha256,engineVersion,artifact.status,JSON.stringify(artifact)]);
 if(!saved.rows[0]){const previous=await database().query<{record:typeof artifact}>('SELECT record FROM simlab_history_validations WHERE id=$1',[id]);return {...previous.rows[0].record,stored:true,replayed:true,livePatternPublished:!!previous.rows[0].record.review};}
 return {...artifact,stored:true,livePatternPublished:!!review};
}
