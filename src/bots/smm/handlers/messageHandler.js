const db = require('../database/database');
const { delUserMsg } = require('../utils/helpers');
const ADMIN_ID = parseInt(process.env.SMM_ADMIN_ID) || 8004114088;

const { showCategories } = require('../commands/user/services');
const { showMyAccount } = require('../commands/user/account');
const { showPointPrice, showBuyPoint, handlePaymentScreenshot, handlePaymentTxnId, handleCouponInput, handleVoucherInput } = require('../commands/user/buypoint');
const { showStatistics, showDisclaimer, showReferEarn, promptSupport, handleSupportMessage } = require('../commands/user/misc');
const { handleOrderLink, handleOrderQty } = require('../commands/user/services');
const adm = require('../commands/admin/panel');
const notif = require('../commands/admin/notifications');

const MENU_MAP = {
  '🛒 Get Service':   async (ctx) => { await db.clearSession(ctx.from.id); return showCategories(ctx); },
  '👤 My Account':   async (ctx) => { await db.clearSession(ctx.from.id); return showMyAccount(ctx); },
  '📊 Statistics':   async (ctx) => { await db.clearSession(ctx.from.id); return showStatistics(ctx); },
  '📜 Disclaimer':   async (ctx) => { await db.clearSession(ctx.from.id); return showDisclaimer(ctx); },
  '💰 Point Price':  async (ctx) => { await db.clearSession(ctx.from.id); return showPointPrice(ctx); },
  '💳 Buy Point':    async (ctx) => { await db.clearSession(ctx.from.id); return showBuyPoint(ctx); },
  '👥 Refer & Earn': async (ctx) => { await db.clearSession(ctx.from.id); return showReferEarn(ctx); },
  '🤖 Bot Builder': async(ctx)=>{await db.clearSession(ctx.from.id);const ub=require('../../../botbuilder/userbot');return ub.showBotBuilder(ctx,'smm',db);},
  '🆘 Support':      async (ctx) => { await db.clearSession(ctx.from.id); return promptSupport(ctx); },
};

async function handleMessage(ctx) {
  if (!ctx.message || !ctx.from) return;
  const userId = ctx.from.id;
  const isAdmin = userId === ADMIN_ID;
  const msgText = ctx.message?.text || '';
  const sess = await db.getSession(userId);

  // Reply keyboard menu — delete user msg, show new screen
  if (!isAdmin && MENU_MAP[msgText]) {
    await delUserMsg(ctx);
    return MENU_MAP[msgText](ctx);
  }

  // Admin states
  if (isAdmin) {
    if (adm.STATES_MAP[sess.state]) return adm.STATES_MAP[sess.state](ctx);
    if (sess.state === 'ADM_MANUAL_NOTIF') return notif.handleManualNotifInput(ctx);
  }

  // User states — always delete user message
  if (!isAdmin) {
    if (sess.state === 'ORDER_ENTER_LINK')         { await delUserMsg(ctx); return handleOrderLink(ctx); }
    if (sess.state === 'ORDER_ENTER_QTY')          { await delUserMsg(ctx); return handleOrderQty(ctx); }
    if (sess.state === 'SUPPORT_MESSAGE')          { await delUserMsg(ctx); return handleSupportMessage(ctx); }
    if (sess.state === 'PAYMENT_PROOF_SCREENSHOT') { await delUserMsg(ctx); return handlePaymentScreenshot(ctx); }
    if (sess.state === 'PAYMENT_PROOF_TXN')        { await delUserMsg(ctx); return handlePaymentTxnId(ctx); }
    if (sess.state === 'ENTER_COUPON')             { await delUserMsg(ctx); return handleCouponInput(ctx); }
    if (sess.state === 'ENTER_VOUCHER')            { await delUserMsg(ctx); return handleVoucherInput(ctx); }
  }

  // Idle fallback
  // ── BOT BUILDER STATES ───────────────────────────────────────────────────
  if (!isAdmin && sess.state && sess.state.startsWith('BB_TOKEN_')) {
    await delUserMsg(ctx);
    const ub=require('../../../botbuilder/userbot'),db2=require('../database/database');
    return ub.handleTokenInput(ctx,sess.state.replace('BB_TOKEN_','').toLowerCase(),db2);
  }
  if (!isAdmin && sess.state && sess.state.startsWith('BB_CH_MAIN_')) {
    await delUserMsg(ctx);
    const ub=require('../../../botbuilder/userbot'),db2=require('../database/database');
    return ub.handleSetChannel(ctx,db2);
  }
  if (!isAdmin && sess.state && sess.state.startsWith('BB_CH_ORDER_')) {
    await delUserMsg(ctx);
    const ub=require('../../../botbuilder/userbot'),db2=require('../database/database');
    return ub.handleSetChannel(ctx,db2);
  }
  if (!isAdmin && sess.state && sess.state.startsWith('BB_MARKUP_')) {
    await delUserMsg(ctx);
    const ub=require('../../../botbuilder/userbot'),db2=require('../database/database');
    return ub.handleSetMarkup(ctx,db2);
  }
  if (isAdmin && sess.state && sess.state.startsWith('BB_ADM_ADD_PLAN_')) {
    const ub=require('../../../botbuilder/userbot'),db2=require('../database/database');
    return ub.handleAddPlanInput(ctx,sess.state.replace('BB_ADM_ADD_PLAN_','').toLowerCase(),db2,ADMIN_ID);
  }

  if (!isAdmin && sess.state === 'IDLE') {
    await delUserMsg(ctx);
    const hint = await ctx.reply('❓ Use menu buttons or /start.', {
      reply_markup:{ inline_keyboard:[[{ text:'🏠 Menu', callback_data:'back_main' }]] }
    });
    setTimeout(async()=>{ try{await ctx.telegram.deleteMessage(ctx.chat.id,hint.message_id);}catch(e){} }, 4000);
  }
}

module.exports = { handleMessage };
