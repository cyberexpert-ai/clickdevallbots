const db = require('../../database/database');
const { Markup } = require('telegraf');
const { safeDelete } = require('../../utils/helpers');

function getMainMenuReplyKeyboard() {
  return Markup.keyboard([
    ['🛒 Buy Voucher'],
    ['🔁 Recover Vouchers', '📦 My Orders'],
    ['🆘 Support', '📜 Disclaimer']
  ]).resize().persistent();
}

function removeKeyboard() {
  return Markup.removeKeyboard();
}

async function showMainMenu(ctx, edit = false) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);

  const text = `🏠 *Main Menu*\n\n👋 Hello, ${ctx.from.first_name || 'User'}!\n\n📌 Choose an option from the menu below:`;

  if (edit && ctx.callbackQuery) {
    try { await ctx.editMessageText(text, { parse_mode: 'Markdown' }); } catch (e) {}
  }

  if (sess.data.lastMsgId) {
  }

  const msg = await ctx.reply(text, {
    parse_mode: 'Markdown',
    ...getMainMenuReplyKeyboard()
  });
  // Delete old message after sending new one (prevents disappearing responses)
    await safeDelete(ctx, ctx.chat.id, sess.data.lastMsgId);

  await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
}

module.exports = { showMainMenu, getMainMenuReplyKeyboard, removeKeyboard };
