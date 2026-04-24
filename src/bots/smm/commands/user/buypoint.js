const db = require('../../database/database');
const { safeDelete, genPaymentId, fmtNum, formatDate, getUserName } = require('../../utils/helpers');
const { mainKb } = require('./menu');
const ADMIN_ID = parseInt(process.env.SMM_ADMIN_ID) || 8004114088;

async function showPointPrice(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const pkgs = JSON.parse(await db.getSetting('point_packages') || '[]');
  let text = `💰 *Point Packages*\n\n━━━━━━━━━━━━━━━━━\n`;
  pkgs.forEach((p,i) => {
    text += `${i+1}. 💎 *${p.points} Points*\n   💵 ₹${p.inr||p.price||0} INR`;
    if (p.usd) text += ` | $${p.usd} USD`;
    text += `\n\n`;
  });
  text += `━━━━━━━━━━━━━━━━━\n🏷 Have a coupon? Apply while buying!\n🎟 Have a voucher? Claim for free points!`;
  const msg = await ctx.reply(text, { parse_mode:'Markdown', reply_markup:{ remove_keyboard:true, inline_keyboard:[
    [{ text:'💳 Buy Points Now', callback_data:'show_buypoint' }],
    [{ text:'🏷 Apply Coupon', callback_data:'apply_coupon' }, { text:'🎟 Claim Voucher', callback_data:'claim_voucher' }],
    [{ text:'🔙 Back', callback_data:'back_main' }]
  ]}});
  await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });
}

async function showBuyPoint(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const pkgs = JSON.parse(await db.getSetting('point_packages') || '[]');
  const btns = pkgs.map((p,i) => {
    const inr = p.inr||p.price||0;
    const usd = p.usd ? ` | $${p.usd}` : '';
    return [{ text:`💎 ${p.points} pts — ₹${inr}${usd}`, callback_data:`buy_pkg_${i}` }];
  });
  btns.push([{ text:'🏷 Apply Coupon', callback_data:'apply_coupon' }, { text:'🎟 Claim Voucher', callback_data:'claim_voucher' }]);
  btns.push([{ text:'🔙 Back', callback_data:'back_main' }]);
  const msg = await ctx.reply(`💳 *Buy Points*\n\n━━━━━━━━━━━━━━━━━\nSelect a package:`, { parse_mode:'Markdown', reply_markup:{ remove_keyboard:true, inline_keyboard:btns }});
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  // Delete old message after sending new one (prevents disappearing responses)
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  await db.setSession(userId, 'IDLE', { ...sess.data, lastMsgId:msg.message_id });
}

async function showPaymentMethod(ctx, pkgIndex) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const pkgs = JSON.parse(await db.getSetting('point_packages') || '[]');
  const pkg = pkgs[parseInt(pkgIndex)];
  if (!pkg) { await ctx.answerCbQuery('Invalid package.'); return; }
  const inrPrice = pkg.inr || pkg.price || 0;
  const usdPrice = pkg.usd || null;
  let finalInr = inrPrice, finalUsd = usdPrice, discountText = '';
  if (sess.data.couponApplied && sess.data.couponData) {
    const c = sess.data.couponData;
    if (c.discount_type==='PERCENT') { finalInr=inrPrice*(1-c.discount_value/100); if(finalUsd)finalUsd=finalUsd*(1-c.discount_value/100); discountText=`\n🏷 Coupon *${c.code}*: -${c.discount_value}%`; }
    else { finalInr=Math.max(0,inrPrice-c.discount_value); discountText=`\n🏷 Coupon *${c.code}*: -₹${c.discount_value}`; }
  }
  let priceText = `₹${fmtNum(finalInr)} INR`; if (finalUsd) priceText += ` | $${fmtNum(finalUsd)} USD`;
  const msg = await ctx.reply(`💳 *Select Payment Method*\n\n━━━━━━━━━━━━━━━━━\n💎 *${pkg.points} Points*${discountText}\n✅ *Pay: ${priceText}*\n━━━━━━━━━━━━━━━━━`,
    { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[
      [{ text:'📱 UPI — Pay INR', callback_data:`pay_upi_${pkgIndex}` }],
      [{ text:'💵 USDT — Pay USD', callback_data:`pay_usdt_${pkgIndex}` }],
      [{ text:'🔙 Back', callback_data:'show_buypoint' }]
    ]}});
  await db.setSession(userId, 'SELECT_PAYMENT', { ...sess.data, lastMsgId:msg.message_id, pkgIndex, pkg, finalInr, finalUsd, finalPrice:finalInr });
}

async function showUPIPayment(ctx, pkgIndex) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  // Fetch from DB settings first, fallback to env
  const upiId = await db.getSetting('upi_id') || process.env.SMM_UPI_ID || 'yourname@upi';
  const upiQrId = await db.getSetting('upi_qr_file_id') || process.env.SMM_UPI_QR_FILE_ID || 'AgACAgUAAxkBAAEdZMJp57cuwQhfeIAKSsFAwShBp1fH3AAC2g9rG86HQFevOdeSY_0p6AEAAwIAA3kAAzsE';
  const pkgs = JSON.parse(await db.getSetting('point_packages') || '[]');
  const pkg = pkgs[parseInt(pkgIndex)]; if (!pkg) return;
  const finalPrice = sess.data.finalInr || pkg.inr || pkg.price || 0;
  const payId = genPaymentId();
  const caption = `📱 *UPI Payment*\n\n━━━━━━━━━━━━━━━━━\n💎 *${pkg.points} Points*\n💰 *Pay: ₹${fmtNum(finalPrice)} INR*\n\n🔢 *UPI ID:*\n\`${upiId}\`\n_(Tap to copy)_\n━━━━━━━━━━━━━━━━━\n\n📸 Send after paying:\n1️⃣ Screenshot\n2️⃣ Transaction ID (UTR)\n\n🆔 Ref: \`${payId}\``;
  const kb = { inline_keyboard:[
    [{ text:'✅ I Paid — Send Screenshot', callback_data:`confirm_upi_${payId}_${pkgIndex}` }],
    [{ text:'📋 Copy UPI ID', switch_inline_query:upiId }],
    [{ text:'🔙 Back', callback_data:`pay_method_${pkgIndex}` }]
  ]};
  let msg;
  if (upiQrId) { try { msg = await ctx.replyWithPhoto(upiQrId, { caption, parse_mode:'Markdown', reply_markup:kb }); } catch(e) { msg = await ctx.reply(caption, { parse_mode:'Markdown', reply_markup:kb }); } }
  else { msg = await ctx.reply(caption, { parse_mode:'Markdown', reply_markup:kb }); }
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  // Delete old message after sending new one (prevents disappearing responses)
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  await db.setSession(userId, 'UPI_PAYMENT', { ...sess.data, lastMsgId:msg.message_id, payId, pkg, finalPrice, pkgIndex, method:'UPI' });
}

async function showUSDTPayment(ctx, pkgIndex) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const usdtAddr = await db.getSetting('usdt_address') || process.env.SMM_USDT_ADDRESS || 'your_wallet';
  const usdtNet  = await db.getSetting('usdt_network') || process.env.SMM_USDT_NETWORK || 'TRC20';
  const usdtQrId = await db.getSetting('usdt_qr_file_id') || process.env.SMM_USDT_QR_FILE_ID || '';
  const pkgs = JSON.parse(await db.getSetting('point_packages') || '[]');
  const pkg = pkgs[parseInt(pkgIndex)]; if (!pkg) return;
  const finalPrice = sess.data.finalUsd || pkg.usd || 0;
  const payId = genPaymentId();
  const caption = `💵 *USDT Payment*\n\n━━━━━━━━━━━━━━━━━\n💎 *${pkg.points} Points*\n💰 *Pay: $${fmtNum(finalPrice)} USD*\n\n🌐 *Network:* ${usdtNet}\n💼 *Wallet:*\n\`${usdtAddr}\`\n_(Tap to copy)_\n📊 *Token:* USDT\n━━━━━━━━━━━━━━━━━\n\n📸 Send after paying:\n1️⃣ Screenshot\n2️⃣ TX Hash (optional)\n\n🆔 Ref: \`${payId}\``;
  const kb = { inline_keyboard:[
    [{ text:'✅ I Paid — Send Screenshot', callback_data:`confirm_usdt_${payId}_${pkgIndex}` }],
    [{ text:'📋 Copy Wallet Address', switch_inline_query:usdtAddr }],
    [{ text:'🔙 Back', callback_data:`pay_method_${pkgIndex}` }]
  ]};
  let msg;
  if (usdtQrId) { try { msg = await ctx.replyWithPhoto(usdtQrId, { caption, parse_mode:'Markdown', reply_markup:kb }); } catch(e) { msg = await ctx.reply(caption, { parse_mode:'Markdown', reply_markup:kb }); } }
  else { msg = await ctx.reply(caption, { parse_mode:'Markdown', reply_markup:kb }); }
  await db.setSession(userId, 'USDT_PAYMENT', { ...sess.data, lastMsgId:msg.message_id, payId, pkg, finalPrice, pkgIndex, method:'USDT' });
}

async function promptPaymentProof(ctx, payId, pkgIndex, method) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const msg = await ctx.reply(`📸 *Send Payment Screenshot*\n\n🆔 Ref: \`${payId}\`\n\n_Send your screenshot now:_`,
    { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{ text:'🔙 Cancel', callback_data:`pay_${method.toLowerCase()}_${pkgIndex}` }]] }});
  // Delete old message after sending new one (prevents disappearing responses)
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  await db.setSession(userId, 'PAYMENT_PROOF_SCREENSHOT', { ...sess.data, lastMsgId:msg.message_id, payId, method, pkgIndex });
}

async function handlePaymentScreenshot(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const photoId = ctx.message?.photo?.[ctx.message.photo.length-1]?.file_id;
  if (!photoId) { const w=await ctx.reply('⚠️ Please send a *photo* screenshot.',{parse_mode:'Markdown'}); setTimeout(async()=>{try{await ctx.telegram.deleteMessage(ctx.chat.id,w.message_id);}catch(e){}},3000); return; }
  if (sess.data.method === 'UPI') {
    const msg = await ctx.reply(`✅ *Screenshot received!*\n\n📝 Now send your *Transaction ID / UTR:*`,
      { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{ text:'⏭ Skip', callback_data:'submit_pay_no_txn' }]] }});
  // Delete old message after sending new one (prevents disappearing responses)
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
    await db.setSession(userId, 'PAYMENT_PROOF_TXN', { ...sess.data, screenshotId:photoId, lastMsgId:msg.message_id });
  } else { await submitPayment(ctx, photoId, null, oldMsgId); }
}

async function handlePaymentTxnId(ctx) {
  const sess = await db.getSession(ctx.from.id);
  const txnId = ctx.message?.text?.trim(); if (!txnId) return;
  await submitPayment(ctx, sess.data.screenshotId, txnId, sess.data.lastMsgId);
}

async function submitPayment(ctx, screenshotId, txnId, oldMsgId=null) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  if (!oldMsgId) oldMsgId = sess.data.lastMsgId;
  const { pkg, payId, finalPrice, method } = sess.data;
  if (!pkg||!payId) { const msg=await ctx.reply('❌ Session expired.',{reply_markup:{inline_keyboard:[[{text:'💳 Buy',callback_data:'show_buypoint'}]]}}); if(oldMsgId)await safeDelete(ctx,ctx.chat.id,oldMsgId); await db.clearSession(userId); await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id}); return; }
  await db.createPayment(payId, userId, method||'UPI', finalPrice, pkg.points);
  // Delete old message after sending new one (prevents disappearing responses)
    if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  const user = await db.getUser(userId);
  const adminText = `💳 *New Payment*\n\n🆔 \`${payId}\`\n👤 ${getUserName(user)} (\`${userId}\`)\n💰 ${method==='USDT'?`$${fmtNum(finalPrice)} USD`:`₹${fmtNum(finalPrice)} INR`} → ${pkg.points} pts\n📱 ${method}\n${txnId?`🔢 TXN: \`${txnId}\``:''}`;
  const kb = { inline_keyboard:[[{ text:'✅ Approve', callback_data:`adm_pay_approve_${payId}` }, { text:'❌ Reject', callback_data:`adm_pay_reject_${payId}` }]] };
  try { let m; if(screenshotId) m=await ctx.telegram.sendPhoto(ADMIN_ID,screenshotId,{caption:adminText,parse_mode:'Markdown',reply_markup:kb}); else m=await ctx.telegram.sendMessage(ADMIN_ID,adminText,{parse_mode:'Markdown',reply_markup:kb}); if(m) await db.updatePayment(payId,screenshotId,txnId,m.message_id); } catch(e){}
  const msg = await ctx.reply(`✅ *Payment Submitted!*\n\n🆔 \`${payId}\`\n💰 ${method==='USDT'?`$${fmtNum(finalPrice)} USD`:`₹${fmtNum(finalPrice)} INR`} → ${pkg.points} pts\n\n⏳ Admin will verify and credit points shortly!`,
    { parse_mode:'Markdown', ...mainKb() });
  await db.clearSession(userId); await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });
}

async function showApplyCoupon(ctx) {
  const userId = ctx.from.id; const sess = await db.getSession(userId); const oldMsgId = sess.data.lastMsgId;
  const msg = await ctx.reply(`🏷 *Apply Coupon*\n\nSend coupon code:`, { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{ text:'🔙 Back', callback_data:'show_buypoint' }]] }});
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  // Delete old message after sending new one (prevents disappearing responses)
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  await db.setSession(userId, 'ENTER_COUPON', { ...sess.data, lastMsgId:msg.message_id });
}

async function handleCouponInput(ctx) {
  const userId = ctx.from.id; const sess = await db.getSession(userId); const oldMsgId = sess.data.lastMsgId;
  const code = ctx.message?.text?.trim().toUpperCase(); if (!code) return;
  const coupon = await db.getCoupon(code);
  if (!coupon) { const msg=await ctx.reply('❌ Invalid coupon.',{reply_markup:{inline_keyboard:[[{text:'🔙 Back',callback_data:'show_buypoint'}]]}}); if(oldMsgId)await safeDelete(ctx,ctx.chat.id,oldMsgId); await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id}); return; }
  const used = await db.hasUsedCoupon(coupon.id, userId);
  if (used||coupon.max_uses&&coupon.used_count>=coupon.max_uses) { const msg=await ctx.reply('⚠️ Coupon expired or already used.',{reply_markup:{inline_keyboard:[[{text:'🔙 Back',callback_data:'show_buypoint'}]]}}); if(oldMsgId)await safeDelete(ctx,ctx.chat.id,oldMsgId); await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id}); return; }
  const disc = coupon.discount_type==='PERCENT'?`${coupon.discount_value}% OFF`:`₹${coupon.discount_value} OFF`;
  const msg = await ctx.reply(`✅ *Coupon Applied!*\n\n🏷 \`${coupon.code}\` — *${disc}*\n\nSelect package:`,
    { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{ text:'💳 Choose Package', callback_data:'show_buypoint' }]] }});
  await db.setSession(userId, 'IDLE', { ...sess.data, couponApplied:true, couponData:coupon, lastMsgId:msg.message_id });
}

async function showClaimVoucher(ctx) {
  const userId = ctx.from.id; const sess = await db.getSession(userId); const oldMsgId = sess.data.lastMsgId;
  const msg = await ctx.reply(`🎟 *Claim Voucher*\n\nSend voucher code to get points:`, { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{ text:'🔙 Back', callback_data:'show_buypoint' }]] }});
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  // Delete old message after sending new one (prevents disappearing responses)
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  await db.setSession(userId, 'ENTER_VOUCHER', { ...sess.data, lastMsgId:msg.message_id });
}

async function handleVoucherInput(ctx) {
  const userId = ctx.from.id; const sess = await db.getSession(userId); const oldMsgId = sess.data.lastMsgId;
  const code = ctx.message?.text?.trim().toUpperCase(); if (!code) return;
  const voucher = await db.getVoucherCode(code);
  if (!voucher) { const msg=await ctx.reply('❌ Invalid voucher.',{reply_markup:{inline_keyboard:[[{text:'🔙 Back',callback_data:'show_buypoint'}]]}}); if(oldMsgId)await safeDelete(ctx,ctx.chat.id,oldMsgId); await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id}); return; }
  const claimed = await db.hasClaimedVoucher(voucher.id, userId);
  if (claimed||voucher.max_uses&&voucher.used_count>=voucher.max_uses) { const msg=await ctx.reply('⚠️ Voucher already claimed or expired.',{reply_markup:{inline_keyboard:[[{text:'🔙 Back',callback_data:'show_buypoint'}]]}}); if(oldMsgId)await safeDelete(ctx,ctx.chat.id,oldMsgId); await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id}); return; }
  await db.claimVoucher(voucher.id, userId);
  await db.addPoints(userId, voucher.points, 'VOUCHER', `Voucher: ${voucher.code}`, voucher.code);
  const user = await db.getUser(userId);
  const msg = await ctx.reply(`🎉 *Voucher Claimed!*\n\n🎟 \`${voucher.code}\`\n💰 *+${fmtNum(voucher.points)} points!*\n\n💳 Balance: *${fmtNum(user?.points)} pts*`,
    { parse_mode:'Markdown', ...mainKb() });
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  await db.clearSession(userId); await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}

module.exports = { showPointPrice, showBuyPoint, showPaymentMethod, showUPIPayment, showUSDTPayment, promptPaymentProof, handlePaymentScreenshot, handlePaymentTxnId, submitPayment, showApplyCoupon, handleCouponInput, showClaimVoucher, handleVoucherInput };
