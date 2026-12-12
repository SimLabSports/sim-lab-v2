import {NextRequest,NextResponse} from 'next/server';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {authorized,sameOrigin} from '@/lib/server/admin-auth';
import {applicationTables} from '@/lib/server/recovery-diagnostics';
import {database} from '@/lib/server/database';
export const runtime='nodejs';export const maxDuration=60;
export async function POST(request:NextRequest){
 if(!authorized(request)||!sameOrigin(request))return NextResponse.json({error:'Owner session and same-origin request required.'},{status:403});
 const body=await request.json().catch(()=>null);if(body?.confirm!=='EXPORT_APPLICATION_TABLES_READ_ONLY')return NextResponse.json({error:'Explicit application-table export confirmation required.'},{status:400});
 const client=await database().connect();try{await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const tables:Record<string,unknown[]>={};
  for(const name of applicationTables){const present=await client.query('SELECT to_regclass($1) AS relation',['public.'+name]);if(!present.rows[0].relation)continue;const count=await client.query<{count:number}>(`SELECT count(*)::int FROM public.${name}`);if(count.rows[0].count>50000)throw Error('EXPORT_TOO_LARGE');tables[name]=(await client.query(`SELECT * FROM public.${name} ORDER BY 1`)).rows;if(Buffer.byteLength(JSON.stringify(tables))>32000000)throw Error('EXPORT_TOO_LARGE');}
  await client.query('COMMIT');const serialized=JSON.stringify(tables);if(Buffer.byteLength(serialized)>32000000)throw Error('EXPORT_TOO_LARGE');
  const compressed=gzipSync(serialized);const encoded=compressed.toString('base64');if(Buffer.byteLength(encoded)>3000000)throw Error('EXPORT_TOO_LARGE');
  return NextResponse.json({format:'SIMLAB_APPLICATION_DATA_BACKUP_2',createdAt:new Date().toISOString(),readOnly:true,scope:'Application tables only; not a full Supabase backup, auth export or disaster-recovery snapshot.',dataSha256:createHash('sha256').update(serialized).digest('hex'),encoding:'gzip+base64',tableCounts:Object.fromEntries(Object.entries(tables).map(([name,rows])=>[name,rows.length])),data:encoded},{headers:{'Cache-Control':'no-store','Content-Disposition':'attachment; filename="simlab-application-data-backup.json"'}});
 }catch(e){await client.query('ROLLBACK').catch(()=>{});return NextResponse.json({error:e instanceof Error&&e.message==='EXPORT_TOO_LARGE'?'Application export exceeds the bounded response size. Use an authorized provider snapshot or pg_dump; no partial backup is supplied.':'Read-only application export failed; no data was changed.'},{status:503});}finally{client.release();}
}
