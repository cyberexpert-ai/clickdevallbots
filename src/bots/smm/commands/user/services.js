const db = require('../../database/database');
const smm = require('../../api/smm');
const { safeDelete, formatDate, fmtNum, getCategoryEmoji, genOrderRef } = require('../../utils/helpers');
const { mainKb } = require('./menu');
const logger = require('../../utils/logger');

const ADMIN_ID = parseInt(process.env.SMM_ADMIN_ID) || 8004114088;
const ORDER_CHANNEL_ID = process.env.SMM_ORDER_CHANNEL_ID || '-1002862139182';
const BOT_NAME = 'Social Booster Pro';

async function showCategories(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;

  let categories = [];
  try { categories = await db.getServiceCategories(); } catch(e) { logger.error('getServiceCategories: '+e.message); }

  let msg;
  if (!categories.length) {
    msg = await ctx.reply(
      `🛒 *Get Service*\n\n⚠️ No services available yet.\n\nPlease ask admin to sync services from the SMM panel.\n\nAdmin: Use /admin → ⚡ Services → 🔄 Sync from API`,
      { parse_mode:'Markdown', reply_markup:{ remove_keyboard:true, inline_keyboard:[[{ text:'🔙 Back', callback_data:'back_main' }]] }}
    );
  } else {
    const buttons = categories.map(cat => [{
      text:`${getCategoryEmoji(cat)} ${cat}`,
      callback_data:`svc_cat_${Buffer.from(cat).toString('base64').slice(0,40)}`
    }]);
    buttons.push([{ text:'🔙 Back', callback_data:'back_main' }]);

    msg = await ctx.reply(
      `🛒 *Select Platform/Category*\n\n📋 ${categories.length} categories available:`,
      { parse_mode:'Markdown', reply_markup:{ remove_keyboard:true, inline_keyboard:buttons }}
    );
  }

  await db.setSession(userId, 'SELECT_CATEGORY', { lastMsgId:msg.message_id });
}

async function showServicesByCategory(ctx, catB64) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;

  let cat, services = [];
  try {
    cat = Buffer.from(catB64, 'base64').toString('utf8');
    services = await db.getServicesByCategory(cat);
  } catch(e) { cat = '?'; }

  if (!services.length) {
    const msg = await ctx.reply('❌ No services in this category.', {
      reply_markup:{ inline_keyboard:[[{ text:'🔙 Back', callback_data:'show_services' }]] }
    });
  // Delete old message after sending new one (prevents disappearing responses)
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
    await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });
    return;
  }

  const PAGE_SIZE = 8;
  const buttons = services.slice(0,PAGE_SIZE).map(s=>[{
    text:`⚡ ${s.name.slice(0,46)} | ₹${fmtNum(s.rate_markup)}/1K`,
    callback_data:`svc_detail_${s.service_id}`
  }]);
  if (services.length > PAGE_SIZE) buttons.push([{ text:`➡️ More (${services.length-PAGE_SIZE})`, callback_data:`svc_pg_${catB64}_1` }]);
  buttons.push([{ text:'🔙 Categories', callback_data:'show_services' }]);

  const msg = await ctx.reply(
    `${getCategoryEmoji(cat)} *${cat}*\n\n📋 ${services.length} services — tap to order`,
    { parse_mode:'Markdown', reply_markup:{ inline_keyboard:buttons }}
  );
  // Delete old message after sending new one (prevents disappearing responses)
    if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  await db.setSession(userId, 'SELECT_SERVICE', { lastMsgId:msg.message_id, catB64, cat });
}

async function showServicesByPage(ctx, catB64, page) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const cat = Buffer.from(catB64,'base64').toString('utf8');
  const services = await db.getServicesByCategory(cat);
  const PAGE_SIZE = 8;
  const start = page * PAGE_SIZE;
  const paged = services.slice(start, start+PAGE_SIZE);

  const buttons = paged.map(s=>[{ text:`⚡ ${s.name.slice(0,46)} | ₹${fmtNum(s.rate_markup)}/1K`, callback_data:`svc_detail_${s.service_id}` }]);
  const nav = [];
  if (page>0) nav.push({ text:'⬅️ Prev', callback_data:`svc_pg_${catB64}_${page-1}` });
  if (start+PAGE_SIZE<services.length) nav.push({ text:'Next ➡️', callback_data:`svc_pg_${catB64}_${page+1}` });
  if (nav.length) buttons.push(nav);
  buttons.push([{ text:'🔙 Categories', callback_data:'show_services' }]);

  const msg = await ctx.reply(
    `${getCategoryEmoji(cat)} *${cat}* — Page ${page+1}\n📋 ${services.length} total`,
    { parse_mode:'Markdown', reply_markup:{ inline_keyboard:buttons }}
  );
  await db.setSession(userId, 'SELECT_SERVICE', { lastMsgId:msg.message_id, catB64, cat });
}

async function showServiceDetail(ctx, serviceId) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;

  const svc = await db.getService(parseInt(serviceId));
  if (!svc) {
    const msg = await ctx.reply('❌ Service not found.', { reply_markup:{ inline_keyboard:[[{ text:'🔙 Back', callback_data:'show_services' }]] }});
    if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  // Delete old message after sending new one (prevents disappearing responses)
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
    await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });
    return;
  }

  const user = await db.getUser(userId);
  const text = `⚡ *Service Details*\n\n━━━━━━━━━━━━━━━━━\n📛 *${svc.name}*\n📂 ${svc.category}\n💰 *Rate:* ₹${fmtNum(svc.rate_markup)} per 1000\n📦 *Min:* ${svc.min_qty.toLocaleString()}\n📦 *Max:* ${svc.max_qty.toLocaleString()}\n🔄 *Refill:* ${svc.refill?'✅':'❌'} | ❌ *Cancel:* ${svc.cancel_allowed?'✅':'❌'}\n${svc.description?`\n📝 _${svc.description.slice(0,120)}_\n`:''}\n━━━━━━━━━━━━━━━━━\n💰 Your Balance: *${fmtNum(user?.points)} pts*`;

  const msg = await ctx.reply(text, {
    parse_mode:'Markdown',
    reply_markup:{ inline_keyboard:[
      [{ text:'🛒 Place Order', callback_data:`svc_order_${svc.service_id}` }],
      [{ text:'🔙 Back', callback_data:sess.data.catB64?`svc_cat_${sess.data.catB64}`:'show_services' }]
    ]}
  });
  await db.setSession(userId, 'VIEW_SERVICE', { lastMsgId:msg.message_id, serviceId:svc.service_id, catB64:sess.data.catB64 });
}

async function promptOrderLink(ctx, serviceId) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const svc = await db.getService(parseInt(serviceId));
  if (!svc) { await ctx.answerCbQuery('Service not found.'); return; }

  const msg = await ctx.reply(
    `🔗 *Step 1: Enter Link*\n\n📛 *${svc.name.slice(0,60)}*\n\nSend the URL for this service:\n_Example: https://instagram.com/yourprofile_`,
    { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{ text:'🔙 Back', callback_data:`svc_detail_${serviceId}` }]] }}
  );
  // Delete old message after sending new one (prevents disappearing responses)
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  await db.setSession(userId, 'ORDER_ENTER_LINK', { lastMsgId:msg.message_id, serviceId:svc.service_id, serviceName:svc.name, category:svc.category, rateMarkup:svc.rate_markup, minQty:svc.min_qty, maxQty:svc.max_qty, catB64:sess.data.catB64 });
}

async function handleOrderLink(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const link = ctx.message?.text?.trim();

  if (!link || (!link.startsWith('http://') && !link.startsWith('https://'))) {
    const warn = await ctx.reply('⚠️ Please send a valid URL starting with http/https.');
    setTimeout(async()=>{ try{await ctx.telegram.deleteMessage(ctx.chat.id,warn.message_id);}catch(e){} }, 3000);
  // Delete old message after sending new one (prevents disappearing responses)
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
    return;
  }

  const msg = await ctx.reply(
    `📦 *Step 2: Enter Quantity*\n\n📛 *${sess.data.serviceName?.slice(0,60)}*\n🔗 \`${link.slice(0,60)}\`\n\n📋 Min: *${sess.data.minQty}* | Max: *${sess.data.maxQty}*\n\nSend quantity:`,
    { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{ text:'🔙 Back', callback_data:`svc_order_${sess.data.serviceId}` }]] }}
  );
  await db.setSession(userId, 'ORDER_ENTER_QTY', { ...sess.data, link, lastMsgId:msg.message_id });
}

async function handleOrderQty(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const qty = parseInt(ctx.message?.text?.trim());

  if (isNaN(qty) || qty < sess.data.minQty || qty > sess.data.maxQty) {
    const warn = await ctx.reply(`⚠️ Quantity must be between *${sess.data.minQty}* and *${sess.data.maxQty}*.`, { parse_mode:'Markdown' });
    setTimeout(async()=>{ try{await ctx.telegram.deleteMessage(ctx.chat.id,warn.message_id);}catch(e){} }, 3000);
  // Delete old message after sending new one (prevents disappearing responses)
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
    return;
  }

  const cost = (qty/1000)*sess.data.rateMarkup;
  const user = await db.getUser(userId);
  const canAfford = parseFloat(user?.points||0) >= cost;

  const msg = await ctx.reply(
    `✅ *Order Summary*\n\n━━━━━━━━━━━━━━━━━\n📛 ${sess.data.serviceName?.slice(0,60)}\n🔗 \`${sess.data.link?.slice(0,50)}\`\n📦 *Quantity:* ${qty.toLocaleString()}\n💰 *Cost:* ${fmtNum(cost)} pts\n💳 *Balance:* ${fmtNum(user?.points)} pts\n${!canAfford?'\n❌ *Insufficient balance!*':'\n✅ *Ready to place order*'}\n━━━━━━━━━━━━━━━━━`,
    { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[
      canAfford
        ? [{ text:'🚀 Place Order', callback_data:'order_confirm' }, { text:'🔙 Back', callback_data:`svc_order_${sess.data.serviceId}` }]
        : [{ text:'💳 Buy Points', callback_data:'show_buypoint' }, { text:'🔙 Back', callback_data:`svc_order_${sess.data.serviceId}` }]
    ]}}
  );
  await db.setSession(userId, 'ORDER_CONFIRM', { ...sess.data, qty, cost, lastMsgId:msg.message_id });
}

async function confirmOrder(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const user = await db.getUser(userId);

  if (parseFloat(user?.points||0) < sess.data.cost) {
    const msg = await ctx.reply('❌ *Insufficient points!*', { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{ text:'💳 Buy Points', callback_data:'show_buypoint' }]] }});
    if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  // Delete old message after sending new one (prevents disappearing responses)
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
    await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });
    return;
  }

  const orderRef = genOrderRef();
  const loadMsg = await ctx.reply('⏳ *Placing order...*', { parse_mode:'Markdown' });

  const result = await smm.placeOrder(sess.data.serviceId, sess.data.link, sess.data.qty);
  try { await ctx.telegram.deleteMessage(ctx.chat.id, loadMsg.message_id); } catch(e) {}

  if (!result.ok || result.data?.error) {
    const msg = await ctx.reply(
      `❌ *Order Failed!*\n\n⚠️ ${result.data?.error||'API error'}\n\n_Points NOT deducted. Try again or contact support._`,
      { parse_mode:'Markdown', ...mainKb() }
    );
  // Delete old message after sending new one (prevents disappearing responses)
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
    await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });
    return;
  }

  const smmOrderId = result.data?.order;
  await db.deductPoints(userId, sess.data.cost, 'ORDER', `Order: ${sess.data.serviceName?.slice(0,50)}`, orderRef);
  await db.createOrder(orderRef, smmOrderId, userId, sess.data.serviceId, sess.data.serviceName, sess.data.category, sess.data.link, sess.data.qty, sess.data.cost);
  await db.clearSession(userId);

  const msg = await ctx.reply(
    `✅ *Order Placed!*\n\n━━━━━━━━━━━━━━━━━\n🆔 *Ref:* \`${orderRef}\`\n🔢 *SMM ID:* \`${smmOrderId}\`\n📛 ${sess.data.serviceName?.slice(0,50)}\n📦 *Qty:* ${sess.data.qty.toLocaleString()}\n💰 *Cost:* ${fmtNum(sess.data.cost)} pts\n━━━━━━━━━━━━━━━━━\n⏳ Processing started!`,
    { parse_mode:'Markdown', ...mainKb() }
  );
  await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });

  try {
    await ctx.telegram.sendMessage(ORDER_CHANNEL_ID,
      `🎯 𝗡𝗲𝘄 𝗢𝗿𝗱𝗲𝗿 𝗦𝘂𝗯𝗺𝗶𝘁𝘁𝗲𝗱\n━━━━━━━━━•❈•━━━━━━━━━\n╰➤🖨 𝗦𝗘𝗥𝗩𝗜𝗖𝗘 𝗡𝗔𝗠𝗘 : ${sess.data.serviceName}\n╰➤🆔 𝗢𝗥𝗗𝗘𝗥 𝗜𝗗: ${orderRef}\n╰➤📡 𝗦𝗧𝗔𝗧𝗨𝗦: ✅ Success\n╰➤ 🔰𝗤𝗨𝗔𝗟𝗜𝗧𝗬: High 📶\n╰➤ 📦𝗧𝗢𝗧𝗔𝗟 𝗤𝗨𝗔𝗡𝗧𝗜𝗧𝗬 : ${sess.data.qty.toLocaleString()}\n╰➤ 💳𝗖𝗢𝗦𝗧 : ${fmtNum(sess.data.cost)} pts\n\n🤖𝗕𝗢𝗧 𝗡𝗔𝗠𝗘 : ${BOT_NAME}\n━━━━━━━━━•❈•━━━━━━━━━`
    );
  } catch(e) {}

  try {
    const uname = user.username?`@${user.username}`:(user.first_name||'User');
    await ctx.telegram.sendMessage(ADMIN_ID, `📦 *New Order*\n\n🆔 \`${orderRef}\`\n👤 ${uname} (\`${userId}\`)\n📛 ${sess.data.serviceName?.slice(0,50)}\n📦 ${sess.data.qty.toLocaleString()} | 💰 ${fmtNum(sess.data.cost)} pts`, { parse_mode:'Markdown' });
  } catch(e) {}
}

async function showMyOrders(ctx) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const orders = await db.getOrdersByUser(userId, 8);
  const SE = { Completed:'✅',Pending:'⏳',Processing:'🔄',Partial:'🟡',Cancelled:'❌','In progress':'🔄' };

  let text = `📦 *My Orders* (${orders.length})\n\n━━━━━━━━━━━━━━━━━\n`;
  if (!orders.length) text += '_No orders yet._';
  else text += orders.map(o=>`${SE[o.status]||'❓'} \`${o.order_ref}\`\n📛 ${o.service_name?.slice(0,40)}\n📦 ${o.quantity.toLocaleString()} | 💰 ${fmtNum(o.cost)} pts\n📅 ${formatDate(o.created_at)}`).join('\n\n');

  const buttons = orders.map(o=>[{ text:`${SE[o.status]||'❓'} ${o.order_ref}`, callback_data:`order_status_${o.order_ref}` }]);
  buttons.push([{ text:'🔙 Back', callback_data:'back_main' }]);

  const msg = await ctx.reply(text, { parse_mode:'Markdown', reply_markup:{ remove_keyboard:true, inline_keyboard:buttons }});
  await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });
}

async function showOrderStatus(ctx, orderRef) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const order = await db.getOrder(orderRef);
  if (!order || String(order.user_id)!==String(userId)) {
    const msg = await ctx.reply('❌ Order not found.', { reply_markup:{ inline_keyboard:[[{ text:'🔙 Back', callback_data:'my_orders' }]] }});
    if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  // Delete old message after sending new one (prevents disappearing responses)
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
    await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });
    return;
  }

  let liveStatus = null;
  if (order.smm_order_id) {
    const res = await smm.getOrderStatus(order.smm_order_id);
    if (res.ok && !res.data?.error) { liveStatus=res.data; await db.updateOrderStatus(orderRef, liveStatus.status, liveStatus.start_count, liveStatus.remains); }
  }

  const SE = { Completed:'✅',Pending:'⏳',Processing:'🔄',Partial:'🟡',Cancelled:'❌','In progress':'🔄' };
  const status = liveStatus?.status||order.status;
  const text = `📦 *Order Details*\n\n━━━━━━━━━━━━━━━━━\n🆔 \`${order.order_ref}\`\n📛 ${order.service_name?.slice(0,50)}\n🔗 \`${order.link?.slice(0,50)}\`\n📦 Qty: ${order.quantity.toLocaleString()} | 💰 ${fmtNum(order.cost)} pts\n${SE[status]||'❓'} *Status:* ${status}\n${liveStatus?.start_count!==undefined?`🚀 Start: ${liveStatus.start_count}\n`:''}${liveStatus?.remains!==undefined?`📉 Remains: ${liveStatus.remains}\n`:''}📅 ${formatDate(order.created_at)}\n━━━━━━━━━━━━━━━━━`;

  const msg = await ctx.reply(text, { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[
    [{ text:'🔄 Refresh', callback_data:`order_status_${orderRef}` }],
    [{ text:'🔙 My Orders', callback_data:'my_orders' }]
  ]}});
  if (oldMsgId) await safeDelete(ctx, ctx.chat.id, oldMsgId);
  await db.setSession(userId, 'IDLE', { lastMsgId:msg.message_id });
}

module.exports = { showCategories, showServicesByCategory, showServicesByPage, showServiceDetail, promptOrderLink, handleOrderLink, handleOrderQty, confirmOrder, showMyOrders, showOrderStatus };
