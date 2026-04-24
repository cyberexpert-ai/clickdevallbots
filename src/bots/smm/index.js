require('dotenv').config();
const express = require('express');
const { Telegraf } = require('telegraf');
const cron = require('node-cron');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const db = require('./database/database');
const logger = require('./utils/logger');
const { authMiddleware, checkAllChannels, getJoinKeyboard } = require('./middlewares/auth');
const { showMain, mainKb } = require('./commands/user/menu');
const { showAdminPanel } = require('./commands/admin/panel');
const { handleCallback } = require('./handlers/callbackHandler');
const { handleMessage } = require('./handlers/messageHandler');
const { creditReferral } = require('./commands/user/misc');
const smm = require('./api/smm');

const ADMIN_ID = parseInt(process.env.SMM_ADMIN_ID) || 8004114088;
const BOT_NAME = 'Social Booster Pro';

app.get('/', (req, res) => res.status(200).send(`✅ ${BOT_NAME} Running`));
app.get('/health', (req, res) => res.status(200).json({ status:'ok', uptime:process.uptime() }));

const bot = new Telegraf(process.env.SMM_BOT_TOKEN);
bot.catch((err, ctx) => logger.error(`Bot error: ${err.message}`));
bot.use(authMiddleware);

bot.start(async (ctx) => {
  const userId = ctx.from.id;
  const payload = ctx.startPayload || '';
  const referCode = payload.startsWith('ref_') ? payload.replace('ref_','') : null;

  // Delete user's /start command message
  try { await ctx.deleteMessage(); } catch(e) {}

  if (userId === ADMIN_ID) return showAdminPanel(ctx);

  const user = await db.getUser(userId);
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;

  // Check BOTH channels
  const { allJoined, notJoined } = await checkAllChannels(ctx);

  if (!allJoined) {
    if (referCode) {
      const referrer = await db.getUserByReferCode(referCode);
      if (referrer && referrer.telegram_id !== userId) {
        await db.query('UPDATE users SET referred_by_pending=$2 WHERE telegram_id=$1',[userId,referCode]).catch(()=>{});
      }
    }
    // SEND NEW FIRST, then delete old
    const msg = await ctx.reply(
      `🚀 *Welcome to ${BOT_NAME}!*\n\n⚡ Your #1 SMM Panel Bot!\n\n📢 Please join *BOTH* channels below to continue:`,
      { parse_mode:'Markdown', reply_markup: getJoinKeyboard(notJoined) }
    );
    if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
    await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
    return;
  }

  await db.setChannelVerified(userId);

  if (referCode && !user?.referred_by) {
    const referrer = await db.getUserByReferCode(referCode);
    if (referrer && referrer.telegram_id !== userId) await creditReferral(ctx, referrer.telegram_id, userId);
  }

  const isNew = !user?.is_channel_verified;
  const text = isNew
    ? `🚀 *Welcome to ${BOT_NAME}!*\n\n⚡ Your #1 SMM Panel Bot!\n\n✅ Instagram, YouTube, TikTok & more\n💰 Affordable point-based pricing\n👥 Refer friends & earn free points!\n\n📌 Select from menu:`
    : `🏠 *Welcome back!*\n\n💰 Balance: *${parseFloat(user?.points||0).toFixed(2)} pts*\n\n📌 Use menu below:`;

  // SEND NEW FIRST
  const msg = await ctx.reply(text, { parse_mode:'Markdown', ...mainKb() });
  // DELETE OLD AFTER
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
});

bot.command('admin', async (ctx) => {
  if (ctx.from.id !== ADMIN_ID) return;
  try { await ctx.deleteMessage(); } catch(e) {}
  return showAdminPanel(ctx);
});

bot.on('callback_query', handleCallback);
bot.on(['message','photo','voice','document'], handleMessage);

// Auto-unblock every minute
cron.schedule('* * * * *', async () => {
  try { await db.query("UPDATE users SET is_temp_blocked=false,block_reason=null,block_until=null WHERE is_temp_blocked=true AND block_until<NOW()"); } catch(e) {}
});

// Refresh pending orders every 5 min
cron.schedule('*/5 * * * *', async () => {
  try {
    const pending = await db.getPendingOrders();
    if (!pending.length) return;
    const ids = pending.filter(o=>o.smm_order_id).map(o=>o.smm_order_id);
    if (!ids.length) return;
    const result = await smm.getMultipleOrderStatus(ids);
    if (result.ok && result.data && typeof result.data==='object') {
      for (const order of pending) {
        if (!order.smm_order_id) continue;
        const st = result.data[String(order.smm_order_id)];
        if (st && !st.error) await db.updateOrderStatus(order.order_ref, st.status, st.start_count, st.remains);
      }
    }
  } catch(e) {}
});

async function launch() {
  try {
    await db.initDatabase();
    logger.info('✅ DB initialized');
    await db.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS referred_by_pending VARCHAR(20) DEFAULT NULL").catch(()=>{});
    const PORT = process.env.SMM_PORT || 3000;
    if (process.env.NODE_ENV==='production' && process.env.SMM_WEBHOOK_URL) {
      const path = `/bot${process.env.SMM_BOT_TOKEN}`;
      const url = `${process.env.SMM_WEBHOOK_URL}${path}`;
      app.use(bot.webhookCallback(path));
      await bot.telegram.setWebhook(url);
      logger.info(`✅ Webhook: ${url}`);
      app.listen(PORT, () => logger.info(`🚀 Port ${PORT}`));
    } else {
      await bot.telegram.deleteWebhook();
      app.listen(PORT, () => logger.info(`🚀 Port ${PORT}`));
      await bot.launch();
      logger.info('🤖 Polling');
    }
    try { await bot.telegram.sendMessage(ADMIN_ID, `✅ *${BOT_NAME} Started!*\n🕐 ${new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})}`, {parse_mode:'Markdown'}); } catch(e) {}
  } catch(err) { logger.error('Launch: '+err.message); process.exit(1); }
}

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
launch();
