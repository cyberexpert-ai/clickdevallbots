-- ═══════════════════════════════════════════════════════════════
-- CLICKDEV ALL BOTS — SINGLE SHARED DATABASE
-- Prefix: shein_ | bb_ | fs_ | fbb_ | smm_ | otp_
-- Bot Builder: bot_plans | user_bots | user_bot_settings
-- ═══════════════════════════════════════════════════════════════

-- ── BOT BUILDER PLANS ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS bot_plans (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  days INT NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  description TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  sort_order INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW()
);

-- ── USER BOTS ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_bots (
  id SERIAL PRIMARY KEY,
  parent_bot VARCHAR(20) NOT NULL,
  owner_id BIGINT NOT NULL,
  bot_token TEXT UNIQUE NOT NULL,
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
  markup_percent DECIMAL(5,2) DEFAULT 30.00,
  reminder_sent BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- ── USER BOT SETTINGS ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_bot_settings (
  bot_id INT REFERENCES user_bots(id) ON DELETE CASCADE,
  key VARCHAR(100) NOT NULL,
  value TEXT,
  PRIMARY KEY (bot_id, key)
);

-- ── DEFAULT PLANS ─────────────────────────────────────────────
INSERT INTO bot_plans (name, days, price, description, sort_order) VALUES
  ('Starter',  7,   99.00, '7 days trial plan',        1),
  ('Basic',   30,  299.00, 'Monthly plan',             2),
  ('Pro',     90,  799.00, 'Quarterly plan',           3),
  ('Annual', 365, 2499.00, '1 year — Best value!',    4)
ON CONFLICT DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_ub_owner ON user_bots(owner_id);
CREATE INDEX IF NOT EXISTS idx_ub_parent ON user_bots(parent_bot);
CREATE INDEX IF NOT EXISTS idx_ub_expires ON user_bots(plan_expires_at);
