const db = require('../../database/database');
const { safeDelete, formatDate, fmtNum, genTicketId, getUserName } = require('../../utils/helpers');
const { mainKb } = require('./menu');
const ADMIN_ID = parseInt(process.env.SMM_ADMIN_ID) || 8004114088;

async function showStatistics(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;

  const stats = await db.getStats();
  const totalBuyers = parseInt(stats.buyersBase||14605) + parseInt(stats.users||0);
  const totalBought = parseInt(stats.boughtBase||346264) + parseInt(stats.total||0);

  const msg = await ctx.reply(
    `📊 *Social Booster Pro — Statistics*\n\n━━━━━━━━━━━━━━━━━\n👥 *Overall Service Buyers:* ${totalBuyers.toLocaleString()}\n🛒 *Overall Services Bought:* ${totalBought.toLocaleString()}\n⚡ *Active Services:* ${stats.svcCount||0}\n✅ *Completed Orders:* ${parseInt(stats.completed||0).toLocaleString()}\n━━━━━━━━━━━━━━━━━\n\n💯 *Trusted by thousands!*\n🔒 *Safe & Secure Service*`,
    { parse_mode:'Markdown', reply_markup:{ remove_keyboard:true, inline_keyboard:[[{ text:'🔙 Back', callback_data:'back_main' }]] }}
  );
  await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });
}

async function showDisclaimer(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;

  const text = await db.getSetting('disclaimer_text') || '⚠️ *Disclaimer*\n\nAll services are as described.';
  const msg = await ctx.reply(text, {
    parse_mode:'Markdown',
    reply_markup:{ remove_keyboard:true, inline_keyboard:[[{ text:'🔙 Back', callback_data:'back_main' }]] }
  });
  // Delete old message after sending new one (prevents disappearing responses)
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });
}

async function showReferEarn(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;

  const user = await db.getUser(userId);
  const ppr = await db.getSetting('points_per_refer') || '50';
  const link = `https://t.me/SocialBoosterProRoBot?start=ref_${user.refer_code}`;
  const refs = await db.getReferralsByUser(userId);

  const msg = await ctx.reply(
    `👥 *Refer & Earn*\n\n━━━━━━━━━━━━━━━━━\n💰 Earn *${ppr} points* per referral!\n\n🔗 *Your Link:*\n\`${link}\`\n\n📊 *Stats:*\n👥 Referrals: *${refs.length}*\n━━━━━━━━━━━━━━━━━\n\n*How it works:*\n1️⃣ Share your link\n2️⃣ Friend joins via link\n3️⃣ Friend joins both channels\n4️⃣ You get *${ppr} points* instantly!`,
    { parse_mode:'Markdown', reply_markup:{ remove_keyboard:true, inline_keyboard:[
      [{ text:'📋 Copy Link', callback_data:'refer_copy' }],
      [{ text:'👥 My Referrals', callback_data:'refer_list' }],
      [{ text:'🔙 Back', callback_data:'back_main' }]
    ]}}
  );
  // Delete old message after sending new one (prevents disappearing responses)
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });
}

async function showReferList(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;

  const refs = await db.getReferralsByUser(userId);
  let text = `👥 *My Referrals* (${refs.length})\n\n━━━━━━━━━━━━━━━━━\n`;
  if (!refs.length) text += '_No referrals yet._';
  else text += refs.slice(0,15).map((r,i)=>`${i+1}. ${r.username?`@${r.username}`:r.first_name||'User'} | +${fmtNum(r.points_earned)} pts\n_${formatDate(r.created_at)}_`).join('\n\n');

  const msg = await ctx.reply(text, { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{ text:'🔙 Back', callback_data:'show_refer' }]] }});
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  // Delete old message after sending new one (prevents disappearing responses)
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });
}

async function promptSupport(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;

  const msg = await ctx.reply(
    `🆘 *Support*\n\nDescribe your issue below.\n\nYou can send:\n📝 Text message\n📸 Photo with description\n\n_Our team will respond shortly!_`,
    { parse_mode:'Markdown', reply_markup:{ remove_keyboard:true, inline_keyboard:[[{ text:'🔙 Back', callback_data:'back_main' }]] }}
  );
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  await db.setSession(userId, 'SUPPORT_MESSAGE', { lastMsgId:msg.message_id });
}

async function handleSupportMessage(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const msgText = ctx.message?.text || ctx.message?.caption || '';
  const photoId = ctx.message?.photo?.[ctx.message.photo.length-1]?.file_id || null;
  if (!msgText && !photoId) return;

  const ticketId = genTicketId();
  const user = await db.getUser(userId);
  await db.createTicket(ticketId, userId, msgText, photoId);

  const adminText = `🆘 *Support Request*\n\n🎫 \`${ticketId}\`\n👤 ${getUserName(user)} (\`${userId}\`)\n\n${msgText||'[Photo attached]'}`;
  const kb = { inline_keyboard:[[{ text:'💬 Reply', callback_data:`adm_ticket_reply_${ticketId}` }, { text:'✅ Close', callback_data:`adm_ticket_close_${ticketId}` }]] };

  try {
    let adminMsg;
    if (photoId) adminMsg = await ctx.telegram.sendPhoto(ADMIN_ID, photoId, { caption:adminText, parse_mode:'Markdown', reply_markup:kb });
    else adminMsg = await ctx.telegram.sendMessage(ADMIN_ID, adminText, { parse_mode:'Markdown', reply_markup:kb });
    if (adminMsg) await db.setTicketAdminMsg(ticketId, adminMsg.message_id);
  } catch(e) {}

  const msg = await ctx.reply(
    `✅ *Support Request Sent!*\n\n🎫 Ticket: \`${ticketId}\`\n\nWe'll respond shortly!`,
    { parse_mode:'Markdown', ...mainKb() }
  );
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  await db.clearSession(userId);
  await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });
}

async function creditReferral(ctx, referrerId, referredId) {
  try {
    const ppr = parseFloat(await db.getSetting('points_per_refer')||'50');
    const enabled = await db.getSetting('referral_bonus_enabled');
    if (enabled !== 'true') return;
    const referrer = await db.getUser(referrerId);
    if (!referrer) return;
    await db.setReferred(referredId, referrerId);
    await db.createReferral(referrerId, referredId, ppr);
    await db.addPoints(referrerId, ppr, 'REFERRAL', `Referral bonus for user ${referredId}`, String(referredId));
    const referred = await db.getUser(referredId);
    await ctx.telegram.sendMessage(referrerId,
      `🎉 *New Referral!*\n\n👤 ${getUserName(referred)} joined!\n💰 You earned *${ppr} points*!`,
      { parse_mode:'Markdown' }
    );
  } catch(e) {}
}

module.exports = { showStatistics, showDisclaimer, showReferEarn, showReferList, promptSupport, handleSupportMessage, creditReferral };
