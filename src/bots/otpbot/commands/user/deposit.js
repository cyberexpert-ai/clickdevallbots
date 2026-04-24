const db  = require('../../database/database');
const { safeDelete, genPayId, fmtAmt, getUserName } = require('../../utils/helpers');
const { mainKb } = require('./menu');
const ADMIN_ID = parseInt(process.env.OTP_ADMIN_ID) || 8004114088;

// ── DEPOSIT MENU ──────────────────────────────────────────────────────────────
async function showDeposit(ctx) {
  const userId = ctx.from.id;
  const sess   = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;

  const upiId    = await db.getSetting('upi_id')       || 'yourname@upi';
  const usdtAddr = await db.getSetting('usdt_address') || 'your_wallet';
  const usdtNet  = await db.getSetting('usdt_network') || 'TRC20';
  const minDep   = await db.getSetting('min_deposit')  || '10';

  const msg = await ctx.reply(
    `💰 *Deposit Balance*\n\n━━━━━━━━━━━━━━━━━\n💵 Min: *$${minDep}*\n\n📱 *UPI (INR):*\n\`${upiId}\`\n_👆 Tap to copy_\n\n💵 *USDT ${usdtNet}:*\n\`${usdtAddr}\`\n_👆 Tap to copy_\n━━━━━━━━━━━━━━━━━\n\nSelect payment method:`,
    { parse_mode:'Markdown', reply_markup:{ remove_keyboard:true, inline_keyboard:[
      [{ text:'📱 Pay via UPI (INR)',  callback_data:'otp_dep_upi'  }],
      [{ text:'💵 Pay via USDT',       callback_data:'otp_dep_usdt' }],
      [{ text:'📋 Copy UPI ID',        switch_inline_query:upiId    }],
      [{ text:'📋 Copy USDT Wallet',   switch_inline_query:usdtAddr }],
      [{ text:'🔙 Back',               callback_data:'otp_back_main'}]
    ]}}
  );
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
}

// ── UPI PAYMENT ────────────────────────────────────────────────────────────────
async function showUpiDeposit(ctx) {
  const userId = ctx.from.id;
  const sess   = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;

  const upiId  = await db.getSetting('upi_id')         || 'yourname@upi';
  const upiQrId= await db.getSetting('upi_qr_file_id') || process.env.OTP_UPI_QR_FILE_ID || 'AgACAgUAAxkBAAEdZMJp57cuwQhfeIAKSsFAwShBp1fH3AAC2g9rG86HQFevOdeSY_0p6AEAAwIAA3kAAzsE';
  const payId  = genPayId();

  const caption = `📱 *UPI Deposit*\n\n━━━━━━━━━━━━━━━━━\n🔢 *UPI ID:*\n\`${upiId}\`\n👆 *Tap above to copy!*\n━━━━━━━━━━━━━━━━━\n\n📸 After paying, send:\n1️⃣ Screenshot\n2️⃣ Transaction ID (UTR)\n\n🆔 Ref: \`${payId}\``;
  const kb = { inline_keyboard:[
    [{ text:'✅ I Paid — Send Screenshot', callback_data:`otp_dep_proof_upi_${payId}` }],
    [{ text:'📋 Copy UPI ID', switch_inline_query:upiId }],
    [{ text:'🔙 Back', callback_data:'otp_deposit' }]
  ]};

  let msg;
  if (upiQrId) {
    try { msg = await ctx.replyWithPhoto(upiQrId, { caption, parse_mode:'Markdown', reply_markup:kb }); }
    catch(e) { msg = await ctx.reply(caption, { parse_mode:'Markdown', reply_markup:kb }); }
  } else { msg = await ctx.reply(caption, { parse_mode:'Markdown', reply_markup:kb }); }

  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(userId, 'OTP_DEP_SCREENSHOT', { lastMsgId:msg.message_id, payId, method:'UPI' });
}

// ── USDT PAYMENT ──────────────────────────────────────────────────────────────
async function showUsdtDeposit(ctx) {
  const userId = ctx.from.id;
  const sess   = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;

  const usdtAddr = await db.getSetting('usdt_address')    || 'your_wallet';
  const usdtNet  = await db.getSetting('usdt_network')    || 'TRC20';
  const usdtQrId = await db.getSetting('usdt_qr_file_id') || process.env.OTP_USDT_QR_FILE_ID || '';
  const payId    = genPayId();

  const caption = `💵 *USDT Deposit*\n\n━━━━━━━━━━━━━━━━━\n🌐 *Network:* ${usdtNet}\n💼 *Wallet Address:*\n\`${usdtAddr}\`\n👆 *Tap above to copy!*\n📊 *Token:* USDT\n━━━━━━━━━━━━━━━━━\n\n📸 After paying, send:\n1️⃣ Screenshot\n2️⃣ TX Hash (optional)\n\n🆔 Ref: \`${payId}\``;
  const kb = { inline_keyboard:[
    [{ text:'✅ I Paid — Send Screenshot', callback_data:`otp_dep_proof_usdt_${payId}` }],
    [{ text:'📋 Copy Wallet Address', switch_inline_query:usdtAddr }],
    [{ text:'🔙 Back', callback_data:'otp_deposit' }]
  ]};

  let msg;
  if (usdtQrId) {
    try { msg = await ctx.replyWithPhoto(usdtQrId, { caption, parse_mode:'Markdown', reply_markup:kb }); }
    catch(e) { msg = await ctx.reply(caption, { parse_mode:'Markdown', reply_markup:kb }); }
  } else { msg = await ctx.reply(caption, { parse_mode:'Markdown', reply_markup:kb }); }

  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(userId, 'OTP_DEP_SCREENSHOT', { lastMsgId:msg.message_id, payId, method:'USDT' });
}

// ── SCREENSHOT HANDLER ────────────────────────────────────────────────────────
async function handleDepScreenshot(ctx) {
  const userId   = ctx.from.id;
  const sess     = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const photoId  = ctx.message?.photo?.[ctx.message.photo.length-1]?.file_id;

  if (!photoId) {
    const warn = await ctx.reply('⚠️ Please send a *photo* screenshot.', { parse_mode:'Markdown' });
    setTimeout(async()=>{ try{await ctx.telegram.deleteMessage(ctx.chat.id,warn.message_id);}catch(e){} }, 3000);
    return;
  }

  if (sess.data.method === 'UPI') {
    const msg = await ctx.reply(
      `✅ *Screenshot received!*\n\n📝 Now send your *Transaction ID / UTR:*\n\n_Example: UTR123456789012_`,
      { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{ text:'⏭ Skip UTR', callback_data:'otp_dep_skip_txn' }]] }}
    );
    if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
    await db.setSession(userId, 'OTP_DEP_TXN', { ...sess.data, screenshotId:photoId, lastMsgId:msg.message_id });
  } else {
    await submitDeposit(ctx, photoId, null, oldMsgId);
  }
}

// ── UTR HANDLER ────────────────────────────────────────────────────────────────
async function handleDepTxn(ctx) {
  const userId = ctx.from.id;
  const sess   = await db.getSession(userId);
  const txnId  = ctx.message?.text?.trim();
  if (!txnId) return;
  await submitDeposit(ctx, sess.data.screenshotId, txnId, sess.data.lastMsgId);
}

// ── SUBMIT DEPOSIT ────────────────────────────────────────────────────────────
async function submitDeposit(ctx, screenshotId, txnId, oldMsgId=null) {
  const userId = ctx.from.id;
  const sess   = await db.getSession(userId);
  if (!oldMsgId) oldMsgId = sess.data.lastMsgId;
  const { payId, method } = sess.data;

  if (!payId) {
    const msg = await ctx.reply('❌ Session expired. Please try again.', { reply_markup:{ inline_keyboard:[[{ text:'💰 Deposit', callback_data:'otp_deposit' }]] }});
    if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
    await db.clearSession(userId);
    await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });
    return;
  }

  await db.createPayment(payId, userId, method||'UPI', 0);
  if (screenshotId||txnId) await db.updatePayment(payId, screenshotId, txnId);

  const user = await db.getUser(userId);
  const uname = user?.username ? `@${user.username}` : (user?.first_name||'User');
  const adminText = `💰 *New Deposit*\n\n━━━━━━━━━━━━━━━━━\n🆔 \`${payId}\`\n👤 ${uname} (\`${userId}\`)\n📱 ${method}\n${txnId?`🔢 UTR: \`${txnId}\``:'_No UTR_'}`;
  const kb = { inline_keyboard:[[{ text:'✅ Approve + Credit', callback_data:`otp_adm_pay_approve_${payId}` }, { text:'❌ Reject', callback_data:`otp_adm_pay_reject_${payId}` }]] };

  try {
    if (screenshotId) await ctx.telegram.sendPhoto(ADMIN_ID, screenshotId, { caption:adminText, parse_mode:'Markdown', reply_markup:kb });
    else await ctx.telegram.sendMessage(ADMIN_ID, adminText, { parse_mode:'Markdown', reply_markup:kb });
  } catch(e) {}

  const msg = await ctx.reply(
    `✅ *Deposit Request Sent!*\n\n🆔 \`${payId}\`\n\n⏳ Admin will verify and credit your balance shortly!`,
    { parse_mode:'Markdown', ...mainKb() }
  );
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.clearSession(userId);
  await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });
}

module.exports = { showDeposit, showUpiDeposit, showUsdtDeposit, handleDepScreenshot, handleDepTxn, submitDeposit };
