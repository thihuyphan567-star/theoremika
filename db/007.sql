-- The programme has one civil (Moscow) timetable per teacher and course.
-- A pause is a count of whole days BEFORE that programme week. Storing
-- absolute lengths makes retrying a request safe; version guards stale edits.
CREATE TABLE IF NOT EXISTS course_schedules (
 teacher uuid NOT NULL REFERENCES accounts, course_id text NOT NULL,
 start_date date NOT NULL CHECK (start_date BETWEEN '2000-01-01' AND '2099-12-31'),
 pauses jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(pauses)='object'),
 version integer NOT NULL CHECK(version>0),
 changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY (teacher,course_id)
);
ALTER TABLE course_assignments ADD COLUMN IF NOT EXISTS auto_due boolean NOT NULL DEFAULT false;
-- Existing dates are manual. An explicit opt-in can adopt previously undated
-- assignments; moving a week cannot open a withdrawn set or restore access.
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS meeting_url text CHECK(meeting_url IS NULL OR length(meeting_url)<=2048);
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS course_id text;
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS course_week integer;
DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='lessons_course_week' AND conrelid='lessons'::regclass) THEN
  ALTER TABLE lessons ADD CONSTRAINT lessons_course_week CHECK (
   (course_id IS NULL AND course_week IS NULL) OR
   (course_id IS NOT NULL AND course_week IS NOT NULL AND course_week BETWEEN 1 AND 21));
 END IF;
END $$;
CREATE INDEX IF NOT EXISTS lessons_by_course_week ON lessons(course_id,course_week) WHERE NOT cancelled;
