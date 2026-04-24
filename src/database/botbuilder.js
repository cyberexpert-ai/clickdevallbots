const { query } = require('./shared');

// Plans
async function getPlans() { return (await query('SELECT * FROM bot_plans WHERE is_active=true ORDER BY sort_order,days')).rows; }
async function getPlan(id) { return (await query('SELECT * FROM bot_plans WHERE id=$1',[id])).rows[0]||null; }
async function createPlan(name,days,price,desc) { return (await query('INSERT INTO bot_plans(name,days,price,description) VALUES($1,$2,$3,$4) RETURNING *',[name,days,price,desc])).rows[0]; }
async function deletePlan(id) { await query('DELETE FROM bot_plans WHERE id=$1',[id]); }
async function togglePlan(id,active) { await query('UPDATE bot_plans SET is_active=$2 WHERE id=$1',[id,active]); }

// User Bots
async function getUserBot(ownerId,parentBot) { return (await query('SELECT b.*,p.name as plan_name,p.days as plan_days FROM user_bots b LEFT JOIN bot_plans p ON b.plan_id=p.id WHERE b.owner_id=$1 AND b.parent_bot=$2',[ownerId,parentBot])).rows[0]||null; }
async function getUserBotById(id) { return (await query('SELECT b.*,p.name as plan_name FROM user_bots b LEFT JOIN bot_plans p ON b.plan_id=p.id WHERE b.id=$1',[id])).rows[0]||null; }
async function getUserBotByToken(token) { return (await query('SELECT * FROM user_bots WHERE bot_token=$1',[token])).rows[0]||null; }
async function getAllUserBots(parentBot) { return (await query('SELECT b.*,p.name as plan_name FROM user_bots b LEFT JOIN bot_plans p ON b.plan_id=p.id WHERE b.parent_bot=$1 ORDER BY b.created_at DESC',[parentBot])).rows; }
async function createUserBot(ownerId,parentBot,token,username,name) {
  const r = await query('INSERT INTO user_bots(owner_id,parent_bot,bot_token,bot_username,bot_name) VALUES($1,$2,$3,$4,$5) ON CONFLICT(bot_token) DO UPDATE SET owner_id=$1,parent_bot=$2,bot_username=$4,bot_name=$5,updated_at=NOW() RETURNING *',[ownerId,parentBot,token,username||null,name||null]);
  return r.rows[0]||null;
}
async function activateUserBot(id,planId,days) {
  const expires = new Date(Date.now()+days*86400000);
  await query('UPDATE user_bots SET plan_id=$2,plan_started_at=NOW(),plan_expires_at=$3,is_active=true,reminder_sent=false,updated_at=NOW() WHERE id=$1',[id,planId,expires]);
}
async function setUserBotConnected(id,connected) { await query('UPDATE user_bots SET is_connected=$2,updated_at=NOW() WHERE id=$1',[id,connected]); }
async function setUserBotChannels(id,mainId,mainLink,orderId,orderLink) { await query('UPDATE user_bots SET main_channel_id=$2,main_channel_link=$3,order_channel_id=$4,order_channel_link=$5,updated_at=NOW() WHERE id=$1',[id,mainId||null,mainLink||null,orderId||null,orderLink||null]); }
async function setUserBotMarkup(id,pct) { await query('UPDATE user_bots SET markup_percent=$2,updated_at=NOW() WHERE id=$1',[id,pct]); }
async function deleteUserBot(id) { await query('DELETE FROM user_bots WHERE id=$1',[id]); }
async function deactivateExpiredBots() { return (await query("UPDATE user_bots SET is_active=false,is_connected=false,updated_at=NOW() WHERE is_active=true AND plan_expires_at < NOW() RETURNING *")).rows; }
async function getExpiringBots(hours=48) { return (await query("SELECT b.*,p.name as plan_name FROM user_bots b LEFT JOIN bot_plans p ON b.plan_id=p.id WHERE b.is_active=true AND b.reminder_sent=false AND b.plan_expires_at BETWEEN NOW() AND NOW()+($1||' hours')::interval",[String(hours)])).rows; }
async function markReminderSent(id) { await query('UPDATE user_bots SET reminder_sent=true WHERE id=$1',[id]); }

module.exports = { getPlans,getPlan,createPlan,deletePlan,togglePlan,getUserBot,getUserBotById,getUserBotByToken,getAllUserBots,createUserBot,activateUserBot,setUserBotConnected,setUserBotChannels,setUserBotMarkup,deleteUserBot,deactivateExpiredBots,getExpiringBots,markReminderSent };
