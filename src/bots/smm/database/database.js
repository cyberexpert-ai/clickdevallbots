require('dotenv').config();
const { Pool } = require('pg');
const logger = require('../utils/logger');
const { genReferCode } = require('../utils/helpers');

const pool = new Pool({ connectionString: process.env.SMM_DATABASE_URL, ssl: process.env.NODE_ENV==='production'?{rejectUnauthorized:false}:false, max:20, idleTimeoutMillis:30000, connectionTimeoutMillis:3000 });
pool.on('error', err => logger.error('PG: '+err.message));

async function query(text, params) {
  try { return await pool.query(text, params); }
  catch(e) { logger.error(`DB: ${e.message}`); throw e; }
}

// Sessions
async function getSession(id){ const r=await query('SELECT state,data FROM sessions WHERE telegram_id=$1',[id]); return r.rows[0]||{state:'IDLE',data:{}}; }
async function setSession(id,state,data={}){ await query(`INSERT INTO sessions(telegram_id,state,data,updated_at) VALUES($1,$2,$3,NOW()) ON CONFLICT(telegram_id) DO UPDATE SET state=$2,data=$3,updated_at=NOW()`,[id,state,JSON.stringify(data)]); }
async function clearSession(id){ await setSession(id,'IDLE',{}); }

// Users
async function upsertUser(tid,username,firstName,lastName){
  let code=genReferCode();
  while((await query('SELECT id FROM users WHERE refer_code=$1',[code])).rows.length){ code=genReferCode(); }
  const r=await query(`INSERT INTO users(telegram_id,username,first_name,last_name,refer_code) VALUES($1,$2,$3,$4,$5) ON CONFLICT(telegram_id) DO UPDATE SET username=$2,first_name=$3,last_name=$4,updated_at=NOW() RETURNING *`,[tid,username||null,firstName||null,lastName||null,code]);
  return r.rows[0];
}
async function getUser(tid){ return (await query('SELECT * FROM users WHERE telegram_id=$1',[tid])).rows[0]||null; }
async function getAllUsers(){ return (await query('SELECT * FROM users ORDER BY joined_at DESC')).rows; }
async function getUserCount(){ return parseInt((await query('SELECT COUNT(*) FROM users')).rows[0].count); }
async function setChannelVerified(tid){ await query('UPDATE users SET is_channel_verified=true,updated_at=NOW() WHERE telegram_id=$1',[tid]); }
async function blockUser(tid,reason,until=null){ await query('UPDATE users SET is_blocked=true,block_reason=$2,block_until=$3,updated_at=NOW() WHERE telegram_id=$1',[tid,reason,until]); }
async function unblockUser(tid){ await query('UPDATE users SET is_blocked=false,is_temp_blocked=false,block_reason=null,block_until=null,updated_at=NOW() WHERE telegram_id=$1',[tid]); }
async function freezeUser(tid,reason){ await query('UPDATE users SET is_frozen=true,block_reason=$2,updated_at=NOW() WHERE telegram_id=$1',[tid,reason]); }
async function unfreezeUser(tid){ await query('UPDATE users SET is_frozen=false,block_reason=null,updated_at=NOW() WHERE telegram_id=$1',[tid]); }
async function tempBlockUser(tid,reason,minutes){ const until=new Date(Date.now()+minutes*60000); await query('UPDATE users SET is_temp_blocked=true,block_reason=$2,block_until=$3,updated_at=NOW() WHERE telegram_id=$1',[tid,reason,until]); }
async function setVIP(tid,vip){ await query('UPDATE users SET is_vip=$2,updated_at=NOW() WHERE telegram_id=$1',[tid,vip]); }
async function addPoints(tid,pts,type,desc,refId=null){ await query('UPDATE users SET points=points+$2,updated_at=NOW() WHERE telegram_id=$1',[tid,pts]); await query('INSERT INTO point_transactions(user_id,type,points,description,ref_id) VALUES($1,$2,$3,$4,$5)',[tid,type,pts,desc,refId]); }
async function deductPoints(tid,pts,type,desc,refId=null){ await query('UPDATE users SET points=points-$2,total_spent=total_spent+$2,total_orders=total_orders+1,updated_at=NOW() WHERE telegram_id=$1',[tid,pts]); await query('INSERT INTO point_transactions(user_id,type,points,description,ref_id) VALUES($1,$2,$3,$4,$5)',[tid,type,-pts,desc,refId]); }
async function incReferrals(tid){ await query('UPDATE users SET updated_at=NOW() WHERE telegram_id=$1',[tid]); }
async function getTopUsers(limit=10){ return (await query('SELECT * FROM users ORDER BY total_spent DESC LIMIT $1',[limit])).rows; }
async function getUserByReferCode(code){ return (await query('SELECT * FROM users WHERE refer_code=$1',[code])).rows[0]||null; }

// Referrals
async function createReferral(referrerId,referredId,pts){ await query('INSERT INTO referrals(referrer_id,referred_id,points_earned) VALUES($1,$2,$3) ON CONFLICT(referred_id) DO NOTHING',[referrerId,referredId,pts]); }
async function getReferralsByUser(id){ return (await query('SELECT r.*,u.username,u.first_name FROM referrals r LEFT JOIN users u ON r.referred_id=u.telegram_id WHERE r.referrer_id=$1 ORDER BY r.created_at DESC',[id])).rows; }
async function setReferred(tid,byId){ await query('UPDATE users SET referred_by=$2,updated_at=NOW() WHERE telegram_id=$1',[tid,byId]); }

// Services
async function getServiceCategories(){ const r=await query("SELECT DISTINCT category FROM services WHERE is_active=true AND is_paused=false ORDER BY category"); return r.rows.map(r=>r.category); }
async function getServicesByCategory(cat){ return (await query('SELECT * FROM services WHERE category=$1 AND is_active=true AND is_paused=false ORDER BY name',[cat])).rows; }
async function getService(serviceId){ return (await query('SELECT * FROM services WHERE service_id=$1',[serviceId])).rows[0]||null; }
async function getAllServices(){ return (await query('SELECT * FROM services ORDER BY category,name')).rows; }
async function upsertService(s,markupPct){ const rate=parseFloat(s.rate)*(1+markupPct/100); await query(`INSERT INTO services(service_id,name,category,rate_original,rate_markup,min_qty,max_qty,type,description,dripfeed,refill,cancel_allowed) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT(service_id) DO UPDATE SET name=$2,category=$3,rate_original=$4,rate_markup=$5,min_qty=$6,max_qty=$7,type=$8,description=$9,dripfeed=$10,refill=$11,cancel_allowed=$12,updated_at=NOW()`,[s.service,s.name,s.category,parseFloat(s.rate),rate,parseInt(s.min),parseInt(s.max),s.type||'default',s.description||'',s.dripfeed||false,s.refill||false,s.cancel||false]); }
async function toggleService(serviceId,active){ await query('UPDATE services SET is_active=$2,updated_at=NOW() WHERE service_id=$1',[serviceId,active]); }
async function pauseService(serviceId,paused){ await query('UPDATE services SET is_paused=$2,updated_at=NOW() WHERE service_id=$1',[serviceId,paused]); }
async function deleteService(serviceId){ await query('DELETE FROM services WHERE service_id=$1',[serviceId]); }
async function getServiceCount(){ return parseInt((await query('SELECT COUNT(*) FROM services WHERE is_active=true')).rows[0].count); }

// Orders
async function createOrder(ref,smmId,userId,serviceId,serviceName,category,link,qty,cost){ return (await query('INSERT INTO orders(order_ref,smm_order_id,user_id,service_id,service_name,category,link,quantity,cost) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *',[ref,smmId,userId,serviceId,serviceName,category,link,qty,cost])).rows[0]; }
async function getOrdersByUser(uid,limit=10){ return (await query('SELECT * FROM orders WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2',[uid,limit])).rows; }
async function getOrder(ref){ return (await query('SELECT * FROM orders WHERE order_ref=$1',[ref])).rows[0]||null; }
async function updateOrderStatus(ref,status,startCount,remains){ await query('UPDATE orders SET status=$2,start_count=$3,remains=$4,updated_at=NOW() WHERE order_ref=$1',[ref,status,startCount||0,remains||0]); }
async function getPendingOrders(){ return (await query("SELECT * FROM orders WHERE status NOT IN ('Completed','Cancelled','Partial') ORDER BY created_at ASC LIMIT 50")).rows; }
async function getOrderStats(){ return (await query("SELECT COUNT(*) FILTER(WHERE status='Completed') as completed, COUNT(*) FILTER(WHERE status='Pending') as pending, COUNT(*) FILTER(WHERE status='Processing') as processing, COUNT(*) FILTER(WHERE status='Cancelled') as cancelled, COUNT(*) as total, SUM(cost) as total_revenue FROM orders")).rows[0]; }

// Payments
async function createPayment(payId,userId,method,amount,points){ return (await query('INSERT INTO payments(payment_id,user_id,method,amount,points) VALUES($1,$2,$3,$4,$5) RETURNING *',[payId,userId,method,amount,points])).rows[0]; }
async function updatePayment(payId,screenshotId,txnId,adminMsgId){ await query('UPDATE payments SET screenshot_file_id=$2,transaction_id=$3,admin_msg_id=$4 WHERE payment_id=$1',[payId,screenshotId,txnId,adminMsgId]); }
async function approvePayment(payId){ await query("UPDATE payments SET status='APPROVED',processed_at=NOW() WHERE payment_id=$1",[payId]); }
async function rejectPayment(payId,reason){ await query("UPDATE payments SET status='REJECTED',reject_reason=$2,processed_at=NOW() WHERE payment_id=$1",[payId,reason]); }
async function getPendingPayments(){ return (await query("SELECT p.*,u.username,u.first_name FROM payments p LEFT JOIN users u ON p.user_id=u.telegram_id WHERE p.status='PENDING' ORDER BY p.requested_at ASC")).rows; }
async function getPaymentsByUser(uid){ return (await query('SELECT * FROM payments WHERE user_id=$1 ORDER BY requested_at DESC LIMIT 10',[uid])).rows; }
async function getPayment(payId){ return (await query('SELECT * FROM payments WHERE payment_id=$1',[payId])).rows[0]||null; }
async function getPaymentStats(){ return (await query("SELECT COUNT(*) FILTER(WHERE status='PENDING') as pending, COUNT(*) FILTER(WHERE status='APPROVED') as approved, SUM(amount) FILTER(WHERE status='APPROVED') as total_amount FROM payments")).rows[0]; }

// Discount Coupons
async function createCoupon(code,type,value,minPts,maxUses,expiresAt){ return (await query('INSERT INTO discount_coupons(code,discount_type,discount_value,min_points,max_uses,expires_at) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',[code,type,value,minPts||0,maxUses||null,expiresAt||null])).rows[0]; }
async function getCoupon(code){ return (await query("SELECT * FROM discount_coupons WHERE UPPER(code)=UPPER($1) AND is_active=true",[code])).rows[0]||null; }
async function getAllCoupons(){ return (await query('SELECT * FROM discount_coupons ORDER BY created_at DESC')).rows; }
async function useCoupon(couponId,userId){ await query('UPDATE discount_coupons SET used_count=used_count+1 WHERE id=$1',[couponId]); await query('INSERT INTO coupon_uses(coupon_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[couponId,userId]); }
async function hasUsedCoupon(couponId,userId){ return (await query('SELECT id FROM coupon_uses WHERE coupon_id=$1 AND user_id=$2',[couponId,userId])).rows.length>0; }
async function deleteCoupon(id){ await query('DELETE FROM discount_coupons WHERE id=$1',[id]); }
async function toggleCoupon(id,active){ await query('UPDATE discount_coupons SET is_active=$2 WHERE id=$1',[id,active]); }

// Transactions
async function getTransactions(uid,limit=15){ return (await query('SELECT * FROM point_transactions WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2',[uid,limit])).rows; }

// Broadcasts
async function saveBroadcast(msg,photo,target,sent,failed){ return (await query('INSERT INTO broadcasts(message,photo_file_id,target,sent_count,failed_count) VALUES($1,$2,$3,$4,$5) RETURNING *',[msg,photo,target,sent,failed])).rows[0]; }
async function getBroadcasts(limit=5){ return (await query('SELECT * FROM broadcasts ORDER BY created_at DESC LIMIT $1',[limit])).rows; }

// Support
async function createTicket(ticketId,userId,message,photoId){ return (await query('INSERT INTO support_tickets(ticket_id,user_id,message,photo_file_id) VALUES($1,$2,$3,$4) RETURNING *',[ticketId,userId,message,photoId])).rows[0]; }
async function getTicket(ticketId){ return (await query('SELECT * FROM support_tickets WHERE ticket_id=$1',[ticketId])).rows[0]||null; }
async function setTicketAdminMsg(ticketId,adminMsgId){ await query('UPDATE support_tickets SET admin_msg_id=$2 WHERE ticket_id=$1',[ticketId,adminMsgId]); }
async function closeTicket(ticketId){ await query("UPDATE support_tickets SET status='CLOSED' WHERE ticket_id=$1",[ticketId]); }
async function getOpenTickets(){ return (await query("SELECT t.*,u.username,u.first_name FROM support_tickets t LEFT JOIN users u ON t.user_id=u.telegram_id WHERE t.status='OPEN' ORDER BY t.created_at ASC")).rows; }

// Settings
async function getSetting(key){ return (await query('SELECT value FROM settings WHERE key=$1',[key])).rows[0]?.value||null; }
async function setSetting(key,value){ await query('INSERT INTO settings(key,value,updated_at) VALUES($1,$2,NOW()) ON CONFLICT(key) DO UPDATE SET value=$2,updated_at=NOW()',[key,value]); }
async function getAllSettings(){ return (await query('SELECT * FROM settings ORDER BY key')).rows; }

// Overall Stats
async function getStats(){
  const users=await getUserCount();
  const orders=await getOrderStats();
  const payments=await getPaymentStats();
  const svcCount=await getServiceCount();
  const buyersBase=parseInt(await getSetting('overall_buyers_base')||'14605');
  const boughtBase=parseInt(await getSetting('overall_bought_base')||'346264');
  return { users, ...orders, ...payments, svcCount, buyersBase, boughtBase };
}

async function initDatabase(){ const fs=require('fs'),path=require('path'); await pool.query(fs.readFileSync(path.join(__dirname,'init.sql'),'utf8')); }

module.exports = {
  query,pool,
  getSession,setSession,clearSession,
  upsertUser,getUser,getAllUsers,getUserCount,setChannelVerified,blockUser,unblockUser,freezeUser,unfreezeUser,tempBlockUser,setVIP,addPoints,deductPoints,incReferrals,getTopUsers,getUserByReferCode,setReferred,
  createReferral,getReferralsByUser,
  getServiceCategories,getServicesByCategory,getService,getAllServices,upsertService,toggleService,pauseService,deleteService,getServiceCount,
  createOrder,getOrdersByUser,getOrder,updateOrderStatus,getPendingOrders,getOrderStats,
  createPayment,updatePayment,approvePayment,rejectPayment,getPendingPayments,getPaymentsByUser,getPayment,getPaymentStats,
  createCoupon,getCoupon,getAllCoupons,useCoupon,hasUsedCoupon,deleteCoupon,toggleCoupon,
  getTransactions,saveBroadcast,getBroadcasts,
  createTicket,getTicket,setTicketAdminMsg,closeTicket,getOpenTickets,
  getSetting,setSetting,getAllSettings,getStats,initDatabase,
  createVoucherCode,getVoucherCode,getAllVoucherCodes,hasClaimedVoucher,claimVoucher,deleteVoucherCode,toggleVoucherCode,
  userHasOrder,getUserLastOrders
};

// ── VOUCHER CODES ─────────────────────────────────────────────────────────────
async function createVoucherCode(code,points,maxUses,orderFilter,expiresAt){ return (await query('INSERT INTO voucher_codes(code,points,max_uses,order_filter,expires_at) VALUES($1,$2,$3,$4,$5) RETURNING *',[code.toUpperCase(),points,maxUses||1,orderFilter||null,expiresAt||null])).rows[0]; }
async function getVoucherCode(code){ return (await query("SELECT * FROM voucher_codes WHERE UPPER(code)=UPPER($1) AND is_active=true",[code])).rows[0]||null; }
async function getAllVoucherCodes(){ return (await query('SELECT * FROM voucher_codes ORDER BY created_at DESC')).rows; }
async function hasClaimedVoucher(voucherId,userId){ return (await query('SELECT id FROM voucher_claims WHERE voucher_id=$1 AND user_id=$2',[voucherId,userId])).rows.length>0; }
async function claimVoucher(voucherId,userId){ await query('INSERT INTO voucher_claims(voucher_id,user_id) VALUES($1,$2)',[voucherId,userId]); await query('UPDATE voucher_codes SET used_count=used_count+1 WHERE id=$1',[voucherId]); }
async function deleteVoucherCode(id){ await query('DELETE FROM voucher_codes WHERE id=$1',[id]); }
async function toggleVoucherCode(id,active){ await query('UPDATE voucher_codes SET is_active=$2 WHERE id=$1',[id,active]); }

// Check if user has a specific order ref (for order-based coupons/vouchers)
async function userHasOrder(userId,orderRef){ return (await query('SELECT id FROM orders WHERE user_id=$1 AND order_ref=$2',[userId,orderRef])).rows.length>0; }
async function getUserLastOrders(userId,limit=10){ return (await query('SELECT * FROM orders WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2',[userId,limit])).rows; }
