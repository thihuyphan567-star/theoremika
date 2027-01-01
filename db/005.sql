-- A database belongs to exactly one installation mode. Turning off test
-- buttons is never considered a safe migration from a demonstration DB.
CREATE TABLE IF NOT EXISTS installation_mode (
 singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
 mode text NOT NULL CHECK (mode IN ('private','demo'))
);
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS manager_id uuid REFERENCES accounts(id);
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS claimed boolean NOT NULL DEFAULT true;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS enabled boolean NOT NULL DEFAULT true;
CREATE INDEX IF NOT EXISTS accounts_by_manager ON accounts(manager_id) WHERE role='student';

-- Owner setup and recovery authorizations can be issued only from the host
-- administrative command. Never retain their plaintext or a password in logs.
CREATE TABLE IF NOT EXISTS account_keys (
 purpose text NOT NULL CHECK (purpose IN ('owner','reset')),
 target uuid REFERENCES accounts(id),
 token_hash text PRIMARY KEY,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL,
 consumed_at timestamptz,
 CHECK ((purpose='owner')=(target IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS one_owner_key
  ON account_keys(purpose) WHERE purpose='owner' AND consumed_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS one_reset_key
  ON account_keys(target) WHERE purpose='reset' AND consumed_at IS NULL;
