const db=require('../../database/database');
const {safeDelete}=require('../../utils/helpers');
async function showSettings(ctx){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const user=await db.getUser(userId);
  const msg=await ctx.reply(`⚙ *Settings*\n\n━━━━━━━━━━━━━━━━━`,{parse_mode:'Markdown',reply_markup:{remove_keyboard:true,inline_keyboard:[
    [{text:'🔑 API Section',callback_data:'otp_api_section'}],
    [{text:'📈 Statistics',callback_data:'otp_status'}],
    [{text:'🔗 Info Links',callback_data:'otp_info_links'}],
    [{text:'🔙 Back',callback_data:'otp_back_main'}]
  ]}});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}
async function showApiSection(ctx){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const user=await db.getUser(userId);
  const msg=await ctx.reply(`🔑 *API Section*\n\n━━━━━━━━━━━━━━━━━\n🔐 *Your API Key:*\n\`${user?.api_key||'N/A'}\`\n_(Tap to copy)_\n━━━━━━━━━━━━━━━━━`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[
    [{text:'🔄 Reset API Key',callback_data:'otp_reset_apikey'}],
    [{text:'📖 API Documentation',callback_data:'otp_api_docs'}],
    [{text:'🔙 Back',callback_data:'otp_settings'}]
  ]}});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}
async function showInfoLinks(ctx){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const msg=await ctx.reply(`🔗 *Info Links*\n\n━━━━━━━━━━━━━━━━━\n📢 Official Channel\n📋 Orders Notify\n💬 Support Chat\n━━━━━━━━━━━━━━━━━`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[
    [{text:'📢 Official Channel',url:'https://t.me/+bJ0GqqrEdIQ2OTBl'}],
    [{text:'📋 Orders Notify',url:'https://t.me/OrdersNotify'}],
    [{text:'💬 Support Chat',url:'https://t.me/+bJ0GqqrEdIQ2OTBl'}],
    [{text:'🔙 Back',callback_data:'otp_settings'}]
  ]}});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}
async function showSupport(ctx){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const msg=await ctx.reply(`👥 *Support*\n\nDescribe your issue below.\nWe'll respond shortly!`,{parse_mode:'Markdown',reply_markup:{remove_keyboard:true,inline_keyboard:[[{text:'🔙 Back',callback_data:'otp_back_main'}]]}});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(userId,'OTP_SUPPORT_MSG',{lastMsgId:msg.message_id});
}
async function handleSupportMsg(ctx){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const text=ctx.message?.text||ctx.message?.caption||'';const photoId=ctx.message?.photo?.[ctx.message.photo.length-1]?.file_id||null;
  if(!text&&!photoId)return;
  const ticketId=db.genTicketId();await db.createTicket(ticketId,userId,text,photoId);
  const u=await db.getUser(userId);const ADMIN_ID=parseInt(process.env.OTP_ADMIN_ID)||8004114088;
  const adminText=`👥 *Support*\n🎫 \`${ticketId}\`\n👤 ${u?.username?`@${u.username}`:u?.first_name||'User'} (\`${userId}\`)\n\n${text||'[Photo]'}`;
  const kb={inline_keyboard:[[{text:'💬 Reply',callback_data:`otp_adm_ticket_reply_${ticketId}`},{text:'✅ Close',callback_data:`otp_adm_ticket_close_${ticketId}`}]]};
  try{if(photoId)await ctx.telegram.sendPhoto(ADMIN_ID,photoId,{caption:adminText,parse_mode:'Markdown',reply_markup:kb});else await ctx.telegram.sendMessage(ADMIN_ID,adminText,{parse_mode:'Markdown',reply_markup:kb});}catch(e){}
  const msg=await ctx.reply(`✅ *Support Request Sent!*\n\n🎫 Ticket: \`${ticketId}\``,{parse_mode:'Markdown'});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.clearSession(userId);await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}
module.exports={showSettings,showApiSection,showInfoLinks,showSupport,handleSupportMsg};
