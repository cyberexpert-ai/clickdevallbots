const db=require('../../database/database');
const {safeDelete,formatDate,fmtAmt}=require('../../utils/helpers');
const {mainKb}=require('./menu');
async function showProfile(ctx){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const user=await db.getUser(userId);
  const text=`⚔️----------ᴜꜱᴇʀ ᴘʀᴏꜰɪʟᴇ----------⚔️\n   👤 Name : ${user?.first_name||'N/A'} ${user?.last_name||''}\n   🆔 User ID : \`${userId}\`\n   💵 Balance : $${fmtAmt(user?.balance)}\n   🔐 Api Key : \`${(user?.api_key||'N/A').slice(0,16)}...\`\n⚔️----------ᴜꜱᴇʀ ᴘʀᴏꜰɪʟᴇ----------⚔️`;
  const msg=await ctx.reply(text,{parse_mode:'Markdown',reply_markup:{remove_keyboard:true,inline_keyboard:[[{text:'📊 OTP History',callback_data:'otp_otp_history'},{text:'💳 Deposit History',callback_data:'otp_dep_history'}],[{text:'📋 Terms & Conditions',callback_data:'otp_terms'},{text:'🎟 Redeem Code',callback_data:'otp_redeem'}],[{text:'🔄 Refresh',callback_data:'otp_profile'}],[{text:'🔙 Back',callback_data:'otp_back_main'}]]}});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}
async function showOtpHistory(ctx){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const orders=await db.getOrdersByUser(userId,10);
  const SE={PENDING:'⏳',COMPLETED:'✅',CANCELLED:'❌',ACTIVE:'🟢'};
  let text=`📊 *OTP History* (${orders.length})\n\n━━━━━━━━━━━━━━━━━\n`;
  if(!orders.length)text+='_No orders yet._';
  else text+=orders.map(o=>`${SE[o.status]||'❓'} \`${o.order_id}\`\n📋 ${o.service_name||o.type}${o.phone_number?`\n📱 \`${o.phone_number}\``:o.email_address?`\n📧 \`${o.email_address}\``:''}\n${o.otp_code?`🔐 \`${o.otp_code}\`\n`:''}_${formatDate(o.created_at)}_`).join('\n\n');
  const msg=await ctx.reply(text,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'🔙 Back',callback_data:'otp_profile'}]]}});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}
async function showDepHistory(ctx){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const pays=await db.getPaymentsByUser(userId);const SE={PENDING:'⏳',APPROVED:'✅',REJECTED:'❌'};
  let text=`💳 *Deposit History* (${pays.length})\n\n━━━━━━━━━━━━━━━━━\n`;
  if(!pays.length)text+='_No deposits yet._';
  else text+=pays.map(p=>`${SE[p.status]||'❓'} \`${p.payment_id}\`\n💵 $${fmtAmt(p.amount)} | ${p.method}\n_${formatDate(p.requested_at)}_`).join('\n\n');
  const msg=await ctx.reply(text,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'🔙 Back',callback_data:'otp_profile'}]]}});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}
async function showTerms(ctx){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const msg=await ctx.reply(`📋 *Terms & Conditions*\n\n━━━━━━━━━━━━━━━━━\n1. All purchases are final.\n2. OTP numbers expire in 20 minutes.\n3. Temp emails expire in 1 hour.\n4. No refunds for used numbers.\n5. Do not use for illegal purposes.\n6. We reserve the right to suspend accounts.\n━━━━━━━━━━━━━━━━━`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'🔙 Back',callback_data:'otp_profile'}]]}});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}
async function showRedeemPrompt(ctx){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const msg=await ctx.reply(`🎟 *Redeem Code*\n\nSend your redeem code:`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'🔙 Back',callback_data:'otp_profile'}]]}});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(userId,'OTP_REDEEM',{lastMsgId:msg.message_id});
}
async function handleRedeemInput(ctx){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const code=ctx.message?.text?.trim().toUpperCase();if(!code)return;
  const rc=await db.getRedeemCode(code);
  if(!rc){const msg=await ctx.reply('❌ Invalid redeem code.',{reply_markup:{inline_keyboard:[[{text:'🔙 Back',callback_data:'otp_profile'}]]}});if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});return;}
  const used=await db.hasUsedRedeem(rc.id,userId);
  if(used||rc.used_count>=rc.max_uses){const msg=await ctx.reply('⚠️ Code already used or expired.',{reply_markup:{inline_keyboard:[[{text:'🔙 Back',callback_data:'otp_profile'}]]}});if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});return;}
  await db.useRedeemCode(rc.id,userId);await db.addBalance(userId,rc.amount,'REDEEM',`Redeem: ${code}`,code);
  const user=await db.getUser(userId);
  const msg=await ctx.reply(`🎉 *Code Redeemed!*\n\n🎟 \`${code}\`\n💵 *+$${fmtAmt(rc.amount)} added!*\n\n💰 Balance: $${fmtAmt(user?.balance)}`,{parse_mode:'Markdown',...mainKb()});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.clearSession(userId);await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}
module.exports={showProfile,showOtpHistory,showDepHistory,showTerms,showRedeemPrompt,handleRedeemInput};
