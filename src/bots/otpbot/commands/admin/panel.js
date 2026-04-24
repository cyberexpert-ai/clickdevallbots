const db=require('../../database/database');
const {safeDelete,formatDate,fmtAmt,getUserName}=require('../../utils/helpers');
const ADMIN_ID=parseInt(process.env.OTP_ADMIN_ID)||8004114088;
const S={IDLE:'IDLE',ADM_BLOCK:'ADM_BLOCK_OTP',ADM_TEMP:'ADM_TEMP_OTP',ADM_REJECT_PAY:'ADM_REJECT_PAY_OTP',ADM_BC:'ADM_BC_OTP',ADM_REDEEM_CREATE:'ADM_REDEEM_CREATE_OTP',ADM_SET_VALUE:'ADM_SET_VALUE_OTP',ADM_TICKET_REPLY:'ADM_TICKET_REPLY_OTP',ADM_MSG_USER:'ADM_MSG_USER_OTP',ADM_ADJ_BAL:'ADM_ADJ_BAL_OTP'};
const STATES_MAP={};

async function showPanel(ctx,edit=false){
  const stats=await db.getStats();const pendingPay=(await db.getPendingPayments()).length;const openTkts=(await db.getOpenTickets()).length;
  const text=`👑 *Admin Panel — ClickDev OTP*\n\n━━━━━━━━━━━━━━━━━\n👥 Users: *${stats.users}*\n📦 Total Orders: *${stats.total||0}*\n✅ Completed: *${stats.completed||0}*\n💳 Pending Payments: *${pendingPay}*${pendingPay?' ⚠️':''}\n🆘 Open Tickets: *${openTkts}*\n💰 Revenue: *$${fmtAmt(stats.revenue||0)}*\n━━━━━━━━━━━━━━━━━`;
  const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[
    [{text:'💳 Payments',callback_data:'otp_adm_payments'},{text:'👥 Users',callback_data:'otp_adm_users'}],
    [{text:'📊 Stats',callback_data:'otp_adm_stats'},{text:'📢 Broadcast',callback_data:'otp_adm_broadcast'}],
    [{text:'⚙️ Settings',callback_data:'otp_adm_settings'},{text:'🎟 Redeem Codes',callback_data:'otp_adm_redeems'}],
    [{text:'🆘 Support',callback_data:'otp_adm_tickets'}]
  ]}};
  const sess=await db.getSession(ADMIN_ID);
  if(edit&&ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}}
  if(sess.data.lastMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,sess.data.lastMsgId);}catch(e){}}
  const msg=await ctx.reply(text,opts);
  await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
}

async function showPayments(ctx){
  const pending=await db.getPendingPayments();
  const r=await db.q("SELECT COUNT(*) FILTER(WHERE status='APPROVED') as approved, COUNT(*) FILTER(WHERE status='PENDING') as pending FROM otp_payments");
  const stats=r.rows[0];
  const text=`💳 *Payments*\n\n⏳ Pending: *${stats.pending||0}*\n✅ Approved: *${stats.approved||0}*`;
  const btns=[[{text:`⏳ Pending (${stats.pending||0})`,callback_data:'otp_adm_pay_list_p'},{text:'✅ Approved',callback_data:'otp_adm_pay_list_a'}],[{text:'↩️ Back',callback_data:'otp_adm_back'}]];
  const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:btns}};
  if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}}
  const msg=await ctx.reply(text,opts);const sess=await db.getSession(ADMIN_ID);await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
}
async function showPayList(ctx,status){
  const st=status==='p'?'PENDING':'APPROVED';
  const rows=status==='p'?await db.getPendingPayments():(await db.q(`SELECT p.*,u.username,u.first_name FROM otp_payments p LEFT JOIN otp_users u ON p.user_id=u.telegram_id WHERE p.status=$1 ORDER BY p.requested_at DESC LIMIT 10`,[st])).rows;
  let text=`💳 *${st} Payments* (${rows.length})\n`;
  const btns=rows.map(p=>[{text:`${p.payment_id} | $${fmtAmt(p.amount)} | ${p.username?`@${p.username}`:p.first_name||'User'}`,callback_data:`otp_adm_pay_detail_${p.payment_id}`}]);
  btns.push([{text:'↩️ Back',callback_data:'otp_adm_payments'}]);
  const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:btns}};
  if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}}
  const msg=await ctx.reply(text,opts);await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
}
async function showPayDetail(ctx,payId){
  const p=await db.getPayment(payId);if(!p){await ctx.answerCbQuery('Not found.');return;}
  const user=await db.getUser(p.user_id);const SE={PENDING:'⏳',APPROVED:'✅',REJECTED:'❌'};
  const text=`💳 *Payment*\n\n🆔 \`${p.payment_id}\`\n👤 ${getUserName(user)} (\`${p.user_id}\`)\n💵 $${fmtAmt(p.amount)} | ${p.method}\n${p.transaction_id?`🔢 \`${p.transaction_id}\``:''}\n${SE[p.status]||'❓'} ${p.status}`;
  const btns=[];
  if(p.status==='PENDING'){btns.push([{text:'✅ Approve + Credit',callback_data:`otp_adm_pay_approve_${payId}`}]);btns.push([{text:'❌ Reject',callback_data:`otp_adm_pay_reject_${payId}`}]);}
  if(p.screenshot_file_id)btns.push([{text:'📸 View Screenshot',callback_data:`otp_adm_pay_ss_${payId}`}]);
  btns.push([{text:'↩️ Back',callback_data:'otp_adm_payments'}]);
  const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:btns}};
  if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}}
  const msg=await ctx.reply(text,opts);await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
}
async function approvePayment(ctx,payId){
  const p=await db.getPayment(payId);if(!p){await ctx.answerCbQuery('Not found.');return;}
  const amtInr=parseFloat(p.amount)||0;const amtUsd=p.method==='UPI'?(amtInr/83):amtInr;
  await db.approvePayment(payId);await db.addBalance(p.user_id,amtUsd,'DEPOSIT',`Deposit via ${p.method} ${payId}`,payId);
  try{await ctx.telegram.sendMessage(p.user_id,`✅ *Deposit Approved!*\n\n🆔 \`${payId}\`\n💵 *$${fmtAmt(amtUsd)} added!*`,{parse_mode:'Markdown'});}catch(e){}
  await ctx.answerCbQuery('✅ Approved!');await showPayments(ctx);
}
async function promptRejectPay(ctx,payId){
  const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Cancel',callback_data:`otp_adm_pay_detail_${payId}`}]]}};
  let msgId;if(ctx.callbackQuery){try{await ctx.editMessageText(`❌ Reject \`${payId}\`\n\nSend reason:`,opts);msgId=ctx.callbackQuery.message.message_id;}catch(e){const m=await ctx.reply('Send reason:',opts);msgId=m.message_id;}}else{const m=await ctx.reply('Send reason:',opts);msgId=m.message_id;}
  await db.setSession(ADMIN_ID,S.ADM_REJECT_PAY,{payId,lastMsgId:msgId});
}
async function handleRejectPayInput(ctx){
  const sess=await db.getSession(ADMIN_ID);const reason=ctx.message?.text?.trim();try{await ctx.deleteMessage();}catch(e){}if(!reason)return;
  const p=await db.getPayment(sess.data.payId);await db.rejectPayment(sess.data.payId,reason);
  try{await ctx.telegram.sendMessage(p?.user_id,`❌ *Deposit Rejected*\n\nReason: ${reason}`,{parse_mode:'Markdown'});}catch(e){}
  try{await ctx.telegram.deleteMessage(ctx.chat.id,sess.data.lastMsgId);}catch(e){}
  await db.clearSession(ADMIN_ID);const msg=await ctx.reply('❌ Rejected.',{reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'otp_adm_payments'}]]}});
  await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
}

async function showUsers(ctx){
  const count=await db.getUserCount();
  const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'📋 All Users',callback_data:'otp_adm_user_list_0'}],[{text:'↩️ Back',callback_data:'otp_adm_back'}]]}};
  if(ctx.callbackQuery){try{return await ctx.editMessageText(`👥 *Users* (${count})`,opts);}catch(e){}}
  const msg=await ctx.reply(`👥 *Users* (${count})`,opts);await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
}
async function showUserList(ctx,page=0){
  const all=await db.getAllUsers();const ps=10;const paged=all.slice(page*ps,(page+1)*ps);
  let text=`📋 *Users* (${all.length}) — Page ${page+1}\n\n`+paged.map((u,i)=>`${page*ps+i+1}. \`${u.telegram_id}\` ${u.username?`@${u.username}`:u.first_name||'User'} | $${fmtAmt(u.balance)}${u.is_blocked?' 🚫':u.is_frozen?' 🧊':''}${u.is_vip?' 👑':''}`).join('\n');
  const nav=[];if(page>0)nav.push({text:'⬅️',callback_data:`otp_adm_user_list_${page-1}`});if((page+1)*ps<all.length)nav.push({text:'➡️',callback_data:`otp_adm_user_list_${page+1}`});
  const btns=[];if(nav.length)btns.push(nav);btns.push([{text:'↩️ Back',callback_data:'otp_adm_users'}]);
  const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:btns}};
  if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}}
  const msg=await ctx.reply(text,opts);await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
}
async function showUserProfile(ctx,userId,edit=false){
  const user=await db.getUser(userId);if(!user){const opts={reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'otp_adm_users'}]]}};if(edit&&ctx.callbackQuery){try{return await ctx.editMessageText(`⚠️ Not found.`,opts);}catch(e){}}const msg=await ctx.reply(`⚠️ Not found.`,opts);await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});return;}
  const text=`👤 *User*\n\n🆔 \`${user.telegram_id}\`\n👤 ${user.first_name||''}\n📱 ${user.username?`@${user.username}`:'N/A'}\n💵 Balance: *$${fmtAmt(user.balance)}*\n💸 Spent: *$${fmtAmt(user.total_spent)}*\n${user.is_vip?'👑 VIP\n':''}${user.is_blocked?'🚫 Blocked\n':user.is_frozen?'🧊 Frozen\n':'✅ Active\n'}📅 ${formatDate(user.joined_at)}`;
  const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[
    [{text:'💬 Message',callback_data:`otp_adm_msg_${userId}`},{text:'💵 Adjust Balance',callback_data:`otp_adm_adj_${userId}`}],
    user.is_vip?[{text:'👑 Remove VIP',callback_data:`otp_adm_vip_off_${userId}`}]:[{text:'👑 Give VIP',callback_data:`otp_adm_vip_on_${userId}`}],
    user.is_blocked?[{text:'✅ Unblock',callback_data:`otp_adm_unblock_${userId}`}]:[{text:'🚫 Block',callback_data:`otp_adm_block_${userId}`},{text:'🧊 Freeze',callback_data:`otp_adm_freeze_${userId}`}],
    [{text:'↩️ Back',callback_data:'otp_adm_users'}]
  ]}};
  if(edit&&ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}}
  const msg=await ctx.reply(text,opts);await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});
async function promptBlock(ctx,userId){const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Cancel',callback_data:`otp_adm_user_${userId}`}]]}};let msgId;if(ctx.callbackQuery){try{await ctx.editMessageText(`🚫 Block \`${userId}\`\nSend reason:`,opts);msgId=ctx.callbackQuery.message.message_id;}catch(e){const m=await ctx.reply('Reason:',opts);msgId=m.message_id;}}else{const m=await ctx.reply('Reason:',opts);msgId=m.message_id;}await db.setSession(ADMIN_ID,S.ADM_BLOCK,{targetId:userId,lastMsgId:msgId});}
async function handleBlockInput(ctx){const sess=await db.getSession(ADMIN_ID);const reason=ctx.message?.text?.trim();try{await ctx.deleteMessage();}catch(e){}if(!reason)return;await db.blockUser(sess.data.targetId,reason);try{await ctx.telegram.sendMessage(sess.data.targetId,`🚫 Blocked.\nReason: ${reason}`);}catch(e){}try{await ctx.telegram.deleteMessage(ctx.chat.id,sess.data.lastMsgId);}catch(e){}await db.clearSession(ADMIN_ID);const msg=await ctx.reply('✅ Blocked.',{reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'otp_adm_users'}]]}});await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});}
async function handleUnblock(ctx,userId){await db.unblockUser(userId);try{await ctx.telegram.sendMessage(userId,'✅ Unblocked!');}catch(e){}await ctx.answerCbQuery('✅ Unblocked!');await showUserProfile(ctx,userId,true);}
async function handleFreeze(ctx,userId){await db.freezeUser(userId);try{await ctx.telegram.sendMessage(userId,'🧊 Account frozen.');}catch(e){}await ctx.answerCbQuery('✅ Frozen!');await showUserProfile(ctx,userId,true);}
async function handleUnfreeze(ctx,userId){await db.unfreezeUser(userId);try{await ctx.telegram.sendMessage(userId,'✅ Account unfrozen!');}catch(e){}await ctx.answerCbQuery('✅ Unfrozen!');await showUserProfile(ctx,userId,true);}
async function setVIP(ctx,userId,vip){await db.setVIP(userId,vip);try{await ctx.telegram.sendMessage(userId,vip?'👑 VIP granted!':'VIP removed.');}catch(e){}await ctx.answerCbQuery(vip?'✅ VIP!':'✅ Removed!');await showUserProfile(ctx,userId,true);}
async function promptAdjBal(ctx,userId){const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Cancel',callback_data:`otp_adm_user_${userId}`}]]}};let msgId;if(ctx.callbackQuery){try{await ctx.editMessageText(`💵 Adjust balance for \`${userId}\`\nSend amount (+5 or -3):`,opts);msgId=ctx.callbackQuery.message.message_id;}catch(e){const m=await ctx.reply('Amount:',opts);msgId=m.message_id;}}else{const m=await ctx.reply('Amount:',opts);msgId=m.message_id;}await db.setSession(ADMIN_ID,S.ADM_ADJ_BAL,{targetId:userId,lastMsgId:msgId});}
async function handleAdjBalInput(ctx){const sess=await db.getSession(ADMIN_ID);const amt=parseFloat(ctx.message?.text?.trim());try{await ctx.deleteMessage();}catch(e){}if(isNaN(amt))return ctx.reply('⚠️ Invalid amount.');await db.addBalance(sess.data.targetId,amt,'ADMIN_ADJ',`Admin adjusted $${amt}`);try{await ctx.telegram.sendMessage(sess.data.targetId,`💵 ${amt>0?'Added':'Deducted'} $${Math.abs(amt)} by admin`);}catch(e){}try{await ctx.telegram.deleteMessage(ctx.chat.id,sess.data.lastMsgId);}catch(e){}await db.clearSession(ADMIN_ID);const msg=await ctx.reply(`✅ Adjusted $${amt}`,{reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'otp_adm_users'}]]}});await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});}
async function promptMsgUser(ctx,userId){const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Cancel',callback_data:`otp_adm_user_${userId}`}]]}};let msgId;if(ctx.callbackQuery){try{await ctx.editMessageText(`💬 Send message to \`${userId}\`:`,opts);msgId=ctx.callbackQuery.message.message_id;}catch(e){const m=await ctx.reply('Send message:',opts);msgId=m.message_id;}}else{const m=await ctx.reply('Send message:',opts);msgId=m.message_id;}await db.setSession(ADMIN_ID,S.ADM_MSG_USER,{targetId:userId,lastMsgId:msgId});}
async function handleMsgUserInput(ctx){const sess=await db.getSession(ADMIN_ID);const text=ctx.message?.text||'';const photo=ctx.message?.photo?.[ctx.message.photo.length-1]?.file_id||null;try{await ctx.deleteMessage();}catch(e){}try{if(photo)await ctx.telegram.sendPhoto(sess.data.targetId,photo,{caption:`📨 *Admin:*\n${text}`,parse_mode:'Markdown'});else await ctx.telegram.sendMessage(sess.data.targetId,`📨 *Admin:*\n${text}`,{parse_mode:'Markdown'});}catch(e){}try{await ctx.telegram.deleteMessage(ctx.chat.id,sess.data.lastMsgId);}catch(e){}await db.clearSession(ADMIN_ID);const msg=await ctx.reply('✅ Sent.',{reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'otp_adm_users'}]]}});await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});}

async function showStats(ctx){const stats=await db.getStats();const tb=stats.buyersBase+parseInt(stats.users||0);const tob=stats.boughtBase+parseInt(stats.total||0);const text=`📊 *Statistics*\n\n👥 Users: *${stats.users}*\n📦 Total: *${stats.total||0}*\n✅ Completed: *${stats.completed||0}*\n⭐️ OTP Orders: *${stats.otp_orders||0}*\n📧 Email Orders: *${stats.email_orders||0}*\n💰 Revenue: *$${fmtAmt(stats.revenue||0)}*\n\n👥 Overall Buyers: *${tb.toLocaleString()}*\n📦 Overall Bought: *${tob.toLocaleString()}*`;const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'🔄 Refresh',callback_data:'otp_adm_stats'},{text:'↩️ Back',callback_data:'otp_adm_back'}]]}};if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}}const msg=await ctx.reply(text,opts);await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});}

async function showBroadcast(ctx){const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'📢 Broadcast All',callback_data:'otp_adm_bc_all'}],[{text:'↩️ Back',callback_data:'otp_adm_back'}]]}};if(ctx.callbackQuery){try{return await ctx.editMessageText('📢 *Broadcast*\n\nSend message to all users:',opts);}catch(e){}}const msg=await ctx.reply('📢 *Broadcast*',opts);await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});}
async function promptBroadcast(ctx){const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Cancel',callback_data:'otp_adm_broadcast'}]]}};let msgId;if(ctx.callbackQuery){try{await ctx.editMessageText('📢 Type broadcast message:',opts);msgId=ctx.callbackQuery.message.message_id;}catch(e){const m=await ctx.reply('Send message:',opts);msgId=m.message_id;}}else{const m=await ctx.reply('Send message:',opts);msgId=m.message_id;}await db.setSession(ADMIN_ID,S.ADM_BC,{lastMsgId:msgId});}
async function handleBroadcastInput(ctx){const sess=await db.getSession(ADMIN_ID);const msgText=ctx.message?.text||ctx.message?.caption||'';const photoId=ctx.message?.photo?.[ctx.message.photo.length-1]?.file_id||null;try{await ctx.deleteMessage();}catch(e){}if(!msgText&&!photoId)return;const users=await db.getAllUsers();try{await ctx.telegram.deleteMessage(ctx.chat.id,sess.data.lastMsgId);}catch(e){}const statusMsg=await ctx.reply(`📢 Sending to ${users.length}...`);let sent=0,failed=0;for(const u of users){try{if(photoId)await ctx.telegram.sendPhoto(u.telegram_id,photoId,{caption:msgText||'',parse_mode:'Markdown'});else await ctx.telegram.sendMessage(u.telegram_id,msgText,{parse_mode:'Markdown'});sent++;}catch(e){failed++;}await new Promise(r=>setTimeout(r,50));}try{await ctx.telegram.deleteMessage(ctx.chat.id,statusMsg.message_id);}catch(e){}await db.clearSession(ADMIN_ID);const msg=await ctx.reply(`✅ Done! ✅${sent} ❌${failed}`,{reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'otp_adm_broadcast'}]]}});await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});}

async function showSettings(ctx){const all=await db.getAllSettings();const sm={};all.forEach(s=>sm[s.key]=s.value);const text=`⚙️ *Settings*\n\n💵 OTP Price: *$${sm.pricing_otp||1}*\n📧 Email Price: *$${sm.pricing_email||2}*\n📦 Min Deposit: *$${sm.min_deposit||10}*\n📱 UPI ID: *${(sm.upi_id||'N/A').slice(0,20)}*\n💵 USDT: *${(sm.usdt_address||'N/A').slice(0,15)}...*\n⭐️ OTP: *${sm.otp_enabled==='true'?'✅':'❌'}*\n📧 Email: *${sm.email_enabled==='true'?'✅':'❌'}*\n🔧 Maintenance: *${sm.maintenance_mode==='true'?'✅':'❌'}*`;const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'💵 OTP Price',callback_data:'otp_adm_set_pricing_otp'},{text:'📧 Email Price',callback_data:'otp_adm_set_pricing_email'}],[{text:'📱 UPI ID',callback_data:'otp_adm_set_upi_id'},{text:'💵 USDT Addr',callback_data:'otp_adm_set_usdt_address'}],[{text:'🌐 USDT Network',callback_data:'otp_adm_set_usdt_network'},{text:`⭐️ OTP: ${sm.otp_enabled==='true'?'ON':'OFF'}`,callback_data:`otp_adm_tog_otp_enabled_${sm.otp_enabled==='true'?'false':'true'}`}],[{text:`📧 Email: ${sm.email_enabled==='true'?'ON':'OFF'}`,callback_data:`otp_adm_tog_email_enabled_${sm.email_enabled==='true'?'false':'true'}`},{text:`🔧 Maint: ${sm.maintenance_mode==='true'?'ON':'OFF'}`,callback_data:`otp_adm_tog_maintenance_mode_${sm.maintenance_mode==='true'?'false':'true'}`}],[{text:'📝 5sim API Key',callback_data:'otp_adm_set_5sim_api_key'}],[{text:'↩️ Back',callback_data:'otp_adm_back'}]]}};if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}}const msg=await ctx.reply(text,opts);await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});}
async function promptSetValue(ctx,key,label){const cur=await db.getSetting(key);const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'otp_adm_settings'}]]}};let msgId;if(ctx.callbackQuery){try{await ctx.editMessageText(`⚙️ *${label}*\nCurrent: \`${cur||'N/A'}\`\n\nSend new value:`,opts);msgId=ctx.callbackQuery.message.message_id;}catch(e){const m=await ctx.reply('Send value:',opts);msgId=m.message_id;}}else{const m=await ctx.reply('Send value:',opts);msgId=m.message_id;}return msgId;}
async function handleToggle(ctx,key,val){await db.setSetting(key,val);await ctx.answerCbQuery(`✅ ${key} = ${val}`);await showSettings(ctx);}
async function handleSetValueInput(ctx){const sess=await db.getSession(ADMIN_ID);const val=ctx.message?.text?.trim();try{await ctx.deleteMessage();}catch(e){}if(!val)return;await db.setSetting(sess.data.key,val);try{await ctx.telegram.deleteMessage(ctx.chat.id,sess.data.lastMsgId);}catch(e){}await db.clearSession(ADMIN_ID);const msg=await ctx.reply(`✅ Updated!`,{reply_markup:{inline_keyboard:[[{text:'↩️ Settings',callback_data:'otp_adm_settings'}]]}});await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});}

async function showRedeems(ctx){const codes=await db.getAllRedeemCodes();let text=`🎟 *Redeem Codes* (${codes.length})\n\n`;if(!codes.length)text+='_None._';else text+=codes.slice(0,8).map((c,i)=>`${i+1}. ${c.is_active?'✅':'❌'} \`${c.code}\` — $${fmtAmt(c.amount)} | ${c.used_count}/${c.max_uses}`).join('\n');const btns=[[{text:'➕ Create Code',callback_data:'otp_adm_redeem_create'}],...codes.slice(0,5).map(c=>[{text:`${c.is_active?'🔴':'🟢'} ${c.code}`,callback_data:`otp_adm_redeem_tog_${c.id}`},{text:'🗑',callback_data:`otp_adm_redeem_del_${c.id}`}]),[{text:'↩️ Back',callback_data:'otp_adm_back'}]];const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:btns}};if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}}const msg=await ctx.reply(text,opts);await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});}
async function promptCreateRedeem(ctx){const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'otp_adm_redeems'}]]}};let msgId;if(ctx.callbackQuery){try{await ctx.editMessageText('🎟 *Create Redeem Code*\n\nFormat: `CODE AMOUNT MAX_USES`\n\nExample: `GIFT5 5 100`',opts);msgId=ctx.callbackQuery.message.message_id;}catch(e){const m=await ctx.reply('Send: CODE AMOUNT MAX_USES',opts);msgId=m.message_id;}}else{const m=await ctx.reply('Send: CODE AMOUNT MAX_USES',opts);msgId=m.message_id;}await db.setSession(ADMIN_ID,S.ADM_REDEEM_CREATE,{lastMsgId:msgId});}
async function handleRedeemCreateInput(ctx){const sess=await db.getSession(ADMIN_ID);const text=ctx.message?.text?.trim();try{await ctx.deleteMessage();}catch(e){}if(!text)return;const parts=text.split(/\s+/);if(parts.length<2)return ctx.reply('⚠️ Format: CODE AMOUNT MAX_USES');const[code,amt,maxUses]=parts;const amount=parseFloat(amt);if(isNaN(amount))return ctx.reply('⚠️ Invalid amount.');try{const c=await db.createRedeemCode(code,amount,parseInt(maxUses||1));try{await ctx.telegram.deleteMessage(ctx.chat.id,sess.data.lastMsgId);}catch(e){}await db.clearSession(ADMIN_ID);const msg=await ctx.reply(`✅ Code \`${c.code}\` created!\n💵 $${fmtAmt(c.amount)} | Max: ${c.max_uses}`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'otp_adm_redeems'}]]}});await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});}catch(e){const msg=await ctx.reply('❌ Error — code may exist.',{reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'otp_adm_redeems'}]]}});await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});}}

async function showTickets(ctx){const tickets=await db.getOpenTickets();let text=`🆘 *Open Tickets* (${tickets.length})\n\n`;if(!tickets.length)text+='_No open tickets._';else text+=tickets.slice(0,8).map((t,i)=>`${i+1}. \`${t.ticket_id}\` | ${t.username?`@${t.username}`:t.first_name||'User'}\n${t.message?.slice(0,50)||'[Photo]'}`).join('\n\n');const btns=tickets.slice(0,8).map(t=>[{text:`${t.ticket_id} — ${t.username?`@${t.username}`:t.first_name||'User'}`,callback_data:`otp_adm_ticket_${t.ticket_id}`}]);btns.push([{text:'↩️ Back',callback_data:'otp_adm_back'}]);const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:btns}};if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}}const msg=await ctx.reply(text,opts);await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});}
async function showTicketDetail(ctx,ticketId){const t=await db.getTicket(ticketId);if(!t){await ctx.answerCbQuery('Not found.');return;}const user=await db.getUser(t.user_id);const text=`🆘 *Ticket: ${t.ticket_id}*\n\n👤 ${getUserName(user)} (\`${t.user_id}\`)\n${t.message||'[Photo]'}\n📅 ${formatDate(t.created_at)}`;const btns=[[{text:'💬 Reply',callback_data:`otp_adm_ticket_reply_${ticketId}`},{text:'✅ Close',callback_data:`otp_adm_ticket_close_${ticketId}`}],[{text:'↩️ Back',callback_data:'otp_adm_tickets'}]];const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:btns}};if(ctx.callbackQuery){try{return await ctx.editMessageText(text,opts);}catch(e){}}const msg=await ctx.reply(text,opts);await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});}
async function promptTicketReply(ctx,ticketId){const opts={parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'↩️ Cancel',callback_data:`otp_adm_ticket_${ticketId}`}]]}};let msgId;if(ctx.callbackQuery){try{await ctx.editMessageText(`💬 Reply to ${ticketId}:`,opts);msgId=ctx.callbackQuery.message.message_id;}catch(e){const m=await ctx.reply('Reply:',opts);msgId=m.message_id;}}else{const m=await ctx.reply('Reply:',opts);msgId=m.message_id;}await db.setSession(ADMIN_ID,S.ADM_TICKET_REPLY,{ticketId,lastMsgId:msgId});}
async function handleTicketReplyInput(ctx){const sess=await db.getSession(ADMIN_ID);const text=ctx.message?.text||'';const photo=ctx.message?.photo?.[ctx.message.photo.length-1]?.file_id||null;try{await ctx.deleteMessage();}catch(e){}const t=await db.getTicket(sess.data.ticketId);try{if(photo)await ctx.telegram.sendPhoto(t.user_id,photo,{caption:`🛡 *Support Reply*\n🎫 \`${sess.data.ticketId}\`\n\n${text}`,parse_mode:'Markdown'});else await ctx.telegram.sendMessage(t.user_id,`🛡 *Support Reply*\n🎫 \`${sess.data.ticketId}\`\n\n${text}`,{parse_mode:'Markdown'});}catch(e){}try{await ctx.telegram.deleteMessage(ctx.chat.id,sess.data.lastMsgId);}catch(e){}await db.clearSession(ADMIN_ID);const msg=await ctx.reply('✅ Replied.',{reply_markup:{inline_keyboard:[[{text:'↩️ Back',callback_data:'otp_adm_tickets'}]]}});await db.setSession(ADMIN_ID,'IDLE',{lastMsgId:msg.message_id});}
async function closeTicket(ctx,ticketId){await db.closeTicket(ticketId);const t=await db.getTicket(ticketId);try{await ctx.telegram.sendMessage(t?.user_id,`✅ Ticket \`${ticketId}\` closed.`,{parse_mode:'Markdown'});}catch(e){}await ctx.answerCbQuery('✅ Closed!');await showTickets(ctx);}

STATES_MAP[S.ADM_BLOCK]=handleBlockInput;STATES_MAP[S.ADM_REJECT_PAY]=handleRejectPayInput;STATES_MAP[S.ADM_BC]=handleBroadcastInput;STATES_MAP[S.ADM_REDEEM_CREATE]=handleRedeemCreateInput;STATES_MAP[S.ADM_SET_VALUE]=handleSetValueInput;STATES_MAP[S.ADM_TICKET_REPLY]=handleTicketReplyInput;STATES_MAP[S.ADM_MSG_USER]=handleMsgUserInput;STATES_MAP[S.ADM_ADJ_BAL]=handleAdjBalInput;
}
module.exports={S,STATES_MAP,showPanel,showPayments,showPayList,showPayDetail,approvePayment,promptRejectPay,showUsers,showUserList,showUserProfile,promptBlock,handleUnblock,handleFreeze,handleUnfreeze,setVIP,promptAdjBal,promptMsgUser,showStats,showBroadcast,promptBroadcast,showSettings,promptSetValue,handleToggle,showRedeems,promptCreateRedeem,showTickets,showTicketDetail,promptTicketReply,closeTicket};
