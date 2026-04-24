const db = require('../../database/database');
const { Markup } = require('telegraf');
const { safeDelete } = require('../../utils/helpers');

function getReplyKeyboard() {
  return Markup.keyboard([
    ['🛍 Buy Vouchers', '📦 My Orders'],
    ['🔁 Recover Vouchers', '🆘 Support'],
    ['📜 Disclaimer']
  ]).resize().persistent();
}

function hideKeyboard() {
  return { reply_markup: { remove_keyboard: true } };
}

async function showMainMenu(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  
  const msg = await ctx.reply(
    `🏠 *Main Menu*\n\n👋 Hello, ${ctx.from.first_name || 'User'}!\n\n📌 Use the buttons below:`,
    { parse_mode: 'Markdown', ...getReplyKeyboard() }
  );
  await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
}

module.exports = { showMainMenu, getReplyKeyboard, hideKeyboard };
