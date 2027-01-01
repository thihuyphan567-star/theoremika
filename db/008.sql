-- Private operational features. Invitations are still accepted individually;
-- importing never creates a password, emails a learner or grants access early.
CREATE TABLE IF NOT EXISTS ops_invite_groups(
 student uuid PRIMARY KEY REFERENCES accounts, teacher uuid NOT NULL REFERENCES accounts,
 group_id uuid NOT NULL REFERENCES teaching_groups
);
CREATE TABLE IF NOT EXISTS ops_consent(
 actor uuid NOT NULL REFERENCES accounts, version text NOT NULL, policy_url text NOT NULL,
 consent_text text NOT NULL, accepted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor,version)
);
CREATE TABLE IF NOT EXISTS ops_privacy_requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor uuid NOT NULL REFERENCES accounts,
 owner_id uuid NOT NULL REFERENCES accounts, requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 closed_at timestamptz, outcome text CHECK(outcome IN ('cancelled','received','processed'))
);
CREATE UNIQUE INDEX IF NOT EXISTS one_privacy_request ON ops_privacy_requests(actor) WHERE closed_at IS NULL;
CREATE TABLE IF NOT EXISTS ops_read(
 actor uuid NOT NULL REFERENCES accounts, event_key text NOT NULL,
 read_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY(actor,event_key)
);
CREATE TABLE IF NOT EXISTS ops_variants(
 teacher uuid NOT NULL REFERENCES accounts, group_id uuid NOT NULL REFERENCES teaching_groups,
 course_id text NOT NULL, proof text NOT NULL, assigned integer NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY(teacher,proof)
);
CREATE TABLE IF NOT EXISTS ops_backup_log(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 archive text NOT NULL, finished_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 outcome text NOT NULL CHECK(outcome IN ('verified','failed')),
 photo_count integer, bytes bigint
);
