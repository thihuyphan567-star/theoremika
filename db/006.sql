-- An educational decision belongs to an enrolment; its audit trail never
-- changes the score or the contents of an issued assessment.
CREATE TABLE IF NOT EXISTS course_track_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher uuid NOT NULL, student uuid NOT NULL, course_id text NOT NULL,
  source_run uuid NOT NULL REFERENCES course_runs(id),
  assessed_version integer NOT NULL,
  track text NOT NULL CHECK (track IN ('basic','regular','more')),
  suggested text NOT NULL CHECK (suggested IN ('basic','regular','more')),
  explanation text NOT NULL,
  teacher_reason text NOT NULL DEFAULT '',
  selections jsonb NOT NULL CHECK(jsonb_typeof(selections)='array'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY(teacher,student,course_id) REFERENCES course_enrolments,
  CHECK (track=suggested OR length(trim(teacher_reason))>0)
);
CREATE INDEX IF NOT EXISTS track_history ON course_track_decisions(teacher,student,course_id,created_at DESC);
CREATE INDEX IF NOT EXISTS track_source ON course_track_decisions(source_run);
-- Compare actual scores, not just row revisions: publishing a key or correcting
-- a typo in the teacher's comment does not require another route decision.
ALTER TABLE course_track_decisions ADD COLUMN IF NOT EXISTS assessed_points jsonb NOT NULL DEFAULT '[]';
ALTER TABLE course_track_decisions ADD COLUMN IF NOT EXISTS supplemented boolean NOT NULL DEFAULT false;
ALTER TABLE course_track_decisions ADD COLUMN IF NOT EXISTS familiar boolean NOT NULL DEFAULT false;
ALTER TABLE course_enrolments ADD COLUMN IF NOT EXISTS track_id uuid REFERENCES course_track_decisions(id);
ALTER TABLE course_assignments ADD COLUMN IF NOT EXISTS cycle_id uuid REFERENCES course_track_decisions(id);

-- Teacher and pupil edit separate fields. A copied breakdown is a discussion
-- aid, not a second grade. Versions prevent two tabs from losing each other's work.
CREATE TABLE IF NOT EXISTS course_recovery_cards (
  source_run uuid PRIMARY KEY REFERENCES course_runs,
  assessed_version integer NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK(version>0),
  initial_date date NOT NULL,
  repair_date date NOT NULL,
  recheck_date date NOT NULL,
  minutes integer NOT NULL CHECK(minutes BETWEEN 0 AND 480),
  parts jsonb NOT NULL CHECK(jsonb_typeof(parts)='array'),
  priorities jsonb NOT NULL CHECK(jsonb_typeof(priorities)='array' AND jsonb_array_length(priorities)<=2),
  note text NOT NULL DEFAULT '',
  reflection text NOT NULL DEFAULT '',
  edited_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (repair_date>initial_date AND recheck_date>repair_date)
);
ALTER TABLE course_recovery_cards ADD COLUMN IF NOT EXISTS assessed_points jsonb NOT NULL DEFAULT '[]';
CREATE TABLE IF NOT EXISTS course_recovery_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_run uuid NOT NULL REFERENCES course_recovery_cards,
  source_task text NOT NULL, skill_id text NOT NULL, skill_title text NOT NULL,
  phase text NOT NULL CHECK(phase IN ('repair','retest')),
  round_no integer NOT NULL DEFAULT 1 CHECK(round_no>=1),
  target_date date NOT NULL,
  set_id text NOT NULL, task_id text NOT NULL, condition_hash text NOT NULL, family text NOT NULL,
  target_run uuid UNIQUE REFERENCES course_runs,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (source_run,source_task,phase,round_no)
);
CREATE INDEX IF NOT EXISTS recovery_deadlines ON course_recovery_tasks(target_date,source_run) WHERE target_run IS NULL;
CREATE TABLE IF NOT EXISTS course_cycle_receipts (
  actor uuid NOT NULL REFERENCES accounts, request_id uuid NOT NULL,
  signature text NOT NULL, source_run uuid NOT NULL REFERENCES course_runs,
  target_run uuid REFERENCES course_runs, at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(actor,request_id)
);
DO $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='course_tracks_locked' AND tgrelid='course_track_decisions'::regclass) THEN
  CREATE TRIGGER course_tracks_locked BEFORE UPDATE OR DELETE ON course_track_decisions FOR EACH ROW EXECUTE FUNCTION prevent_rewrite();
 END IF;
END $$;
