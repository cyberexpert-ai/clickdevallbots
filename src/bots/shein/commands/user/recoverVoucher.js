const db = require('../../database/database');
const { STATES, ADMIN_ID } = require('../../utils/constants');
const { formatDate, isRecoveryExpired, safeDelete, deleteUserMsg } = require('../../utils/helpers');

async function showRecoverPage(ctx) {
  const userId = ctx.from.id;
  const text = `🔁 *Recover Vouchers*\n\nPlease send your Order ID to recover your vouchers.\n\n📌 *Format:* \`SVH-XXXXXXXXXX-XXXXXX\`\n*Example:* \`SVH-1234567890-ABC123\`\n\n⚠️ *Note:*\n• Recovery only possible within *2 hours* of purchase.\n• Only works for the *original* Telegram account.\n• Recovery not available for *pending* orders.`;

  let msgId;
  if (ctx.callbackQuery) {
    await ctx.editMessageText(text, {
      parse_mode: 'Markdown',
      reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'back_main' }]] }
    });
    msgId = ctx.callbackQuery.message?.message_id;
  } else {
    const msg = await ctx.reply(text, {
      parse_mode: 'Markdown',
      reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'back_main' }]] }
    });
    msgId = msg.message_id;
  }
  await db.setSession(userId, STATES.RECOVER_AWAITING_ID, { lastMsgId: msgId });
}

async function handleRecoveryInput(ctx) {
  const userId = ctx.from.id;
  const orderId = ctx.message?.text?.trim().toUpperCase();
  await deleteUserMsg(ctx);

  const sess = await db.getSession(userId);

  const replyWithBack = async (text) => {
        const msg = await ctx.reply(text, {
      parse_mode: 'Markdown',
      reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'back_main' }]] }
    });
    await db.setSession(userId, STATES.RECOVER_AWAITING_ID, { lastMsgId: msg.message_id });
  };

  if (!orderId || !orderId.startsWith('SVH-')) {
    return replyWithBack(`⚠️ Invalid Order ID format.\n\n*Format:* \`SVH-XXXXXXXXXX-XXXXXX\``);
  }

  const order = await db.getOrder(orderId);

  if (!order) {
    return replyWithBack(`⚠️ *Order not found:* \`${orderId}\`\n\nPlease check the Order ID and try again.`);
  }

  // Security: must be same user
  if (order.user_id != userId) {
    await db.tempBlockUser(userId, 'Attempted recovery of another user\'s order', 15);
        const msg = await ctx.reply(`🚫 *Security Alert!*\n\nThis order does not belong to your account.\n\nYou have been temporarily restricted for 15 minutes.`, { parse_mode: 'Markdown' });
    await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
    return;
  }

  // Block recovery for PENDING orders
  if (order.status === 'PENDING') {
    return replyWithBack(`⏳ *Order Still Pending*\n\nOrder \`${orderId}\` is currently under review by admin.\n\nPlease wait for your order to be processed before requesting recovery.`);
  }

  // Already delivered
  if (order.status === 'ACCEPTED') {
    const vouchers = await db.getOrderVouchers(orderId);
    let voucherText = '';
    if (vouchers.length) {
      voucherText = '\n\n✅ *Your Voucher Codes:*\n' + vouchers.map(v => `\`${v.voucher_code}\``).join('\n');
    }
    return replyWithBack(`✅ *Order Already Delivered!*\n\n*Order ID:* \`${orderId}\`\n*Category:* ${order.category_name}\n*Quantity:* ${order.quantity}${voucherText}`);
  }

  // Check 2-hour recovery window
  if (order.recovery_expires_at && isRecoveryExpired(order.recovery_expires_at)) {
    return replyWithBack(`⌛ *Recovery Expired*\n\n*Order ID:* \`${orderId}\`\n\nThe 2-hour recovery window has expired.\n\nContact support for further help.`);
  }

  // Send recovery request to admin
  await db.createRecoveryRequest(orderId, userId);
  const user = await db.getUser(userId);
  const userName = user?.username ? `@${user.username}` : (user?.first_name || 'User');

  await ctx.telegram.sendMessage(ADMIN_ID,
    `🔁 *Recovery Request*\n\n━━━━━━━━━━━━━━━━━\n👤 *User:* ${userName}\n🆔 *User ID:* \`${userId}\`\n🧾 *Order ID:* \`${orderId}\`\n🎟 *Category:* ${order.category_name}\n📦 *Quantity:* ${order.quantity}\n📅 *Order Date:* ${formatDate(order.created_at)}\n📊 *Status: ${order.status}*\n━━━━━━━━━━━━━━━━━`,
    {
      parse_mode: 'Markdown',
      reply_markup: {
        inline_keyboard: [
          [{ text: '✅ Send New Code', callback_data: `admin_recovery_send_${orderId}_${userId}` }],
          [{ text: '❌ Reject Recovery', callback_data: `admin_recovery_reject_${orderId}_${userId}` }]
        ]
      }
    }
  );

    const msg = await ctx.reply(
    `✅ *Recovery Request Sent!*\n\n*Order ID:* \`${orderId}\`\n\nYour request has been sent to admin. You will receive a response shortly.\n\n⏰ Recovery window: ${formatDate(order.recovery_expires_at)}`,
    { parse_mode: 'Markdown', reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'back_main' }]] } }
  );
  await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
}

module.exports = { showRecoverPage, handleRecoveryInput };
