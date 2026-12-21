-- Tijolinho SaaS — schema inicial (banco novo, zero usuários).
-- Tabelas/colunas em inglês; interface em pt-BR. Valores em centavos.

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  email_verified_at INTEGER,
  google_sub TEXT UNIQUE,
  terms_accepted_at INTEGER,
  last_login_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX users_email_idx ON users (email);

-- id = SHA-256 do token opaco do cookie; token nunca fica no banco.
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER,
  user_agent TEXT,
  ip_address TEXT
);
CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);

CREATE TABLE auth_attempts (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'login',
  email TEXT NOT NULL,
  ip_address TEXT,
  success INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX auth_attempts_email_created_idx ON auth_attempts (email, created_at);
CREATE INDEX auth_attempts_ip_created_idx ON auth_attempts (ip_address, created_at);
CREATE INDEX auth_attempts_kind_created_idx ON auth_attempts (kind, created_at);

-- Tokens de uso único (recuperação/verificação): só o hash, com expiração.
CREATE TABLE auth_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('password_reset', 'email_verification')),
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX auth_tokens_user_idx ON auth_tokens (user_id);
CREATE INDEX auth_tokens_expires_idx ON auth_tokens (expires_at);

CREATE TABLE challenges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'weeks52' CHECK (type IN ('weeks52', 'boxes')),
  name TEXT NOT NULL,
  initial_amount_cents INTEGER CHECK (initial_amount_cents IS NULL OR initial_amount_cents > 0),
  start_date TEXT,
  deposit_weekday INTEGER CHECK (deposit_weekday IS NULL OR deposit_weekday BETWEEN 0 AND 6),
  deposit_count INTEGER CHECK (deposit_count IS NULL OR deposit_count BETWEEN 1 AND 500),
  notes_cents TEXT,
  difficulty TEXT CHECK (difficulty IS NULL OR difficulty IN ('easy', 'medium', 'hard')),
  hide_completed INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX challenges_user_idx ON challenges (user_id);

CREATE TABLE challenge_deposits (
  id TEXT PRIMARY KEY,
  challenge_id TEXT NOT NULL REFERENCES challenges (id) ON DELETE CASCADE,
  week_number INTEGER NOT NULL CHECK (week_number BETWEEN 1 AND 500),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  due_date TEXT,
  completed_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX challenge_deposits_challenge_idx ON challenge_deposits (challenge_id);
CREATE UNIQUE INDEX challenge_deposits_challenge_week_idx ON challenge_deposits (challenge_id, week_number);

CREATE TABLE user_medals (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  medal_id TEXT NOT NULL,
  earned_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, medal_id)
);
CREATE INDEX user_medals_user_idx ON user_medals (user_id);

CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  href TEXT NOT NULL,
  dedupe_key TEXT NOT NULL,
  read_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX notifications_user_dedupe_idx ON notifications (user_id, dedupe_key);
CREATE INDEX notifications_user_created_idx ON notifications (user_id, created_at);
CREATE INDEX notifications_user_read_idx ON notifications (user_id, read_at);

-- Configurações do serviço (ex.: par VAPID gerado automaticamente).
CREATE TABLE app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE push_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_sent_at INTEGER
);
CREATE UNIQUE INDEX push_subscriptions_endpoint_idx ON push_subscriptions (endpoint);
CREATE INDEX push_subscriptions_user_idx ON push_subscriptions (user_id);

CREATE TABLE push_deliveries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  notification_id TEXT NOT NULL REFERENCES notifications (id) ON DELETE CASCADE,
  subscription_id TEXT NOT NULL REFERENCES push_subscriptions (id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'sending',
  error TEXT,
  created_at INTEGER NOT NULL,
  sent_at INTEGER
);
CREATE UNIQUE INDEX push_deliveries_dedupe_idx ON push_deliveries (notification_id, subscription_id);
CREATE INDEX push_deliveries_user_idx ON push_deliveries (user_id, created_at);
