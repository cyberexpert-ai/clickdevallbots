require('dotenv').config();
const { Pool } = require('pg');
const crypto = require('crypto');

const pool = new Pool({ connectionString: process.env.OTP_DATABASE_URL, ssl: process.env.NODE_ENV==='production'?{rejectUnauthorized:false}:false, max:20 });
pool.on('error', err => console.error('OTP DB error:', err.message));

async function q(text, params) { try{return await pool.query(text,params);}catch(e){console.error('OTP DB:',e.message);throw e;} }

function genApiKey(){ return crypto.randomBytes(24).toString('hex'); }
function genOrderId(){ const d=new Date().toISOString().slice(0,10).replace(/-/g,''); return `OTP-${d}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`; }
function genPayId(){ const d=new Date().toISOString().slice(0,10).replace(/-/g,''); return `DEP-${d}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`; }
function genTicketId(){ return `TKT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`; }

async function getSession(id){ const r=await q('SELECT state,data FROM otp_sessions WHERE telegram_id=$1',[id]); return r.rows[0]||{state:'IDLE',data:{}}; }
async function setSession(id,state,data={}){ await q(`INSERT INTO otp_sessions(telegram_id,state,data,updated_at) VALUES($1,$2,$3,NOW()) ON CONFLICT(telegram_id) DO UPDATE SET state=$2,data=$3,updated_at=NOW()`,[id,state,JSON.stringify(data)]); }
async function clearSession(id){ await setSession(id,'IDLE',{}); }

async function upsertUser(tid,username,firstName,lastName){
  let apiKey=genApiKey();
  while((await q('SELECT id FROM otp_users WHERE api_key=$1',[apiKey])).rows.length) apiKey=genApiKey();
  const r=await q(`INSERT INTO otp_users(telegram_id,username,first_name,last_name,api_key) VALUES($1,$2,$3,$4,$5) ON CONFLICT(telegram_id) DO UPDATE SET username=$2,first_name=$3,last_name=$4,updated_at=NOW() RETURNING *`,[tid,username||null,firstName||null,lastName||null,apiKey]);
  return r.rows[0];
async function getUser(tid){ return (await q('SELECT * FROM otp_users WHERE telegram_id=$1',[tid])).rows[0]||null; }
async function getAllUsers(){ return (await q('SELECT * FROM otp_users ORDER BY joined_at DESC')).rows; }
async function getUserCount(){ return parseInt((await q('SELECT COUNT(*) FROM otp_users')).rows[0].count); }
async function setChannelVerified(tid){ await q('UPDATE otp_users SET is_channel_verified=true,updated_at=NOW() WHERE telegram_id=$1',[tid]); }
async function blockUser(tid,reason){ await q('UPDATE otp_users SET is_blocked=true,block_reason=$2,updated_at=NOW() WHERE telegram_id=$1',[tid,reason]); }
async function unblockUser(tid){ await q('UPDATE otp_users SET is_blocked=false,is_temp_blocked=false,block_reason=null,block_until=null,updated_at=NOW() WHERE telegram_id=$1',[tid]); }
async function freezeUser(tid){ await q('UPDATE otp_users SET is_frozen=true,updated_at=NOW() WHERE telegram_id=$1',[tid]); }
async function unfreezeUser(tid){ await q('UPDATE otp_users SET is_frozen=false,updated_at=NOW() WHERE telegram_id=$1',[tid]); }
async function tempBlockUser(tid,reason,minutes){ const u=new Date(Date.now()+minutes*60000); await q('UPDATE otp_users SET is_temp_blocked=true,block_reason=$2,block_until=$3,updated_at=NOW() WHERE telegram_id=$1',[tid,reason,u]); }
async function setVIP(tid,vip){ await q('UPDATE otp_users SET is_vip=$2,updated_at=NOW() WHERE telegram_id=$1',[tid,vip]); }
async function addBalance(tid,amt,type,desc,refId=null){ await q('UPDATE otp_users SET balance=balance+$2,updated_at=NOW() WHERE telegram_id=$1',[tid,amt]); await q('INSERT INTO otp_transactions(user_id,type,amount,description,ref_id) VALUES($1,$2,$3,$4,$5)',[tid,type,amt,desc,refId]); }
async function deductBalance(tid,amt,type,desc,refId=null){ await q('UPDATE otp_users SET balance=balance-$2,total_spent=total_spent+$2,updated_at=NOW() WHERE telegram_id=$1',[tid,amt]); await q('INSERT INTO otp_transactions(user_id,type,amount,description,ref_id) VALUES($1,$2,$3,$4,$5)',[tid,type,-amt,desc,refId]); }
async function resetApiKey(tid){ const k=genApiKey(); await q('UPDATE otp_users SET api_key=$2,updated_at=NOW() WHERE telegram_id=$1',[tid,k]); return k; }

async function createOrder(orderId,userId,type,serviceId,serviceName,country,cost,providerOrderId,expiresAt){ return (await q('INSERT INTO otp_orders(order_id,user_id,type,service_id,service_name,country,cost,provider_order_id,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *',[orderId,userId,type,serviceId,serviceName,country,cost,providerOrderId,expiresAt])).rows[0]; }
async function updateOrderPhone(orderId,phone){ await q('UPDATE otp_orders SET phone_number=$2,updated_at=NOW() WHERE order_id=$1',[orderId,phone]); }
async function updateOrderOtp(orderId,otp,status){ await q('UPDATE otp_orders SET otp_code=$2,status=$3,updated_at=NOW() WHERE order_id=$1',[orderId,otp,status]); }
async function updateOrderEmail(orderId,email,status){ await q('UPDATE otp_orders SET email_address=$2,status=$3,updated_at=NOW() WHERE order_id=$1',[orderId,email,status]); }
async function getOrdersByUser(uid,limit=10){ return (await q('SELECT * FROM otp_orders WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2',[uid,limit])).rows; }
async function getOrder(orderId){ return (await q('SELECT * FROM otp_orders WHERE order_id=$1',[orderId])).rows[0]||null; }
async function getOrderStats(){ return (await q("SELECT COUNT(*) as total, COUNT(*) FILTER(WHERE status='COMPLETED') as completed, COUNT(*) FILTER(WHERE type='OTP') as otp_orders, COUNT(*) FILTER(WHERE type='EMAIL') as email_orders, COALESCE(SUM(cost),0) as revenue FROM otp_orders")).rows[0]; }

async function createPayment(payId,userId,method,amount){ return (await q('INSERT INTO otp_payments(payment_id,user_id,method,amount) VALUES($1,$2,$3,$4) RETURNING *',[payId,userId,method,amount])).rows[0]; }
async function updatePayment(payId,ssId,txnId){ await q('UPDATE otp_payments SET screenshot_file_id=$2,transaction_id=$3 WHERE payment_id=$1',[payId,ssId,txnId]); }
async function approvePayment(payId){ await q("UPDATE otp_payments SET status='APPROVED',processed_at=NOW() WHERE payment_id=$1",[payId]); }
async function rejectPayment(payId,reason){ await q("UPDATE otp_payments SET status='REJECTED',reject_reason=$2,processed_at=NOW() WHERE payment_id=$1",[payId,reason]); }
async function getPendingPayments(){ return (await q("SELECT p.*,u.username,u.first_name FROM otp_payments p LEFT JOIN otp_users u ON p.user_id=u.telegram_id WHERE p.status='PENDING' ORDER BY p.requested_at ASC")).rows; }
async function getPaymentsByUser(uid){ return (await q('SELECT * FROM otp_payments WHERE user_id=$1 ORDER BY requested_at DESC LIMIT 10',[uid])).rows; }
async function getPayment(payId){ return (await q('SELECT * FROM otp_payments WHERE payment_id=$1',[payId])).rows[0]||null; }

async function createRedeemCode(code,amount,maxUses){ return (await q('INSERT INTO otp_redeem_codes(code,amount,max_uses) VALUES($1,$2,$3) RETURNING *',[code.toUpperCase(),amount,maxUses||1])).rows[0]; }
async function getRedeemCode(code){ return (await q("SELECT * FROM otp_redeem_codes WHERE UPPER(code)=UPPER($1) AND is_active=true",[code])).rows[0]||null; }
async function getAllRedeemCodes(){ return (await q('SELECT * FROM otp_redeem_codes ORDER BY created_at DESC')).rows; }
async function hasUsedRedeem(codeId,userId){ return (await q('SELECT id FROM otp_redeem_uses WHERE code_id=$1 AND user_id=$2',[codeId,userId])).rows.length>0; }
async function useRedeemCode(codeId,userId){ await q('INSERT INTO otp_redeem_uses(code_id,user_id) VALUES($1,$2)',[codeId,userId]); await q('UPDATE otp_redeem_codes SET used_count=used_count+1 WHERE id=$1',[codeId]); }
async function toggleRedeemCode(id,active){ await q('UPDATE otp_redeem_codes SET is_active=$2 WHERE id=$1',[id,active]); }
async function deleteRedeemCode(id){ await q('DELETE FROM otp_redeem_codes WHERE id=$1',[id]); }

async function createTicket(ticketId,userId,message,photoId){ return (await q('INSERT INTO otp_support_tickets(ticket_id,user_id,message,photo_file_id) VALUES($1,$2,$3,$4) RETURNING *',[ticketId,userId,message,photoId])).rows[0]; }
async function getTicket(ticketId){ return (await q('SELECT * FROM otp_support_tickets WHERE ticket_id=$1',[ticketId])).rows[0]||null; }
async function closeTicket(ticketId){ await q("UPDATE otp_support_tickets SET status='CLOSED' WHERE ticket_id=$1",[ticketId]); }
async function getOpenTickets(){ return (await q("SELECT t.*,u.username,u.first_name FROM otp_support_tickets t LEFT JOIN otp_users u ON t.user_id=u.telegram_id WHERE t.status='OPEN' ORDER BY t.created_at ASC")).rows; }
async function getTransactions(uid,limit=15){ return (await q('SELECT * FROM otp_transactions WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2',[uid,limit])).rows; }

async function getSetting(key){ return (await q('SELECT value FROM otp_settings WHERE key=$1',[key])).rows[0]?.value||null; }
async function setSetting(key,value){ await q('INSERT INTO otp_settings(key,value,updated_at) VALUES($1,$2,NOW()) ON CONFLICT(key) DO UPDATE SET value=$2,updated_at=NOW()',[key,value]); }
async function getAllSettings(){ return (await q('SELECT * FROM otp_settings ORDER BY key')).rows; }

async function getStats(){ const users=await getUserCount(); const orders=await getOrderStats(); const bb=parseInt(await getSetting('overall_buyers_base')||'15982'); const ob=parseInt(await getSetting('overall_bought_base')||'384142'); return{users,...orders,buyersBase:bb,boughtBase:ob}; }
async function initDatabase(){ const fs=require('fs'),path=require('path'); await pool.query(fs.readFileSync(path.join(__dirname,'init.sql'),'utf8')); }
}
module.exports = {q,pool,genApiKey,genOrderId,genPayId,genTicketId,getSession,setSession,clearSession,upsertUser,getUser,getAllUsers,getUserCount,setChannelVerified,blockUser,unblockUser,freezeUser,unfreezeUser,tempBlockUser,setVIP,addBalance,deductBalance,resetApiKey,createOrder,updateOrderPhone,updateOrderOtp,updateOrderEmail,getOrdersByUser,getOrder,getOrderStats,createPayment,updatePayment,approvePayment,rejectPayment,getPendingPayments,getPaymentsByUser,getPayment,createRedeemCode,getRedeemCode,getAllRedeemCodes,hasUsedRedeem,useRedeemCode,toggleRedeemCode,deleteRedeemCode,createTicket,getTicket,closeTicket,getOpenTickets,getTransactions,getSetting,setSetting,getAllSettings,getStats,initDatabase};
