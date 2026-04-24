const db = require('../database/database');
const ADMIN_ID = parseInt(process.env.SMM_ADMIN_ID) || 8004114088;

const CHANNELS = [
  { id: process.env.SMM_MAIN_CHANNEL_ID || '-1003942535526', link: 'https://t.me/SocialBoosterProHub', name: '🚀 Social Booster Pro Hub' },
  { id: process.env.SMM_ORDER_CHANNEL_ID || '-1002862139182', link: 'https://t.me/OrdersNotify', name: '📢 Orders Notify' }
];

async function isMember(ctx, channelId) {
  try { const m = await ctx.telegram.getChatMember(channelId, ctx.from.id); return ['member','administrator','creator'].includes(m.status); }
  catch(e) { return true; }
}

async function checkAllChannels(ctx) {
  const results = await Promise.all(CHANNELS.map(ch => isMember(ctx, ch.id)));
  const notJoined = CHANNELS.filter((_, i) => !results[i]);
  return { allJoined: notJoined.length === 0, notJoined };
}

function getJoinKeyboard(channelsList) {
  const list = channelsList || CHANNELS;
  const btns = list.map(ch => [{ text: `📢 Join ${ch.name}`, url: ch.link }]);
  btns.push([{ text: '✅ I Joined Both — Verify', callback_data: 'verify_join' }]);
  return { inline_keyboard: btns };
}

async function authMiddleware(ctx, next) {
  if (!ctx.from) return next();
  const tid = ctx.from.id;
  try {
    await db.upsertUser(tid, ctx.from.username, ctx.from.first_name, ctx.from.last_name);
    if (tid === ADMIN_ID) return next();
    const user = await db.getUser(tid);
    if (!user) return next();
    if (user.is_temp_blocked && user.block_until && new Date() > new Date(user.block_until)) { await db.unblockUser(tid); return next(); }
    if (user.is_blocked) {
      if (ctx.callbackQuery) await ctx.answerCbQuery('🚫 Blocked', { show_alert: true });
      else await ctx.reply(`🚫 *Blocked.*\n${user.block_reason||''}`, { parse_mode:'Markdown' }).catch(()=>{});
      return;
    }
    if (user.is_frozen) {
      if (ctx.callbackQuery) await ctx.answerCbQuery('🧊 Account frozen', { show_alert: true });
      else await ctx.reply('🧊 *Frozen.* Contact support.', { parse_mode:'Markdown' }).catch(()=>{});
      return;
    }
    if (user.is_temp_blocked) {
      if (ctx.callbackQuery) await ctx.answerCbQuery('⏳ Restricted', { show_alert: true });
      else await ctx.reply(`⏳ Restricted until: ${new Date(user.block_until).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})}`).catch(()=>{});
      return;
    }
    const maint = await db.getSetting('maintenance_mode');
    if (maint === 'true') {
      const msg = await db.getSetting('maintenance_message') || '🔧 Under maintenance.';
      if (ctx.callbackQuery) await ctx.answerCbQuery('🔧 Maintenance', { show_alert: true });
      else await ctx.reply(msg, { parse_mode:'Markdown' }).catch(()=>{});
      return;
    }
    return next();
  } catch(e) { return next(); }
}

module.exports = { authMiddleware, checkAllChannels, getJoinKeyboard, isMember, CHANNELS };
