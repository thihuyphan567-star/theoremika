-- Private course material, distinct from the original one-worksheet workflow.
-- Enrolment is never inferred from today's classroom membership. Each controlled
-- assignment and each submitted snapshot remains attached to its issuing tutor.
CREATE TABLE IF NOT EXISTS course_enrolments (
 teacher uuid NOT NULL REFERENCES accounts, student uuid NOT NULL REFERENCES accounts,
 course_id text NOT NULL, active boolean NOT NULL DEFAULT true,
 changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(teacher,student,course_id), CHECK (teacher<>student)
);
CREATE UNIQUE INDEX IF NOT EXISTS course_current_tutor
 ON course_enrolments(student,course_id) WHERE active;
CREATE INDEX IF NOT EXISTS course_roster
 ON course_enrolments(teacher,course_id,active,student);

CREATE TABLE IF NOT EXISTS course_assignments (
 teacher uuid NOT NULL, student uuid NOT NULL, course_id text NOT NULL, set_id text NOT NULL,
 active boolean NOT NULL, due_at timestamptz, changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(teacher,student,course_id,set_id),
 FOREIGN KEY(teacher,student,course_id) REFERENCES course_enrolments
);
CREATE TABLE IF NOT EXISTS course_reading (
 teacher uuid NOT NULL, student uuid NOT NULL, course_id text NOT NULL, lesson_id text NOT NULL,
 read_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(teacher,student,course_id,lesson_id),
 FOREIGN KEY(teacher,student,course_id) REFERENCES course_enrolments
);

CREATE TABLE IF NOT EXISTS course_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 teacher uuid NOT NULL, student uuid NOT NULL, course_id text NOT NULL, set_id text NOT NULL,
 -- Empty string represents a full set. Drill attempts never complete a set.
 drill_id text NOT NULL DEFAULT '', ordinal integer NOT NULL CHECK(ordinal>0),
 title text NOT NULL, kind text NOT NULL CHECK(kind IN ('diagnostic','quiz','section','mock','homework','practice')),
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot->'tasks')='array'),
 revision text NOT NULL,
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','pending','graded')),
 version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 started_at timestamptz NOT NULL, expires_at timestamptz, due_at timestamptz,
 submitted_at timestamptz, reviewed_at timestamptz, receipt uuid UNIQUE,
 timed_out boolean NOT NULL DEFAULT false, released boolean NOT NULL DEFAULT false,
 answers jsonb NOT NULL DEFAULT '{}', hints jsonb NOT NULL DEFAULT '{}',
 grades jsonb NOT NULL DEFAULT '{}', evidence jsonb NOT NULL DEFAULT '[]',
 task_count integer NOT NULL CHECK(task_count>0),
 answered integer NOT NULL DEFAULT 0 CHECK(answered BETWEEN 0 AND task_count),
 pending integer NOT NULL DEFAULT 0 CHECK(pending BETWEEN 0 AND task_count),
 possible integer NOT NULL CHECK(possible>0), score integer NOT NULL DEFAULT 0 CHECK(score BETWEEN 0 AND possible),
 last_write text,
 CHECK(task_count=jsonb_array_length(snapshot->'tasks')),
 CHECK((status='active')=(submitted_at IS NULL)),
 CHECK((status='active')=(receipt IS NULL)),
 CHECK((status='pending')=(pending>0)),
 CHECK((status='graded')=(reviewed_at IS NOT NULL)),
 CHECK(NOT released OR status='graded'),
 CHECK(expires_at IS NULL OR expires_at>started_at),
 CHECK(submitted_at IS NULL OR submitted_at>=started_at),
 CHECK(drill_id='' OR (task_count=1 AND kind='practice')),
 FOREIGN KEY(teacher,student,course_id) REFERENCES course_enrolments,
 UNIQUE(teacher,student,course_id,set_id,drill_id,ordinal)
);
CREATE UNIQUE INDEX IF NOT EXISTS course_one_active_run
 ON course_runs(teacher,student,course_id,set_id,drill_id) WHERE status='active';
CREATE INDEX IF NOT EXISTS course_deadlines
 ON course_runs(expires_at) WHERE status='active' AND expires_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS course_run_teacher ON course_runs(teacher,course_id,status,submitted_at DESC);
CREATE INDEX IF NOT EXISTS course_run_student ON course_runs(student,course_id,started_at DESC);
ALTER TABLE course_runs ADD COLUMN IF NOT EXISTS self_check jsonb NOT NULL DEFAULT '{}';

-- An identical problem can be opened both as a drill and inside a larger
-- practice set. A prior hint in either tab prevents an independent pass.
CREATE TABLE IF NOT EXISTS course_seen_hints (
 teacher uuid NOT NULL, student uuid NOT NULL, course_id text NOT NULL,
 condition_hash text NOT NULL, run_id uuid NOT NULL REFERENCES course_runs,
 first_seen timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(teacher,student,course_id,condition_hash),
 FOREIGN KEY(teacher,student,course_id) REFERENCES course_enrolments
);

CREATE TABLE IF NOT EXISTS course_start_requests (
 student uuid NOT NULL REFERENCES accounts, request_id uuid NOT NULL,
 signature text NOT NULL, run_id uuid NOT NULL REFERENCES course_runs,
 PRIMARY KEY(student,request_id)
);
-- One normalised JPEG per written item. BYTEA keeps draft replacement, removal
-- and the version bump atomic, including when a transaction rolls back.
CREATE TABLE IF NOT EXISTS course_photos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), run_id uuid NOT NULL REFERENCES course_runs,
 task_id text NOT NULL, picture bytea NOT NULL CHECK(octet_length(picture) BETWEEN 1 AND 10485760),
 uploaded_at timestamptz NOT NULL DEFAULT clock_timestamp(), UNIQUE(run_id,task_id)
);
CREATE TABLE IF NOT EXISTS course_review_log (
 run_id uuid NOT NULL REFERENCES course_runs, version integer NOT NULL,
 teacher uuid NOT NULL REFERENCES accounts, marks jsonb NOT NULL, released boolean NOT NULL,
 marked_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY(run_id,version)
);
CREATE OR REPLACE FUNCTION course_guard_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.id,NEW.teacher,NEW.student,NEW.course_id,NEW.set_id,NEW.drill_id,NEW.ordinal,
     NEW.title,NEW.kind,NEW.revision,NEW.started_at,NEW.expires_at,NEW.task_count,NEW.possible)
       IS DISTINCT FROM
    (OLD.id,OLD.teacher,OLD.student,OLD.course_id,OLD.set_id,OLD.drill_id,OLD.ordinal,
     OLD.title,OLD.kind,OLD.revision,OLD.started_at,OLD.expires_at,OLD.task_count,OLD.possible)
    OR NEW.snapshot IS DISTINCT FROM OLD.snapshot
    OR (OLD.status<>'active' AND (OLD.status='graded' AND NEW.status<>'graded'
       OR (NEW.submitted_at,NEW.receipt,NEW.answers,NEW.hints,NEW.self_check,NEW.answered,NEW.timed_out,NEW.due_at)
          IS DISTINCT FROM (OLD.submitted_at,OLD.receipt,OLD.answers,OLD.hints,OLD.self_check,OLD.answered,OLD.timed_out,OLD.due_at)))
    OR (OLD.released AND NOT NEW.released) THEN
  RAISE EXCEPTION 'Cannot replace an issued course snapshot or submitted answers';
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION course_guard_photo() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target uuid;
BEGIN
 target:=CASE WHEN TG_OP='DELETE' THEN OLD.run_id ELSE NEW.run_id END;
 IF (TG_OP='UPDATE' AND NEW.run_id<>OLD.run_id)
    OR NOT EXISTS (SELECT 1 FROM course_runs WHERE id=target AND status='active' FOR UPDATE) THEN
   RAISE EXCEPTION 'Submitted course photos are immutable';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
DO $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='course_snapshot_locked' AND tgrelid='course_runs'::regclass) THEN
  CREATE TRIGGER course_snapshot_locked BEFORE UPDATE ON course_runs FOR EACH ROW EXECUTE FUNCTION course_guard_snapshot();
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='course_photo_locked' AND tgrelid='course_photos'::regclass) THEN
  CREATE TRIGGER course_photo_locked BEFORE INSERT OR DELETE OR UPDATE ON course_photos FOR EACH ROW EXECUTE FUNCTION course_guard_photo();
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='course_review_locked' AND tgrelid='course_review_log'::regclass) THEN
  CREATE TRIGGER course_review_locked BEFORE UPDATE OR DELETE ON course_review_log FOR EACH ROW EXECUTE FUNCTION prevent_rewrite();
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='course_hint_locked' AND tgrelid='course_seen_hints'::regclass) THEN
  CREATE TRIGGER course_hint_locked BEFORE UPDATE OR DELETE ON course_seen_hints FOR EACH ROW EXECUTE FUNCTION prevent_rewrite();
 END IF;
END $$;
