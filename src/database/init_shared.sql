-- ═══════════════════════════════════════════════════════════════
-- CLICKDEV ALL BOTS — SHARED DATABASE
-- One DB, each bot has its own prefixed tables
-- ═══════════════════════════════════════════════════════════════

-- ── BOT BUILDER PLANS (admin creates) ────────────────────────
CREATE TABLE IF NOT EXISTS bot_plans (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  days INT NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  description TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT NOW()
);

-- ── USER BOT CONNECTIONS ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_bots (
  id SERIAL PRIMARY KEY,
  parent_bot VARCHAR(20) NOT NULL,        -- 'smm' or 'otp'
  owner_id BIGINT NOT NULL,               -- telegram user id
  bot_token TEXT NOT NULL,
  bot_username VARCHAR(100),
  bot_name VARCHAR(200),
  plan_id INT REFERENCES bot_plans(id),
  plan_started_at TIMESTAMP,
  plan_expires_at TIMESTAMP,
  is_active BOOLEAN DEFAULT FALSE,
  is_connected BOOLEAN DEFAULT FALSE,
  main_channel_id TEXT,
  main_channel_link TEXT,
  order_channel_id TEXT,
  order_channel_link TEXT,
  reminder_sent BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- ── USER BOT SETTINGS (key-value) ────────────────────────────
CREATE TABLE IF NOT EXISTS user_bot_settings (
  bot_id INT REFERENCES user_bots(id) ON DELETE CASCADE,
  key VARCHAR(100) NOT NULL,
  value TEXT,
  PRIMARY KEY (bot_id, key)
);

-- ── USER BOT ORDERS (forwarded from parent) ──────────────────
CREATE TABLE IF NOT EXISTS user_bot_orders (
  id SERIAL PRIMARY KEY,
  bot_id INT REFERENCES user_bots(id) ON DELETE CASCADE,
  user_telegram_id BIGINT NOT NULL,
  order_ref VARCHAR(50),
  service_name VARCHAR(500),
  quantity INT,
  cost DECIMAL(12,4),
  status VARCHAR(30) DEFAULT 'PENDING',
  created_at TIMESTAMP DEFAULT NOW()
);

-- ── DEFAULT PLANS ─────────────────────────────────────────────
INSERT INTO bot_plans (name, days, price, description) VALUES
  ('Starter', 7,   99,  '7 days — Basic plan'),
  ('Basic',   30, 299,  '30 days — Monthly plan'),
  ('Pro',     90, 799,  '90 days — Quarterly plan'),
  ('Annual', 365,2499,  '1 year — Best value!')
ON CONFLICT DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_user_bots_owner ON user_bots(owner_id);
CREATE INDEX IF NOT EXISTS idx_user_bots_parent ON user_bots(parent_bot);
CREATE INDEX IF NOT EXISTS idx_user_bots_expires ON user_bots(plan_expires_at);
