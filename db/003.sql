-- The learning map is a read model. No stored "achievement" is authoritative:
-- a corrected review or withdrawn key changes it on the next read.
CREATE TABLE IF NOT EXISTS practice_cards (
 work_id uuid PRIMARY KEY REFERENCES works, bank_version uuid NOT NULL REFERENCES bank_versions,
 student uuid NOT NULL REFERENCES accounts, origin text NOT NULL CHECK(origin IN ('practice','review','challenge')),
 requested_at timestamptz NOT NULL DEFAULT clock_timestamp(), UNIQUE(student,bank_version)
);
CREATE TABLE IF NOT EXISTS opened_hints (
 work_id uuid PRIMARY KEY REFERENCES works, student uuid NOT NULL REFERENCES accounts,
 opened_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS credit_changes (
 seq bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY, work_id uuid NOT NULL REFERENCES works,
 teacher uuid NOT NULL REFERENCES accounts, voided boolean NOT NULL, reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 3 AND 800),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS credit_by_work ON credit_changes(work_id,seq DESC);
CREATE TABLE IF NOT EXISTS study_delays (
 student uuid NOT NULL REFERENCES accounts, skill_id text NOT NULL CHECK(skill_id IN ('coordinates','slope','intercept')),
 resume_on date NOT NULL, PRIMARY KEY(student,skill_id)
);
CREATE TABLE IF NOT EXISTS lab_snapshots (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner uuid NOT NULL REFERENCES accounts,
 experiment text NOT NULL CHECK(experiment IN ('rings','parallel','area')),
 ax integer NOT NULL CHECK(ax BETWEEN -6 AND 6), ay integer NOT NULL CHECK(ay BETWEEN -6 AND 6),
 bx integer NOT NULL CHECK(bx BETWEEN -6 AND 6), by integer NOT NULL CHECK(by BETWEEN -6 AND 6),
 prediction text NOT NULL, reflection text NOT NULL CHECK(length(reflection)<=500),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK((experiment='parallel' AND prediction IN ('one','none','all')) OR
       (experiment IN ('rings','area') AND prediction IN ('up','down','same')))
);
CREATE INDEX IF NOT EXISTS lab_recent ON lab_snapshots(owner,created_at DESC);
CREATE OR REPLACE VIEW work_material AS
 SELECT m.work_id,m.origin,v.version AS bank_version,v.ordinal,v.item,v.source,v.external_id,
   v.item->>'skill_id' AS skill_id,COALESCE(NULLIF(v.item->>'familyId',''),'general') AS family_id
 FROM (
   SELECT work_id,bank_version,'homework'::text AS origin FROM slots
   UNION ALL SELECT work_id,bank_version,origin FROM practice_cards
 ) m JOIN bank_versions v ON v.version=m.bank_version;
CREATE OR REPLACE VIEW current_credit AS
 SELECT DISTINCT ON(work_id) * FROM credit_changes ORDER BY work_id,seq DESC;
DO $$
DECLARE n text;
BEGIN
 FOREACH n IN ARRAY ARRAY['practice_cards','opened_hints','credit_changes','lab_snapshots'] LOOP
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='immutable_'||n AND tgrelid=n::regclass) THEN
   EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION prevent_rewrite()', 'immutable_'||n,n);
  END IF;
 END LOOP;
END $$;
