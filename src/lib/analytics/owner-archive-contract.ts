import {z} from 'zod';
import {digest} from './history-contract.ts';
export const ownerArchiveSection=z.enum(['tickets','legs','grades','pikkit_history','pikkit_selections','observations','selection_history','draft_selections','official_evidence_v4']);
export const ownerArchiveBatch=z.object({
 archiveSha256:z.string().regex(/^[a-f0-9]{64}$/),filename:z.string().regex(/^SIM_LABS_Outcomes_[a-zA-Z0-9_-]+\.zip$/),
 expectedRecords:z.number().int().min(1).max(100000),
 manifest:z.object({format:z.literal('SIM_LABS_OWNER_OUTCOMES_V1'),integrity:z.literal('ok'),manifestVerified:z.literal(true),source:z.literal('OWNER_SUPPLIED_PERSONAL_LEDGER'),sections:z.record(z.string(),z.number().int().nonnegative()),limitations:z.array(z.string().max(500)).max(20)}).strict(),
 rows:z.array(z.object({section:ownerArchiveSection,rowId:z.string().min(1).max(1000),record:z.record(z.string(),z.unknown())}).strict()).max(500)
}).strict();
export type OwnerArchiveBatch=z.infer<typeof ownerArchiveBatch>;
export function ownerArchiveRows(input:OwnerArchiveBatch){
 return input.rows.map(r=>({id:digest(['owner-personal-ledger',r.section,r.rowId,digest(r.record)]),section:r.section,source_row_id:r.rowId,record_sha256:digest(r.record),record:r.record,model_eligible:false as const}));
}
