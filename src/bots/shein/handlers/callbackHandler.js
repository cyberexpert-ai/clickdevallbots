const db = require('../database/database');
const { ADMIN_ID, CHANNELS } = require('../utils/constants');
const { checkChannels, getJoinMessage, getJoinKeyboard } = require('../middlewares/channelCheck');

// User commands
const { showMainMenu } = require('../commands/user/index');
const { showCategories, showQuantitySelection, promptCustomQuantity, showPaymentPage, askForScreenshot } = require('../commands/user/buyVoucher');
const { showMyOrders, showOrderDetail } = require('../commands/user/myOrders');
const { showRecoverPage } = require('../commands/user/recoverVoucher');
const { showSupport, showDisclaimer } = require('../commands/user/support');

// Admin commands
const { showAdminPanel } = require('../commands/admin/index');
const { showCategoryMenu, promptAddCategory, promptRenameCategory, handleToggleCategory, handleDeleteCategory, confirmDeleteCategory } = require('../commands/admin/category');
const { showVoucherMenu, showVoucherCategoryPanel, promptAddSingleVoucher, promptAddBulkVouchers, showVoucherList, handleDeleteAllVouchers, confirmDeleteAllVouchers } = require('../commands/admin/voucher');
const { showPriceMenu, showCategoryPrices, promptAddPriceTier, promptSetCustomPrice, showDeleteTierMenu, handleDeleteTier } = require('../commands/admin/price');
const { showUserManageMenu, promptSearchUser, showUserProfile, promptBlockUser, handleUnblockUser, promptTempBlock, showUserOrders, handleResetVerification, showUserList } = require('../commands/admin/userManage');
const { showOrdersMenu, showOrdersByStatus, showOrderDetail: showAdminOrderDetail, handleAdminAcceptOrder, promptRejectOrder, handleForceDeliver } = require('../commands/admin/orderManage');
const { showBroadcastMenu, promptBroadcast, promptMessageUser, showDeleteBroadcastMenu, handleDeleteBroadcast } = require('../commands/admin/broadcast');
const { showDiscountMenu, promptCreateDiscount, showDeleteDiscountMenu, handleDeleteDiscount, showToggleDiscountMenu, handleToggleDiscount } = require('../commands/admin/discount');
const { showStats } = require('../commands/admin/stats');
const { showSecurityPanel, handleToggleBharatPay, handleToggleMaintenance, showDuplicateUTRs, handleExpireOldRecoveries, showAdminSettings } = require('../commands/admin/security');
const { promptRecoveryResponse, promptRecoveryReject } = require('../commands/admin/recoveryManage');

async function handleCallback(ctx) {
  const data = ctx.callbackQuery?.data;
  if (!data) return;
  const userId = ctx.from.id;
  const isAdmin = userId === ADMIN_ID;

  // Always answer callback query to remove loading state
  await ctx.answerCbQuery().catch(() => {});

  // Maintenance mode
  if (!isAdmin) {
    const maintRes = await db.query("SELECT value FROM settings WHERE key = 'maintenance_mode'");
    if (maintRes.rows[0]?.value === 'true') {
      return ctx.editMessageText('🔧 Bot is under maintenance. Please try again later.').catch(() => {});
    }
  }

  // ─── CHANNEL VERIFY ──────────────────────────────────────────
  if (data === 'verify_channels') {
    const { allJoined } = await checkChannels(ctx);
    if (!allJoined) {
      await ctx.answerCbQuery('❌ Please join both channels first!', { show_alert: true });
      return;
    }
    await db.setUserVerified(userId, true);
    const msg = ctx.callbackQuery.message;
    try {
      await ctx.editMessageText(
        `🎯 *Welcome to Shein Voucher Hub!*\n\n🚀 Get exclusive Shein vouchers at the best prices!\n\n📌 Choose an option below:`,
        {
          parse_mode: 'Markdown',
          reply_markup: {
            inline_keyboard: [
              [{ text: '🛒 Buy Voucher', callback_data: 'menu_buy' }],
              [{ text: '🔁 Recover Vouchers', callback_data: 'menu_recover' }, { text: '📦 My Orders', callback_data: 'menu_orders' }],
              [{ text: '📜 Disclaimer', callback_data: 'menu_disclaimer' }, { text: '🆘 Support', callback_data: 'menu_support' }]
            ]
          }
        }
      );
    } catch (e) {}
    return;
  }

  // ─── CHANNEL CHECK (non-admin every action) ───────────────────
  if (!isAdmin) {
    const user = await db.getUser(userId);
    if (user?.is_verified) {
      const { allJoined } = await checkChannels(ctx);
      if (!allJoined) {
        await db.setUserVerified(userId, false);
        await ctx.editMessageText(getJoinMessage(), {
          parse_mode: 'Markdown',
          reply_markup: getJoinKeyboard()
        }).catch(() =>
          ctx.reply(getJoinMessage(), { parse_mode: 'Markdown', reply_markup: getJoinKeyboard() })
        );
        return;
      }
    }
  }

  // ─── MAIN MENU ───────────────────────────────────────────────
  if (data === 'back_main') return showMainMenu(ctx, true);

  // ─── USER MENU ITEMS ─────────────────────────────────────────
  if (data === 'menu_buy') return showCategories(ctx);
  if (data === 'menu_recover') return showRecoverPage(ctx);
  if (data === 'menu_orders') return showMyOrders(ctx);
  if (data === 'menu_disclaimer') return showDisclaimer(ctx);
  if (data === 'menu_support') return showSupport(ctx);

  // Out of stock
  if (data.startsWith('out_of_stock_')) {
    await ctx.answerCbQuery('😔 Out of stock!', { show_alert: true });
    return;
  }

  // Buy flow
  if (data.startsWith('buy_cat_')) {
    const catId = parseInt(data.replace('buy_cat_', ''));
    return showQuantitySelection(ctx, catId);
  }
  if (data.startsWith('buy_qty_')) {
    const parts = data.replace('buy_qty_', '').split('_');
    const catId = parseInt(parts[0]), qty = parseInt(parts[1]), price = parseFloat(parts[2]);
    return showPaymentPage(ctx, catId, qty, price);
  }
  if (data.startsWith('buy_custom_')) {
    const catId = parseInt(data.replace('buy_custom_', ''));
    return promptCustomQuantity(ctx, catId);
  }
  if (data.startsWith('buy_paid_')) {
    const parts = data.replace('buy_paid_', '').split('_');
    const catId = parseInt(parts[0]), qty = parseInt(parts[1]), price = parseFloat(parts[2]);
    return askForScreenshot(ctx, catId, qty, price);
  }

  // My orders
  if (data.startsWith('view_order_')) {
    const orderId = data.replace('view_order_', '');
    return showOrderDetail(ctx, orderId);
  }

  // ─── ADMIN PANEL ─────────────────────────────────────────────
  if (!isAdmin) return;

  if (data === 'admin_back') return showAdminPanel(ctx, true);
  if (data === 'admin_categories') return showCategoryMenu(ctx);
  if (data === 'admin_vouchers') return showVoucherMenu(ctx);
  if (data === 'admin_prices') return showPriceMenu(ctx);
  if (data === 'admin_orders') return showOrdersMenu(ctx);
  if (data === 'admin_users') return showUserManageMenu(ctx);
  if (data === 'admin_broadcast_menu') return showBroadcastMenu(ctx);
  if (data === 'admin_discounts') return showDiscountMenu(ctx);
  if (data === 'admin_stats') return showStats(ctx);
  if (data === 'admin_security') return showSecurityPanel(ctx);
  if (data === 'admin_settings') return showAdminSettings(ctx);

  // Categories
  if (data === 'admin_cat_add') return promptAddCategory(ctx);
  if (data.startsWith('admin_cat_edit_')) return promptRenameCategory(ctx, parseInt(data.split('_').pop()));
  if (data.startsWith('admin_cat_toggle_')) return handleToggleCategory(ctx, parseInt(data.split('_').pop()));
  if (data.startsWith('admin_cat_del_confirm_')) return confirmDeleteCategory(ctx, parseInt(data.split('_').pop()));
  if (data.startsWith('admin_cat_del_')) return handleDeleteCategory(ctx, parseInt(data.split('_').pop()));

  // Vouchers
  if (data.startsWith('admin_vouch_cat_')) return showVoucherCategoryPanel(ctx, parseInt(data.split('_').pop()));
  if (data.startsWith('admin_vouch_add_single_')) return promptAddSingleVoucher(ctx, parseInt(data.split('_').pop()));
  if (data.startsWith('admin_vouch_add_bulk_')) return promptAddBulkVouchers(ctx, parseInt(data.split('_').pop()));
  if (data.startsWith('admin_vouch_list_')) return showVoucherList(ctx, parseInt(data.split('_').pop()));
  if (data.startsWith('admin_vouch_del_confirm_')) return confirmDeleteAllVouchers(ctx, parseInt(data.split('_').pop()));
  if (data.startsWith('admin_vouch_del_all_')) return handleDeleteAllVouchers(ctx, parseInt(data.split('_').pop()));

  // Prices
  if (data.startsWith('admin_price_cat_')) return showCategoryPrices(ctx, parseInt(data.split('_').pop()));
  if (data.startsWith('admin_price_add_')) return promptAddPriceTier(ctx, parseInt(data.split('_').pop()));
  if (data.startsWith('admin_price_custom_')) return promptSetCustomPrice(ctx, parseInt(data.split('_').pop()));
  if (data.startsWith('admin_price_del_menu_')) return showDeleteTierMenu(ctx, parseInt(data.split('_').pop()));
  if (data.startsWith('admin_price_del_') && !data.includes('menu')) {
    const parts = data.replace('admin_price_del_', '').split('_');
    return handleDeleteTier(ctx, parseInt(parts[0]), parseInt(parts[1]));
  }

  // Orders
  if (data.startsWith('admin_orders_pending_')) return showOrdersByStatus(ctx, 'PENDING', parseInt(data.split('_').pop()));
  if (data.startsWith('admin_orders_accepted_')) return showOrdersByStatus(ctx, 'ACCEPTED', parseInt(data.split('_').pop()));
  if (data.startsWith('admin_orders_rejected_')) return showOrdersByStatus(ctx, 'REJECTED', parseInt(data.split('_').pop()));
  if (data.startsWith('admin_order_detail_')) return showAdminOrderDetail(ctx, data.replace('admin_order_detail_', ''));
  if (data.startsWith('admin_accept_')) return handleAdminAcceptOrder(ctx, data.replace('admin_accept_', ''));
  if (data.startsWith('admin_reject_')) return promptRejectOrder(ctx, data.replace('admin_reject_', ''));
  if (data.startsWith('admin_force_deliver_')) return handleForceDeliver(ctx, data.replace('admin_force_deliver_', ''));

  // Users
  if (data === 'admin_user_search') return promptSearchUser(ctx);
  if (data === 'admin_user_block') return ctx.editMessageText('🚫 Send the User ID to block:', { reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'admin_users' }]] } }).then(() => db.setSession(ADMIN_ID, 'ADMIN_SEARCH_USER', { action: 'block', lastMsgId: ctx.callbackQuery.message.message_id }));
  if (data === 'admin_user_unblock') return ctx.editMessageText('✅ Send the User ID to unblock:', { reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'admin_users' }]] } }).then(() => db.setSession(ADMIN_ID, 'ADMIN_UNBLOCK_DIRECT', { lastMsgId: ctx.callbackQuery.message.message_id }));
  if (data.startsWith('admin_user_list_')) return showUserList(ctx, parseInt(data.split('_').pop()));
  if (data.startsWith('admin_view_user_')) return showUserProfile(ctx, parseInt(data.replace('admin_view_user_', '')), true);
  if (data.startsWith('admin_block_prompt_')) return promptBlockUser(ctx, parseInt(data.replace('admin_block_prompt_', '')));
  if (data.startsWith('admin_unblock_confirm_')) return handleUnblockUser(ctx, parseInt(data.replace('admin_unblock_confirm_', '')));
  if (data.startsWith('admin_temp_block_')) return promptTempBlock(ctx, parseInt(data.replace('admin_temp_block_', '')));
  if (data.startsWith('admin_reset_ver_')) return handleResetVerification(ctx, parseInt(data.replace('admin_reset_ver_', '')));
  if (data.startsWith('admin_user_orders_')) return showUserOrders(ctx, parseInt(data.replace('admin_user_orders_', '')));

  // Broadcast
  if (data === 'admin_broadcast_all') return promptBroadcast(ctx, false);
  if (data === 'admin_broadcast_photo') return promptBroadcast(ctx, true);
  if (data === 'admin_msg_user_prompt') return promptMessageUser(ctx);
  if (data.startsWith('admin_reply_user_')) return promptMessageUser(ctx, parseInt(data.replace('admin_reply_user_', '')));
  if (data === 'admin_broadcast_del_menu') return showDeleteBroadcastMenu(ctx);
  if (data.startsWith('admin_broadcast_del_')) return handleDeleteBroadcast(ctx, parseInt(data.replace('admin_broadcast_del_', '')));

  // Discounts
  if (data === 'admin_disc_create') return promptCreateDiscount(ctx);
  if (data === 'admin_disc_del_menu') return showDeleteDiscountMenu(ctx);
  if (data.startsWith('admin_disc_del_')) return handleDeleteDiscount(ctx, parseInt(data.replace('admin_disc_del_', '')));
  if (data === 'admin_disc_toggle_menu') return showToggleDiscountMenu(ctx);
  if (data.startsWith('admin_disc_tog_')) {
    const parts = data.replace('admin_disc_tog_', '').split('_');
    return handleToggleDiscount(ctx, parseInt(parts[0]), parts[1]);
  }

  // Security
  if (data.startsWith('admin_toggle_bharatpay_')) return handleToggleBharatPay(ctx, data.split('_').pop());
  if (data.startsWith('admin_toggle_maint_')) return handleToggleMaintenance(ctx, data.split('_').pop());
  if (data === 'admin_check_utrs') return showDuplicateUTRs(ctx);
  if (data === 'admin_expire_recoveries') return handleExpireOldRecoveries(ctx);

  // Recovery responses
  if (data.startsWith('admin_recovery_send_')) {
    const parts = data.replace('admin_recovery_send_', '').split('_');
    const orderId = parts.slice(0, -1).join('_'), userId2 = parseInt(parts.pop());
    return promptRecoveryResponse(ctx, orderId, userId2);
  }
  if (data.startsWith('admin_recovery_reject_')) {
    const parts = data.replace('admin_recovery_reject_', '').split('_');
    const orderId = parts.slice(0, -1).join('_'), userId2 = parseInt(parts.pop());
    return promptRecoveryReject(ctx, orderId, userId2);
  }

  // Admin block from support
  if (data.startsWith('admin_block_')) {
    const targetId = parseInt(data.replace('admin_block_', ''));
    return promptBlockUser(ctx, targetId);
  }
  // ── NOTIFICATIONS ────────────────────────────────────────────────────────
  if (data === 'adm_notif_menu') { const adm=require('../commands/admin/index'); if(adm.showNotifMenu) return adm.showNotifMenu(ctx); }
  if (data === 'adm_notif_manual') { const adm=require('../commands/admin/index'); if(adm.promptManualNotif) return adm.promptManualNotif(ctx); }
  if (data && data.startsWith('adm_notif_rand_')) { const count=data.replace('adm_notif_rand_',''); const adm=require('../commands/admin/index'); if(adm.sendRandomNotif) return adm.sendRandomNotif(ctx,count); }
}

module.exports = { handleCallback };
