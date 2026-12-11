module.exports = function migrateGoogleAuth(db) {
  const migrate = db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS user_auth_providers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        provider TEXT NOT NULL CHECK (provider = 'google'),
        provider_subject TEXT NOT NULL,
        provider_email TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (provider, provider_subject),
        UNIQUE (user_id, provider)
      );

      CREATE INDEX IF NOT EXISTS idx_user_auth_providers_user
        ON user_auth_providers(user_id);

      CREATE TABLE IF NOT EXISTS oauth_transactions (
        state_hash TEXT PRIMARY KEY,
        browser_hash TEXT NOT NULL,
        nonce TEXT NOT NULL,
        code_verifier TEXT NOT NULL,
        purpose TEXT NOT NULL CHECK (purpose IN ('login', 'link')),
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        session_hash TEXT,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        CHECK (
          (purpose = 'login' AND user_id IS NULL AND session_hash IS NULL)
          OR
          (purpose = 'link' AND user_id IS NOT NULL AND session_hash IS NOT NULL)
        )
      );

      CREATE INDEX IF NOT EXISTS idx_oauth_transactions_expiry
        ON oauth_transactions(expires_at);
    `);
  });

  migrate();
  db.prepare('DELETE FROM oauth_transactions WHERE expires_at <= ?').run(Date.now());
};
