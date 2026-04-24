const db = require('../../database/database');
const { formatPrice, formatDate, getStatusEmoji, safeDelete } = require('../../utils/helpers');

async function showMyOrders(ctx) {
  const userId = ctx.from.id;
  const orders = await db.getOrdersByUser(userId);

  if (!orders.length) {
    const text = `📦 *My Orders*\n\n📭 You don't have any orders yet.\n\nTap *Buy Voucher* to make your first purchase!`;
    if (ctx.callbackQuery) {
      return ctx.editMessageText(text, {
        parse_mode: 'Markdown',
        reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'back_main' }]] }
      });
    }
    return ctx.reply(text, { parse_mode: 'Markdown', reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'back_main' }]] } });
  }

  const buttons = [];
  for (const order of orders.slice(0, 10)) {
    const emoji = getStatusEmoji(order.status);
    buttons.push([{
      text: `${emoji} ${order.order_id} | ${order.category_name} x${order.quantity} | ${order.status}`,
      callback_data: `view_order_${order.order_id}`
    }]);
  }
  buttons.push([{ text: '↩️ Back', callback_data: 'back_main' }]);

  const text = `📦 *My Orders* (${orders.length} total)\n\nTap an order to view details:`;

  if (ctx.callbackQuery) {
    return ctx.editMessageText(text, {
      parse_mode: 'Markdown',
      reply_markup: { inline_keyboard: buttons }
    });
  }

  const msg = await ctx.reply(text, { parse_mode: 'Markdown', reply_markup: { inline_keyboard: buttons } });
  await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
}

async function showOrderDetail(ctx, orderId) {
  const userId = ctx.from.id;
  const order = await db.getOrder(orderId);

  if (!order || order.user_id != userId) {
    return ctx.editMessageText(
      `⚠️ Order not found: \`${orderId}\``,
      {
        parse_mode: 'Markdown',
        reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'menu_orders' }]] }
      }
    );
  }

  const emoji = getStatusEmoji(order.status);
  let text = `🧾 *Order Details*\n\n━━━━━━━━━━━━━━━━━\n🆔 *Order ID:* \`${order.order_id}\`\n🎟 *Category:* ${order.category_name}\n📦 *Quantity:* ${order.quantity}\n💰 *Price:* ${formatPrice(order.total_price)}\n${emoji} *Status:* ${order.status}\n📅 *Date:* ${formatDate(order.created_at)}\n━━━━━━━━━━━━━━━━━`;

  const buttons = [];

  if (order.status === 'ACCEPTED') {
    const vouchers = await db.getOrderVouchers(orderId);
    if (vouchers.length) {
      text += `\n\n✅ *Your Voucher Codes:*`;
      for (const v of vouchers) {
        text += `\n\`${v.voucher_code}\``;
      }
    }
  } else if (order.status === 'REJECTED') {
    text += `\n\n❌ *Rejection Reason:* ${order.reject_reason || 'Not specified'}`;
  } else if (order.status === 'PENDING') {
    text += `\n\n⏳ Your order is pending admin verification.`;
  }

  buttons.push([{ text: '↩️ Back', callback_data: 'menu_orders' }]);

  if (ctx.callbackQuery) {
    return ctx.editMessageText(text, {
      parse_mode: 'Markdown',
      reply_markup: { inline_keyboard: buttons }
    });
  }

  const msg = await ctx.reply(text, { parse_mode: 'Markdown', reply_markup: { inline_keyboard: buttons } });
  await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
}

module.exports = { showMyOrders, showOrderDetail };
