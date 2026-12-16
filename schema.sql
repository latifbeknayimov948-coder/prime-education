CREATE TABLE IF NOT EXISTS users(
  id SERIAL PRIMARY KEY, nickname TEXT NOT NULL, full_name TEXT NOT NULL, birth_date TEXT, phone TEXT,
  password_hash TEXT NOT NULL, telegram_id BIGINT UNIQUE, active_seconds INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS users_nick ON users(lower(nickname));
CREATE TABLE IF NOT EXISTS tg_sessions(telegram_id BIGINT PRIMARY KEY, step TEXT, data JSONB DEFAULT '{}');
CREATE TABLE IF NOT EXISTS attempts(
  user_id INT REFERENCES users(id) ON DELETE CASCADE, day INT, section TEXT CHECK (section IN ('listening','reading','writing')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(), completed_at TIMESTAMPTZ, answers JSONB DEFAULT '{}', score INT,
  feedback_due_at TIMESTAMPTZ, assessing_at TIMESTAMPTZ, feedback_sent_at TIMESTAMPTZ, assessment JSONB,
  PRIMARY KEY(user_id,day,section));
