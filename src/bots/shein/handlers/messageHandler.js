const db = require('../database/database');
const { STATES, ADMIN_ID } = require('../utils/constants');
const { deleteUserMsg } = require('../utils/helpers');

// User flows
const { handleScreenshotReceived, handleUTRReceived } = require('../commands/user/buyVoucher');
const { handleRecoveryInput } = require('../commands/user/recoverVoucher');
const { handleSupportMessage } = require('../commands/user/support');

// Admin flows
const { handleAddCategoryInput, handleRenameCategoryInput } = require('../commands/admin/category');
const { handleSingleVoucherInput, handleBulkVoucherInput } = require('../commands/admin/voucher');
const { handlePriceTierInput, handleCustomPriceInput } = require('../commands/admin/price');
const { handleBlockReasonInput, handleTempBlockInput, handleSearchUserInput } = require('../commands/admin/userManage');
const { handleBroadcastInput, handleMsgUserIdInput, handleMsgUserTextInput } = require('../commands/admin/broadcast');
const { handleCreateDiscountInput } = require('../commands/admin/discount');
const { handleRejectReasonInput } = require('../commands/admin/orderManage');
const { handleRecoveryResponseInput, handleRecoveryRejectInput } = require('../commands/admin/recoveryManage');

// User menu text commands (reply keyboard)
const MENU_TEXT_MAP = {
  '🛒 Buy Voucher': 'menu_buy',
  '🔁 Recover Vouchers': 'menu_recover',
  '📦 My Orders': 'menu_orders',
  '🆘 Support': 'menu_support',
  '📜 Disclaimer': 'menu_disclaimer'
};

async function handleMessage(ctx) {
  if (!ctx.message || !ctx.from) return;

  const userId = ctx.from.id;
  const msgText = ctx.message?.text || '';

  // Maintenance mode check (skip admin)
  if (userId !== ADMIN_ID) {
    const maintRes = await db.query("SELECT value FROM settings WHERE key = 'maintenance_mode'");
    if (maintRes.rows[0]?.value === 'true') {
      try { await ctx.deleteMessage(); } catch (e) {}
      await ctx.reply('🔧 Bot is under maintenance. Please try again later.');
      return;
    }
  }

  const sess = await db.getSession(userId);
  const state = sess.state;

  // ─── REPLY KEYBOARD MENU BUTTONS (user) ──────────────────────
  if (userId !== ADMIN_ID && MENU_TEXT_MAP[msgText]) {
    try { await ctx.deleteMessage(); } catch (e) {}
    // Simulate a callback for the menu item
    const action = MENU_TEXT_MAP[msgText];
    const { showCategories } = require('../commands/user/buyVoucher');
    const { showMyOrders } = require('../commands/user/myOrders');
    const { showRecoverPage } = require('../commands/user/recoverVoucher');
    const { showSupport, showDisclaimer } = require('../commands/user/support');

    await db.clearSession(userId);

    if (action === 'menu_buy') return showCategories(ctx);
    if (action === 'menu_recover') return showRecoverPage(ctx);
    if (action === 'menu_orders') return showMyOrders(ctx);
    if (action === 'menu_support') return showSupport(ctx);
    if (action === 'menu_disclaimer') return showDisclaimer(ctx);
    return;
  }

  // ─── ADMIN STATES ─────────────────────────────────────────────
  if (userId === ADMIN_ID) {
    if (state === STATES.ADMIN_ADD_CATEGORY_NAME) return handleAddCategoryInput(ctx);
    if (state === STATES.ADMIN_RENAME_CATEGORY) return handleRenameCategoryInput(ctx);
    if (state === STATES.ADMIN_ADD_VOUCHER_SINGLE) return handleSingleVoucherInput(ctx);
    if (state === STATES.ADMIN_ADD_VOUCHER_BULK) return handleBulkVoucherInput(ctx);
    if (state === STATES.ADMIN_SET_PRICE_QTY) return handlePriceTierInput(ctx);
    if (state === STATES.ADMIN_SET_CUSTOM_PRICE) return handleCustomPriceInput(ctx);
    if (state === STATES.ADMIN_BLOCK_REASON) return handleBlockReasonInput(ctx);
    if (state === STATES.ADMIN_TEMP_BLOCK_DURATION) return handleTempBlockInput(ctx);
    if (state === 'ADMIN_SEARCH_USER') return handleSearchUserInput(ctx);
    if (state === STATES.ADMIN_BROADCAST_MSG || state === STATES.ADMIN_BROADCAST_PHOTO) return handleBroadcastInput(ctx);
    if (state === STATES.ADMIN_MSG_USER_ID) return handleMsgUserIdInput(ctx);
    if (state === STATES.ADMIN_MSG_USER_TEXT) return handleMsgUserTextInput(ctx);
    if (state === STATES.ADMIN_DISCOUNT_CODE) return handleCreateDiscountInput(ctx);
    if (state === STATES.ADMIN_REJECT_ORDER_REASON) return handleRejectReasonInput(ctx);
    if (state === STATES.ADMIN_RECOVERY_RESP_TEXT) return handleRecoveryResponseInput(ctx);
    if (state === STATES.ADMIN_RECOVERY_REJECT_REASON) return handleRecoveryRejectInput(ctx);
  }

  // ─── USER STATES ──────────────────────────────────────────────
  if (state === STATES.BUY_AWAITING_SCREENSHOT) return handleScreenshotReceived(ctx);
  if (state === STATES.BUY_AWAITING_UTR) return handleUTRReceived(ctx);
  if (state === STATES.BUY_CUSTOM_QUANTITY) return handleCustomQuantityInput(ctx, sess);
  if (state === STATES.RECOVER_AWAITING_ID) return handleRecoveryInput(ctx);
  if (state === STATES.SUPPORT_AWAITING_MSG) return handleSupportMessage(ctx);

  // ─── UNHANDLED ────────────────────────────────────────────────
  if (userId !== ADMIN_ID && state === 'IDLE') {
    try { await ctx.deleteMessage(); } catch (e) {}
    const msg = await ctx.reply(
      `❓ Please use the menu buttons below or send /start to restart.`,
      { reply_markup: { inline_keyboard: [[{ text: '🏠 Main Menu', callback_data: 'back_main' }]] } }
    );
    setTimeout(async () => {
      try { await ctx.telegram.deleteMessage(ctx.chat.id, msg.message_id); } catch (e) {}
    }, 4000);
  }
}

async function handleCustomQuantityInput(ctx, sess) {
  const qty = parseInt(ctx.message?.text?.trim());
  try { await ctx.deleteMessage(); } catch (e) {}

  const { categoryId, categoryName, maxStock, pricePerUnit } = sess.data;

  if (isNaN(qty) || qty < 1) {
    return ctx.reply('⚠️ Please enter a valid quantity (minimum 1).');
  }
  if (qty > maxStock) {
    return ctx.reply(`⚠️ Only *${maxStock}* vouchers available. Please enter a lower quantity.`, { parse_mode: 'Markdown' });
  }

  let totalPrice = null;
  if (pricePerUnit) {
    totalPrice = Math.ceil(parseFloat(pricePerUnit) * qty);
  } else {
    totalPrice = await db.getPrice(categoryId, qty);
  }

  if (!totalPrice) {
    return ctx.reply(`⚠️ Price not set for this quantity. Contact admin.`, {
      parse_mode: 'Markdown',
      reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: `buy_cat_${categoryId}` }]] }
    });
  }

  const { showPaymentPage } = require('../commands/user/buyVoucher');
  await showPaymentPage(ctx, categoryId, qty, totalPrice);
}

module.exports = { handleMessage };
