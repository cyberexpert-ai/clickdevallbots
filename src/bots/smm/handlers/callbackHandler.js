const db = require('../database/database');
const { checkAllChannels, getJoinKeyboard } = require('../middlewares/auth');
const { mainKb, showMain } = require('../commands/user/menu');
const { safeDelete } = require('../utils/helpers');
const { showCategories, showServicesByCategory, showServicesByPage, showServiceDetail, promptOrderLink, confirmOrder, showMyOrders, showOrderStatus } = require('../commands/user/services');
const { showMyAccount, showPointHistory, showPayHistory } = require('../commands/user/account');
const { showPointPrice, showBuyPoint, showPaymentMethod, showUPIPayment, showUSDTPayment, promptPaymentProof, showApplyCoupon, showClaimVoucher, submitPayment } = require('../commands/user/buypoint');
const { showStatistics, showDisclaimer, showReferEarn, showReferList, promptSupport, creditReferral } = require('../commands/user/misc');
const adm = require('../commands/admin/panel');
const notif = require('../commands/admin/notifications');

const ADMIN_ID = parseInt(process.env.SMM_ADMIN_ID) || 8004114088;

async function handleCallback(ctx) {
  const data = ctx.callbackQuery?.data;
  if (!data) return;
  const userId = ctx.from.id;
  const isAdmin = userId === ADMIN_ID;
  await ctx.answerCbQuery().catch(()=>{});

  if (data === 'noop') return;

  // ── CHANNEL VERIFY ────────────────────────────────────────────
  if (data === 'verify_join') {
    const { allJoined, notJoined } = await checkAllChannels(ctx);
    if (!allJoined) {
      await ctx.answerCbQuery('❌ Join ALL channels first!', { show_alert:true });
      try { await ctx.editMessageReplyMarkup(getJoinKeyboard(notJoined)); } catch(e) {}
      return;
    }
    await db.setChannelVerified(userId);
    const user = await db.getUser(userId);
    if (user?.referred_by_pending) {
      const referrer = await db.getUserByReferCode(user.referred_by_pending);
      if (referrer && referrer.telegram_id !== userId) await creditReferral(ctx, referrer.telegram_id, userId);
    }
    try { await ctx.deleteMessage(); } catch(e) {}
    return showMain(ctx);
  }

  // ── BACK MAIN ─────────────────────────────────────────────────
  if (data === 'back_main') {
    try { await ctx.deleteMessage(); } catch(e) {}
    await db.clearSession(userId);
    return showMain(ctx);
  }

  // ── SERVICES ──────────────────────────────────────────────────
  if (data === 'show_services') return showCategories(ctx);
  if (data.startsWith('svc_cat_') && !data.startsWith('svc_pg_')) return showServicesByCategory(ctx, data.replace('svc_cat_',''));
  if (data.startsWith('svc_pg_')) {
    const rest=data.replace('svc_pg_',''); const li=rest.lastIndexOf('_');
    return showServicesByPage(ctx, rest.substring(0,li), parseInt(rest.substring(li+1)));
  }
  if (data.startsWith('svc_detail_')) return showServiceDetail(ctx, data.replace('svc_detail_',''));
  if (data.startsWith('svc_order_')) return promptOrderLink(ctx, data.replace('svc_order_',''));
  if (data === 'order_confirm') return confirmOrder(ctx);
  if (data === 'my_orders') return showMyOrders(ctx);
  if (data.startsWith('order_status_')) return showOrderStatus(ctx, data.replace('order_status_',''));

  // ── ACCOUNT ───────────────────────────────────────────────────
  if (data === 'show_account') return showMyAccount(ctx);
  if (data === 'point_history') return showPointHistory(ctx);
  if (data === 'pay_history') return showPayHistory(ctx);

  // ── INFO ──────────────────────────────────────────────────────
  if (data === 'show_statistics') return showStatistics(ctx);
  if (data === 'show_disclaimer') return showDisclaimer(ctx);
  if (data === 'show_refer') return showReferEarn(ctx);
  if (data === 'refer_list') return showReferList(ctx);
  if (data === 'refer_copy') {
    const user = await db.getUser(userId);
    const link = `https://t.me/SocialBoosterProRoBot?start=ref_${user.refer_code}`;
    const sess = await db.getSession(userId);
    const oldId = sess.data.lastMsgId;
    const msg = await ctx.reply(`🔗 *Your Refer Link:*\n\n\`${link}\`\n\n_Tap to copy!_`, {
      parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{ text:'🔙 Back', callback_data:'show_refer' }]] }
    });
    if (oldId) await safeDelete(ctx, ctx.chat.id, oldId);
    await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });
    return;
  }
  if (data === 'show_support') return promptSupport(ctx);

  // ── POINTS / PAYMENT ──────────────────────────────────────────
  if (data === 'show_pointprice') return showPointPrice(ctx);
  if (data === 'show_buypoint') return showBuyPoint(ctx);
  if (data === 'apply_coupon') return showApplyCoupon(ctx);
  if (data === 'claim_voucher') return showClaimVoucher(ctx);
  if (data.startsWith('buy_pkg_')) return showPaymentMethod(ctx, data.replace('buy_pkg_',''));
  if (data.startsWith('pay_method_')) return showPaymentMethod(ctx, data.replace('pay_method_',''));
  if (data.startsWith('pay_upi_')) return showUPIPayment(ctx, data.replace('pay_upi_',''));
  if (data.startsWith('pay_usdt_')) return showUSDTPayment(ctx, data.replace('pay_usdt_',''));
  if (data.startsWith('confirm_upi_') || data.startsWith('confirm_usdt_')) {
    const method = data.startsWith('confirm_upi') ? 'UPI' : 'USDT';
    const parts = data.split('_'); const payId=parts[2]; const pkgIdx=parts[3];
    return promptPaymentProof(ctx, payId, pkgIdx, method);
  }
  if (data === 'submit_pay_no_txn') {
    // Skip UTR — submit with screenshot only
    const sess = await db.getSession(userId);
    return submitPayment(ctx, sess.data.screenshotId||null, null, sess.data.lastMsgId);
  }

  // ── ADMIN ─────────────────────────────────────────────────────
  if (!isAdmin) return;

  if (data === 'adm_back') return adm.showAdminPanel(ctx, true);

  // Payments
  if (data === 'adm_payments') return adm.showPayments(ctx);
  if (data.startsWith('adm_pay_list_')) return adm.showPaymentList(ctx, data.replace('adm_pay_list_',''));
  if (data.startsWith('adm_pay_detail_')) return adm.showPaymentDetail(ctx, data.replace('adm_pay_detail_',''));
  if (data.startsWith('adm_pay_approve_')) return adm.approvePayment(ctx, data.replace('adm_pay_approve_',''));
  if (data.startsWith('adm_pay_reject_')) return adm.promptRejectPayment(ctx, data.replace('adm_pay_reject_',''));
  if (data.startsWith('adm_pay_ss_')) {
    const p=await db.getPayment(data.replace('adm_pay_ss_',''));
    if(p?.screenshot_file_id) await ctx.replyWithPhoto(p.screenshot_file_id); return;
  }

  // Services
  if (data === 'adm_services') return adm.showServicesMenu(ctx);
  if (data === 'adm_sync_services') return adm.syncServices(ctx);
  if (data.startsWith('adm_svc_list_')) return adm.showServiceList(ctx, parseInt(data.replace('adm_svc_list_','')));

  // Users
  if (data === 'adm_users') return adm.showUsersMenu(ctx);
  if (data === 'adm_search_user') return adm.promptSearch(ctx);
  if (data === 'adm_vip_list') return adm.showVIPList(ctx);
  if (data === 'adm_top_users') return adm.showTopUsers(ctx);
  if (data.startsWith('adm_user_list_')) return adm.showUserList(ctx, parseInt(data.replace('adm_user_list_','')));
  if (data.startsWith('adm_user_orders_')) return adm.showUserOrders(ctx, parseInt(data.replace('adm_user_orders_','')));
  if (data.startsWith('adm_user_tx_')) return adm.showUserTxs(ctx, parseInt(data.replace('adm_user_tx_','')));
  if (data.startsWith('adm_user_')) return adm.showUserProfile(ctx, parseInt(data.replace('adm_user_','')), true);
  if (data.startsWith('adm_block_')) return adm.promptBlock(ctx, parseInt(data.replace('adm_block_','')));
  if (data.startsWith('adm_unblock_')) return adm.handleUnblock(ctx, parseInt(data.replace('adm_unblock_','')));
  if (data.startsWith('adm_temp_')) return adm.promptTempBlock(ctx, parseInt(data.replace('adm_temp_','')));
  if (data.startsWith('adm_freeze_')) return adm.handleFreeze(ctx, parseInt(data.replace('adm_freeze_','')));
  if (data.startsWith('adm_unfreeze_')) return adm.handleUnfreeze(ctx, parseInt(data.replace('adm_unfreeze_','')));
  if (data.startsWith('adm_vip_on_')) return adm.setVIP(ctx, parseInt(data.replace('adm_vip_on_','')), true);
  if (data.startsWith('adm_vip_off_')) return adm.setVIP(ctx, parseInt(data.replace('adm_vip_off_','')), false);
  if (data === 'adm_add_pts_prompt') return adm.promptAddPoints(ctx);
  if (data.startsWith('adm_addpts_user_')) return adm.promptAddPoints(ctx, parseInt(data.replace('adm_addpts_user_','')));
  if (data.startsWith('adm_msg_')) return adm.promptMsgUser(ctx, parseInt(data.replace('adm_msg_','')));

  // Broadcast
  if (data === 'adm_broadcast') return adm.showBroadcast(ctx);
  if (data === 'adm_bc_all') return adm.promptBroadcast(ctx, false);
  if (data === 'adm_bc_photo') return adm.promptBroadcast(ctx, true);
  if (data === 'adm_bc_user') return adm.promptMsgUser(ctx);

  // Settings
  if (data === 'adm_settings') return adm.showSettings(ctx);
  if (data.startsWith('adm_toggle_')) {
    const rest=data.replace('adm_toggle_',''); const li=rest.lastIndexOf('_');
    return adm.handleToggleSetting(ctx, rest.substring(0,li), rest.substring(li+1));
  }
  if (data.startsWith('adm_set_')) {
    const key=data.replace('adm_set_','');
    const labels={markup_percent:'Markup %',points_per_refer:'Points Per Refer',upi_id:'UPI ID',usdt_address:'USDT Wallet',usdt_network:'USDT Network',point_packages:'Point Packages (JSON)',maintenance_message:'Maintenance Message',disclaimer_text:'Disclaimer Text',smm_api_key:'SMM API Key',smm_api_url:'SMM API URL'};
    const msgId=await adm.promptSetValue(ctx,key,labels[key]||key);
    if(msgId) await db.setSession(ADMIN_ID,adm.S.ADM_SET_VALUE,{key,lastMsgId:msgId}); return;
  }

  if (data === 'adm_stats') return adm.showStats(ctx);
  if (data === 'adm_smm_balance') return adm.showSmmBalance(ctx);

  // Coupons
  if (data === 'adm_coupons') return adm.showCoupons(ctx);
  if (data === 'adm_coupon_create') return adm.promptCreateCoupon(ctx);
  if (data.startsWith('adm_coupon_tog_')) {
    const id=parseInt(data.replace('adm_coupon_tog_','')); const c=(await db.getAllCoupons()).find(x=>x.id===id);
    if(c){await db.toggleCoupon(id,!c.is_active);await ctx.answerCbQuery(`✅ ${!c.is_active?'Enabled':'Disabled'}!`);return adm.showCoupons(ctx);}
  }
  if (data.startsWith('adm_coupon_del_')) { await db.deleteCoupon(parseInt(data.replace('adm_coupon_del_',''))); await ctx.answerCbQuery('✅ Deleted!'); return adm.showCoupons(ctx); }

  // Vouchers (admin)
  if (data === 'adm_vouchers') return adm.showVouchers(ctx);
  if (data === 'adm_voucher_create') return adm.promptCreateVoucher(ctx);
  if (data.startsWith('adm_voucher_tog_')) {
    const id=parseInt(data.replace('adm_voucher_tog_','')); const v=(await db.getAllVoucherCodes()).find(x=>x.id===id);
    if(v){await db.toggleVoucherCode(id,!v.is_active);await ctx.answerCbQuery(`✅ ${!v.is_active?'Enabled':'Disabled'}!`);return adm.showVouchers(ctx);}
  }
  if (data.startsWith('adm_voucher_del_')) { await db.deleteVoucherCode(parseInt(data.replace('adm_voucher_del_',''))); await ctx.answerCbQuery('✅ Deleted!'); return adm.showVouchers(ctx); }

  // Support
  if (data === 'adm_support') return adm.showSupportTickets(ctx);
  if (data.startsWith('adm_ticket_reply_')) return adm.promptTicketReply(ctx, data.replace('adm_ticket_reply_',''));
  if (data.startsWith('adm_ticket_close_')) return adm.closeTicket(ctx, data.replace('adm_ticket_close_',''));
  if (data.startsWith('adm_ticket_')) return adm.showTicketDetail(ctx, data.replace('adm_ticket_',''));
  if (data.startsWith('adm_support_reply_')) return adm.promptTicketReply(ctx, data.replace('adm_support_reply_',''));
  if (data.startsWith('adm_support_close_')) return adm.closeTicket(ctx, data.replace('adm_support_close_',''));

  // Orders
  if (data === 'adm_orders') return adm.showOrders(ctx);
  if (data.startsWith('adm_ord_list_')) return adm.showOrderList(ctx, data.replace('adm_ord_list_',''));
  if (data === 'adm_ord_refresh') return adm.refreshAllOrders(ctx);

  // Notifications
  if (data === 'adm_send_notif') return notif.showNotificationMenu(ctx);
  if (data.startsWith('adm_notif_order_')) return notif.sendOrderNotification(ctx, data.replace('adm_notif_order_',''));
  if (data === 'adm_notif_manual') return notif.promptManualNotification(ctx);
  if (data === 'adm_notif_random') return notif.promptRandomCount(ctx);
  if (data.startsWith('adm_notif_send_random_')) return notif.sendRandomNotifications(ctx, parseInt(data.replace('adm_notif_send_random_','')));
// ── BOT BUILDER (user) ──────────────────────────────────────────────
  if (data === 'show_botbuilder') { const ub=require('../../../botbuilder/userbot'),db2=require('../database/database'); return ub.showBotBuilder(ctx,'smm',db2); }
  if (data.startsWith('bb_menu_')) { const ub=require('../../../botbuilder/userbot'),db2=require('../database/database'); return ub.showBotBuilder(ctx,data.replace('bb_menu_',''),db2); }
  if (data.startsWith('bb_howto_')) { const ub=require('../../../botbuilder/userbot'),db2=require('../database/database'); return ub.showHowItWorks(ctx,data.replace('bb_howto_',''),db2); }
  if (data.startsWith('bb_start_')) { const ub=require('../../../botbuilder/userbot'),db2=require('../database/database'); return ub.promptBotToken(ctx,data.replace('bb_start_',''),db2); }
  if (data.startsWith('bb_plans_')) { const ub=require('../../../botbuilder/userbot'),db2=require('../database/database'); return ub.showPlans(ctx,data.replace('bb_plans_',''),db2); }
  if (data.startsWith('bb_buy_')) { const ub=require('../../../botbuilder/userbot'),db2=require('../database/database');const parts=data.replace('bb_buy_','').split('_');return ub.handleBuyPlan(ctx,parts[0],parts[1],db2,ADMIN_ID); }
  if (data.startsWith('bb_paid_')) { const ub=require('../../../botbuilder/userbot'),db2=require('../database/database');const parts=data.replace('bb_paid_','').split('_');return ub.handlePaidNotify(ctx,parts[0],parts[1],db2,ADMIN_ID); }
  if (data.startsWith('bb_set_main_')) { const ub=require('../../../botbuilder/userbot'),db2=require('../database/database'); return ub.promptSetChannel(ctx,data.replace('bb_set_main_',''),'main',db2); }
  if (data.startsWith('bb_set_order_')) { const ub=require('../../../botbuilder/userbot'),db2=require('../database/database'); return ub.promptSetChannel(ctx,data.replace('bb_set_order_',''),'order',db2); }
  if (data.startsWith('bb_set_markup_')) { const ub=require('../../../botbuilder/userbot'),db2=require('../database/database'); return ub.promptSetMarkup(ctx,data.replace('bb_set_markup_',''),db2); }
  if (data.startsWith('bb_disconnect_')) { const ub=require('../../../botbuilder/userbot'),db2=require('../database/database'); return ub.disconnectBot(ctx,data.replace('bb_disconnect_',''),db2); }
  // Admin bot builder
  if (!isAdmin) return;
  if (data.startsWith('bb_adm_activate_')) { const ub=require('../../../botbuilder/userbot'),db2=require('../database/database');const parts=data.replace('bb_adm_activate_','').split('_');return ub.adminActivateBot(ctx,parts[0],parts[1],db2); }
  if (data === 'adm_botbuilder') { const ub=require('../../../botbuilder/userbot'),db2=require('../database/database'); return ub.showAdminBotBuilder(ctx,'smm',db2,ADMIN_ID); }
  if (data.startsWith('bb_adm_plans_')) { const ub=require('../../../botbuilder/userbot'),db2=require('../database/database'); return ub.showAdminPlans(ctx,data.replace('bb_adm_plans_',''),db2,ADMIN_ID); }
  if (data.startsWith('bb_adm_bots_')) { const ub=require('../../../botbuilder/userbot'),db2=require('../database/database');const rest=data.replace('bb_adm_bots_','');const li=rest.lastIndexOf('_');return ub.showAdminUserBots(ctx,rest.substring(0,li),db2,ADMIN_ID,parseInt(rest.substring(li+1))); }
  if (data.startsWith('bb_adm_add_plan_')) { const ub=require('../../../botbuilder/userbot'),db2=require('../database/database'); return ub.promptAddPlan(ctx,data.replace('bb_adm_add_plan_',''),db2,ADMIN_ID); }
  if (data.startsWith('bb_adm_del_plan_')) { const bbDB=require('../../../database/botbuilder');const rest=data.replace('bb_adm_del_plan_','');const li=rest.lastIndexOf('_');const planId=rest.substring(0,li);const parentBot=rest.substring(li+1);await bbDB.deletePlan(parseInt(planId));await ctx.answerCbQuery('✅ Deleted!');const ub=require('../../../botbuilder/userbot'),db2=require('../database/database');return ub.showAdminPlans(ctx,parentBot,db2,ADMIN_ID); }
}
module.exports = { handleCallback };
