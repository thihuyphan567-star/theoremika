-- R2 extends R1. A membership is a time interval. No view of an issued set
-- infers its recipients from today's group membership.
CREATE TABLE IF NOT EXISTS teaching_groups (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), teacher uuid NOT NULL REFERENCES accounts,
 name text NOT NULL, goal text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(teacher,name)
);
CREATE TABLE IF NOT EXISTS memberships (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_id uuid NOT NULL REFERENCES teaching_groups,
 student uuid NOT NULL REFERENCES accounts, joined_at timestamptz NOT NULL DEFAULT now(),
 left_at timestamptz, CHECK (left_at IS NULL OR left_at>=joined_at)
);
CREATE UNIQUE INDEX IF NOT EXISTS active_member ON memberships(group_id,student) WHERE left_at IS NULL;
CREATE INDEX IF NOT EXISTS class_history ON memberships(student,group_id,joined_at);
CREATE TABLE IF NOT EXISTS lessons (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_id uuid NOT NULL REFERENCES teaching_groups,
 title text NOT NULL, starts_at timestamptz NOT NULL, duration integer NOT NULL CHECK(duration BETWEEN 5 AND 480),
 goal text NOT NULL DEFAULT '', cancelled boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS class_schedule ON lessons(group_id,starts_at);
CREATE TABLE IF NOT EXISTS attendance (
 lesson_id uuid NOT NULL REFERENCES lessons, student uuid NOT NULL REFERENCES accounts,
 status text NOT NULL CHECK(status IN ('present','absent','late','excused')),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY(lesson_id,student)
);
CREATE TABLE IF NOT EXISTS mentor_notes (
 teacher uuid NOT NULL REFERENCES accounts, student uuid NOT NULL REFERENCES accounts,
 note text NOT NULL, action text NOT NULL, deadline date, updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(teacher,student)
);
CREATE TABLE IF NOT EXISTS bank_versions (
 version uuid PRIMARY KEY DEFAULT gen_random_uuid(), teacher uuid NOT NULL REFERENCES accounts,
 source text NOT NULL, external_id text NOT NULL, ordinal integer NOT NULL CHECK(ordinal>0),
 item jsonb NOT NULL, checksum text NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(teacher,source,external_id,ordinal)
);
CREATE OR REPLACE VIEW current_bank AS
 SELECT DISTINCT ON(teacher,source,external_id) * FROM bank_versions ORDER BY teacher,source,external_id,ordinal DESC;
CREATE TABLE IF NOT EXISTS homework_sets (
 id uuid PRIMARY KEY, group_id uuid NOT NULL REFERENCES teaching_groups, title text NOT NULL, lesson_id uuid REFERENCES lessons,
 due_at timestamptz NOT NULL, digest text NOT NULL, issued_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS slots (
 work_id uuid PRIMARY KEY REFERENCES works, set_id uuid NOT NULL REFERENCES homework_sets,
 slot integer NOT NULL CHECK(slot>0), student uuid NOT NULL REFERENCES accounts,
 bank_version uuid NOT NULL REFERENCES bank_versions, due_at timestamptz NOT NULL,
 UNIQUE(set_id,student,slot)
);
CREATE TABLE IF NOT EXISTS deadline_changes (
 id bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY, work_id uuid NOT NULL REFERENCES slots(work_id),
 teacher uuid NOT NULL REFERENCES accounts, due_at timestamptz NOT NULL, changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS work_deadlines ON deadline_changes(work_id,id DESC);
CREATE TABLE IF NOT EXISTS revisions (
 attempt_id uuid NOT NULL REFERENCES reviews, revision integer NOT NULL CHECK(revision>0), teacher uuid NOT NULL REFERENCES accounts,
 decision text NOT NULL CHECK(decision IN ('accepted','clarify')), question text NOT NULL, reason text NOT NULL,
 reviewed_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY(attempt_id,revision)
);
CREATE TABLE IF NOT EXISTS automated (attempt_id uuid PRIMARY KEY REFERENCES reviews);
CREATE OR REPLACE VIEW review_log AS
 SELECT r.*,0 AS revision, '' AS reason, (a.attempt_id IS NOT NULL) AS automatic
 FROM reviews r LEFT JOIN automated a USING(attempt_id)
 UNION ALL SELECT attempt_id,teacher,decision,question,reviewed_at,revision,reason,false FROM revisions;
CREATE OR REPLACE VIEW latest_reviews AS
 SELECT DISTINCT ON(attempt_id) * FROM review_log ORDER BY attempt_id,revision DESC;
CREATE OR REPLACE VIEW work_status AS
 SELECT w.*, a.id AS latest, a.ordinal, a.received_at, r.reviewed_at,
 CASE WHEN a.id IS NULL THEN 'issued' WHEN r.attempt_id IS NULL THEN 'pending' ELSE r.decision END AS status
 FROM works w
 LEFT JOIN LATERAL (SELECT id,ordinal,received_at FROM attempts WHERE work_id=w.id ORDER BY ordinal DESC LIMIT 1) a ON true
 LEFT JOIN latest_reviews r ON r.attempt_id=a.id;
CREATE OR REPLACE VIEW slot_summary AS
 SELECT s.*,p.title AS set_title,p.group_id,COALESCE(d.due_at,s.due_at) AS active_due,
 (a.received_at > COALESCE(d.due_at,s.due_at)) IS TRUE AS late,
 b.ordinal AS bank_ordinal,b.item->>'type' AS type,b.item->'options' AS options,(b.item->>'minutes')::int AS minutes,
 b.item->>'skill' AS skill, b.item->>'hint' AS hint
 FROM slots s JOIN bank_versions b ON b.version=s.bank_version JOIN homework_sets p ON p.id=s.set_id
 LEFT JOIN LATERAL (SELECT due_at FROM deadline_changes WHERE work_id=s.work_id ORDER BY id DESC LIMIT 1) d ON true
 LEFT JOIN attempts a ON a.work_id=s.work_id AND a.ordinal=1;
CREATE TABLE IF NOT EXISTS fixture_history (name text PRIMARY KEY);
DO $$
DECLARE n text;
BEGIN
 FOREACH n IN ARRAY ARRAY['bank_versions','homework_sets','slots','deadline_changes','revisions','automated'] LOOP
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='immutable_'||n AND tgrelid=n::regclass) THEN
   EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION prevent_rewrite()', 'immutable_'||n,n);
  END IF;
 END LOOP;
END $$;
