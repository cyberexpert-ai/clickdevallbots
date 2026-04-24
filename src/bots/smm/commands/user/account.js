const db = require('../../database/database');
const { safeDelete, formatDate, fmtNum } = require('../../utils/helpers');

async function showMyAccount(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;

  const user = await db.getUser(userId);
  const txs = await db.getTransactions(userId, 5);
  const refs = await db.getReferralsByUser(userId);
  const vipBadge = user?.is_vip ? ' 👑 VIP' : '';

  let txText = '';
  if (txs.length) txText = '\n\n📊 *Recent:*\n' + txs.map(t=>`${t.points>0?'🟢 +':'🔴 '}${fmtNum(t.points)} — ${t.description?.slice(0,40)}`).join('\n');

  const msg = await ctx.reply(
    `👤 *My Account*${vipBadge}\n\n━━━━━━━━━━━━━━━━━\n🆔 ID: \`${userId}\`\n👤 ${user?.first_name||'N/A'}\n📱 ${user?.username?`@${user.username}`:'N/A'}\n\n💰 *Balance:* ${fmtNum(user?.points)} pts\n📦 *Orders:* ${user?.total_orders||0}\n💸 *Spent:* ${fmtNum(user?.total_spent)} pts\n👥 *Referrals:* ${refs.length}\n📅 *Joined:* ${formatDate(user?.joined_at)}\n━━━━━━━━━━━━━━━━━${txText}`,
    { parse_mode:'Markdown', reply_markup:{ remove_keyboard:true, inline_keyboard:[
      [{ text:'📦 My Orders', callback_data:'my_orders' }, { text:'💳 Payments', callback_data:'pay_history' }],
      [{ text:'📊 Point History', callback_data:'point_history' }],
      [{ text:'🔙 Back', callback_data:'back_main' }]
    ]}}
  );
  await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });
}

async function showPointHistory(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;

  const txs = await db.getTransactions(userId, 20);
  let text = `📊 *Point History* (last 20)\n\n━━━━━━━━━━━━━━━━━\n`;
  if (!txs.length) text += '_No transactions yet._';
  else text += txs.map(t=>`${t.points>0?'🟢 +':'🔴 '}${fmtNum(t.points)} — ${t.description?.slice(0,50)}\n_${formatDate(t.created_at)}_`).join('\n\n');

  const msg = await ctx.reply(text, { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{ text:'🔙 Back', callback_data:'show_account' }]] }});
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  // Delete old message after sending new one (prevents disappearing responses)
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });
}

async function showPayHistory(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;

  const pays = await db.getPaymentsByUser(userId);
  const SE = { PENDING:'⏳', APPROVED:'✅', REJECTED:'❌' };
  let text = `💳 *Payment History* (${pays.length})\n\n━━━━━━━━━━━━━━━━━\n`;
  if (!pays.length) text += '_No payments yet._';
  else text += pays.map(p=>`${SE[p.status]||'❓'} \`${p.payment_id}\`\n💰 ₹${fmtNum(p.amount)} → ${fmtNum(p.points)} pts | ${p.method}\n📅 ${formatDate(p.requested_at)}`).join('\n\n');

  const msg = await ctx.reply(text, { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{ text:'🔙 Back', callback_data:'show_account' }]] }});
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });
}

module.exports = { showMyAccount, showPointHistory, showPayHistory };
