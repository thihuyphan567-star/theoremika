-- Existing immutable submissions retain their original JPEG id as page one.
ALTER TABLE course_photos ADD COLUMN IF NOT EXISTS page_no smallint NOT NULL DEFAULT 1;
ALTER TABLE course_photos DROP CONSTRAINT IF EXISTS course_photos_run_id_task_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS course_photos_page ON course_photos(run_id,task_id,page_no);
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='course_photos_page_legal' AND conrelid='course_photos'::regclass) THEN
  ALTER TABLE course_photos ADD CONSTRAINT course_photos_page_legal CHECK(page_no BETWEEN 1 AND 4);
 END IF;
END $$;
