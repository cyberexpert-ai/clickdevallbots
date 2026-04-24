const db = require('../../database/database');
const { STATES, ADMIN_ID, ILLEGAL_PATTERNS } = require('../../utils/constants');
const { deleteUserMsg } = require('../../utils/helpers');

// ─── SUPPORT ────────────────────────────────────────────────────────────────
async function showSupport(ctx) {
  const userId = ctx.from.id;
  const text = `🆘 *Support*\n\n💬 Please describe your issue and we'll get back to you as soon as possible.\n\n⚠️ *Warning:* Sending fake, spam, illegal, or timepass messages will result in an immediate ban.\n\nSend your message below:`;

  if (ctx.callbackQuery) {
    await ctx.editMessageText(text, {
      parse_mode: 'Markdown',
      reply_markup: { inline_keyboard: [[{ text: '↩️ Leave', callback_data: 'back_main' }]] }
    });
    const msgId = ctx.callbackQuery.message?.message_id;
    await db.setSession(userId, STATES.SUPPORT_AWAITING_MSG, { lastMsgId: msgId });
  } else {
    const msg = await ctx.reply(text, {
      parse_mode: 'Markdown',
      reply_markup: { inline_keyboard: [[{ text: '↩️ Leave', callback_data: 'back_main' }]] }
    });
    await db.setSession(userId, STATES.SUPPORT_AWAITING_MSG, { lastMsgId: msg.message_id });
  }
}

async function handleSupportMessage(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);

  const messageText = ctx.message?.text || '';
  const photoFileId = ctx.message?.photo?.[ctx.message.photo.length - 1]?.file_id || null;

  // Check for spam/illegal patterns
  for (const pattern of ILLEGAL_PATTERNS) {
    if (pattern.test(messageText)) {
      await db.tempBlockUser(userId, 'Spam/illegal support message detected', 30);
      await deleteUserMsg(ctx);
      const msg = await ctx.reply(
        '🚫 Suspicious message detected. You have been temporarily restricted for 30 minutes.',
        { parse_mode: 'Markdown' }
      );
      await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
      return;
    }
  }

  if (!messageText && !photoFileId) {
    await ctx.reply('⚠️ Please send a text message or image.', { parse_mode: 'Markdown' });
    return;
  }

  await deleteUserMsg(ctx);
  await db.saveSupportMessage(userId, messageText, photoFileId);

  const user = await db.getUser(userId);
  const userName = user?.username ? `@${user.username}` : (user?.first_name || 'User');

  // Forward to admin
  const adminText = `🆘 *Support Request*\n\n👤 *User:* ${userName}\n🆔 *ID:* \`${userId}\`\n\n💬 *Message:*\n${messageText || '(Photo attached)'}`;

  try {
    if (photoFileId) {
      await ctx.telegram.sendPhoto(ADMIN_ID, photoFileId, {
        caption: adminText,
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [{ text: '💬 Reply to User', callback_data: `admin_reply_user_${userId}` }],
            [{ text: '🚫 Block User', callback_data: `admin_block_${userId}` }]
          ]
        }
      });
    } else {
      await ctx.telegram.sendMessage(ADMIN_ID, adminText, {
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [{ text: '💬 Reply to User', callback_data: `admin_reply_user_${userId}` }],
            [{ text: '🚫 Block User', callback_data: `admin_block_${userId}` }]
          ]
        }
      });
    }
  } catch (e) {}

  const msg = await ctx.reply(
    `✅ *Support message sent!*\n\nOur team will get back to you shortly.\n\n🤖 You can also reach us at @SheinSupportRobot`,
    {
      parse_mode: 'Markdown',
      reply_markup: { inline_keyboard: [[{ text: '↩️ Leave', callback_data: 'back_main' }]] }
    }
  );
  await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
}

// ─── DISCLAIMER ──────────────────────────────────────────────────────────────
async function showDisclaimer(ctx) {
  const text = `📜 *Disclaimer*\n\n━━━━━━━━━━━━━━━━━\n\n✅ All coupons given are *100% OFF* upto voucher amount with *NO minimum order* amount required.\n\n📞 Contact Support if you're facing any issue with vouchers.\n\n⏰ Only replacements are allowed if support ticket is raised within *1–2 hours* of voucher delivery.\n\n🚫 *No returns.*\n\n💰 Refund will be only given if vouchers are *out of stock.*\n\n━━━━━━━━━━━━━━━━━`;

  if (ctx.callbackQuery) {
    return ctx.editMessageText(text, {
      parse_mode: 'Markdown',
      reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'back_main' }]] }
    });
  }

  const msg = await ctx.reply(text, {
    parse_mode: 'Markdown',
    reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'back_main' }]] }
  });
  await db.setSession(ctx.from.id, 'IDLE', { lastMsgId: msg.message_id });
}

module.exports = { showSupport, handleSupportMessage, showDisclaimer };
