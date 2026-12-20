BEGIN;
-- Additive, private archive storage. No existing analytics tables are modified.
CREATE TABLE IF NOT EXISTS simlab_history_sources (
 id text PRIMARY KEY, provider text NOT NULL, agreement_reference text NOT NULL,
 verified_at timestamptz NOT NULL, expires_at timestamptz NOT NULL,
 storage_allowed boolean NOT NULL DEFAULT false, modeling_allowed boolean NOT NULL DEFAULT false,
 sports text[] NOT NULL, markets text[] NOT NULL,
 CHECK(expires_at>verified_at)
);
CREATE TABLE IF NOT EXISTS simlab_history_imports (
 id text PRIMARY KEY, source_id text NOT NULL REFERENCES simlab_history_sources(id),
 file_sha256 text NOT NULL, filename text NOT NULL, imported_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 status text NOT NULL CHECK(status IN ('COMPLETE','PARTIAL','REJECTED')), report jsonb NOT NULL,
 UNIQUE(source_id,file_sha256)
);
CREATE TABLE IF NOT EXISTS simlab_history_events (
 id text PRIMARY KEY, sport text NOT NULL, league text NOT NULL, season text NOT NULL,
 started_at timestamptz NOT NULL, home text NOT NULL, away text NOT NULL, venue text,
 CHECK(home<>away)
);
CREATE TABLE IF NOT EXISTS simlab_history_participants (
 id text PRIMARY KEY, sport text NOT NULL, kind text NOT NULL CHECK(kind IN ('PLAYER','TEAM')),
 name text NOT NULL, UNIQUE(sport,kind,name)
);
CREATE TABLE IF NOT EXISTS simlab_history_observations (
 id text PRIMARY KEY, import_id text NOT NULL REFERENCES simlab_history_imports(id),
 source_id text NOT NULL REFERENCES simlab_history_sources(id),
 event_id text NOT NULL REFERENCES simlab_history_events(id),
 entity_id text NOT NULL REFERENCES simlab_history_participants(id), sport text NOT NULL, market text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('AGGREGATE','OUTCOME','PRICE','PROJECTION','SETTLEMENT')),
 observed_at timestamptz NOT NULL, available_at timestamptz, exact_line numeric, direction text,
 bookmaker text, selection text, actual_value numeric, settlement text,
 provenance_url text NOT NULL CHECK(provenance_url LIKE 'https://%'),
 imported_at timestamptz NOT NULL DEFAULT clock_timestamp(), record_sha256 text NOT NULL, record jsonb NOT NULL,
 UNIQUE(source_id,event_id,entity_id,market,kind,observed_at,record_sha256)
);
CREATE TABLE IF NOT EXISTS simlab_history_validations (
 id text PRIMARY KEY, source_id text NOT NULL REFERENCES simlab_history_sources(id),
 sport text NOT NULL, market text NOT NULL, exact_line numeric NOT NULL, direction text NOT NULL,
 input_sha256 text NOT NULL, engine_version text NOT NULL,
 status text NOT NULL CHECK(status IN ('VALIDATED','REJECTED','INSUFFICIENT_DATA')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), record jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS simlab_history_lookup ON simlab_history_observations(sport,market,entity_id,available_at);
CREATE INDEX IF NOT EXISTS simlab_history_events_lookup ON simlab_history_events(sport,started_at);
CREATE OR REPLACE FUNCTION simlab_history_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Historical evidence and validation artifacts are append-only; reconcile corrections through a separate audited record.'; END;
$$;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['simlab_history_observations','simlab_history_validations'] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname=t||'_immutable') THEN
   EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION simlab_history_immutable()',t||'_immutable',t);
  END IF;
 END LOOP;
END $$;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['simlab_history_sources','simlab_history_imports','simlab_history_events','simlab_history_participants','simlab_history_observations','simlab_history_validations'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON TABLE %I FROM PUBLIC',t);
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN EXECUTE format('REVOKE ALL ON TABLE %I FROM anon',t); END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN EXECUTE format('REVOKE ALL ON TABLE %I FROM authenticated',t); END IF;
 END LOOP;
END $$;
COMMIT;
