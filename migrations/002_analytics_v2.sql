BEGIN;
CREATE TABLE IF NOT EXISTS analytics_v2_assessments (
 id text PRIMARY KEY,
 namespace text NOT NULL,
 idempotency_key text NOT NULL,
 event_id text NOT NULL,
 sport text NOT NULL,
 market text NOT NULL,
 entity_id text,
 assessed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 event_start timestamptz NOT NULL,
 record jsonb NOT NULL,
 record_sha256 text NOT NULL,
 UNIQUE(namespace,idempotency_key),
 CHECK(assessed_at<event_start)
);
CREATE TABLE IF NOT EXISTS analytics_v2_results (
 assessment_id text PRIMARY KEY REFERENCES analytics_v2_assessments(id),
 settled_at timestamptz NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 record jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS analytics_v2_quotes (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 namespace text NOT NULL,
 event_id text NOT NULL,
 sport text NOT NULL,
 market text NOT NULL,
 bookmaker text NOT NULL,
 line_signature text NOT NULL,
 source_observed_at timestamptz NOT NULL,
 captured_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 event_start timestamptz NOT NULL,
 record jsonb NOT NULL,
 UNIQUE(namespace,event_id,sport,market,bookmaker,line_signature,source_observed_at)
);
CREATE TABLE IF NOT EXISTS analytics_v2_provider_cache (
 key text PRIMARY KEY,
 provider text NOT NULL,
 expires_at timestamptz NOT NULL,
 record jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS analytics_v2_provider_usage (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 provider text NOT NULL,
 request_hash text NOT NULL,
 reserved_credits integer NOT NULL CHECK(reserved_credits>0),
 actual_credits integer,
 remaining_credits integer,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS analytics_v2_assessment_lookup ON analytics_v2_assessments(namespace,sport,market,assessed_at);
CREATE INDEX IF NOT EXISTS analytics_v2_quote_lookup ON analytics_v2_quotes(namespace,event_id,sport,market,bookmaker,source_observed_at);
CREATE INDEX IF NOT EXISTS analytics_v2_usage_window ON analytics_v2_provider_usage(provider,created_at);
CREATE OR REPLACE FUNCTION analytics_v2_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Analytics evidence is append-only; corrections require a separately audited record.'; END;
$$;
DROP TRIGGER IF EXISTS analytics_v2_assessment_immutable ON analytics_v2_assessments;
CREATE TRIGGER analytics_v2_assessment_immutable BEFORE UPDATE OR DELETE ON analytics_v2_assessments FOR EACH ROW EXECUTE FUNCTION analytics_v2_immutable();
DROP TRIGGER IF EXISTS analytics_v2_result_immutable ON analytics_v2_results;
CREATE TRIGGER analytics_v2_result_immutable BEFORE UPDATE OR DELETE ON analytics_v2_results FOR EACH ROW EXECUTE FUNCTION analytics_v2_immutable();
DROP TRIGGER IF EXISTS analytics_v2_quote_immutable ON analytics_v2_quotes;
CREATE TRIGGER analytics_v2_quote_immutable BEFORE UPDATE OR DELETE ON analytics_v2_quotes FOR EACH ROW EXECUTE FUNCTION analytics_v2_immutable();
CREATE OR REPLACE FUNCTION analytics_v2_pregame_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF clock_timestamp()>=NEW.event_start OR NEW.assessed_at>clock_timestamp()+interval '1 second' OR NEW.assessed_at<clock_timestamp()-interval '30 seconds' THEN
  RAISE EXCEPTION 'Assessment must be recorded now and before event start.';
 END IF;
 RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS analytics_v2_pregame_guard ON analytics_v2_assessments;
CREATE TRIGGER analytics_v2_pregame_guard BEFORE INSERT ON analytics_v2_assessments FOR EACH ROW EXECUTE FUNCTION analytics_v2_pregame_only();
ALTER TABLE analytics_v2_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics_v2_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics_v2_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics_v2_provider_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics_v2_provider_usage ENABLE ROW LEVEL SECURITY;
-- No browser/anon policies. All access is through private server credentials.
-- Existing intelligence tables and credentials are not modified.
COMMIT;
