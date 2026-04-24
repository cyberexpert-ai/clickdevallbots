const db = require('../../database/database');
const { ADMIN_ID } = require('../../utils/constants');
const { safeDelete } = require('../../utils/helpers');

function getAdminMenuKeyboard() {
  return {
    inline_keyboard: [
      [{ text: '📂 Categories', callback_data: 'admin_categories' }, { text: '🎟 Vouchers', callback_data: 'admin_vouchers' }],
      [{ text: '💰 Prices', callback_data: 'admin_prices' }, { text: '📦 Orders', callback_data: 'admin_orders' }],
      [{ text: '👥 Users', callback_data: 'admin_users' }, { text: '📢 Broadcast', callback_data: 'admin_broadcast_menu' }],
      [{ text: '🏷 Discounts', callback_data: 'admin_discounts' }, { text: '📊 Stats', callback_data: 'admin_stats' }],
      [{ text: '🛡 Security', callback_data: 'admin_security' }, { text: '⚙️ Settings', callback_data: 'admin_settings' }]
    ]
  };
}

async function showAdminPanel(ctx, edit = false) {
  if (ctx.from.id !== ADMIN_ID) return;

  const stats = await db.getOrderStats();
  const userCount = await db.getUserCount();
  const pending = stats?.pending || 0;

  const text = `👑 *Admin Panel*\n\n━━━━━━━━━━━━━━━━━\n👥 Total Users: *${userCount}*\n📦 Total Orders: *${stats?.total || 0}*\n⏳ Pending Orders: *${pending}*${pending > 0 ? ' ⚠️' : ''}\n✅ Successful: *${stats?.accepted || 0}*\n💰 Revenue: *₹${parseFloat(stats?.revenue || 0).toFixed(2)}*\n━━━━━━━━━━━━━━━━━\n\nSelect a section:`;

  const opts = { parse_mode: 'Markdown', reply_markup: getAdminMenuKeyboard() };

  if (edit && ctx.callbackQuery) {
    try { return await ctx.editMessageText(text, opts); } catch (e) {}
  }

  const sess = await db.getSession(ctx.from.id);
  
  const msg = await ctx.reply(text, opts);
  await db.setSession(ctx.from.id, 'IDLE', { lastMsgId: msg.message_id });
}

module.exports = { showAdminPanel, getAdminMenuKeyboard };

// ── NOTIFICATION SYSTEM ──────────────────────────────────────────────────────
async function showNotifMenu(ctx) {
  const opts = { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[
    [{ text:'✏️ Manual Notification', callback_data:'adm_notif_manual' }],
    [{ text:'🎲 Auto Random', callback_data:'adm_notif_random' }],
    [{ text:'↩️ Back', callback_data:'admin_back' }]
  ]} };
  if (ctx.callbackQuery) { try { return await ctx.editMessageText('📢 *Send Notification*', opts); } catch(e) {} }
  await ctx.reply('📢 *Send Notification*', opts);
}

async function promptManualNotif(ctx) {
  const opts = { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{ text:'↩️ Cancel', callback_data:'adm_notif_menu' }]] } };
  if (ctx.callbackQuery) { try { await ctx.editMessageText('📢 Send your notification message (text/photo):', opts); return; } catch(e) {} }
  await ctx.reply('📢 Send notification:', opts);
}

async function sendRandomNotif(ctx, count) {
  const sampleOrders = [
    "🎉 {name} just bought Instagram Followers!",
    "⚡ New order from {name} — YouTube Views!",
    "🔥 {name} ordered TikTok Likes!",
    "✅ {name}'s order completed successfully!",
    "🚀 {name} boosted their Instagram with us!",
  ];
  const names = ['Rahul','Priya','Amit','Sneha','Rohan','Anjali','Vikram','Pooja','Arjun','Kavya'];
  const chanId = process.env.SHEIN_ORDERS_CHANNEL_ID || '-1002862139182';
  let sent = 0;
  for (let i = 0; i < parseInt(count); i++) {
    const name = names[Math.floor(Math.random()*names.length)];
    const template = sampleOrders[Math.floor(Math.random()*sampleOrders.length)];
    const msg = template.replace('{{name}}', name);
    try {
      await ctx.telegram.sendMessage(chanId, `🎯 𝗡𝗲𝘄 𝗢𝗿𝗱𝗲𝗿 𝗦𝘂𝗯𝗺𝗶𝘁𝘁𝗲𝗱\n━━━━━━━━━•❈•━━━━━━━━━\n${msg}\n━━━━━━━━━•❈•━━━━━━━━━`);
      sent++;
    } catch(e) {}
    await new Promise(r => setTimeout(r, 500));
  }
  const sess = await db.getSession(ctx.from.id);
  if (sess.data.lastMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, sess.data.lastMsgId); } catch(e) {} }
  const m = await ctx.reply(`✅ Sent ${sent}/${count} notifications!`);
  await db.setSession(ctx.from.id, 'IDLE', { lastMsgId: m.message_id });
}

module.exports.showNotifMenu = showNotifMenu;
module.exports.promptManualNotif = promptManualNotif;
module.exports.sendRandomNotif = sendRandomNotif;
