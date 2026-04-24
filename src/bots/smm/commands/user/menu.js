const { Markup } = require('telegraf');
const db = require('../../database/database');
const { fmtNum } = require('../../utils/helpers');

// 2-3-2-1 layout
function mainKb() {
  return Markup.keyboard([
    ['🛒 Get Service', '👤 My Account'],
    ['📊 Statistics', '📜 Disclaimer', '💰 Point Price'],
    ['💳 Buy Point', '👥 Refer & Earn'],
    ['🆘 Support', '🤖 Bot Builder']
  ]).resize().persistent();
}

async function showMain(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;

  const user = await db.getUser(userId);
  const vip = user?.is_vip ? ' 👑' : '';

  // SEND NEW FIRST
  const msg = await ctx.reply(
    `🚀 *Social Booster Pro*${vip}\n\n💰 Balance: *${fmtNum(user?.points)} pts*\n📦 Orders: *${user?.total_orders||0}*\n\n📌 Select an option:`,
    { parse_mode:'Markdown', ...mainKb() }
  );
  // DELETE OLD AFTER
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
}

module.exports = { mainKb, showMain };
