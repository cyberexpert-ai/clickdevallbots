CREATE TABLE IF NOT EXISTS otp_users (
  id SERIAL PRIMARY KEY, telegram_id BIGINT UNIQUE NOT NULL,
  username VARCHAR(255), first_name VARCHAR(255), last_name VARCHAR(255),
  balance DECIMAL(12,4) DEFAULT 0, total_spent DECIMAL(12,4) DEFAULT 0,
  api_key VARCHAR(64) UNIQUE, is_blocked BOOLEAN DEFAULT FALSE,
  is_frozen BOOLEAN DEFAULT FALSE, is_temp_blocked BOOLEAN DEFAULT FALSE,
  block_reason TEXT, block_until TIMESTAMP, is_vip BOOLEAN DEFAULT FALSE,
  is_channel_verified BOOLEAN DEFAULT FALSE,
  joined_at TIMESTAMP DEFAULT NOW(), updated_at TIMESTAMP DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS otp_sessions (
  telegram_id BIGINT PRIMARY KEY, state VARCHAR(100) DEFAULT 'IDLE',
  data JSONB DEFAULT '{}', updated_at TIMESTAMP DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS otp_orders (
  id SERIAL PRIMARY KEY, order_id VARCHAR(30) UNIQUE NOT NULL,
  user_id BIGINT NOT NULL, type VARCHAR(20) NOT NULL,
  service_id VARCHAR(50), service_name VARCHAR(200), country VARCHAR(50),
  phone_number VARCHAR(30), email_address VARCHAR(100), otp_code TEXT,
  cost DECIMAL(12,4) NOT NULL, status VARCHAR(30) DEFAULT 'PENDING',
  provider_order_id VARCHAR(100), expires_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(), updated_at TIMESTAMP DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS otp_transactions (
  id SERIAL PRIMARY KEY, user_id BIGINT NOT NULL, type VARCHAR(30) NOT NULL,
  amount DECIMAL(12,4) NOT NULL, description TEXT, ref_id VARCHAR(50),
  created_at TIMESTAMP DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS otp_payments (
  id SERIAL PRIMARY KEY, payment_id VARCHAR(30) UNIQUE NOT NULL,
  user_id BIGINT NOT NULL, method VARCHAR(20) NOT NULL,
  amount DECIMAL(12,4) NOT NULL, screenshot_file_id TEXT, transaction_id TEXT,
  status VARCHAR(20) DEFAULT 'PENDING', reject_reason TEXT,
  requested_at TIMESTAMP DEFAULT NOW(), processed_at TIMESTAMP
);
CREATE TABLE IF NOT EXISTS otp_redeem_codes (
  id SERIAL PRIMARY KEY, code VARCHAR(50) UNIQUE NOT NULL,
  amount DECIMAL(12,4) NOT NULL, max_uses INT DEFAULT 1,
  used_count INT DEFAULT 0, is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS otp_redeem_uses (
  id SERIAL PRIMARY KEY, code_id INT REFERENCES otp_redeem_codes(id),
  user_id BIGINT NOT NULL, used_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(code_id, user_id)
);
CREATE TABLE IF NOT EXISTS otp_support_tickets (
  id SERIAL PRIMARY KEY, ticket_id VARCHAR(20) UNIQUE NOT NULL,
  user_id BIGINT NOT NULL, message TEXT, photo_file_id TEXT,
  status VARCHAR(20) DEFAULT 'OPEN', admin_reply TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS otp_settings (
  key VARCHAR(100) PRIMARY KEY, value TEXT, updated_at TIMESTAMP DEFAULT NOW()
);
INSERT INTO otp_settings (key,value) VALUES
  ('maintenance_mode','false'),
  ('maintenance_message','Bot under maintenance.'),
  ('upi_id','yourname@upi'),('upi_qr_file_id',''),
  ('usdt_address','your_wallet'),('usdt_network','TRC20'),('usdt_qr_file_id',''),
  ('otp_enabled','true'),('email_enabled','true'),
  ('overall_buyers_base','15982'),('overall_bought_base','384142'),
  ('5sim_api_key',''),('pricing_otp','1.00'),('pricing_email','2.00'),('min_deposit','10')
ON CONFLICT (key) DO NOTHING;
CREATE INDEX IF NOT EXISTS idx_otp_users ON otp_users(telegram_id);
CREATE INDEX IF NOT EXISTS idx_otp_orders ON otp_orders(user_id);
