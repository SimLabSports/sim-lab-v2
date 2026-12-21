BEGIN;
-- Owner-supplied personal ledger, separate from model-eligible provider history.
CREATE TABLE IF NOT EXISTS simlab_owner_archives (
 id text PRIMARY KEY, filename text NOT NULL, manifest jsonb NOT NULL,
 expected_records integer NOT NULL CHECK(expected_records BETWEEN 0 AND 100000),
 imported_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS simlab_owner_archive_records (
 id text PRIMARY KEY, section text NOT NULL, source_row_id text NOT NULL,
 record_sha256 text NOT NULL, record jsonb NOT NULL,
 model_eligible boolean NOT NULL DEFAULT false CHECK(model_eligible=false),
 imported_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(section,source_row_id,record_sha256)
);
CREATE TABLE IF NOT EXISTS simlab_owner_archive_links (
 archive_id text NOT NULL REFERENCES simlab_owner_archives(id),
 record_id text NOT NULL REFERENCES simlab_owner_archive_records(id),
 PRIMARY KEY(archive_id,record_id)
);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['simlab_owner_archives','simlab_owner_archive_records','simlab_owner_archive_links'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON TABLE %I FROM PUBLIC',t);
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN EXECUTE format('REVOKE ALL ON TABLE %I FROM anon',t); END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN EXECUTE format('REVOKE ALL ON TABLE %I FROM authenticated',t); END IF;
  IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname=t||'_immutable') THEN EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION simlab_history_immutable()',t||'_immutable',t); END IF;
 END LOOP;
END $$;
COMMIT;
