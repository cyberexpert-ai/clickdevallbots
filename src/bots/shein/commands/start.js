require('dotenv').config();
const db = require('../database/database');
const { checkChannels, getJoinMessage, getJoinKeyboard } = require('../middlewares/channelCheck');
const { ADMIN_ID, BOT_NAME } = require('../utils/constants');
const { safeDelete } = require('../utils/helpers');
const { showMainMenu, getMainMenuReplyKeyboard } = require('./user/index');
const { showAdminPanel } = require('./admin/index');

async function handleStart(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);

  if (sess.data.lastMsgId) {
  }
  try { await ctx.deleteMessage(); } catch (e) {}

  await db.clearSession(userId);

  if (userId === ADMIN_ID) {
    return showAdminPanel(ctx);
  }

  const { allJoined } = await checkChannels(ctx);

  if (!allJoined) {
    const msg = await ctx.reply(getJoinMessage(), {
      parse_mode: 'Markdown',
      reply_markup: getJoinKeyboard()
    });
  // Delete old message after sending new one (prevents disappearing responses)
    await safeDelete(ctx, ctx.chat.id, sess.data.lastMsgId);
    await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
    return;
  }

  const user = await db.getUser(userId);
  const isFirstTime = !user?.is_verified;

  if (isFirstTime) {
    await db.setUserVerified(userId, true);
    const welcomeText = `🎯 *Welcome to ${BOT_NAME}!*\n\n🚀 Get exclusive Shein vouchers at the best prices!\n\n📌 Choose an option from the menu below:`;
    let msg;
    try {
      msg = await ctx.replyWithPhoto(
        { url: 'https://i.supaimg.com/00332ad4-8aa7-408f-8705-55dbc91ea737.jpg' },
        { caption: welcomeText, parse_mode: 'Markdown', ...getMainMenuReplyKeyboard() }
      );
    } catch (e) {
      msg = await ctx.reply(welcomeText, { parse_mode: 'Markdown', ...getMainMenuReplyKeyboard() });
    }
    await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
  } else {
    await showMainMenu(ctx);
  }
}

module.exports = { handleStart };
