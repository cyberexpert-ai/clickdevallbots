const db = require('../../database/database');
const { safeDelete, fmtNum, genRandomOrderNotif } = require('../../utils/helpers');

const ADMIN_ID = parseInt(process.env.SMM_ADMIN_ID) || 8004114088;
const ORDER_CHANNEL_ID = process.env.SMM_ORDER_CHANNEL_ID || '-1002862139182';
const BOT_NAME = 'Social Booster Pro';

function buildNotifText(serviceName, orderId, status, quantity, cost) {
  return `🎯 𝗡𝗲𝘄 𝗢𝗿𝗱𝗲𝗿 𝗦𝘂𝗯𝗺𝗶𝘁𝘁𝗲𝗱\n━━━━━━━━━•❈•━━━━━━━━━\n╰➤🖨 𝗦𝗘𝗥𝗩𝗜𝗖𝗘 𝗡𝗔𝗠𝗘 : ${serviceName}\n╰➤🆔 𝗢𝗥𝗗𝗘𝗥 𝗜𝗗: ${orderId}\n╰➤📡 𝗦𝗧𝗔𝗧𝗨𝗦: ${status}\n╰➤ 🔰𝗤𝗨𝗔𝗟𝗜𝗧𝗬: High 📶\n╰➤ 📦𝗧𝗢𝗧𝗔𝗟 𝗤𝗨𝗔𝗡𝗧𝗜𝗧𝗬 : ${quantity}\n╰➤ 💳𝗖𝗢𝗦𝗧 : ${cost}\n\n🤖𝗕𝗢𝗧 𝗡𝗔𝗠𝗘 : ${BOT_NAME}\n━━━━━━━━━•❈•━━━━━━━━━`;
}

// ── MAIN MENU ─────────────────────────────────────────────────────────────────
async function showNotificationMenu(ctx) {
  const sess = await db.getSession(ADMIN_ID);
  const oldMsgId = sess.data.lastMsgId;

  const r = await db.query('SELECT * FROM orders ORDER BY created_at DESC LIMIT 8');
  const orders = r.rows;
  const SE = { Completed:'✅',Pending:'⏳',Processing:'🔄',Partial:'🟡',Cancelled:'❌','In progress':'🔄' };

  const buttons = [
    [{ text:'✏️ Manual — I Will Write', callback_data:'adm_notif_manual' }],
    [{ text:'🎲 Auto Random — Bulk Send', callback_data:'adm_notif_random' }],
  ];
  if (orders.length) {
    buttons.push([{ text:'── From Real Orders ──', callback_data:'noop' }]);
    orders.forEach(o => buttons.push([{
      text: `${SE[o.status]||'❓'} ${o.order_ref} | ${o.service_name?.slice(0,28)}`,
      callback_data: `adm_notif_order_${o.order_ref}`
    }]));
  }
  buttons.push([{ text:'↩️ Back', callback_data:'adm_back' }]);

  const msg = await ctx.reply(
    `📢 *Send Order Notification*\n\nTarget: @OrdersNotify\n\nChoose method:`,
    { parse_mode:'Markdown', reply_markup: { inline_keyboard: buttons }}
  );
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(ADMIN_ID, 'IDLE', { lastMsgId: msg.message_id });
}

// ── REAL ORDER NOTIFICATION ───────────────────────────────────────────────────
async function sendOrderNotification(ctx, orderRef) {
  const order = await db.getOrder(orderRef);
  if (!order) { await ctx.answerCbQuery('Order not found.'); return; }
  const SE = { Completed:'✅ Completed',Pending:'⏳ Pending',Processing:'🔄 Processing',Partial:'🟡 Partial',Cancelled:'❌ Cancelled','In progress':'🔄 In progress' };
  const notifText = buildNotifText(order.service_name, order.order_ref, SE[order.status]||`✅ ${order.status}`, order.quantity.toLocaleString(), `${fmtNum(order.cost)} pts`);
  try {
    await ctx.telegram.sendMessage(ORDER_CHANNEL_ID, notifText);
    await ctx.answerCbQuery('✅ Sent to @OrdersNotify!', { show_alert: true });
  } catch(e) {
    await ctx.answerCbQuery('❌ Failed! Bot must be admin in @OrdersNotify', { show_alert: true });
  }
}

// ── MANUAL NOTIFICATION ───────────────────────────────────────────────────────
async function promptManualNotification(ctx) {
  const sess = await db.getSession(ADMIN_ID);
  const oldMsgId = sess.data.lastMsgId;

  const msg = await ctx.reply(
    `✏️ *Manual Notification*\n\nSend 5 lines (one per line):\n\n*Line 1* → Service Name\n*Line 2* → Order ID\n*Line 3* → Status\n*Line 4* → Quantity\n*Line 5* → Cost\n\n📌 *Example:*\n\`Instagram Followers Premium\nSBP-20250411-XYZ\n✅ Success\n5,000\n250 pts\``,
    { parse_mode:'Markdown', reply_markup: { inline_keyboard: [[{ text:'↩️ Back', callback_data:'adm_send_notif' }]] }}
  );
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(ADMIN_ID, 'ADM_MANUAL_NOTIF', { lastMsgId: msg.message_id });
}

async function handleManualNotifInput(ctx) {
  const sess = await db.getSession(ADMIN_ID);
  const text = ctx.message?.text?.trim();
  try { await ctx.deleteMessage(); } catch(e) {}
  if (!text) return;

  const lines = text.split('\n').map(l => l.trim());
  const notifText = buildNotifText(
    lines[0]||'N/A', lines[1]||'N/A', lines[2]||'✅ Success',
    lines[3]||'N/A', lines[4]||'N/A'
  );

  let sent = false;
  try { await ctx.telegram.sendMessage(ORDER_CHANNEL_ID, notifText); sent = true; } catch(e) {}

  const oldMsgId = sess.data.lastMsgId;
  const msg = await ctx.reply(
    sent ? `✅ *Sent to @OrdersNotify!*\n\n*Preview:*\n\n${notifText}` : `❌ *Failed!* Bot must be admin in @OrdersNotify`,
    { parse_mode:'Markdown', reply_markup: { inline_keyboard: [
      [{ text:'📢 Send Another', callback_data:'adm_send_notif' }, { text:'↩️ Back', callback_data:'adm_back' }]
    ]}}
  );
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.clearSession(ADMIN_ID);
  await db.setSession(ADMIN_ID, 'IDLE', { lastMsgId: msg.message_id });
}

// ── RANDOM NOTIFICATION ───────────────────────────────────────────────────────
async function promptRandomCount(ctx) {
  const sess = await db.getSession(ADMIN_ID);
  const oldMsgId = sess.data.lastMsgId;

  const msg = await ctx.reply(
    `🎲 *Auto Random Notifications*\n\nBulk send random order notifications to @OrdersNotify\n\nHow many to send?`,
    { parse_mode:'Markdown', reply_markup: { inline_keyboard: [
      [{ text:'5',  callback_data:'adm_notif_send_random_5'  }, { text:'10', callback_data:'adm_notif_send_random_10' }, { text:'20', callback_data:'adm_notif_send_random_20'  }],
      [{ text:'50', callback_data:'adm_notif_send_random_50' }, { text:'100',callback_data:'adm_notif_send_random_100'}, { text:'200',callback_data:'adm_notif_send_random_200' }],
      [{ text:'↩️ Back', callback_data:'adm_send_notif' }]
    ]}}
  );
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(ADMIN_ID, 'IDLE', { lastMsgId: msg.message_id });
}

async function sendRandomNotifications(ctx, count) {
  const sess = await db.getSession(ADMIN_ID);
  const oldMsgId = sess.data.lastMsgId;

  const statusMsg = await ctx.reply(`⏳ Sending ${count} random notifications...`);
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }

  let sent = 0, failed = 0;
  for (let i = 0; i < count; i++) {
    const { svc, qty, cost, orderId } = genRandomOrderNotif();
    const notifText = buildNotifText(svc, orderId, '✅ Success', qty.toLocaleString(), `${cost} pts`);
    try { await ctx.telegram.sendMessage(ORDER_CHANNEL_ID, notifText); sent++; } catch(e) { failed++; }
    await new Promise(r => setTimeout(r, 600)); // flood protection
  }

  try { await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id); } catch(e) {}

  const msg = await ctx.reply(
    `✅ *Done!*\n\n📢 @OrdersNotify\n✅ Sent: *${sent}*\n❌ Failed: *${failed}*`,
    { parse_mode:'Markdown', reply_markup: { inline_keyboard: [
      [{ text:'🎲 Send More', callback_data:'adm_notif_random' }, { text:'↩️ Back', callback_data:'adm_back' }]
    ]}}
  );
  await db.clearSession(ADMIN_ID);
  await db.setSession(ADMIN_ID, 'IDLE', { lastMsgId: msg.message_id });
}

module.exports = {
  showNotificationMenu, sendOrderNotification,
  promptManualNotification, handleManualNotifInput,
  promptRandomCount, sendRandomNotifications,
  buildNotifText
};
