CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  telegram_id BIGINT UNIQUE NOT NULL,
  username VARCHAR(255),
  first_name VARCHAR(255),
  last_name VARCHAR(255),
  refer_code VARCHAR(20) UNIQUE NOT NULL,
  referred_by BIGINT DEFAULT NULL,
  points DECIMAL(12,4) DEFAULT 0,
  total_spent DECIMAL(12,4) DEFAULT 0,
  total_orders INT DEFAULT 0,
  is_channel_verified BOOLEAN DEFAULT FALSE,
  is_blocked BOOLEAN DEFAULT FALSE,
  is_frozen BOOLEAN DEFAULT FALSE,
  is_temp_blocked BOOLEAN DEFAULT FALSE,
  block_reason TEXT,
  block_until TIMESTAMP,
  is_vip BOOLEAN DEFAULT FALSE,
  joined_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS sessions (
  telegram_id BIGINT PRIMARY KEY,
  state VARCHAR(100) DEFAULT 'IDLE',
  data JSONB DEFAULT '{}',
  updated_at TIMESTAMP DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS services (
  id SERIAL PRIMARY KEY,
  service_id INT UNIQUE NOT NULL,
  name VARCHAR(500) NOT NULL,
  category VARCHAR(200) NOT NULL,
  rate_original DECIMAL(12,6) NOT NULL,
  rate_markup DECIMAL(12,6) NOT NULL,
  min_qty INT NOT NULL,
  max_qty INT NOT NULL,
  type VARCHAR(50) DEFAULT 'default',
  description TEXT,
  dripfeed BOOLEAN DEFAULT FALSE,
  refill BOOLEAN DEFAULT FALSE,
  cancel_allowed BOOLEAN DEFAULT FALSE,
  is_active BOOLEAN DEFAULT TRUE,
  is_paused BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY,
  order_ref VARCHAR(30) UNIQUE NOT NULL,
  smm_order_id BIGINT,
  user_id BIGINT NOT NULL,
  service_id INT NOT NULL,
  service_name VARCHAR(500),
  category VARCHAR(200),
  link TEXT NOT NULL,
  quantity INT NOT NULL,
  cost DECIMAL(12,4) NOT NULL,
  status VARCHAR(50) DEFAULT 'Pending',
  start_count INT DEFAULT 0,
  remains INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS point_transactions (
  id SERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL,
  type VARCHAR(30) NOT NULL,
  points DECIMAL(12,4) NOT NULL,
  description TEXT,
  ref_id VARCHAR(50),
  created_at TIMESTAMP DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS referrals (
  id SERIAL PRIMARY KEY,
  referrer_id BIGINT NOT NULL,
  referred_id BIGINT NOT NULL,
  points_earned DECIMAL(12,4) DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(referred_id)
);
CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  payment_id VARCHAR(30) UNIQUE NOT NULL,
  user_id BIGINT NOT NULL,
  method VARCHAR(20) NOT NULL,
  amount DECIMAL(12,4) NOT NULL,
  points DECIMAL(12,4) NOT NULL,
  screenshot_file_id TEXT,
  transaction_id TEXT,
  status VARCHAR(20) DEFAULT 'PENDING',
  reject_reason TEXT,
  admin_msg_id BIGINT,
  requested_at TIMESTAMP DEFAULT NOW(),
  processed_at TIMESTAMP
);
CREATE TABLE IF NOT EXISTS discount_coupons (
  id SERIAL PRIMARY KEY,
  code VARCHAR(50) UNIQUE NOT NULL,
  discount_type VARCHAR(20) NOT NULL,
  discount_value DECIMAL(10,4) NOT NULL,
  min_points DECIMAL(12,4) DEFAULT 0,
  max_uses INT DEFAULT NULL,
  used_count INT DEFAULT 0,
  is_active BOOLEAN DEFAULT TRUE,
  expires_at TIMESTAMP DEFAULT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS coupon_uses (
  id SERIAL PRIMARY KEY,
  coupon_id INT REFERENCES discount_coupons(id),
  user_id BIGINT NOT NULL,
  used_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(coupon_id, user_id)
);
CREATE TABLE IF NOT EXISTS broadcasts (
  id SERIAL PRIMARY KEY,
  message TEXT,
  photo_file_id TEXT,
  target VARCHAR(20) DEFAULT 'ALL',
  sent_count INT DEFAULT 0,
  failed_count INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS support_tickets (
  id SERIAL PRIMARY KEY,
  ticket_id VARCHAR(20) UNIQUE NOT NULL,
  user_id BIGINT NOT NULL,
  message TEXT,
  photo_file_id TEXT,
  status VARCHAR(20) DEFAULT 'OPEN',
  admin_reply TEXT,
  admin_msg_id BIGINT,
  created_at TIMESTAMP DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS settings (
  key VARCHAR(100) PRIMARY KEY,
  value TEXT,
  updated_at TIMESTAMP DEFAULT NOW()
);
INSERT INTO settings (key, value) VALUES
  ('maintenance_mode','false'),
  ('maintenance_message','🔧 Bot under maintenance. Please try again later.'),
  ('points_per_refer','50'),
  ('referral_bonus_enabled','true'),
  ('markup_percent','50'),
  ('upi_id','yourname@upi'),
  ('upi_qr_file_id',''),
  ('usdt_address','your_usdt_wallet'),
  ('usdt_network','TRC20'),
  ('usdt_qr_file_id',''),
  ('point_packages','[{"points":100,"inr":10,"usd":0.12},{"points":500,"inr":45,"usd":0.54},{"points":1000,"inr":85,"usd":1.02},{"points":5000,"inr":400,"usd":4.80}]'),
  ('overall_buyers_base','14605'),
  ('overall_bought_base','346264'),
  ('disclaimer_text','⚠️ *Disclaimer*\n\nAll services are delivered as described. No refunds after order is placed. We are not responsible for account actions by platforms.'),
  ('join_channel_link','https://t.me/SocialBoosterProHub'
  ('order_channel_id','-1002862139182'),
  ('smm_api_url','https://mysmmshop.com/api/v2'),
  ('smm_api_key','dbccfea8564452e42a6bf1d81a36af66ef929ebf')
ON CONFLICT (key) DO NOTHING;
CREATE INDEX IF NOT EXISTS idx_users_tid ON users(telegram_id);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_services_cat ON services(category);
CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id);
CREATE INDEX IF NOT EXISTS idx_ptx_user ON point_transactions(user_id);

-- Voucher codes table (claim for points)
CREATE TABLE IF NOT EXISTS voucher_codes (
  id SERIAL PRIMARY KEY,
  code VARCHAR(50) UNIQUE NOT NULL,
  points DECIMAL(12,4) NOT NULL,
  max_uses INT DEFAULT 1,
  used_count INT DEFAULT 0,
  is_active BOOLEAN DEFAULT TRUE,
  order_filter VARCHAR(50) DEFAULT NULL,
  expires_at TIMESTAMP DEFAULT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS voucher_claims (
  id SERIAL PRIMARY KEY,
  voucher_id INT REFERENCES voucher_codes(id),
  user_id BIGINT NOT NULL,
  claimed_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(voucher_id, user_id)
);

-- Add order_filter to discount_coupons
ALTER TABLE discount_coupons ADD COLUMN IF NOT EXISTS order_filter VARCHAR(50) DEFAULT NULL;
