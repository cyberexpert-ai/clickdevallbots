const db = require('../../database/database');
const { ADMIN_ID, STATES, CHANNELS } = require('../../utils/constants');
const { formatPrice, formatDate, getStatusEmoji } = require('../../utils/helpers');

async function showOrdersMenu(ctx) {
  const pendingOrders = await db.getPendingOrders();
  let text = `📦 *Order Management*\n\n⏳ Pending Orders: *${pendingOrders.length}*\n\n`;
  if (pendingOrders.length) {
    text += pendingOrders.slice(0, 5).map(o => `• \`${o.order_id}\` | ${o.category_name} x${o.quantity} | ${o.username ? `@${o.username}` : o.first_name}`).join('\n');
    if (pendingOrders.length > 5) text += `\n... and ${pendingOrders.length - 5} more`;
  }
  await ctx.editMessageText(text, {
    parse_mode: 'Markdown',
    reply_markup: {
      inline_keyboard: [
        [{ text: '⏳ View Pending', callback_data: 'admin_orders_pending_0' }],
        [{ text: '✅ View Accepted', callback_data: 'admin_orders_accepted_0' }],
        [{ text: '❌ View Rejected', callback_data: 'admin_orders_rejected_0' }],
        [{ text: '🔍 Search Order', callback_data: 'admin_order_search' }],
        [{ text: '↩️ Back', callback_data: 'admin_back' }]
      ]
    }
  });
}

async function showOrdersByStatus(ctx, status, page = 0) {
  const all = await db.query(
    `SELECT o.*, u.username, u.first_name FROM orders o LEFT JOIN users u ON o.user_id = u.telegram_id WHERE o.status = $1 ORDER BY o.created_at DESC LIMIT 10 OFFSET $2`,
    [status, page * 10]
  );
  const countRes = await db.query('SELECT COUNT(*) FROM orders WHERE status = $1', [status]);
  const total = parseInt(countRes.rows[0].count);
  const orders = all.rows;

  let text = `📦 *${status} Orders* (${total} total)\n\n`;
  if (!orders.length) { text += 'No orders found.'; }
  else {
    text += orders.map(o => `• \`${o.order_id}\`\n  ${o.category_name} x${o.quantity} | ${formatPrice(o.total_price)}\n  User: ${o.username ? `@${o.username}` : o.first_name}`).join('\n\n');
  }

  const buttons = orders.map(o => [{ text: `🔍 ${o.order_id}`, callback_data: `admin_order_detail_${o.order_id}` }]);
  const nav = [];
  if (page > 0) nav.push({ text: '⬅️', callback_data: `admin_orders_${status.toLowerCase()}_${page - 1}` });
  if ((page + 1) * 10 < total) nav.push({ text: '➡️', callback_data: `admin_orders_${status.toLowerCase()}_${page + 1}` });
  if (nav.length) buttons.push(nav);
  buttons.push([{ text: '↩️ Back', callback_data: 'admin_orders' }]);

  await ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: { inline_keyboard: buttons } });
}

async function showOrderDetail(ctx, orderId) {
  const order = await db.getOrder(orderId);
  if (!order) return ctx.answerCbQuery('Order not found.');
  const user = await db.getUser(order.user_id);
  const vouchers = await db.getOrderVouchers(orderId);
  const emoji = getStatusEmoji(order.status);

  let text = `🧾 *Order Detail*\n\n━━━━━━━━━━━━━━━━━\n🆔 \`${order.order_id}\`\n👤 User: ${user?.username ? `@${user.username}` : user?.first_name || 'Unknown'} (\`${order.user_id}\`)\n🎟 Category: ${order.category_name}\n📦 Qty: ${order.quantity}\n💰 Amount: ${formatPrice(order.total_price)}\n🔑 UTR: \`${order.utr || 'N/A'}\`\n${emoji} Status: ${order.status}\n📅 Date: ${formatDate(order.created_at)}\n━━━━━━━━━━━━━━━━━`;
  if (vouchers.length) text += `\n\n🎟 Delivered codes:\n${vouchers.map(v => `\`${v.voucher_code}\``).join('\n')}`;

  const buttons = [];
  if (order.status === 'PENDING') {
    buttons.push([
      { text: '✅ Accept & Deliver', callback_data: `admin_accept_${orderId}` },
      { text: '❌ Reject', callback_data: `admin_reject_${orderId}` }
    ]);
  }
  buttons.push([{ text: '🚀 Force Deliver', callback_data: `admin_force_deliver_${orderId}` }]);
  buttons.push([{ text: '👤 View User', callback_data: `admin_view_user_${order.user_id}` }]);
  buttons.push([{ text: '↩️ Back', callback_data: 'admin_orders' }]);

  if (ctx.callbackQuery) return ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: { inline_keyboard: buttons } });
  await ctx.reply(text, { parse_mode: 'Markdown', reply_markup: { inline_keyboard: buttons } });
}

async function handleAdminAcceptOrder(ctx, orderId, autoVerify = false) {
  const order = await db.getOrder(orderId);
  if (!order || order.status !== 'PENDING') {
    if (!autoVerify && ctx.callbackQuery) await ctx.answerCbQuery('Order already processed.');
    return;
  }

  // Get available vouchers
  const vouchers = await db.getAvailableVouchers(order.category_id, order.quantity);
  if (vouchers.length < order.quantity) {
    const text = `⚠️ *Not enough vouchers!*\n\nOrder: \`${orderId}\`\nRequired: ${order.quantity}\nAvailable: ${vouchers.length}`;
    if (ctx.callbackQuery) await ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'admin_orders' }]] } });
    else await ctx.reply(text, { parse_mode: 'Markdown' });
    return;
  }

  const codes = vouchers.map(v => v.code);
  const ids = vouchers.map(v => v.id);

  await db.markVouchersUsed(ids, orderId);
  await db.addOrderVouchers(orderId, codes);
  await db.updateOrderStatus(orderId, 'ACCEPTED');

  // Send to user
  const codeText = codes.map(c => `\`${c}\``).join('\n');
  const userMsg = `✅ *Order Accepted!*\n\n🧾 *Order ID:* \`${orderId}\`\n🎟 *Category:* ${order.category_name}\n📦 *Quantity:* ${order.quantity}\n💰 *Amount:* ${formatPrice(order.total_price)}\n\n🎉 *Your Voucher Codes:*\n${codeText}\n\n📋 Tap each code to copy.`;
  try {
    await ctx.telegram.sendMessage(order.user_id, userMsg, { parse_mode: 'Markdown' });
  } catch (e) {}

  // Update admin message
  if (!autoVerify && ctx.callbackQuery) {
    await ctx.editMessageCaption(
      `✅ *Order ${orderId} — ACCEPTED*\n\nDelivered ${codes.length} code(s) to user.`,
      { parse_mode: 'Markdown' }
    ).catch(() =>
      ctx.editMessageText(`✅ *Order ${orderId} — ACCEPTED*\n\nDelivered ${codes.length} code(s) to user.`, { parse_mode: 'Markdown' })
    );
  }

  // Send to orders channel
  try {
    const user = await db.getUser(order.user_id);
    const userName = user?.username ? `@${user.username}` : (user?.first_name || 'User');
    await ctx.telegram.sendMessage(CHANNELS.ORDERS_ID,
      `🎯 𝗡𝗲𝘄 𝗢𝗿𝗱𝗲𝗿 𝗦𝘂𝗯𝗺𝗶𝘁𝘁𝗲𝗱\n━━━━━━━━━━━•❈•━━━━━━━━━━━\n╰➤👤 𝗨𝗦𝗘𝗥 𝗡𝗔𝗠𝗘 : ${userName}\n╰➤🆔 𝗨𝗦𝗘𝗥 𝗜𝗗 : ${order.user_id}\n╰➤📡 𝗦𝗧𝗔𝗧𝗨𝗦: ✅ Success\n╰➤ 🔰𝗤𝗨𝗔𝗟𝗜𝗧𝗬: High 📶\n╰➤ 📦𝗧𝗢𝗧𝗔𝗟 𝗤𝗨𝗔𝗡𝗧𝗜𝗧𝗬 : ${order.quantity}\n╰➤ 💳𝗖𝗢𝗦𝗧 : ${formatPrice(order.total_price)}\n\n🤖𝗕𝗢𝗧 𝗡𝗔𝗠𝗘 : @SheinVoucherHub_Bot\n━━━━━━━━━━━•❈•━━━━━━━━━━━`,
      { parse_mode: 'HTML' }
    );
  } catch (e) {}
}

async function promptRejectOrder(ctx, orderId) {
  await ctx.editMessageCaption(`❌ *Reject Order \`${orderId}\`?*\n\nSend the rejection reason:`, {
    parse_mode: 'Markdown',
    reply_markup: { inline_keyboard: [[{ text: '↩️ Cancel', callback_data: `admin_order_detail_${orderId}` }]] }
  }).catch(() =>
    ctx.editMessageText(`❌ *Reject Order \`${orderId}\`?*\n\nSend the rejection reason:`, {
      parse_mode: 'Markdown',
      reply_markup: { inline_keyboard: [[{ text: '↩️ Cancel', callback_data: `admin_order_detail_${orderId}` }]] }
    })
  );
  await db.setSession(ADMIN_ID, STATES.ADMIN_REJECT_ORDER_REASON, { orderId, lastMsgId: ctx.callbackQuery.message.message_id });
}

async function handleRejectReasonInput(ctx) {
  const sess = await db.getSession(ADMIN_ID);
  const reason = ctx.message?.text?.trim();
  try { await ctx.deleteMessage(); } catch (e) {}
  if (!reason) return ctx.reply('⚠️ Please send a reason.');
  const { orderId } = sess.data;
  const order = await db.getOrder(orderId);
  await db.updateOrderStatus(orderId, 'REJECTED', reason);
  try {
    await ctx.telegram.sendMessage(order.user_id,
      `❌ *Order Rejected*\n\n🧾 Order ID: \`${orderId}\`\n\nReason: ${reason}\n\nContact support if you need help.`,
      { parse_mode: 'Markdown', reply_markup: { inline_keyboard: [[{ text: '🆘 Support', callback_data: 'menu_support' }]] } }
    );
  } catch (e) {}
  try { await ctx.telegram.deleteMessage(ctx.chat.id, sess.data.lastMsgId); } catch (e) {}
  await db.clearSession(ADMIN_ID);
  const msg = await ctx.reply(`✅ Order \`${orderId}\` rejected.\nReason sent to user.`, {
    parse_mode: 'Markdown',
    reply_markup: { inline_keyboard: [[{ text: '↩️ Back to Orders', callback_data: 'admin_orders' }]] }
  });
  await db.setSession(ADMIN_ID, 'IDLE', { lastMsgId: msg.message_id });
}

async function handleForceDeliver(ctx, orderId) {
  const order = await db.getOrder(orderId);
  if (!order) return ctx.answerCbQuery('Order not found.');
  const vouchers = await db.getAvailableVouchers(order.category_id, order.quantity);
  if (!vouchers.length) {
    await ctx.editMessageText(`⚠️ No vouchers available for category *${order.category_name}*. Please add vouchers first.`, {
      parse_mode: 'Markdown',
      reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: `admin_order_detail_${orderId}` }]] }
    });
    return;
  }
  const codes = vouchers.slice(0, order.quantity).map(v => v.code);
  const ids = vouchers.slice(0, order.quantity).map(v => v.id);
  await db.markVouchersUsed(ids, orderId);
  await db.addOrderVouchers(orderId, codes);
  await db.updateOrderStatus(orderId, 'ACCEPTED');
  try {
    await ctx.telegram.sendMessage(order.user_id,
      `✅ *Vouchers Delivered!*\n\n🧾 Order: \`${orderId}\`\n\n${codes.map(c => `\`${c}\``).join('\n')}`,
      { parse_mode: 'Markdown' }
    );
  } catch (e) {}
  await ctx.editMessageText(`✅ Force delivered ${codes.length} code(s) for order \`${orderId}\``, {
    parse_mode: 'Markdown',
    reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'admin_orders' }]] }
  });
}

module.exports = {
  showOrdersMenu, showOrdersByStatus, showOrderDetail,
  handleAdminAcceptOrder, promptRejectOrder, handleRejectReasonInput, handleForceDeliver
};
