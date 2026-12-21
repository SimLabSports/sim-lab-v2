import 'server-only';
import {database} from '../server/database';
import {digest} from './history-contract';
import {ownerArchiveRows,type OwnerArchiveBatch} from './owner-archive-contract';
export async function storeOwnerArchive(input:OwnerArchiveBatch){
 if(Object.values(input.manifest.sections).reduce((a,b)=>a+b,0)!==input.expectedRecords)throw Error('Archive manifest count mismatch.');
 const client=await database().connect();try{
  await client.query('BEGIN');await client.query("SELECT pg_advisory_xact_lock(hashtext('simlab-owner-outcome-archive'))");
  const old=await client.query<{manifest:unknown;expected_records:number}>('SELECT manifest,expected_records FROM simlab_owner_archives WHERE id=$1',[input.archiveSha256]);
  if(old.rows[0]&&(digest(old.rows[0].manifest)!==digest(input.manifest)||old.rows[0].expected_records!==input.expectedRecords))throw Error('Existing archive manifest differs; original retained.');
  await client.query(`INSERT INTO simlab_owner_archives(id,filename,manifest,expected_records) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING`,[input.archiveSha256,input.filename,JSON.stringify(input.manifest),input.expectedRecords]);
  const unique=[...new Map(ownerArchiveRows(input).map(r=>[r.id,r])).values()];
  const inserted=await client.query(`INSERT INTO simlab_owner_archive_records(id,section,source_row_id,record_sha256,record,model_eligible) SELECT * FROM jsonb_to_recordset($1::jsonb) AS q(id text,section text,source_row_id text,record_sha256 text,record jsonb,model_eligible boolean) ON CONFLICT DO NOTHING`,[JSON.stringify(unique)]);
  const links=await client.query(`INSERT INTO simlab_owner_archive_links(archive_id,record_id) SELECT $1,unnest($2::text[]) ON CONFLICT DO NOTHING`,[input.archiveSha256,unique.map(r=>r.id)]);
  const count=await client.query<{records:number}>(`SELECT count(*)::int AS records FROM simlab_owner_archive_links WHERE archive_id=$1`,[input.archiveSha256]);
  if(count.rows[0].records>input.expectedRecords)throw Error('Archive exceeds its declared count; batch rolled back.');
  await client.query('COMMIT');return {archiveId:input.archiveSha256,inserted:inserted.rowCount??0,linked:links.rowCount??0,duplicateRecords:unique.length-(inserted.rowCount??0),records:count.rows[0].records,expected:input.expectedRecords,complete:count.rows[0].records===input.expectedRecords,modelEligible:0};
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}
export async function ownerArchiveStatus(){
 const r=await database().query(`SELECT a.id,a.filename,a.imported_at,a.expected_records,(SELECT count(*)::int FROM simlab_owner_archive_links l WHERE l.archive_id=a.id) AS imported_records,a.manifest->'limitations' AS limitations FROM simlab_owner_archives a ORDER BY a.imported_at DESC LIMIT 20`);
 const sections=await database().query(`SELECT section,count(*)::int AS records,count(*) FILTER(WHERE model_eligible)::int AS model_eligible FROM simlab_owner_archive_records GROUP BY section ORDER BY section`);
 return {archives:r.rows,sections:sections.rows,modelEligible:0,classification:'PRIVATE_OWNER_LEDGER_NOT_PREDICTIVE_TRAINING_DATA'};
}
