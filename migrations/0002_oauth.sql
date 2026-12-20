CREATE TABLE IF NOT EXISTS oauth_accounts(provider TEXT NOT NULL,provider_id_hash TEXT NOT NULL,user_id INTEGER NOT NULL,created_at INTEGER NOT NULL,PRIMARY KEY(provider,provider_id_hash));
CREATE TABLE IF NOT EXISTS oauth_pending(token_hash TEXT PRIMARY KEY,provider TEXT NOT NULL,provider_id_hash TEXT NOT NULL,suggested TEXT DEFAULT '',link_user_id INTEGER,expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS chat_messages(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL,body TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_chat_created ON chat_messages(created_at DESC);
