const db = require('../../database/database');
const smm = require('../../api/smm');
const { safeDelete, formatDate, fmtNum, getUserName } = require('../../utils/helpers');
const { mainKb } = require('../user/menu');
const ADMIN_ID = parseInt(process.env.SMM_ADMIN_ID) || 8004114088;

// ── STATES ─────────────────────────────────────────────────────────────────
const S = {
  IDLE:'IDLE',
  ADM_BC_MSG:'ADM_BC_MSG', ADM_BC_PHOTO:'ADM_BC_PHOTO',
  ADM_MSG_UID:'ADM_MSG_UID', ADM_MSG_TEXT:'ADM_MSG_TEXT',
  ADM_BLOCK_REASON:'ADM_BLOCK_REASON', ADM_TEMP_BLOCK:'ADM_TEMP_BLOCK',
  ADM_FREEZE_REASON:'ADM_FREEZE_REASON', ADM_SEARCH_USER:'ADM_SEARCH_USER',
  ADM_SET_VALUE:'ADM_SET_VALUE', ADM_REJECT_PAY:'ADM_REJECT_PAY',
  ADM_COUPON_CODE:'ADM_COUPON_CODE', ADM_COUPON_TYPE:'ADM_COUPON_TYPE',
  ADM_ADD_POINTS_UID:'ADM_ADD_POINTS_UID', ADM_ADD_POINTS_AMT:'ADM_ADD_POINTS_AMT',
  ADM_REPLY_TICKET:'ADM_REPLY_TICKET', ADM_SET_PKG:'ADM_SET_PKG',
  ADM_SYNC_CONFIRM:'ADM_SYNC_CONFIRM',
};

async function showAdminPanel(ctx, edit=false) {
  if (ctx.from.id !== ADMIN_ID) return;
  const stats = await db.getStats();
  const pending = (await db.getPendingPayments()).length;
  const pendingOrders = (await db.getPendingOrders()).length;
  const openTickets = (await db.getOpenTickets()).length;
  const text = `👑 *Admin Panel — Social Booster Pro*\n\n━━━━━━━━━━━━━━━━━\n👥 Users: *${stats.users}*\n⚡ Services: *${stats.svcCount}*\n📦 Total Orders: *${stats.total||0}* | ✅ ${stats.completed||0}\n💳 Pending Payments: *${pending}*${pending?` ⚠️`:''}\n📦 Pending Orders: *${pendingOrders}*\n🆘 Open Tickets: *${openTickets}*\n💰 Revenue: *${fmtNum(stats.total_revenue||0)} pts*\n━━━━━━━━━━━━━━━━━`;
  const opts = { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[
    [{ text:'💳 Payments', callback_data:'adm_payments' }, { text:'👥 Users', callback_data:'adm_users' }],
    [{ text:'⚡ Services', callback_data:'adm_services' }, { text:'📦 Orders', callback_data:'adm_orders' }],
    [{ text:'📢 Broadcast', callback_data:'adm_broadcast' }, { text:'⚙️ Settings', callback_data:'adm_settings' }],
    [{ text:'🏷 Coupons', callback_data:'adm_coupons' }, { text:'🆘 Support', callback_data:'adm_support' }],
    [{ text:'📊 Statistics', callback_data:'adm_stats' }, { text:'💰 Add Points', callback_data:'adm_add_pts_prompt' }],
    [{ text:'🔄 Sync Services', callback_data:'adm_sync_services' }, { text:'💵 SMM Balance', callback_data:'adm_smm_balance' }],
    [{ text:'📢 Notifications', callback_data:'adm_send_notif' }, { text:'🎟 Vouchers', callback_data:'adm_vouchers' }],
    [{ text:'🤖 Bot Builder', callback_data:'adm_botbuilder' }, { text:'📈 Analytics', callback_data:'adm_analytics' }],
    [{ text:'🔧 Maintenance', callback_data:'adm_maintenance' }, { text:'💬 Live Support', callback_data:'adm_live_support' }]
  ]}};
  const sess = await db.getSession(ADMIN_ID);
  if (edit && ctx.callbackQuery) { try { return await ctx.editMessageText(text, opts); } catch(e){} }
  const msg = await ctx.reply(text, opts);
  if (sess.data.lastMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, sess.data.lastMsgId); } catch(e) {} }
  await db.setSession(ADMIN_ID, 'IDLE', { lastMsgId: msg.message_id });
}

// ── PAYMENTS ────────────────────────────────────────────────────────────────
async function showPayments(ctx) {
  const pending = await db.getPendingPayments();
  const pstats = await db.getPaymentStats();
  let text = `💳 *Payments*\n\n⏳ Pending: *${pstats.pending||0}*\n✅ Approved: *${pstats.approved||0}*\n💰 Total: *₹${fmtNum(pstats.total_amount||0)}*\n`;
  const btns = [
    [{ text:`⏳ Pending (${pstats.pending||0})`, callback_data:'adm_pay_list_p' }, { text:'✅ Approved', callback_data:'adm_pay_list_a' }],
    [{ text:'❌ Rejected', callback_data:'adm_pay_list_r' }],
    [{ text:'↩️ Back', callback_data:'adm_back' }]
  ];
  const opts = { parse_mode:'Markdown', reply_markup:{ inline_keyboard:btns }};
  if (ctx.callbackQuery) { try { return await ctx.editMessageText(text,opts); } catch(e){} }
  const msg = await ctx.reply(text,opts);
  await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
}

async function showPaymentList(ctx, status) {
  const stMap = { p:'PENDING', a:'APPROVED', r:'REJECTED' };
  const st = stMap[status]||'PENDING';
  const rows = status==='p' ? await db.getPendingPayments() : (await db.query(`SELECT p.*,u.username,u.first_name FROM payments p LEFT JOIN users u ON p.user_id=u.telegram_id WHERE p.status=$1 ORDER BY p.requested_at DESC LIMIT 10`,[st])).rows;
  let text = `💳 *${st} Payments* (${rows.length})\n`;
  const btns = rows.map(p => [{ text:`${p.payment_id} | ₹${fmtNum(p.amount)} | ${p.username?`@${p.username}`:p.first_name||'User'}`, callback_data:`adm_pay_detail_${p.payment_id}` }]);
  btns.push([{ text:'↩️ Back', callback_data:'adm_payments' }]);
  const opts = { parse_mode:'Markdown', reply_markup:{ inline_keyboard:btns }};
  if (ctx.callbackQuery) { try { return await ctx.editMessageText(text,opts); } catch(e){} }
  await ctx.reply(text,opts);
}

async function showPaymentDetail(ctx, payId) {
  const p = await db.getPayment(payId);
  if (!p) { await ctx.answerCbQuery('Not found.'); return; }
  const user = await db.getUser(p.user_id);
  const se = { PENDING:'⏳', APPROVED:'✅', REJECTED:'❌' };
  const text = `💳 *Payment Detail*\n\n🆔 \`${p.payment_id}\`\n👤 ${getUserName(user)} (\`${p.user_id}\`)\n💰 ₹${fmtNum(p.amount)} → ${p.points} pts\n📱 ${p.method}\n${p.transaction_id?`🔢 TXN: \`${p.transaction_id}\``:''}
${se[p.status]||'❓'} ${p.status}\n📅 ${formatDate(p.requested_at)}`;
  const btns = [];
  if (p.status==='PENDING') {
    btns.push([{ text:'✅ Approve', callback_data:`adm_pay_approve_${payId}` }]);
    btns.push([{ text:'❌ Reject', callback_data:`adm_pay_reject_${payId}` }]);
  }
  if (p.screenshot_file_id) btns.push([{ text:'📸 View Screenshot', callback_data:`adm_pay_ss_${payId}` }]);
  btns.push([{ text:'👤 User', callback_data:`adm_user_${p.user_id}` }, { text:'↩️ Back', callback_data:'adm_payments' }]);
  const opts = { parse_mode:'Markdown', reply_markup:{ inline_keyboard:btns }};
  if (ctx.callbackQuery) { try { return await ctx.editMessageText(text,opts); } catch(e){} }
  const msg = await ctx.reply(text,opts);
  await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
}

async function approvePayment(ctx, payId) {
  const p = await db.getPayment(payId);
  if (!p) { await ctx.answerCbQuery('Not found.'); return; }
  await db.approvePayment(payId);
  await db.addPoints(p.user_id, p.points, 'PAYMENT', `Points added via ${p.method} payment ${payId}`, payId);
  try { await ctx.telegram.sendMessage(p.user_id, `✅ *Payment Approved!*\n\n🆔 \`${payId}\`\n💰 *${p.points} points* have been added to your account!\n\nBalance: ${fmtNum((await db.getUser(p.user_id)).points)} pts`, { parse_mode:'Markdown' }); } catch(e){}
  await ctx.answerCbQuery('✅ Payment approved!');
  await showPayments(ctx);
}

async function promptRejectPayment(ctx, payId) {
  const opts = { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{ text:'↩️ Cancel', callback_data:`adm_pay_detail_${payId}` }]] }};
  let msgId;
  if (ctx.callbackQuery) { try { await ctx.editMessageText(`❌ *Reject Payment \`${payId}\`*\n\nSend reason:`,opts); msgId=ctx.callbackQuery.message.message_id; } catch(e) { const m=await ctx.reply('Send reason:',opts); msgId=m.message_id; } }
  else { const m=await ctx.reply('Send reason:',opts); msgId=m.message_id; }
  await db.setSession(ADMIN_ID, S.ADM_REJECT_PAY, { payId, lastMsgId: msgId });
}

async function handleRejectPaymentInput(ctx) {
  const sess = await db.getSession(ADMIN_ID);
  const reason = ctx.message?.text?.trim();
  try{await ctx.deleteMessage();}catch(e){}
  if (!reason) return;
  const { payId } = sess.data;
  const p = await db.getPayment(payId);
  await db.rejectPayment(payId, reason);
  try { await ctx.telegram.sendMessage(p?.user_id, `❌ *Payment Rejected*\n\n🆔 \`${payId}\`\nReason: ${reason}`, { parse_mode:'Markdown' }); } catch(e){}
  try{await ctx.telegram.deleteMessage(ctx.chat.id,sess.data.lastMsgId);}catch(e){}
  await db.clearSession(ADMIN_ID);
  const msg = await ctx.reply('❌ Payment rejected.',{reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'adm_payments'}]]}});
  await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
}

// ── SERVICES ────────────────────────────────────────────────────────────────
async function showServicesMenu(ctx) {
  const count = await db.getServiceCount();
  const opts = { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[
    [{ text:'📋 All Services', callback_data:'adm_svc_list_0' }, { text:'🔄 Sync from API', callback_data:'adm_sync_services' }],
    [{ text:'⏸ Pause Service', callback_data:'adm_svc_pause_prompt' }, { text:'▶️ Resume Service', callback_data:'adm_svc_resume_prompt' }],
    [{ text:'✅ Enable', callback_data:'adm_svc_enable_prompt' }, { text:'❌ Disable', callback_data:'adm_svc_disable_prompt' }],
    [{ text:'↩️ Back', callback_data:'adm_back' }]
  ]}};
  if (ctx.callbackQuery) { try { return await ctx.editMessageText(`⚡ *Services* (${count} active)`,opts); } catch(e){} }
  const msg = await ctx.reply(`⚡ *Services* (${count} active)`,opts);
  await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
}

async function syncServices(ctx) {
  const sess = await db.getSession(ADMIN_ID);
  const loadMsg = await ctx.reply('🔄 *Fetching services from API...*', { parse_mode:'Markdown' });
  if (sess.data.lastMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, sess.data.lastMsgId); } catch(e) {} }
  const result = await smm.getServices();
  if (!result.ok || !Array.isArray(result.data)) {
    try{await ctx.telegram.deleteMessage(ctx.chat.id,loadMsg.message_id);}catch(e){}
    const msg = await ctx.reply(`❌ Failed to fetch services.\nError: ${result.error||'Unknown'}\nCheck your API key in Settings.`, { reply_markup:{ inline_keyboard:[[{text:'↩️ Back',callback_data:'adm_services'}]] }});
    await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
    return;
  }
  const markupPct = parseFloat(await db.getSetting('markup_percent')||'50');
  let synced = 0;
  for (const svc of result.data) { try { await db.upsertService(svc, markupPct); synced++; } catch(e){} }
  try{await ctx.telegram.deleteMessage(ctx.chat.id,loadMsg.message_id);}catch(e){}
  const msg = await ctx.reply(`✅ *Synced ${synced} services!*\n\nAll services updated with ${markupPct}% markup.`, { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{text:'↩️ Back',callback_data:'adm_services'}]] }});
  await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
}

async function showServiceList(ctx, page=0) {
  const all = await db.getAllServices();
  const ps = 10;
  const paged = all.slice(page*ps, (page+1)*ps);
  let text = `⚡ *All Services* (${all.length}) — Page ${page+1}\n\n`;
  text += paged.map((s,i) => `${page*ps+i+1}. ${s.is_active?'✅':'❌'}${s.is_paused?'⏸':''} [${s.service_id}] ${s.name.slice(0,40)}\n   📂 ${s.category.slice(0,30)} | ₹${fmtNum(s.rate_markup)}/1K`).join('\n\n');
  const nav = [];
  if (page>0) nav.push({text:'⬅️',callback_data:`adm_svc_list_${page-1}`});
  if ((page+1)*ps<all.length) nav.push({text:'➡️',callback_data:`adm_svc_list_${page+1}`});
  const btns = [];
  if (nav.length) btns.push(nav);
  btns.push([{text:'↩️ Back',callback_data:'adm_services'}]);
  const opts = { parse_mode:'Markdown', reply_markup:{ inline_keyboard:btns }};
  if (ctx.callbackQuery) { try { return await ctx.editMessageText(text,opts); } catch(e){} }
  const msg = await ctx.reply(text,opts);
  await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
}

// ── USERS ───────────────────────────────────────────────────────────────────
async function showUsersMenu(ctx) {
  const count = await db.getUserCount();
  const opts = { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[
    [{ text:'🔍 Search User', callback_data:'adm_search_user' }, { text:'📋 All Users', callback_data:'adm_user_list_0' }],
    [{ text:'🏆 Top Users', callback_data:'adm_top_users' }, { text:'👑 VIP List', callback_data:'adm_vip_list' }],
    [{ text:'↩️ Back', callback_data:'adm_back' }]
  ]}};
  if (ctx.callbackQuery) { try { return await ctx.editMessageText(`👥 *Users* (${count})`,opts); } catch(e){} }
  const msg = await ctx.reply(`👥 *Users* (${count})`,opts);
  await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
}

async function promptSearch(ctx) {
  const opts = { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{text:'↩️ Back',callback_data:'adm_users'}]] }};
  let msgId;
  if (ctx.callbackQuery) { try{await ctx.editMessageText('🔍 Send Telegram User ID:',opts);msgId=ctx.callbackQuery.message.message_id;}catch(e){const m=await ctx.reply('Send ID:',opts);msgId=m.message_id;} }
  else { const m=await ctx.reply('Send ID:',opts);msgId=m.message_id; }
  await db.setSession(ADMIN_ID,S.ADM_SEARCH_USER,{lastMsgId:msgId});
}

async function handleSearchInput(ctx) {
  const sess=await db.getSession(ADMIN_ID); const id=parseInt(ctx.message?.text?.trim());
  try{await ctx.deleteMessage();}catch(e){} if(isNaN(id)) return ctx.reply('⚠️ Invalid ID.');
  try{await ctx.telegram.deleteMessage(ctx.chat.id,sess.data.lastMsgId);}catch(e){}
  await db.clearSession(ADMIN_ID);
  await showUserProfile(ctx, id);
}

async function showUserProfile(ctx, userId, edit=false) {
  const user = await db.getUser(userId);
  if (!user) {
    const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'adm_users'}]]}};
    if(edit&&ctx.callbackQuery){try{return await ctx.editMessageText(`⚠️ Not found.`,opts);}catch(e){}}
    const msg=await ctx.reply(`⚠️ User \`${userId}\` not found.`,opts);
    await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); return;
  }
  const orders = await db.getOrdersByUser(userId, 3);
  const text = `👤 *User Profile*\n\n━━━━━━━━━━━━━━━━━\n🆔 \`${user.telegram_id}\`\n👤 ${user.first_name||''} ${user.last_name||''}\n📱 ${user.username?`@${user.username}`:'No username'}\n👑 VIP: ${user.is_vip?'✅':'❌'}\n🚫 Blocked: ${user.is_blocked?'✅':'❌'}\n🧊 Frozen: ${user.is_frozen?'✅':'❌'}\n💰 Balance: *${fmtNum(user.points)} pts*\n💸 Spent: *${fmtNum(user.total_spent)} pts*\n📦 Orders: *${user.total_orders}*\n📅 Joined: ${formatDate(user.joined_at)}\n━━━━━━━━━━━━━━━━━`;
  const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[
    [{text:'💬 Message',callback_data:`adm_msg_${userId}`},{text:'📦 Orders',callback_data:`adm_user_orders_${userId}`}],
    user.is_vip?[{text:'👑 Remove VIP',callback_data:`adm_vip_off_${userId}`}]:[{text:'👑 Give VIP',callback_data:`adm_vip_on_${userId}`}],
    user.is_blocked?[{text:'✅ Unblock',callback_data:`adm_unblock_${userId}`}]:[{text:'🚫 Block',callback_data:`adm_block_${userId}`},{text:'⏳ Temp',callback_data:`adm_temp_${userId}`}],
    user.is_frozen?[{text:'🔥 Unfreeze',callback_data:`adm_unfreeze_${userId}`}]:[{text:'🧊 Freeze',callback_data:`adm_freeze_${userId}`}],
    [{text:'💰 Add Points',callback_data:`adm_addpts_user_${userId}`},{text:'📊 Transactions',callback_data:`adm_user_tx_${userId}`}],
    [{text:'↩️ Back',callback_data:'adm_users'}]
  ]}};
  if(edit&&ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}}
  const msg=await ctx.reply(text,opts);
  await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
}

async function promptBlock(ctx,userId){ const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Cancel',callback_data:`adm_user_${userId}`}]]}}; let msgId; if(ctx.callbackQuery){try{await ctx.editMessageText(`🚫 *Block \`${userId}\`*\n\nSend reason:`,opts);msgId=ctx.callbackQuery.message.message_id;}catch(e){const m=await ctx.reply('Send reason:',opts);msgId=m.message_id;}}else{const m=await ctx.reply('Send reason:',opts);msgId=m.message_id;} await db.setSession(ADMIN_ID,S.ADM_BLOCK_REASON,{targetId:userId,lastMsgId:msgId}); }
async function handleBlockInput(ctx){ const sess=await db.getSession(ADMIN_ID); const reason=ctx.message?.text?.trim(); try{await ctx.deleteMessage();}catch(e){} if(!reason) return; await db.blockUser(sess.data.targetId,reason); try{await ctx.telegram.sendMessage(sess.data.targetId,`🚫 Blocked.\nReason: ${reason}`);}catch(e){} try{await ctx.telegram.deleteMessage(ctx.chat.id,sess.data.lastMsgId);}catch(e){} await db.clearSession(ADMIN_ID); const msg=await ctx.reply('✅ Blocked.',{reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'adm_users'}]]}}); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); }
async function handleUnblock(ctx,userId){ await db.unblockUser(userId); try{await ctx.telegram.sendMessage(userId,'✅ Unblocked! Send /start.');}catch(e){} await ctx.answerCbQuery('✅ Unblocked!'); await showUserProfile(ctx,userId,true); }
async function promptTempBlock(ctx,userId){ const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Cancel',callback_data:`adm_user_${userId}`}]]}}; let msgId; if(ctx.callbackQuery){try{await ctx.editMessageText(`⏳ *Temp Block \`${userId}\`*\n\nFormat: \`MINUTES REASON\``,opts);msgId=ctx.callbackQuery.message.message_id;}catch(e){const m=await ctx.reply('Format: MINUTES REASON',opts);msgId=m.message_id;}}else{const m=await ctx.reply('Format: MINUTES REASON',opts);msgId=m.message_id;} await db.setSession(ADMIN_ID,S.ADM_TEMP_BLOCK,{targetId:userId,lastMsgId:msgId}); }
async function handleTempBlockInput(ctx){ const sess=await db.getSession(ADMIN_ID); const parts=ctx.message?.text?.trim().split(' '); try{await ctx.deleteMessage();}catch(e){} const mins=parseInt(parts?.[0]); const reason=parts?.slice(1).join(' ')||'Temp restriction'; if(isNaN(mins)||mins<1) return ctx.reply('⚠️ Format: MINUTES REASON'); await db.tempBlockUser(sess.data.targetId,reason,mins); try{await ctx.telegram.sendMessage(sess.data.targetId,`⏳ Restricted ${mins}min.\nReason: ${reason}`);}catch(e){} try{await ctx.telegram.deleteMessage(ctx.chat.id,sess.data.lastMsgId);}catch(e){} await db.clearSession(ADMIN_ID); const msg=await ctx.reply(`✅ Restricted ${mins}min.`,{reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'adm_users'}]]}}); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); }
async function handleFreeze(ctx,userId){ await db.freezeUser(userId,'Admin freeze'); try{await ctx.telegram.sendMessage(userId,'🧊 Your account has been frozen.');}catch(e){} await ctx.answerCbQuery('✅ Frozen!'); await showUserProfile(ctx,userId,true); }
async function handleUnfreeze(ctx,userId){ await db.unfreezeUser(userId); try{await ctx.telegram.sendMessage(userId,'🔥 Your account has been unfrozen!');}catch(e){} await ctx.answerCbQuery('✅ Unfrozen!'); await showUserProfile(ctx,userId,true); }
async function setVIP(ctx,userId,vip){ await db.setVIP(userId,vip); try{await ctx.telegram.sendMessage(userId,vip?'👑 VIP granted!':'VIP removed.');}catch(e){} await ctx.answerCbQuery(vip?'✅ VIP!':'✅ Removed!'); await showUserProfile(ctx,userId,true); }

async function promptAddPoints(ctx,userId=null){ const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Cancel',callback_data:userId?`adm_user_${userId}`:'adm_back'}]]}}; const text=userId?`💰 *Add Points to \`${userId}\`*\n\nSend amount (+100 or -50):`:'💰 *Add Points*\n\nFormat: \`USER_ID AMOUNT\`'; let msgId; if(ctx.callbackQuery){try{await ctx.editMessageText(text,opts);msgId=ctx.callbackQuery.message.message_id;}catch(e){const m=await ctx.reply(text,opts);msgId=m.message_id;}}else{const m=await ctx.reply(text,opts);msgId=m.message_id;} await db.setSession(ADMIN_ID,userId?S.ADM_ADD_POINTS_AMT:S.ADM_ADD_POINTS_UID,{targetId:userId,lastMsgId:msgId}); }
async function handleAddPointsUidInput(ctx){ const sess=await db.getSession(ADMIN_ID); const parts=ctx.message?.text?.trim().split(' '); try{await ctx.deleteMessage();}catch(e){} const uid=parseInt(parts[0]); const amt=parseFloat(parts[1]); if(isNaN(uid)||isNaN(amt)) return ctx.reply('⚠️ Format: USER_ID AMOUNT'); await db.addPoints(uid,amt,'ADMIN_ADJUST',`Admin adjusted ${amt} points`); try{await ctx.telegram.sendMessage(uid,`💰 ${amt>0?'Added':'Deducted'} ${Math.abs(amt)} points by admin`);}catch(e){} try{await ctx.telegram.deleteMessage(ctx.chat.id,sess.data.lastMsgId);}catch(e){} await db.clearSession(ADMIN_ID); const msg=await ctx.reply(`✅ Adjusted ${amt} pts for \`${uid}\``,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'adm_back'}]]}}); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); }
async function handleAddPointsAmtInput(ctx){ const sess=await db.getSession(ADMIN_ID); const amt=parseFloat(ctx.message?.text?.trim()); try{await ctx.deleteMessage();}catch(e){} if(isNaN(amt)) return ctx.reply('⚠️ Invalid amount.'); await db.addPoints(sess.data.targetId,amt,'ADMIN_ADJUST',`Admin adjusted ${amt} points`); try{await ctx.telegram.sendMessage(sess.data.targetId,`💰 ${amt>0?'Added':'Deducted'} ${Math.abs(amt)} points by admin`);}catch(e){} try{await ctx.telegram.deleteMessage(ctx.chat.id,sess.data.lastMsgId);}catch(e){} await db.clearSession(ADMIN_ID); const msg=await ctx.reply(`✅ Adjusted ${amt} pts for \`${sess.data.targetId}\``,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:`adm_user_${sess.data.targetId}`}]]}}); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); }
async function showUserList(ctx,page=0){ const all=await db.getAllUsers(); const ps=10; const pu=all.slice(page*ps,(page+1)*ps); let text=`📋 *All Users* (${all.length}) — Page ${page+1}\n\n`+pu.map((u,i)=>`${page*ps+i+1}. \`${u.telegram_id}\` ${u.username?`@${u.username}`:u.first_name||'User'} | ${fmtNum(u.points)}pts${u.is_blocked?' 🚫':''}${u.is_frozen?' 🧊':''}${u.is_vip?' 👑':''}`).join('\n'); const btns=[]; const nav=[]; if(page>0) nav.push({text:'⬅️',callback_data:`adm_user_list_${page-1}`}); if((page+1)*ps<all.length) nav.push({text:'➡️',callback_data:`adm_user_list_${page+1}`}); if(nav.length) btns.push(nav); btns.push([{text:'↩️ Back',callback_data:'adm_users'}]); const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:btns}}; if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}} const msg=await ctx.reply(text,opts); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); }
async function showTopUsers(ctx){ const top=await db.getTopUsers(10); let text=`🏆 *Top Users by Spending*\n\n`; if(!top.length) text+='_None._'; else{ const medals=['🥇','🥈','🥉']; top.forEach((u,i)=>{ text+=`${medals[i]||`${i+1}.`} ${u.username?`@${u.username}`:u.first_name||'User'}\n   💰 ${fmtNum(u.total_spent)} pts | 📦 ${u.total_orders} orders\n\n`; }); } const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'adm_users'}]]}}; if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}} const msg=await ctx.reply(text,opts); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); }
async function showVIPList(ctx){ const r=await db.query('SELECT * FROM users WHERE is_vip=true ORDER BY joined_at DESC'); let text=`👑 *VIP Users* (${r.rows.length})\n\n`+(r.rows.length?r.rows.map((u,i)=>`${i+1}. \`${u.telegram_id}\` ${u.username?`@${u.username}`:u.first_name||'User'} | ${fmtNum(u.points)} pts`).join('\n'):'_None._'); const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'adm_users'}]]}}; if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}} const msg=await ctx.reply(text,opts); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); }
async function showUserOrders(ctx,userId){ const orders=await db.getOrdersByUser(userId,10); const se={Completed:'✅',Pending:'⏳',Processing:'🔄',Partial:'🟡',Cancelled:'❌','In progress':'🔄'}; let text=`📦 *Orders for \`${userId}\`* (${orders.length})\n\n`+(orders.length?orders.map(o=>`${se[o.status]||'❓'} \`${o.order_ref}\`\n${o.service_name?.slice(0,40)}\n${o.quantity.toLocaleString()} | ${fmtNum(o.cost)} pts`).join('\n\n'):'_None._'); const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:`adm_user_${userId}`}]]}}; if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}} const msg=await ctx.reply(text,opts); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); }
async function showUserTxs(ctx,userId){ const txs=await db.getTransactions(userId,15); let text=`📊 *Transactions \`${userId}\`*\n\n`+(txs.length?txs.map(t=>`${t.points>0?'🟢 +':'🔴 '}${fmtNum(t.points)} — ${t.description?.slice(0,50)}\n${formatDate(t.created_at)}`).join('\n\n'):'_None._'); const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:`adm_user_${userId}`}]]}}; if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}} const msg=await ctx.reply(text,opts); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); }
async function promptMsgUser(ctx,userId=null){ const text=userId?`💬 Send message to \`${userId}\`:`:'💬 Send User ID:'; const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'adm_broadcast'}]]}}; let msgId; if(ctx.callbackQuery){try{await ctx.editMessageText(text,opts);msgId=ctx.callbackQuery.message.message_id;}catch(e){const m=await ctx.reply(text,opts);msgId=m.message_id;}}else{const m=await ctx.reply(text,opts);msgId=m.message_id;} if(userId){await db.setSession(ADMIN_ID,S.ADM_MSG_TEXT,{targetId:userId,lastMsgId:msgId});}else{await db.setSession(ADMIN_ID,S.ADM_MSG_UID,{lastMsgId:msgId});} }
async function handleMsgUidInput(ctx){ const sess=await db.getSession(ADMIN_ID); const id=parseInt(ctx.message?.text?.trim()); try{await ctx.deleteMessage();}catch(e){} if(isNaN(id)) return ctx.reply('⚠️ Invalid ID.'); try{await ctx.telegram.deleteMessage(ctx.chat.id,sess.data.lastMsgId);}catch(e){} const msg=await ctx.reply(`💬 Send message to \`${id}\`:`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Cancel',callback_data:'adm_broadcast'}]]}}); await db.setSession(ADMIN_ID,S.ADM_MSG_TEXT,{targetId:id,lastMsgId:msg.message_id}); }
async function handleMsgTextInput(ctx){ const sess=await db.getSession(ADMIN_ID); const msgText=ctx.message?.text||ctx.message?.caption||''; const photoId=ctx.message?.photo?.[ctx.message.photo.length-1]?.file_id||null; try{await ctx.deleteMessage();}catch(e){} if(!msgText&&!photoId) return ctx.reply('⚠️ Send message or photo.'); try{ if(photoId){await ctx.telegram.sendPhoto(sess.data.targetId,photoId,{caption:`📨 *Admin:*\n\n${msgText||''}`,parse_mode:'Markdown'});}else{await ctx.telegram.sendMessage(sess.data.targetId,`📨 *Admin:*\n\n${msgText}`,{parse_mode:'Markdown'});} }catch(e){ const msg=await ctx.reply('❌ Failed.',{reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'adm_broadcast'}]]}}); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); return; } try{await ctx.telegram.deleteMessage(ctx.chat.id,sess.data.lastMsgId);}catch(e){} await db.clearSession(ADMIN_ID); const msg=await ctx.reply(`✅ Sent to \`${sess.data.targetId}\`!`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'adm_broadcast'}]]}}); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); }

// ── BROADCAST ───────────────────────────────────────────────────────────────
async function showBroadcast(ctx){ const recent=await db.getBroadcasts(3); let text=`📢 *Broadcast*\n\nRecent:\n`+(recent.length?recent.map((b,i)=>`${i+1}. ${(b.message||'[Photo]').slice(0,40)} ✅${b.sent_count} ❌${b.failed_count}`).join('\n'):'_None._'); const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'📢 Broadcast All',callback_data:'adm_bc_all'},{text:'📸 With Photo',callback_data:'adm_bc_photo'}],[{text:'💬 Message User',callback_data:'adm_bc_user'}],[{text:'↩️ Back',callback_data:'adm_back'}]]}}; if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}} const msg=await ctx.reply(text,opts); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); }
async function promptBroadcast(ctx,withPhoto=false){ const text=withPhoto?'📸 Send photo with caption:':'📢 Type broadcast message:'; const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'adm_broadcast'}]]}}; let msgId; if(ctx.callbackQuery){try{await ctx.editMessageText(text,opts);msgId=ctx.callbackQuery.message.message_id;}catch(e){const m=await ctx.reply(text,opts);msgId=m.message_id;}}else{const m=await ctx.reply(text,opts);msgId=m.message_id;} await db.setSession(ADMIN_ID,withPhoto?S.ADM_BC_PHOTO:S.ADM_BC_MSG,{lastMsgId:msgId}); }
async function handleBroadcastInput(ctx){ const sess=await db.getSession(ADMIN_ID); const msgText=ctx.message?.text||ctx.message?.caption||''; const photoId=ctx.message?.photo?.[ctx.message.photo.length-1]?.file_id||null; try{await ctx.deleteMessage();}catch(e){} if(!msgText&&!photoId) return ctx.reply('⚠️ Send message or photo.'); const users=await db.getAllUsers(); try{await ctx.telegram.deleteMessage(ctx.chat.id,sess.data.lastMsgId);}catch(e){} const statusMsg=await ctx.reply(`📢 Sending to ${users.length}...`); let sent=0,failed=0; for(const u of users){ try{ if(photoId){await ctx.telegram.sendPhoto(u.telegram_id,photoId,{caption:msgText||'',parse_mode:'Markdown'});}else{await ctx.telegram.sendMessage(u.telegram_id,msgText,{parse_mode:'Markdown'});} sent++; }catch(e){failed++;} await new Promise(r=>setTimeout(r,50)); } await db.saveBroadcast(msgText,photoId,'ALL',sent,failed); try{await ctx.telegram.deleteMessage(ctx.chat.id,statusMsg.message_id);}catch(e){} await db.clearSession(ADMIN_ID); const msg=await ctx.reply(`✅ *Done!*\n\n✅ Sent: ${sent}\n❌ Failed: ${failed}`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'adm_broadcast'}]]}}); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); }

// ── SETTINGS ────────────────────────────────────────────────────────────────
async function showSettings(ctx){ const all=await db.getAllSettings(); const sm={}; all.forEach(s=>sm[s.key]=s.value);
const text=`⚙️ *Settings*\n\n💰 Markup: *${sm.markup_percent||50}%*\n👥 Ref Points: *${sm.points_per_refer||50}*\n🔧 Maintenance: *${sm.maintenance_mode==='true'?'✅ ON':'❌ OFF'}*\n📱 UPI ID: *${(sm.upi_id||'N/A').slice(0,20)}*\n💵 USDT: *${(sm.usdt_address||'N/A').slice(0,15)}...*\n🌐 USDT Net: *${sm.usdt_network||'TRC20'}*`;
const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[
  [{text:'💰 Set Markup %',callback_data:'adm_set_markup_percent'},{text:'👥 Set Ref Points',callback_data:'adm_set_points_per_refer'}],
  [{text:'📱 Set UPI ID',callback_data:'adm_set_upi_id'},{text:'💵 Set USDT Addr',callback_data:'adm_set_usdt_address'}],
  [{text:'🌐 USDT Network',callback_data:'adm_set_usdt_network'},{text:'📦 Point Packages',callback_data:'adm_set_point_packages'}],
  [{text:`🔧 Maintenance: ${sm.maintenance_mode==='true'?'ON ✅':'OFF ❌'}`,callback_data:`adm_toggle_maintenance_mode_${sm.maintenance_mode==='true'?'false':'true'}`}],
  [{text:`👥 Ref Bonus: ${sm.referral_bonus_enabled==='true'?'ON ✅':'OFF ❌'}`,callback_data:`adm_toggle_referral_bonus_enabled_${sm.referral_bonus_enabled==='true'?'false':'true'}`}],
  [{text:'📝 Maintenance Msg',callback_data:'adm_set_maintenance_message'},{text:'📜 Disclaimer',callback_data:'adm_set_disclaimer_text'}],
  [{text:'🔑 Update API Key',callback_data:'adm_set_smm_api_key'}],
  [{text:'↩️ Back',callback_data:'adm_back'}]
]}};
if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}}
const msg=await ctx.reply(text,opts); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); }

async function promptSetValue(ctx, key, label) {
  const cur = await db.getSetting(key);
  const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'adm_settings'}]]}};
  let msgId;
  if(ctx.callbackQuery){try{await ctx.editMessageText(`⚙️ *${label}*\n\nCurrent: \`${cur||'N/A'}\`\n\nSend new value:`,opts);msgId=ctx.callbackQuery.message.message_id;}catch(e){const m=await ctx.reply('Send value:',opts);msgId=m.message_id;}}
  else{const m=await ctx.reply('Send value:',opts);msgId=m.message_id;}
  await db.setSession(ADMIN_ID,S.ADM_SET_VALUE,{key,lastMsgId:msgId});
}

async function handleSetValueInput(ctx){
  const sess=await db.getSession(ADMIN_ID); const val=ctx.message?.text?.trim();
  try{await ctx.deleteMessage();}catch(e){} if(!val) return;
  await db.setSetting(sess.data.key, val);
  // If markup changed, update all service rates
  if(sess.data.key==='markup_percent'){
    const all=await db.getAllServices();
    const pct=parseFloat(val);
    for(const s of all){ await db.query('UPDATE services SET rate_markup=$1,updated_at=NOW() WHERE service_id=$2',[s.rate_original*(1+pct/100),s.service_id]); }
  }
  try{await ctx.telegram.deleteMessage(ctx.chat.id,sess.data.lastMsgId);}catch(e){}
  await db.clearSession(ADMIN_ID);
  const msg=await ctx.reply(`✅ *${sess.data.key}* updated!`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Settings',callback_data:'adm_settings'}]]}});
  await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
}

async function handleToggleSetting(ctx,key,val){ await db.setSetting(key,val); await ctx.answerCbQuery(`✅ ${key} → ${val}`); await showSettings(ctx); }

// ── STATS ────────────────────────────────────────────────────────────────────
async function showStats(ctx){ const stats=await db.getStats(); const smmBal=await smm.getBalance(); const smmBalText=smmBal.ok?`💵 SMM Balance: *$${parseFloat(smmBal.data?.balance||0).toFixed(2)}*`:'💵 SMM Balance: _Unable to fetch_'; const text=`📊 *Statistics*\n\n━━━━━━━━━━━━━━━━━\n👥 Users: *${stats.users}*\n⚡ Services: *${stats.svcCount}*\n📦 Total Orders: *${stats.total||0}*\n✅ Completed: *${stats.completed||0}*\n⏳ Pending: *${stats.pending||0}*\n❌ Cancelled: *${stats.cancelled||0}*\n💰 Revenue: *${fmtNum(stats.total_revenue||0)} pts*\n💳 Pay Approved: *${stats.approved||0}*\n${smmBalText}\n━━━━━━━━━━━━━━━━━`; const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'🔄 Refresh',callback_data:'adm_stats'},{text:'↩️ Back',callback_data:'adm_back'}]]}}; if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}} const msg=await ctx.reply(text,opts); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); }

// ── COUPONS ──────────────────────────────────────────────────────────────────
async function showCoupons(ctx){ const coupons=await db.getAllCoupons(); let text=`🏷 *Discount Coupons* (${coupons.length})\n\n`; if(!coupons.length) text+='_None._'; else text+=coupons.slice(0,8).map((c,i)=>`${i+1}. ${c.is_active?'✅':'❌'} \`${c.code}\` | ${c.discount_type==='PERCENT'?`${c.discount_value}%`:` ₹${c.discount_value}`} | Used: ${c.used_count}/${c.max_uses||'∞'}`).join('\n'); const btns=[[{text:'➕ Create Coupon',callback_data:'adm_coupon_create'}],...coupons.slice(0,5).map(c=>[{text:`${c.is_active?'🔴 Disable':'🟢 Enable'}: ${c.code}`,callback_data:`adm_coupon_tog_${c.id}`},{text:'🗑',callback_data:`adm_coupon_del_${c.id}`}]),[{text:'↩️ Back',callback_data:'adm_back'}]]; const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:btns}}; if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}} const msg=await ctx.reply(text,opts); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); }
async function promptCreateCoupon(ctx) {
  const sess = await db.getSession(ADMIN_ID);
  const oldMsgId = sess.data.lastMsgId;
  const r = await db.query('SELECT order_ref,service_name FROM orders ORDER BY created_at DESC LIMIT 10');
  const orders = r.rows;
  let ordersText = orders.length ? '\n\n📦 *Last orders (for filter):*\n' + orders.map((o,i)=>`${i+1}. \`${o.order_ref}\` ${o.service_name?.slice(0,25)}`).join('\n') : '';
  const text = `🏷 *Create Coupon*\n\nFormat:\n\`CODE TYPE VALUE [MIN_PTS] [MAX_USES] [ORDER_REF]\`\n\n*Type:* PERCENT or FLAT\n\n*Examples:*\n\`SAVE20 PERCENT 20 0 100\` — 20% off, 100 uses\n\`FLAT50 FLAT 50 0 50\` — ₹50 flat off\n\`VIP30 PERCENT 30 0 1 SBP-20250411-ABC\` — only for order holders${ordersText}`;
  const opts = { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{ text:'↩️ Back', callback_data:'adm_coupons' }]] }};
  const msg = await ctx.reply(text, opts);
  if (oldMsgId) { try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){} }
  await db.setSession(ADMIN_ID, S.ADM_COUPON_CODE, { lastMsgId:msg.message_id });
}
async function handleCouponInput(ctx) {
  const sess = await db.getSession(ADMIN_ID);
  const text = ctx.message?.text?.trim();
  try{await ctx.deleteMessage();}catch(e){}
  if (!text) return;
  const parts = text.split(/\s+/);
  if (parts.length < 3) return ctx.reply('⚠️ Format: CODE TYPE VALUE [MIN_PTS] [MAX_USES] [ORDER_REF]');
  const [code,type,value,minPts,maxUses,orderFilter] = parts;
  if (!['PERCENT','FLAT'].includes(type.toUpperCase())) return ctx.reply('⚠️ Type: PERCENT or FLAT');
  const val = parseFloat(value); if (isNaN(val)) return ctx.reply('⚠️ Invalid value.');
  try {
    const r = await db.query('INSERT INTO discount_coupons(code,discount_type,discount_value,min_points,max_uses,order_filter) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',
      [code.toUpperCase(),type.toUpperCase(),val,parseFloat(minPts||0)||0,parseInt(maxUses||0)||null,orderFilter||null]);
    const c = r.rows[0];
    const oldMsgId = sess.data.lastMsgId;
    const discStr = c.discount_type==='PERCENT'?`${c.discount_value}% OFF`:`₹${c.discount_value} OFF`;
    const msg = await ctx.reply(
      `✅ *Coupon Created!*\n\n🏷 Code: \`${c.code}\`\n💰 Discount: *${discStr}*\n👥 Max Uses: ${c.max_uses||'Unlimited'}${c.order_filter?`\n📦 Order Filter: \`${c.order_filter}\``:''}`,
      { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{ text:'🏷 Coupons', callback_data:'adm_coupons' }, { text:'↩️ Back', callback_data:'adm_back' }]] }}
    );
    if (oldMsgId) { try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){} }
    await db.clearSession(ADMIN_ID);
    await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
  } catch(e) {
    const msg = await ctx.reply('❌ Error — code may already exist.', { reply_markup:{ inline_keyboard:[[{ text:'↩️ Back', callback_data:'adm_coupons' }]] }});
    await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
  }
}

// ── SUPPORT ──────────────────────────────────────────────────────────────────
async function showSupportTickets(ctx){ const tickets=await db.getOpenTickets(); let text=`🆘 *Open Support Tickets* (${tickets.length})\n\n`; if(!tickets.length) text+='_No open tickets._'; else text+=tickets.slice(0,8).map((t,i)=>`${i+1}. \`${t.ticket_id}\` | ${t.username?`@${t.username}`:t.first_name||'User'}\n${t.message?.slice(0,50)||'[Photo]'}`).join('\n\n'); const btns=tickets.slice(0,8).map(t=>[{text:`${t.ticket_id} — ${t.username?`@${t.username}`:t.first_name||'User'}`,callback_data:`adm_ticket_${t.ticket_id}`}]); btns.push([{text:'↩️ Back',callback_data:'adm_back'}]); const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:btns}}; if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}} const msg=await ctx.reply(text,opts); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); }
async function showTicketDetail(ctx,ticketId){ const t=await db.getTicket(ticketId); if(!t){await ctx.answerCbQuery('Not found.');return;} const user=await db.getUser(t.user_id); const text=`🆘 *Ticket: ${t.ticket_id}*\n\n👤 ${getUserName(user)} (\`${t.user_id}\`)\n${t.message||'[Photo]'}\n📅 ${formatDate(t.created_at)}`; const btns=[[{text:'💬 Reply',callback_data:`adm_ticket_reply_${ticketId}`},{text:'✅ Close',callback_data:`adm_ticket_close_${ticketId}`}],[{text:'↩️ Back',callback_data:'adm_support'}]]; const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:btns}}; if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}} const msg=await ctx.reply(text,opts); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); }
async function promptTicketReply(ctx,ticketId){ const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Cancel',callback_data:`adm_ticket_${ticketId}`}]]}}; let msgId; if(ctx.callbackQuery){try{await ctx.editMessageText(`💬 *Reply to ${ticketId}*\n\nSend your reply:`,opts);msgId=ctx.callbackQuery.message.message_id;}catch(e){const m=await ctx.reply('Send reply:',opts);msgId=m.message_id;}} else{const m=await ctx.reply('Send reply:',opts);msgId=m.message_id;} await db.setSession(ADMIN_ID,S.ADM_REPLY_TICKET,{ticketId,lastMsgId:msgId}); }
async function handleTicketReplyInput(ctx){ const sess=await db.getSession(ADMIN_ID); const replyText=ctx.message?.text||ctx.message?.caption||''; const photoId=ctx.message?.photo?.[ctx.message.photo.length-1]?.file_id||null; try{await ctx.deleteMessage();}catch(e){} if(!replyText&&!photoId) return; const t=await db.getTicket(sess.data.ticketId); try{ if(photoId){await ctx.telegram.sendPhoto(t.user_id,photoId,{caption:`🛡 *Support Reply*\n\n🎫 \`${sess.data.ticketId}\`\n\n${replyText||''}`,parse_mode:'Markdown'});}else{await ctx.telegram.sendMessage(t.user_id,`🛡 *Support Reply*\n\n🎫 \`${sess.data.ticketId}\`\n\n${replyText}`,{parse_mode:'Markdown'});} }catch(e){} try{await ctx.telegram.deleteMessage(ctx.chat.id,sess.data.lastMsgId);}catch(e){} await db.clearSession(ADMIN_ID); const msg=await ctx.reply(`✅ Reply sent for \`${sess.data.ticketId}\``,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'adm_support'}]]}}); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); }
async function closeTicket(ctx,ticketId){ await db.closeTicket(ticketId); const t=await db.getTicket(ticketId); try{await ctx.telegram.sendMessage(t?.user_id,`✅ Your support ticket \`${ticketId}\` has been closed.`,{parse_mode:'Markdown'});}catch(e){} await ctx.answerCbQuery('✅ Ticket closed!'); await showSupportTickets(ctx); }

// ── ORDERS ──────────────────────────────────────────────────────────────────
async function showOrders(ctx){ const stats=await db.getOrderStats(); const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'⏳ Pending',callback_data:'adm_ord_list_p'},{text:'✅ Completed',callback_data:'adm_ord_list_c'}],[{text:'❌ Cancelled',callback_data:'adm_ord_list_x'},{text:'🔄 Refresh All',callback_data:'adm_ord_refresh'}],[{text:'↩️ Back',callback_data:'adm_back'}]]}};
if(ctx.callbackQuery){try{return await ctx.editMessageText(`📦 *Orders*\n\n📊 Total: *${stats.total||0}*\n✅ Completed: *${stats.completed||0}*\n⏳ Pending: *${stats.pending||0}*\n❌ Cancelled: *${stats.cancelled||0}*`,opts);}catch(e){}}
const msg=await ctx.reply(`📦 *Orders*`,opts); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id}); }

async function showOrderList(ctx, filter='p'){
  const stMap={p:'Pending',c:'Completed',x:'Cancelled'};
  const st=stMap[filter]||'Pending';
  const r=await db.query('SELECT o.*,u.username,u.first_name FROM orders o LEFT JOIN users u ON o.user_id=u.telegram_id WHERE o.status=$1 ORDER BY o.created_at DESC LIMIT 10',[st]);
  const orders=r.rows;
  const se={Completed:'✅',Pending:'⏳',Processing:'🔄',Partial:'🟡',Cancelled:'❌'};
  let text=`📦 *${st} Orders* (${orders.length})\n\n`;
  if(!orders.length) text+='_None._';
  else text+=orders.map(o=>`${se[o.status]||'❓'} \`${o.order_ref}\`\n${o.service_name?.slice(0,40)}\n👤 ${o.username?`@${o.username}`:o.first_name||'User'} | ${o.quantity.toLocaleString()}`).join('\n\n');
  const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'adm_orders'}]]}};
  if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}}
  const msg=await ctx.reply(text,opts); await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
}

async function refreshAllOrders(ctx){
  const pending=await db.getPendingOrders();
  if(!pending.length){await ctx.answerCbQuery('No pending orders.');return;}
  const ids=pending.filter(o=>o.smm_order_id).map(o=>o.smm_order_id);
  if(!ids.length){await ctx.answerCbQuery('No SMM order IDs.');return;}
  const result=await smm.getMultipleOrderStatus(ids);
  if(result.ok&&result.data&&typeof result.data==='object'){
    for(const order of pending){
      if(!order.smm_order_id) continue;
      const st=result.data[String(order.smm_order_id)];
      if(st&&!st.error){ await db.updateOrderStatus(order.order_ref,st.status,st.start_count,st.remains); }
    }
  }
  await ctx.answerCbQuery(`✅ Refreshed ${pending.length} orders!`);
  await showOrders(ctx);
}

async function showSmmBalance(ctx){
  const result=await smm.getBalance();
  const text=result.ok&&!result.data?.error
    ?`💵 *SMM Panel Balance*\n\n💰 Balance: *$${parseFloat(result.data.balance).toFixed(4)}*\n💱 Currency: *${result.data.currency}*`
    :`❌ Failed to fetch balance.\n${result.error||result.data?.error||'Check API key.'}`;
  await ctx.answerCbQuery();
  const sess=await db.getSession(ADMIN_ID);
  if(sess.data.lastMsgId) await safeDelete(ctx,ctx.chat.id,sess.data.lastMsgId);
  const msg=await ctx.reply(text,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'adm_back'}]]}});
  await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
}

// ── STATES MAP ───────────────────────────────────────────────────────────────
const STATES_MAP = {
  [S.ADM_BC_MSG]: handleBroadcastInput,
  [S.ADM_BC_PHOTO]: handleBroadcastInput,
  [S.ADM_MSG_UID]: handleMsgUidInput,
  [S.ADM_MSG_TEXT]: handleMsgTextInput,
  [S.ADM_BLOCK_REASON]: handleBlockInput,
  [S.ADM_TEMP_BLOCK]: handleTempBlockInput,
  [S.ADM_SEARCH_USER]: handleSearchInput,
  [S.ADM_REJECT_PAY]: handleRejectPaymentInput,
  [S.ADM_SET_VALUE]: handleSetValueInput,
  [S.ADM_COUPON_CODE]: handleCouponInput,
  [S.ADM_ADD_POINTS_UID]: handleAddPointsUidInput,
  [S.ADM_ADD_POINTS_AMT]: handleAddPointsAmtInput,
  [S.ADM_REPLY_TICKET]: handleTicketReplyInput,
};

module.exports = {
  S, STATES_MAP,
  showAdminPanel,
  showPayments, showPaymentList, showPaymentDetail, approvePayment, promptRejectPayment,
  showServicesMenu, syncServices, showServiceList,
  showUsersMenu, promptSearch, showUserProfile, promptBlock, handleUnblock, promptTempBlock,
  handleFreeze, handleUnfreeze, setVIP, promptAddPoints, showUserList, showTopUsers, showVIPList,
  showUserOrders, showUserTxs, promptMsgUser,
  showBroadcast, promptBroadcast,
  showSettings, promptSetValue, handleToggleSetting, showStats,
  showCoupons, promptCreateCoupon,
  showSupportTickets, showTicketDetail, promptTicketReply, closeTicket,
  showOrders, showOrderList, refreshAllOrders, showSmmBalance
};

// ── MANUAL ORDER NOTIFICATION ────────────────────────────────────────────────
const ORDER_NOTIFY_CHANNEL = process.env.SMM_ORDER_CHANNEL_ID || '-1002862139182';
const BOT_NAME_NOTIF = 'Social Booster Pro';

async function showSendNotificationMenu(ctx) {
  const sess = await db.getSession(ADMIN_ID);

  // Get last 10 orders to pick from
  const r = await db.query('SELECT o.*,u.username,u.first_name FROM orders o LEFT JOIN users u ON o.user_id=u.telegram_id ORDER BY o.created_at DESC LIMIT 10');
  const orders = r.rows;
  const se = { Completed:'✅', Pending:'⏳', Processing:'🔄', Partial:'🟡', Cancelled:'❌', 'In progress':'🔄' };

  let text = `📢 *Send Order Notification*\n\nSelect an order to send notification to @OrdersNotify channel:\n\n`;
  if (!orders.length) text += '_No orders yet._';

  const btns = orders.map(o => [{
    text: `${se[o.status]||'❓'} ${o.order_ref} | ${o.service_name?.slice(0,30)} | ${o.quantity}`,
    callback_data: `adm_notif_order_${o.order_ref}`
  }]);
  btns.push([{ text: '✏️ Custom Notification', callback_data: 'adm_notif_custom' }]);
  btns.push([{ text: '↩️ Back', callback_data: 'adm_back' }]);

  const opts = { parse_mode: 'Markdown', reply_markup: { inline_keyboard: btns }};
  const msg = await ctx.reply(text, opts);
  await db.setSession(ADMIN_ID, 'IDLE', { lastMsgId: msg.message_id });
  // Delete old message after sending new one (prevents disappearing responses)
  if (sess.data.lastMsgId) await safeDelete(ctx, ctx.chat.id, sess.data.lastMsgId);
}

async function sendOrderNotification(ctx, orderRef) {
  const order = await db.getOrder(orderRef);
  if (!order) { await ctx.answerCbQuery('Order not found.'); return; }

  const se = { Completed:'✅ Completed', Pending:'⏳ Pending', Processing:'🔄 Processing', Partial:'🟡 Partial', Cancelled:'❌ Cancelled', 'In progress':'🔄 In progress' };
  const status = se[order.status] || `✅ ${order.status}`;

  const notifText = `🎯 𝗡𝗲𝘄 𝗢𝗿𝗱𝗲𝗿 𝗦𝘂𝗯𝗺𝗶𝘁𝘁𝗲𝗱\n━━━━━━━━━•❈•━━━━━━━━━\n╰➤🖨 𝗦𝗘𝗥𝗩𝗜𝗖𝗘 𝗡𝗔𝗠𝗘 : ${order.service_name}\n╰➤🆔 𝗢𝗥𝗗𝗘𝗥 𝗜𝗗: ${order.order_ref}\n╰➤📡 𝗦𝗧𝗔𝗧𝗨𝗦: ${status}\n╰➤ 🔰𝗤𝗨𝗔𝗟𝗜𝗧𝗬: High 📶\n╰➤ 📦𝗧𝗢𝗧𝗔𝗟 𝗤𝗨𝗔𝗡𝗧𝗜𝗧𝗬 : ${order.quantity.toLocaleString()}\n╰➤ 💳𝗖𝗢𝗦𝗧 : ${fmtNum(order.cost)} pts\n\n🤖𝗕𝗢𝗧 𝗡𝗔𝗠𝗘 : ${BOT_NAME_NOTIF}\n━━━━━━━━━•❈•━━━━━━━━━`;

  try {
    await ctx.telegram.sendMessage(ORDER_NOTIFY_CHANNEL, notifText);
    await ctx.answerCbQuery('✅ Notification sent!', { show_alert: true });
  } catch(e) {
    await ctx.answerCbQuery('❌ Failed to send. Check bot is admin in channel.', { show_alert: true });
  }
}

async function promptCustomNotification(ctx) {
  const sess = await db.getSession(ADMIN_ID);
  
  const msg = await ctx.reply(
    `✏️ *Custom Notification*\n\nSend notification in this format (one per line):\n\`\`\`\nSERVICE_NAME\nORDER_ID\nSTATUS\nQUANTITY\nCOST\n\`\`\`\n\nExample:\n\`Instagram Followers\nSBP-20250410-ABC\n✅ Success\n1000\n50 pts\``,
    {
      parse_mode: 'Markdown',
      reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'adm_send_notif' }]] }
    }
  );
  await db.setSession(ADMIN_ID, 'ADM_CUSTOM_NOTIF', { lastMsgId: msg.message_id });
}

async function handleCustomNotifInput(ctx) {
  const sess = await db.getSession(ADMIN_ID);
  const text = ctx.message?.text?.trim();
  try { await ctx.deleteMessage(); } catch(e) {}
  if (!text) return;

  const lines = text.split('\n').map(l => l.trim());
  const [serviceName, orderId, status, quantity, cost] = lines;

  const notifText = `🎯 𝗡𝗲𝘄 𝗢𝗿𝗱𝗲𝗿 𝗦𝘂𝗯𝗺𝗶𝘁𝘁𝗲𝗱\n━━━━━━━━━•❈•━━━━━━━━━\n╰➤🖨 𝗦𝗘𝗥𝗩𝗜𝗖𝗘 𝗡𝗔𝗠𝗘 : ${serviceName || 'N/A'}\n╰➤🆔 𝗢𝗥𝗗𝗘𝗥 𝗜𝗗: ${orderId || 'N/A'}\n╰➤📡 𝗦𝗧𝗔𝗧𝗨𝗦: ${status || '✅ Success'}\n╰➤ 🔰𝗤𝗨𝗔𝗟𝗜𝗧𝗬: High 📶\n╰➤ 📦𝗧𝗢𝗧𝗔𝗟 𝗤𝗨𝗔𝗡𝗧𝗜𝗧𝗬 : ${quantity || 'N/A'}\n╰➤ 💳𝗖𝗢𝗦𝗧 : ${cost || 'N/A'}\n\n🤖𝗕𝗢𝗧 𝗡𝗔𝗠𝗘 : ${BOT_NAME_NOTIF}\n━━━━━━━━━•❈•━━━━━━━━━`;

  let sent = false;
  try {
    await ctx.telegram.sendMessage(ORDER_NOTIFY_CHANNEL, notifText);
    sent = true;
  } catch(e) {}

  try { await ctx.telegram.deleteMessage(ctx.chat.id, sess.data.lastMsgId); } catch(e) {}
  await db.clearSession(ADMIN_ID);

  const msg = await ctx.reply(
    sent ? `✅ *Notification sent to @OrdersNotify!*\n\nPreview:\n\n${notifText}` : `❌ Failed to send. Check bot admin rights.`,
    { parse_mode: 'Markdown', reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'adm_send_notif' }]] }}
  );
  await db.setSession(ADMIN_ID, 'IDLE', { lastMsgId: msg.message_id });
}

// Add to STATES_MAP
STATES_MAP['ADM_CUSTOM_NOTIF'] = handleCustomNotifInput;

module.exports.showSendNotificationMenu = showSendNotificationMenu;
module.exports.sendOrderNotification = sendOrderNotification;
module.exports.promptCustomNotification = promptCustomNotification;

// ── VOUCHER CODES (admin) ─────────────────────────────────────────────────────
async function showVouchers(ctx) {
  const sess = await db.getSession(ADMIN_ID);
  const oldMsgId = sess.data.lastMsgId;
  const vouchers = await db.getAllVoucherCodes();

  let text = `🎟 *Voucher Codes* (${vouchers.length})\n\n`;
  if (!vouchers.length) text += '_None created yet._';
  else text += vouchers.slice(0,8).map((v,i)=>`${i+1}. ${v.is_active?'✅':'❌'} \`${v.code}\`\n   💰 ${fmtNum(v.points)} pts | Used: ${v.used_count}/${v.max_uses||'∞'}${v.order_filter?`\n   📦 Filter: \`${v.order_filter}\``:''}`).join('\n\n');

  const btns = [[{ text:'➕ Create Voucher', callback_data:'adm_voucher_create' }]];
  vouchers.slice(0,5).forEach(v => btns.push([
    { text:`${v.is_active?'🔴 Disable':'🟢 Enable'}: ${v.code}`, callback_data:`adm_voucher_tog_${v.id}` },
    { text:'🗑', callback_data:`adm_voucher_del_${v.id}` }
  ]));
  btns.push([{ text:'↩️ Back', callback_data:'adm_back' }]);

  const msg = await ctx.reply(text, { parse_mode:'Markdown', reply_markup:{ inline_keyboard:btns }});
  if (oldMsgId) { try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){} }
  await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
}

async function promptCreateVoucher(ctx) {
  const sess = await db.getSession(ADMIN_ID);
  const oldMsgId = sess.data.lastMsgId;

  // Get last 10 orders for reference
  const r = await db.query('SELECT order_ref,service_name FROM orders ORDER BY created_at DESC LIMIT 10');
  const orders = r.rows;
  let ordersText = '';
  if (orders.length) {
    ordersText = '\n\n📦 *Recent orders for filter reference:*\n' + orders.map((o,i)=>`${i+1}. \`${o.order_ref}\` — ${o.service_name?.slice(0,30)}`).join('\n');
  }

  const msg = await ctx.reply(
    `🎟 *Create Voucher Code*\n\nSend in this format:\n\`CODE POINTS MAX_USES [ORDER_REF]\`\n\n*Examples:*\n\`GIFT100 100 50\` — 100pts, 50 max uses\n\`VIP500 500 1 SBP-20250101-ABC\` — 500pts, only for that order\n\`WELCOME200 200 0\` — unlimited uses${ordersText}`,
    { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{ text:'↩️ Back', callback_data:'adm_vouchers' }]] }}
  );
  if (oldMsgId) { try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){} }
  await db.setSession(ADMIN_ID,'ADM_VOUCHER_CREATE',{lastMsgId:msg.message_id});
}

async function handleVoucherCreateInput(ctx) {
  const sess = await db.getSession(ADMIN_ID);
  const text = ctx.message?.text?.trim();
  try{await ctx.deleteMessage();}catch(e){}
  if (!text) return;

  const parts = text.split(/\s+/);
  if (parts.length < 3) {
    await ctx.reply('⚠️ Format: CODE POINTS MAX_USES [ORDER_REF]');
    return;
  }

  const [code, pointsStr, maxUsesStr, orderFilter] = parts;
  const points = parseFloat(pointsStr);
  const maxUses = parseInt(maxUsesStr) || null;

  if (isNaN(points) || points <= 0) {
    await ctx.reply('⚠️ Invalid points amount.');
    return;
  }

  try {
    const v = await db.createVoucherCode(code.toUpperCase(), points, maxUses, orderFilter||null, null);
    const oldMsgId = sess.data.lastMsgId;
    const msg = await ctx.reply(
      `✅ *Voucher Created!*\n\n🎟 Code: \`${v.code}\`\n💰 Points: *${fmtNum(v.points)}*\n👥 Max Uses: *${v.max_uses||'Unlimited'}*${v.order_filter?`\n📦 Order Filter: \`${v.order_filter}\``:''}`,
      { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{ text:'🎟 Vouchers List', callback_data:'adm_vouchers' }, { text:'↩️ Back', callback_data:'adm_back' }]] }}
    );
    if (oldMsgId) { try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){} }
    await db.clearSession(ADMIN_ID);
    await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
  } catch(e) {
    const msg = await ctx.reply('❌ Error — code may already exist.', { reply_markup:{ inline_keyboard:[[{ text:'↩️ Back', callback_data:'adm_vouchers' }]] }});
    await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
  }
}

// Also update coupon creation to support order filter
async function handleCouponInputAdmin(ctx) {
  const sess = await db.getSession(ADMIN_ID);
  const text = ctx.message?.text?.trim();
  try{await ctx.deleteMessage();}catch(e){} if(!text) return;

  const parts = text.split(/\s+/);
  // FORMAT: CODE TYPE VALUE [MIN_POINTS] [MAX_USES] [ORDER_REF]
  if(parts.length<3) return ctx.reply('⚠️ Format: CODE TYPE VALUE [MIN_POINTS] [MAX_USES] [ORDER_REF]');
  const [code,type,value,minPts,maxUses,orderFilter] = parts;
  if(!['PERCENT','FLAT'].includes(type.toUpperCase())) return ctx.reply('⚠️ Type: PERCENT or FLAT');
  const val=parseFloat(value); if(isNaN(val)) return ctx.reply('⚠️ Invalid value.');

  try {
    const couponData = { code:code.toUpperCase(), discount_type:type.toUpperCase(), discount_value:val, min_points:parseFloat(minPts||0)||0, max_uses:parseInt(maxUses||0)||null, expires_at:null };
    const r = await db.query(
      'INSERT INTO discount_coupons(code,discount_type,discount_value,min_points,max_uses,order_filter) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',
      [couponData.code, couponData.discount_type, couponData.discount_value, couponData.min_points, couponData.max_uses, orderFilter||null]
    );
    const c = r.rows[0];
    const oldMsgId = sess.data.lastMsgId;
    const msg = await ctx.reply(
      `✅ *Coupon Created!*\n\n🏷 Code: \`${c.code}\`\n💰 ${c.discount_type==='PERCENT'?`${c.discount_value}%`:`₹${c.discount_value}`} OFF\n👥 Max Uses: ${c.max_uses||'Unlimited'}${c.order_filter?`\n📦 Order Filter: \`${c.order_filter}\``:''}`,
      { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{ text:'🏷 Coupons List', callback_data:'adm_coupons' }, { text:'↩️ Back', callback_data:'adm_back' }]] }}
    );
    if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
    await db.clearSession(ADMIN_ID);
    await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
  } catch(e) {
    await ctx.reply('❌ Error — code may already exist.');
  }
}

STATES_MAP['ADM_VOUCHER_CREATE'] = handleVoucherCreateInput;
// Override coupon handler to support order filter
STATES_MAP[S.ADM_COUPON_CODE] = handleCouponInputAdmin;

module.exports.showVouchers = showVouchers;
module.exports.promptCreateVoucher = promptCreateVoucher;
