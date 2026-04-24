const db = require('../../database/database');
const { STATES, QR_IMAGE, CHANNELS, ADMIN_ID, ILLEGAL_PATTERNS } = require('../../utils/constants');
const { generateOrderId, formatPrice, formatDate, safeDelete, deleteUserMsg } = require('../../utils/helpers');
const logger = require('../../utils/logger');

async function showCategories(ctx) {
  const userId = ctx.from.id;
  const categories = await db.getCategories(true);

  if (!categories.length) {
    const text = `❌ *No voucher categories available right now.*\n\nPlease check back later.`;
    const opts = { parse_mode: 'Markdown', reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'back_main' }]] } };
    if (ctx.callbackQuery) return ctx.editMessageText(text, opts).catch(() => ctx.reply(text, opts));
    return ctx.reply(text, opts);
  }

  const buttons = [];
  for (const cat of categories) {
    const stock = await db.getCategoryStock(cat.id);
    buttons.push([{
      text: stock > 0 ? `${cat.name} — ${stock} available` : `${cat.name} — Out of Stock`,
      callback_data: stock > 0 ? `buy_cat_${cat.id}` : `out_of_stock`
    }]);
  }
  buttons.push([{ text: '↩️ Back', callback_data: 'back_main' }]);

  const text = `🛒 *Buy Voucher*\n\n📂 Select a voucher category:`;
  const opts = { parse_mode: 'Markdown', reply_markup: { inline_keyboard: buttons } };

  if (ctx.callbackQuery) {
    return ctx.editMessageText(text, opts).catch(() => ctx.reply(text, opts));
  }
  const msg = await ctx.reply(text, opts);
  await db.setSession(userId, STATES.BUY_SELECT_CATEGORY, { lastMsgId: msg.message_id });
}

async function showQuantitySelection(ctx, categoryId) {
  const userId = ctx.from.id;
  const category = await db.getCategory(categoryId);
  if (!category) return showCategories(ctx);

  const stock = await db.getCategoryStock(categoryId);
  if (stock === 0) {
    return ctx.editMessageText(
      `😔 *Out of Stock*\n\n*${category.name}* vouchers are currently out of stock.`,
      { parse_mode: 'Markdown', reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'menu_buy' }]] } }
    ).catch(() => {});
  }

  const priceTiers = await db.getPriceTiers(categoryId);
  const customPrice = await db.getCustomPricePerUnit(categoryId);

  const buttons = [];
  for (const tier of priceTiers) {
    if (tier.quantity <= stock) {
      buttons.push({
        text: `${tier.quantity} pc${tier.quantity > 1 ? 's' : ''} — ${formatPrice(tier.price)}`,
        callback_data: `buy_qty_${categoryId}_${tier.quantity}_${tier.price}`
      });
    }
  }

  const rows = [];
  for (let i = 0; i < buttons.length; i += 2) rows.push(buttons.slice(i, i + 2));
  if (customPrice) rows.push([{ text: '✏️ Custom Quantity', callback_data: `buy_custom_${categoryId}` }]);
  rows.push([{ text: '↩️ Back', callback_data: 'menu_buy' }]);

  const text = `🛒 *${category.name}*\n\n📦 *Available Stock:* ${stock} vouchers\n\n💰 *Select Quantity:*`;
  await ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: { inline_keyboard: rows } }).catch(() => {});
  await db.setSession(userId, STATES.BUY_SELECT_QUANTITY, { categoryId, categoryName: category.name });
}

async function promptCustomQuantity(ctx, categoryId) {
  const userId = ctx.from.id;
  const category = await db.getCategory(categoryId);
  const stock = await db.getCategoryStock(categoryId);
  const customPrice = await db.getCustomPricePerUnit(categoryId);

  await ctx.editMessageText(
    `✏️ *Custom Quantity*\n\n*Category:* ${category.name}\n*Available Stock:* ${stock}${customPrice ? `\n*Price per unit:* ${formatPrice(customPrice.price_per_unit)}` : ''}\n\nType the quantity you want (max ${stock}):`,
    { parse_mode: 'Markdown', reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: `buy_cat_${categoryId}` }]] } }
  ).catch(() => {});

  await db.setSession(userId, STATES.BUY_CUSTOM_QUANTITY, {
    categoryId, categoryName: category.name, maxStock: stock,
    pricePerUnit: customPrice?.price_per_unit || null
  });
}

async function showPaymentPage(ctx, categoryId, quantity, totalPrice) {
  const userId = ctx.from.id;
  const category = await db.getCategory(categoryId);

  const text = `💳 *Payment Details*\n\n━━━━━━━━━━━━━━━━━\n🎟 *Category:* ${category?.name || 'Voucher'}\n📦 *Quantity:* ${quantity}\n💰 *Total Amount:* ${formatPrice(totalPrice)}\n━━━━━━━━━━━━━━━━━\n\n📲 Scan the QR code & pay *exactly* ${formatPrice(totalPrice)}\n\n⚠️ *Warning:* Fake payments or fraudulent behavior = *permanent ban*.`;

  // Try to delete old message
  try { if (ctx.callbackQuery) await ctx.deleteMessage(); } catch (e) {}

  const msg = await ctx.replyWithPhoto(QR_IMAGE, {
    caption: text,
    parse_mode: 'Markdown',
    reply_markup: {
      inline_keyboard: [
        [{ text: '✅ I Have Paid', callback_data: `buy_paid_${categoryId}_${quantity}_${totalPrice}` }],
        [{ text: '↩️ Back', callback_data: `buy_cat_${categoryId}` }]
      ]
    }
  });

  await db.setSession(userId, STATES.BUY_SELECT_QUANTITY, {
    lastMsgId: msg.message_id, categoryId, categoryName: category?.name, quantity, totalPrice
  });
}

async function askForScreenshot(ctx, categoryId, quantity, totalPrice) {
  const userId = ctx.from.id;
  const text = `📸 *Upload Payment Screenshot*\n\n✅ Great! Almost done.\n\nPlease upload your *payment screenshot* now.\n\n⚠️ *Warning:* Fake/fraudulent screenshots = *permanent ban & legal action*.`;

  await ctx.editMessageCaption(text, {
    parse_mode: 'Markdown',
    reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'menu_buy' }]] }
  }).catch(() => ctx.reply(text, { parse_mode: 'Markdown', reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'menu_buy' }]] } }));

  await db.setSession(userId, STATES.BUY_AWAITING_SCREENSHOT, {
    categoryId, quantity, totalPrice,
    categoryName: (await db.getCategory(categoryId))?.name
  });
}

async function handleScreenshotReceived(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  if (sess.state !== STATES.BUY_AWAITING_SCREENSHOT) return;

  const photoFileId = ctx.message?.photo?.[ctx.message.photo.length - 1]?.file_id;
  if (!photoFileId) {
    await ctx.reply('⚠️ Please send a *photo* of your payment screenshot.', { parse_mode: 'Markdown' });
    return;
  }

  await deleteUserMsg(ctx);
  const { categoryId, quantity, totalPrice, categoryName } = sess.data;

  const msg = await ctx.reply(
    `🔢 *Enter Transaction UTR / Reference ID*\n\nSend your *12-digit UTR number* or transaction reference ID.\n\n*Category:* ${categoryName}\n*Amount:* ${formatPrice(totalPrice)}\n\n⚠️ Submitting someone else's UTR = *immediate ban*.`,
    { parse_mode: 'Markdown', reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'menu_buy' }]] } }
  );

  await db.setSession(userId, STATES.BUY_AWAITING_UTR, {
    ...sess.data, screenshotFileId: photoFileId, lastMsgId: msg.message_id
  });
}

async function handleUTRReceived(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  if (sess.state !== STATES.BUY_AWAITING_UTR) return;

  const utr = ctx.message?.text?.trim();
  if (!utr || utr.length < 6) {
    await ctx.reply('⚠️ Please enter a valid UTR / transaction ID.', { parse_mode: 'Markdown' });
    return;
  }

  for (const pattern of ILLEGAL_PATTERNS) {
    if (pattern.test(utr)) {
      await db.tempBlockUser(userId, 'Suspicious UTR submission', 20);
      await deleteUserMsg(ctx);
      await ctx.reply('🚫 Suspicious activity detected. Restricted for 20 minutes.');
      await db.clearSession(userId);
      return;
    }
  }

  await deleteUserMsg(ctx);

  const existingUTR = await db.checkUTRUsed(utr);
  if (existingUTR) {
    await db.tempBlockUser(userId, 'Duplicate UTR submission', 30);
    const msg = await ctx.reply('🚫 This UTR has already been used. Restricted for 30 minutes.', { parse_mode: 'Markdown' });
    await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
    return;
  }

  const { categoryId, categoryName, quantity, totalPrice, screenshotFileId } = sess.data;

  // Check stock again before creating order
  const stock = await db.getCategoryStock(categoryId);
  if (stock < quantity) {
    const msg = await ctx.reply(`😔 *Out of Stock!*\n\nSorry, only ${stock} vouchers are available now.\n\nPlease contact support.`, {
      parse_mode: 'Markdown',
      reply_markup: { inline_keyboard: [[{ text: '🆘 Support', callback_data: 'menu_support' }]] }
    });
    await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
    return;
  }

  const orderId = generateOrderId();
  await db.createOrder(orderId, userId, categoryId, categoryName, quantity, totalPrice, screenshotFileId, utr);
  await db.logUTR(utr, orderId, userId);


  const successText = `✅ *Order Submitted Successfully!*\n\n━━━━━━━━━━━━━━━━━\n🧾 *Order ID:* \`${orderId}\`\n🎟 *Category:* ${categoryName}\n📦 *Quantity:* ${quantity}\n💰 *Amount:* ${formatPrice(totalPrice)}\n📅 *Date:* ${formatDate(new Date())}\n━━━━━━━━━━━━━━━━━\n\n⏳ Your order is being verified.\n\n🔁 *Recovery window: 2 hours only!*`;

  const msg = await ctx.reply(successText, {
    parse_mode: 'Markdown',
    reply_markup: { inline_keyboard: [[{ text: '🏠 Main Menu', callback_data: 'back_main' }]] }
  });
  // Delete old message after sending new one (prevents disappearing responses)
  if (sess.data.lastMsgId) await safeDelete(ctx, ctx.chat.id, sess.data.lastMsgId);
  await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });

  // Check if BharatPay auto-verify is enabled
  const bharatRes = await db.query("SELECT value FROM settings WHERE key = 'bharatpay_enabled'");
  const autoVerify = bharatRes.rows[0]?.value === 'true';

  if (autoVerify) {
    // Auto verify — skip manual admin notification
    await verifyWithBharatPay(ctx, orderId, utr, userId, categoryId, categoryName, quantity, totalPrice, screenshotFileId);
  } else {
    // Manual mode — notify admin
    await notifyAdmin(ctx, { orderId, userId, categoryName, quantity, totalPrice, screenshotFileId, utr });
  }
}

async function notifyAdmin(ctx, { orderId, userId, categoryName, quantity, totalPrice, screenshotFileId, utr }) {
  try {
    const user = await db.getUser(userId);
    const userName = user?.username ? `@${user.username}` : (user?.first_name || 'Unknown');

    const adminText = `🆕 *New Order Received*\n\n━━━━━━━━━━━━━━━━━\n🧾 *Order ID:* \`${orderId}\`\n👤 *User:* ${userName}\n🆔 *User ID:* \`${userId}\`\n🎟 *Category:* ${categoryName}\n📦 *Quantity:* ${quantity}\n💰 *Amount:* ${formatPrice(totalPrice)}\n🔑 *UTR:* \`${utr}\`\n━━━━━━━━━━━━━━━━━`;

    const adminMsg = await ctx.telegram.sendPhoto(ADMIN_ID, screenshotFileId, {
      caption: adminText,
      parse_mode: 'Markdown',
      reply_markup: {
        inline_keyboard: [
          [{ text: '✅ Accept & Deliver', callback_data: `admin_accept_${orderId}` }, { text: '❌ Reject', callback_data: `admin_reject_${orderId}` }],
          [{ text: '👤 View User', callback_data: `admin_view_user_${userId}` }]
        ]
      }
    });
    await db.setOrderAdminMsgId(orderId, adminMsg.message_id);
  } catch (err) {
    logger.error('Failed to notify admin: ' + err.message);
  }
}

async function verifyWithBharatPay(ctx, orderId, utr, userId, categoryId, categoryName, quantity, totalPrice, screenshotFileId) {
  try {
    const axios = require('axios');
    const merchantId = process.env.BHARATPAY_MERCHANT_ID;
    const apiKey = process.env.BHARATPAY_API_KEY;

    if (!merchantId || !apiKey) {
      logger.warn('BharatPay enabled but credentials not set — falling back to manual');
      await notifyAdmin(ctx, { orderId, userId, categoryName, quantity, totalPrice, screenshotFileId, utr });
      return;
    }

    const response = await axios.post('https://api.bharatpe.in/v1/transaction/verify', {
      merchantId, utr, amount: totalPrice
    }, {
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      timeout: 10000
    });

    if (response.data?.success && response.data?.transaction?.status === 'SUCCESS') {
      const { handleAdminAcceptOrder } = require('../admin/orderManage');
      await handleAdminAcceptOrder(ctx, orderId, true);
    } else {
      // Verification failed — fall back to manual
      logger.warn(`BharatPay verification failed for UTR ${utr} — sending to admin`);
      await notifyAdmin(ctx, { orderId, userId, categoryName, quantity, totalPrice, screenshotFileId, utr });
    }
  } catch (err) {
    logger.error('BharatPay verification error: ' + err.message);
    // On error, fall back to manual admin verification
    await notifyAdmin(ctx, { orderId, userId, categoryName, quantity, totalPrice, screenshotFileId, utr });
  }
}

module.exports = {
  showCategories, showQuantitySelection, promptCustomQuantity,
  showPaymentPage, askForScreenshot, handleScreenshotReceived, handleUTRReceived, notifyAdmin
};
