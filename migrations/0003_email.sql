ALTER TABLE users ADD COLUMN email_hash TEXT;
ALTER TABLE users ADD COLUMN email_enc TEXT;
ALTER TABLE users ADD COLUMN email_verified_at INTEGER;
ALTER TABLE users ADD COLUMN pending_email_hash TEXT;
ALTER TABLE users ADD COLUMN pending_email_enc TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_hash ON users(email_hash) WHERE email_hash IS NOT NULL;
CREATE TABLE IF NOT EXISTS email_codes(user_id INTEGER NOT NULL,purpose TEXT NOT NULL,code_hash TEXT NOT NULL,expires_at INTEGER NOT NULL,attempts INTEGER DEFAULT 0,created_at INTEGER NOT NULL,PRIMARY KEY(user_id,purpose));
