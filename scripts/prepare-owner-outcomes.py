"""Prepare owner-only archive batches; never executes archive code or grades bets."""
import csv
import hashlib
import json
import pathlib
import sqlite3
import sys
import zipfile

archive = pathlib.Path(sys.argv[1]).resolve()
archive_hash = hashlib.sha256(archive.read_bytes()).hexdigest()
root = pathlib.Path('.cache/gcm/owner-archives', archive_hash).resolve()
root.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(archive) as bundle:
    entries = bundle.infolist()
    if len(entries) > 500 or sum(e.file_size for e in entries) > 50_000_000:
        raise ValueError('Archive exceeds inspection bounds.')
    if len({e.filename for e in entries}) != len(entries):
        raise ValueError('Duplicate archive paths are ambiguous.')
    verified = 0
    for line in bundle.read('SHA256.txt').decode('utf-8-sig').splitlines():
        expected, name = line.split('  ', 1)
        if hashlib.sha256(bundle.read(name)).hexdigest() != expected:
            raise ValueError('Archive manifest mismatch.')
        verified += 1
    db = root / 'source.sqlite'
    db.write_bytes(bundle.read('SIM_LABS.sqlite'))

connection = sqlite3.connect(db.as_uri() + '?mode=ro', uri=True)
connection.row_factory = sqlite3.Row
connection.execute('PRAGMA trusted_schema=OFF')
if connection.execute('PRAGMA quick_check').fetchone()[0] != 'ok':
    raise ValueError('SQLite integrity verification failed.')
sections = ['tickets', 'legs', 'grades', 'pikkit_history', 'pikkit_selections',
            'observations', 'selection_history', 'draft_selections', 'official_evidence_v4']
records, counts = [], {}
for table in sections:
    columns = connection.execute('PRAGMA table_info("' + table + '")').fetchall()
    if not columns:
        continue
    primary = [r['name'] for r in sorted(columns, key=lambda r: r['pk']) if r['pk']]
    rows = connection.execute('SELECT rowid AS __source_rowid,* FROM "' + table + '"').fetchall()
    counts[table] = len(rows)
    for row in rows:
        record = dict(row)
        local_id = record.pop('__source_rowid')
        identity = json.dumps([record[k] for k in primary], ensure_ascii=False, separators=(',', ':')) if primary else str(local_id)
        records.append({'section': table, 'rowId': identity, 'record': record})
connection.close()
if not records or len(records) > 100_000:
    raise ValueError('Unsupported or oversized personal-ledger schema.')
manifest = {'format': 'SIM_LABS_OWNER_OUTCOMES_V1', 'integrity': 'ok',
            'manifestVerified': True, 'source': 'OWNER_SUPPLIED_PERSONAL_LEDGER',
            'sections': counts, 'limitations': [
                'Personal selection history is not an unbiased statistical game/player corpus.',
                'Dates, quoted observation minutes and result timestamps retain their original verification status; none are invented.',
                'Stat grades and display markers are distinct from sportsbook settlement and ticket profit.',
                'Drafts, unresolved entries, revisions and repeated wagers remain separate.',
                'Zero records become model training inputs or PRA approvals through this import.']}
metadata = {'archiveSha256': archive_hash, 'filename': archive.name,
            'expectedRecords': len(records), 'manifest': manifest}
(root / 'manifest.json').write_text(json.dumps(metadata, ensure_ascii=False), encoding='utf-8')
batches, current, size = [], [], 0
for row in records:
    length = len(json.dumps(row, ensure_ascii=False).encode('utf-8'))
    if current and (size + length > 450_000 or len(current) >= 500):
        batches.append(current)
        current, size = [], 0
    current.append(row)
    size += length
if current:
    batches.append(current)
for index, rows in enumerate(batches):
    (root / f'batch-{index:03d}.json').write_text(json.dumps({**metadata, 'rows': rows}, ensure_ascii=False), encoding='utf-8')
(root / 'batches.json').write_text(json.dumps({'count': len(batches), 'records': len(records), 'sections': counts, 'manifestFilesVerified': verified}), encoding='utf-8')
print(json.dumps({'directory': str(root), 'batches': len(batches), 'records': len(records), 'manifestFilesVerified': verified, 'modelEligible': 0}))
