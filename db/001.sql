-- Theoremika 1.0. No answers, sessions or file URLs in the public directory.
CREATE TABLE IF NOT EXISTS accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 email text UNIQUE NOT NULL CHECK (email=lower(email)),
 display_name text NOT NULL,
 role text NOT NULL CHECK (role IN ('teacher','student')),
 credential text NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash text PRIMARY KEY, actor uuid NOT NULL REFERENCES accounts, expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_by_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS invitations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 token_hash text UNIQUE NOT NULL,
 teacher uuid NOT NULL REFERENCES accounts, student uuid NOT NULL REFERENCES accounts,
 issued_at timestamptz NOT NULL DEFAULT clock_timestamp(), expires_at timestamptz NOT NULL,
 accepted_at timestamptz, revoked_at timestamptz,
 CHECK (teacher<>student), CHECK (accepted_at IS NULL OR revoked_at IS NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_membership ON invitations(teacher,student) WHERE accepted_at IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS one_pending ON invitations(teacher,student)
 WHERE accepted_at IS NULL AND revoked_at IS NULL;
-- One issued, immutable snapshot per work. No shared mutable task joins.
CREATE TABLE IF NOT EXISTS works (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), version uuid NOT NULL DEFAULT gen_random_uuid(),
 teacher uuid NOT NULL REFERENCES accounts, student uuid NOT NULL REFERENCES accounts,
 title text NOT NULL CHECK (length(title) BETWEEN 1 AND 120), prompt text NOT NULL CHECK (length(prompt) BETWEEN 1 AND 5000),
 requires_photo boolean NOT NULL DEFAULT false, issued_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK (teacher<>student), UNIQUE(id,version,student)
);
CREATE INDEX IF NOT EXISTS works_by_student ON works(student,issued_at DESC);
CREATE INDEX IF NOT EXISTS works_by_teacher ON works(teacher,issued_at DESC);
CREATE TABLE IF NOT EXISTS attempts (
 id uuid PRIMARY KEY, receipt uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
 work_id uuid NOT NULL, version uuid NOT NULL, student uuid NOT NULL,
 ordinal int NOT NULL CHECK (ordinal>0), previous uuid REFERENCES attempts,
 answer text NOT NULL CHECK(length(answer)<=12000), photo_id uuid UNIQUE,
 photo_size integer, digest text NOT NULL,
 received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(work_id,version,student) REFERENCES works(id,version,student),
 UNIQUE(work_id,ordinal), UNIQUE(previous),
 CHECK ((ordinal=1)=(previous IS NULL)), CHECK(length(answer)>0 OR photo_id IS NOT NULL),
 CHECK ((photo_id IS NULL)=(photo_size IS NULL))
);
CREATE TABLE IF NOT EXISTS reviews (
 attempt_id uuid PRIMARY KEY REFERENCES attempts, teacher uuid NOT NULL REFERENCES accounts,
 decision text NOT NULL CHECK(decision IN ('accepted','clarify')),
 question text NOT NULL DEFAULT '' CHECK(length(question)<=3000),
 reviewed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK (decision='accepted' OR length(trim(question))>0)
);
-- The queue is a projection of immutable attempts, not a second write.
CREATE OR REPLACE VIEW work_status AS
 SELECT w.*, a.id AS latest, a.ordinal, a.received_at, r.reviewed_at,
 CASE WHEN a.id IS NULL THEN 'issued' WHEN r.attempt_id IS NULL THEN 'pending' ELSE r.decision END AS status
 FROM works w
 LEFT JOIN LATERAL (SELECT id,ordinal,received_at FROM attempts WHERE work_id=w.id ORDER BY ordinal DESC LIMIT 1) a ON true
 LEFT JOIN reviews r ON r.attempt_id=a.id;
CREATE OR REPLACE FUNCTION prevent_rewrite() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'Immutable educational record; add a new attempt instead';
END $$;
DO $$
DECLARE table_name text;
BEGIN
 FOREACH table_name IN ARRAY ARRAY['works','attempts','reviews'] LOOP
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='immutable_'||table_name AND tgrelid=table_name::regclass) THEN
   EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION prevent_rewrite()', 'immutable_'||table_name,table_name);
  END IF;
 END LOOP;
END $$;
