require('dotenv').config();
const express = require('express');
const { Telegraf } = require('telegraf');
const cron = require('node-cron');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const BASE_URL = process.env.RENDER_EXTERNAL_URL || 'https://clickdevallbots.onrender.com';
const PORT     = parseInt(process.env.PORT || '3000');
const IS_PROD  = process.env.NODE_ENV === 'production';
const ts = () => new Date().toISOString();
const log = { info:(m)=>console.log(`[${ts()}] ✅ ${m}`), error:(m)=>console.error(`[${ts()}] ❌ ${m}`) };

app.get('/',      (_, res) => res.status(200).send('✅ ClickDev All Bots Running'));
app.get('/health',(_, res) => res.json({ status:'ok', bots:6, uptime:process.uptime() }));

// User bot registry (in-memory)
const userBotRegistry = new Map();

// ── UNIVERSAL BOT LAUNCHER ────────────────────────────────────────────────────
async function launchBot(name, token, setupFn, webhookPath) {
  if (!token) { log.info(`${name}: TOKEN not set — skipping`); return null; }
  try {
    const bot = new Telegraf(token);
    bot.catch(err => log.error(`${name}: ${err.message}`));
    await setupFn(bot);
    if (IS_PROD) {
      const url = `${BASE_URL}${webhookPath}`;
      app.use(bot.webhookCallback(webhookPath));
      await bot.telegram.setWebhook(url);
      log.info(`${name} webhook → ${url}`);
    } else {
      await bot.telegram.deleteWebhook({ drop_pending_updates: true });
      await bot.launch();
      log.info(`${name} polling started`);
    }
    return bot;
  } catch(e) { log.error(`${name} launch: ${e.message}`); return null; }
}

// ── FIX DELETE BUG: Always delete OLD after sending NEW ───────────────────────
// This helper is used in start handlers across all bots
async function sendAndDeleteOld(ctx, text, opts, db, userId, state='IDLE') {
  const sess = await db.getSession(userId).catch(() => ({ state:'IDLE', data:{} }));
  const oldMsgId = sess.data?.lastMsgId;
  const msg = await ctx.reply(text, opts);           // 1. Send NEW first
  if (oldMsgId) {                                     // 2. Delete OLD after
    try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {}
  }
  await db.setSession(userId, state, { lastMsgId: msg.message_id });
  return msg;
}

// ── 1. SHEIN VOUCHER BOT ──────────────────────────────────────────────────────
async function setupShein(bot) {
  const db = require('./bots/shein/database/database');
  const { authMiddleware } = require('./bots/shein/middlewares/channelCheck');
  const { handleStart }   = require('./bots/shein/commands/start');
  const { handleCallback } = require('./bots/shein/handlers/callbackHandler');
  const { handleMessage }  = require('./bots/shein/handlers/messageHandler');
  const admin = require('./bots/shein/commands/admin/index');
  const ADMIN_ID = parseInt(process.env.SHEIN_ADMIN_ID || '8004114088');

  bot.use(authMiddleware);
  bot.start(async ctx => {
    try { await ctx.deleteMessage(); } catch(e) {}
    if (ctx.from.id === ADMIN_ID) return admin.showAdminPanel ? admin.showAdminPanel(ctx) : handleStart(ctx);
    return handleStart(ctx);
  });
  bot.command('admin', async ctx => {
    if (ctx.from.id !== ADMIN_ID) return;
    try { await ctx.deleteMessage(); } catch(e) {}
    return admin.showAdminPanel ? admin.showAdminPanel(ctx) : ctx.reply('👑 Admin');
  });
  bot.on('callback_query', handleCallback);
  bot.on(['message','photo','voice','document'], handleMessage);
  cron.schedule('*/5 * * * *', async()=>{ try{ await db.query("UPDATE users SET is_temp_blocked=false,block_until=null WHERE is_temp_blocked=true AND block_until<NOW()"); }catch(e){} });
  log.info('Shein Voucher Bot configured');
}

// ── 2. BIGBASKET VOUCHER BOT ──────────────────────────────────────────────────
async function setupBigBasket(bot) {
  const db = require('./bots/bigbasket/database/database');
  const { authMiddleware } = require('./bots/bigbasket/middlewares/channelCheck');
  const { handleStart }   = require('./bots/bigbasket/commands/start');
  const { handleCallback } = require('./bots/bigbasket/handlers/callbackHandler');
  const { handleMessage }  = require('./bots/bigbasket/handlers/messageHandler');
  const admin = require('./bots/bigbasket/commands/admin/index');
  const ADMIN_ID = parseInt(process.env.BB_ADMIN_ID || '8004114088');

  bot.use(authMiddleware);
  bot.start(async ctx => {
    try { await ctx.deleteMessage(); } catch(e) {}
    if (ctx.from.id === ADMIN_ID) return admin.showAdminPanel ? admin.showAdminPanel(ctx) : handleStart(ctx);
    return handleStart(ctx);
  });
  bot.command('admin', async ctx => {
    if (ctx.from.id !== ADMIN_ID) return;
    try { await ctx.deleteMessage(); } catch(e) {}
    return admin.showAdminPanel ? admin.showAdminPanel(ctx) : ctx.reply('👑 Admin');
  });
  bot.on('callback_query', handleCallback);
  bot.on(['message','photo','voice','document'], handleMessage);
  cron.schedule('*/5 * * * *', async()=>{ try{ await db.query("UPDATE users SET is_temp_blocked=false WHERE is_temp_blocked=true AND block_until<NOW()"); }catch(e){} });
  log.info('BigBasket Voucher Bot configured');
}

// ── 3. FREE SHEIN BOT ────────────────────────────────────────────────────────
async function setupFreeShein(bot) {
  const db = require('./bots/freeshein/database/database');
  const { checkAllChannels, getJoinKeyboard, authMiddleware } = require('./bots/freeshein/middlewares/auth');
  const { showMain }   = require('./bots/freeshein/commands/user/menu');
  const { showAdminPanel } = require('./bots/freeshein/commands/admin/index');
  const { handleCallback } = require('./bots/freeshein/handlers/callbackHandler');
  const { handleMessage }  = require('./bots/freeshein/handlers/messageHandler');
  const { creditReferral } = require('./bots/freeshein/commands/user/refer');
  const ADMIN_ID = parseInt(process.env.FS_ADMIN_ID || '8004114088');

  bot.use(authMiddleware);
  bot.start(async ctx => {
    const userId = ctx.from.id;
    const referCode = (ctx.startPayload || '').startsWith('ref_') ? ctx.startPayload.replace('ref_','') : null;
    try { await ctx.deleteMessage(); } catch(e) {}
    if (userId === ADMIN_ID) return showAdminPanel(ctx);

    const sess = await db.getSession(userId).catch(()=>({data:{}}));
    const oldMsgId = sess.data?.lastMsgId;
    if (referCode) await db.setPendingRefer(userId, referCode).catch(()=>{});

    const { allJoined, notJoined } = await checkAllChannels(ctx);
    if (!allJoined) {
      const msg = await ctx.reply(`👗 *Welcome to Shein Free Vouchers!*\n\n🎁 Join both channels to continue:`, { parse_mode:'Markdown', reply_markup:getJoinKeyboard(notJoined) });
      if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
      await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id }); return;
    }
    await db.setChannelVerified(userId, true).catch(()=>{});
    const user = await db.getUser(userId).catch(()=>null);
    if (referCode && !user?.referred_by) {
      const referrer = await db.getUserByCode(referCode).catch(()=>null);
      if (referrer && referrer.telegram_id !== userId) await creditReferral(ctx, referrer.telegram_id, userId).catch(()=>{});
    }
    // showMain handles its own send-first-delete-after
    return showMain(ctx);
  });
  bot.command('admin', async ctx => {
    if (ctx.from.id !== ADMIN_ID) return;
    try { await ctx.deleteMessage(); } catch(e) {}
    return showAdminPanel(ctx);
  });
  bot.on('callback_query', handleCallback);
  bot.on(['message','photo','voice','document'], handleMessage);
  cron.schedule('*/5 * * * *', async()=>{ try{ await db.query("UPDATE users SET is_temp_blocked=false WHERE is_temp_blocked=true AND block_until<NOW()"); }catch(e){} });
  log.info('Free Shein Bot configured');
}

// ── 4. FREE BIGBASKET BOT ────────────────────────────────────────────────────
async function setupFreeBigBasket(bot) {
  const db = require('./bots/freebigbasket/database/database');
  const { checkAllChannels, getJoinKeyboard, authMiddleware } = require('./bots/freebigbasket/middlewares/auth');
  const { showMain }   = require('./bots/freebigbasket/commands/user/menu');
  const { showAdminPanel } = require('./bots/freebigbasket/commands/admin/index');
  const { handleCallback } = require('./bots/freebigbasket/handlers/callbackHandler');
  const { handleMessage }  = require('./bots/freebigbasket/handlers/messageHandler');
  const { creditReferral } = require('./bots/freebigbasket/commands/user/refer');
  const ADMIN_ID = parseInt(process.env.FBB_ADMIN_ID || '8004114088');

  bot.use(authMiddleware);
  bot.start(async ctx => {
    const userId = ctx.from.id;
    const referCode = (ctx.startPayload || '').startsWith('ref_') ? ctx.startPayload.replace('ref_','') : null;
    try { await ctx.deleteMessage(); } catch(e) {}
    if (userId === ADMIN_ID) return showAdminPanel(ctx);

    const sess = await db.getSession(userId).catch(()=>({data:{}}));
    const oldMsgId = sess.data?.lastMsgId;
    if (referCode) await db.setPendingRefer(userId, referCode).catch(()=>{});

    const { allJoined, notJoined } = await checkAllChannels(ctx);
    if (!allJoined) {
      const msg = await ctx.reply(`🛒 *Welcome to BigBasket Free Vouchers!*\n\n🎁 Join both channels to continue:`, { parse_mode:'Markdown', reply_markup:getJoinKeyboard(notJoined) });
      if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
      await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id }); return;
    }
    await db.setChannelVerified(userId, true).catch(()=>{});
    const user = await db.getUser(userId).catch(()=>null);
    if (referCode && !user?.referred_by) {
      const referrer = await db.getUserByCode(referCode).catch(()=>null);
      if (referrer && referrer.telegram_id !== userId) await creditReferral(ctx, referrer.telegram_id, userId).catch(()=>{});
    }
    return showMain(ctx);
  });
  bot.command('admin', async ctx => {
    if (ctx.from.id !== ADMIN_ID) return;
    try { await ctx.deleteMessage(); } catch(e) {}
    return showAdminPanel(ctx);
  });
  bot.on('callback_query', handleCallback);
  bot.on(['message','photo','voice','document'], handleMessage);
  cron.schedule('*/5 * * * *', async()=>{ try{ await db.query("UPDATE users SET is_temp_blocked=false WHERE is_temp_blocked=true AND block_until<NOW()"); }catch(e){} });
  log.info('Free BigBasket Bot configured');
}

// ── 5. SOCIAL BOOSTER PRO (SMM) ──────────────────────────────────────────────
async function setupSMM(bot) {
  const db   = require('./bots/smm/database/database');
  const smm  = require('./bots/smm/api/smm');
  const { checkAllChannels, getJoinButtons, authMiddleware } = require('./bots/smm/middlewares/auth');
  const { mainKb }        = require('./bots/smm/commands/user/menu');
  const { showAdminPanel } = require('./bots/smm/commands/admin/panel');
  const { handleCallback } = require('./bots/smm/handlers/callbackHandler');
  const { handleMessage }  = require('./bots/smm/handlers/messageHandler');
  const { creditReferral } = require('./bots/smm/commands/user/misc');
  const ADMIN_ID = parseInt(process.env.SMM_ADMIN_ID || '8004114088');

  bot.use(authMiddleware);
  bot.start(async ctx => {
    const userId = ctx.from.id;
    const referCode = (ctx.startPayload || '').startsWith('ref_') ? ctx.startPayload.replace('ref_','') : null;
    try { await ctx.deleteMessage(); } catch(e) {}
    if (userId === ADMIN_ID) return showAdminPanel(ctx);

    const user = await db.getUser(userId).catch(()=>null);
    const sess = await db.getSession(userId).catch(()=>({data:{}}));
    const oldMsgId = sess.data?.lastMsgId;

    const { allJoined, notJoined } = await checkAllChannels(ctx);
    if (!allJoined) {
      if (referCode) {
        const r = await db.getUserByReferCode(referCode).catch(()=>null);
        if (r && r.telegram_id !== userId) await db.query('UPDATE users SET referred_by_pending=$2 WHERE telegram_id=$1',[userId,referCode]).catch(()=>{});
      }
      const msg = await ctx.reply(`🚀 *Welcome to Social Booster Pro!*\n\n⚡ Boost Instagram, YouTube, TikTok & more!\n💰 Point-based system\n🤖 Create your own SMM bot!\n\n📢 Join both channels to continue:`, { parse_mode:'Markdown', reply_markup:getJoinButtons(notJoined) });
      if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
      await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id }); return;
    }

    await db.setChannelVerified(userId).catch(()=>{});
    if (referCode && !user?.referred_by) {
      const r = await db.getUserByReferCode(referCode).catch(()=>null);
      if (r && r.telegram_id !== userId) await creditReferral(ctx, r.telegram_id, userId).catch(()=>{});
    }

    const fmtNum = n => parseFloat(n||0).toFixed(2);
    const isNew = !user?.is_channel_verified;
    const text = isNew
      ? `🚀 *Welcome to Social Booster Pro!*\n\n✅ Real SMM services\n💰 Point-based system\n🤖 Create your own bot!\n\n📌 Use the menu:`
      : `🏠 *Welcome back!*\n\n💰 Balance: *${fmtNum(user?.points)} pts*\n\n📌 Use the menu:`;

    const msg = await ctx.reply(text, { parse_mode:'Markdown', ...mainKb() });
    if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
    await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
  });
  bot.command('admin', async ctx => {
    if (ctx.from.id !== ADMIN_ID) return;
    try { await ctx.deleteMessage(); } catch(e) {}
    return showAdminPanel(ctx);
  });
  bot.on('callback_query', handleCallback);
  bot.on(['message','photo','voice','document'], handleMessage);

  cron.schedule('*/5 * * * *',  async()=>{ try{ await db.query("UPDATE users SET is_temp_blocked=false WHERE is_temp_blocked=true AND block_until<NOW()"); }catch(e){} });
  cron.schedule('*/10 * * * *', async()=>{
    try {
      const pending = await db.getPendingOrders().catch(()=>[]);
      if (!pending.length) return;
      const ids = pending.filter(o=>o.smm_order_id).map(o=>o.smm_order_id);
      if (!ids.length) return;
      const r = await smm.getMultipleOrderStatus(ids).catch(()=>({ok:false}));
      if (r.ok && r.data) for (const o of pending) {
        const st = r.data[String(o.smm_order_id)];
        if (st && !st.error) await db.updateOrderStatus(o.order_ref, st.status, st.start_count, st.remains).catch(()=>{});
      }
    } catch(e) {}
  });
  log.info('Social Booster Pro Bot configured');
}

// ── 6. CLICKDEV OTP BOT ──────────────────────────────────────────────────────
async function setupOTP(bot) {
  const db = require('./bots/otpbot/database/database');
  await db.initDatabase().catch(e => log.error('OTP DB init: '+e.message));

  const { checkChannels, getJoinKeyboard, authMiddleware } = require('./bots/otpbot/middlewares/auth');
  const { mainKb }        = require('./bots/otpbot/commands/user/menu');
  const { showPanel }     = require('./bots/otpbot/commands/admin/panel');
  const { handleCallback } = require('./bots/otpbot/handlers/callbackHandler');
  const { handleMessage }  = require('./bots/otpbot/handlers/messageHandler');
  const { fmtAmt }        = require('./bots/otpbot/utils/helpers');
  const ADMIN_ID = parseInt(process.env.OTP_ADMIN_ID || '8004114088');

  bot.use(authMiddleware);
  bot.start(async ctx => {
    const userId = ctx.from.id;
    try { await ctx.deleteMessage(); } catch(e) {}
    if (userId === ADMIN_ID) return showPanel(ctx);

    const sess = await db.getSession(userId).catch(()=>({data:{}}));
    const oldMsgId = sess.data?.lastMsgId;

    const { allJoined, notJoined } = await checkChannels(ctx);
    if (!allJoined) {
      const msg = await ctx.reply(`🤖 *ClickDev OTP Bot*\n\n⭐️ Temp phone numbers\n📧 Temp email addresses\n💵 Easy deposit\n🤖 Create your own OTP bot!\n\n📢 Join both channels to start:`, { parse_mode:'Markdown', reply_markup:getJoinKeyboard(notJoined) });
      if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
      await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id }); return;
    }

    await db.setChannelVerified(userId).catch(()=>{});
    const user = await db.getUser(userId).catch(()=>null);
    const isNew = !user?.is_channel_verified;
    const text = isNew
      ? `🎉 *Welcome to ClickDev OTP Bot!*\n\n⭐️ Buy temp phone numbers\n📧 Get temp emails\n💵 Easy deposit system\n🤖 Create your own OTP bot!\n\n📌 Use the menu:`
      : `🏠 *Welcome back, ${user?.first_name||'User'}!*\n\n💵 Balance: *$${fmtAmt(user?.balance)}*`;

    const msg = await ctx.reply(text, { parse_mode:'Markdown', ...mainKb() });
    if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
    await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
  });
  bot.command('admin', async ctx => {
    if (ctx.from.id !== ADMIN_ID) return;
    try { await ctx.deleteMessage(); } catch(e) {}
    return showPanel(ctx);
  });
  bot.on('callback_query', handleCallback);
  bot.on(['message','photo','voice','document'], handleMessage);

  cron.schedule('*/5 * * * *', async()=>{ try{ await db.q("UPDATE otp_users SET is_temp_blocked=false,block_until=null WHERE is_temp_blocked=true AND block_until<NOW()"); }catch(e){} });
  log.info('ClickDev OTP Bot configured');
}

// ── USER BOT WEBHOOKS (Bot Builder) ──────────────────────────────────────────
async function setupUserBotWebhooks() {
  const bbDB = require('./database/botbuilder');
  const ub   = require('./botbuilder/userbot');

  app.post('/webhook/ub/:id', async (req, res) => {
    try {
      const botId = parseInt(req.params.id);
      let uBot = userBotRegistry.get(botId);

      if (!uBot) {
        const record = await bbDB.getUserBotById(botId).catch(()=>null);
        if (!record || !record.is_active) { res.sendStatus(200); return; }

        uBot = new Telegraf(record.bot_token);
        uBot.start(ctx => ub.handleUserBotConnect(ctx, record));
        uBot.command('connect', ctx => ub.handleUserBotConnect(ctx, record));
        uBot.on('callback_query', async ctx => {
          const data = ctx.callbackQuery?.data;
          await ctx.answerCbQuery().catch(()=>{});
          if (data === 'userbot_verify') {
            await ctx.reply(`✅ *Connected!*\n\nWelcome to *${record.bot_name}*\n\n_Powered by @clickdeveloper_`, { parse_mode:'Markdown' });
          }
        });
        uBot.catch(err => log.error(`UserBot ${botId}: ${err.message}`));
        userBotRegistry.set(botId, uBot);
      }

      await uBot.handleUpdate(req.body);
      res.sendStatus(200);
    } catch(e) {
      log.error(`UserBot webhook ${req.params.id}: ${e.message}`);
      res.sendStatus(200);
    }
  });

  // Hourly: expire bots + send 48h reminders
  cron.schedule('0 * * * *', async() => {
    try {
      const expired = await bbDB.deactivateExpiredBots().catch(()=>[]);
      for (const b of expired) {
        const token = b.parent_bot==='smm' ? process.env.SMM_BOT_TOKEN : process.env.OTP_BOT_TOKEN;
        if (!token) continue;
        try {
          const pb = new Telegraf(token);
          await pb.telegram.sendMessage(b.owner_id, `⚠️ *Bot Plan Expired*\n\n🤖 @${b.bot_username}\nRenew now to keep your bot active!`, { parse_mode:'Markdown' });
        } catch(e) {}
      }
      const expiring = await bbDB.getExpiringBots(48).catch(()=>[]);
      for (const b of expiring) {
        const daysLeft = Math.max(0, Math.ceil((new Date(b.plan_expires_at)-Date.now())/86400000));
        const token = b.parent_bot==='smm' ? process.env.SMM_BOT_TOKEN : process.env.OTP_BOT_TOKEN;
        if (!token) continue;
        try {
          const pb = new Telegraf(token);
          await pb.telegram.sendMessage(b.owner_id,
            `⏰ *Expiry Reminder*\n\n🤖 @${b.bot_username}\n📋 ${b.plan_name}\n⏳ Expires in *${daysLeft} days*\n\nRenew now!`, { parse_mode:'Markdown' });
          await bbDB.markReminderSent(b.id);
        } catch(e) {}
      }
    } catch(e) { log.error('Expiry cron: '+e.message); }
  });

  log.info('User bot webhook handler ready');
}

// ── MAIN ──────────────────────────────────────────────────────────────────────
async function main() {
  log.info('Starting ClickDev All Bots Monorepo...');

  // Init shared DB (bot builder tables)
  try {
    const { initSharedDB } = require('./database/shared');
    await initSharedDB();
    log.info('Shared DB (bot builder) initialized');
  } catch(e) { log.error('Shared DB: '+e.message); }

  // Setup user bot webhooks
  await setupUserBotWebhooks();

  // Launch all 6 bots
  const results = await Promise.allSettled([
    launchBot('1. Shein Voucher',     process.env.SHEIN_BOT_TOKEN, setupShein,        '/webhook/shein'),
    launchBot('2. BigBasket Voucher', process.env.BB_BOT_TOKEN,    setupBigBasket,    '/webhook/bigbasket'),
    launchBot('3. Free Shein',        process.env.FS_BOT_TOKEN,    setupFreeShein,    '/webhook/freeshein'),
    launchBot('4. Free BigBasket',    process.env.FBB_BOT_TOKEN,   setupFreeBigBasket,'/webhook/freebigbasket'),
    launchBot('5. Social Booster Pro',process.env.SMM_BOT_TOKEN,   setupSMM,          '/webhook/smm'),
    launchBot('6. ClickDev OTP',      process.env.OTP_BOT_TOKEN,   setupOTP,          '/webhook/otp'),
  ]);

  const started = results.filter(r => r.status==='fulfilled' && r.value).length;
  log.info(`${started}/6 bots started`);
  app.listen(PORT, () => log.info(`Server on port ${PORT}`));

  // Notify admin
  const adminId = parseInt(process.env.SMM_ADMIN_ID || process.env.OTP_ADMIN_ID || '8004114088');
  for (const r of results) {
    if (r.status==='fulfilled' && r.value) {
      try {
        await r.value.telegram.sendMessage(adminId,
          `✅ *ClickDev Bots Started*\n\n🤖 ${started}/6 online\n🕐 ${new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})}\n🌐 ${BASE_URL}`,
          { parse_mode:'Markdown' });
        break;
      } catch(e) {}
    }
  }
}

process.once('SIGINT',  () => { log.info('SIGINT'); process.exit(0); });
process.once('SIGTERM', () => { log.info('SIGTERM'); process.exit(0); });
main().catch(err => { console.error('Fatal:', err); process.exit(1); });
