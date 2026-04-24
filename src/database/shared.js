require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs'), path = require('path');

const pool = new Pool({
  connectionString: process.env.SHARED_DATABASE_URL || 'postgresql://clickdevallbots_db_user:AEmnIH1P3DyGPXkVIrJF6INPl4BDrVZ8@dpg-d7k4a977f7vs73eialog-a.oregon-postgres.render.com/clickdevallbots_db',
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  max: 30, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000,
});
pool.on('error', err => console.error('[SharedDB]', err.message));

async function query(text, params) {
  try { return await pool.query(text, params); }
  catch(e) { console.error('[SharedDB Query]', e.message); throw e; }
}

async function initSharedDB() {
  const sql = fs.readFileSync(path.join(__dirname, 'shared_init.sql'), 'utf8');
  await pool.query(sql);
}

module.exports = { pool, query, initSharedDB };
