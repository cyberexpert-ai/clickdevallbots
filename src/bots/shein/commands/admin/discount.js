const db = require('../../database/database');
const { ADMIN_ID, STATES } = require('../../utils/constants');

async function showDiscountMenu(ctx) {
  const codes = await db.getAllDiscountCodes();
  let text = `🏷 *Discount Codes*\n\nTotal: *${codes.length}*\n\n`;
  if (codes.length) {
    text += codes.slice(0, 8).map(c =>
      `• \`${c.code}\` — ${c.discount_type === 'PERCENT' ? `${c.discount_value}%` : `₹${c.discount_value}`} | Uses: ${c.used_count}/${c.max_uses || '∞'} | ${c.is_active ? '✅ Active' : '❌ Inactive'}`
    ).join('\n');
  } else {
    text += 'No discount codes yet.\n\nCreate one using the button below.';
  }

  const opts = {
    parse_mode: 'Markdown',
    reply_markup: {
      inline_keyboard: [
        [{ text: '➕ Create Code', callback_data: 'admin_disc_create' }],
        [{ text: '🗑 Delete Code', callback_data: 'admin_disc_del_menu' }, { text: '🔄 Toggle Code', callback_data: 'admin_disc_toggle_menu' }],
        [{ text: '↩️ Back', callback_data: 'admin_back' }]
      ]
    }
  };

  if (ctx.callbackQuery) {
    try { return await ctx.editMessageText(text, opts); } catch (e) {}
  }
  const msg = await ctx.reply(text, opts);
  await db.setSession(ADMIN_ID, 'IDLE', { lastMsgId: msg.message_id });
}

async function promptCreateDiscount(ctx) {
  const text = `➕ *Create Discount Code*\n\nSend in this format:\n\`CODE TYPE VALUE MIN_QTY MAX_USES\`\n\n*Examples:*\n\`SAVE10 PERCENT 10 1 100\` → 10% off, min qty 1, max 100 uses\n\`FLAT50 FLAT 50 2 50\` → ₹50 off, min qty 2, max 50 uses\n\nFor *unlimited* uses, put \`0\` as MAX_USES.`;
  const opts = {
    parse_mode: 'Markdown',
    reply_markup: { inline_keyboard: [[{ text: '↩️ Back', callback_data: 'admin_discounts' }]] }
  };

  let msgId;
  if (ctx.callbackQuery) {
    try { await ctx.editMessageText(text, opts); } catch (e) { const m = await ctx.reply(text, opts); msgId = m.message_id; }
    msgId = msgId || ctx.callbackQuery.message.message_id;
  } else {
    const m = await ctx.reply(text, opts);
    msgId = m.message_id;
  }
  await db.setSession(ADMIN_ID, STATES.ADMIN_DISCOUNT_CODE, { lastMsgId: msgId });
}

async function handleCreateDiscountInput(ctx) {
  const sess = await db.getSession(ADMIN_ID);
  const text = ctx.message?.text?.trim();
  try { await ctx.deleteMessage(); } catch (e) {}

  if (!text) return;
  const parts = text.split(/\s+/);
  if (parts.length < 4) {
    const msg = await ctx.reply('⚠️ Wrong format!\n\nUse: `CODE TYPE VALUE MIN_QTY MAX_USES`\nExample: `SAVE10 PERCENT 10 1 100`', { parse_mode: 'Markdown' });
    return;
  }

  const [code, type, value, minQty, maxUses] = parts;
  if (!['PERCENT', 'FLAT'].includes(type.toUpperCase())) {
    await ctx.reply('⚠️ TYPE must be `PERCENT` or `FLAT`', { parse_mode: 'Markdown' });
    return;
  }
  if (isNaN(parseFloat(value)) || isNaN(parseInt(minQty))) {
    await ctx.reply('⚠️ VALUE and MIN_QTY must be numbers.', { parse_mode: 'Markdown' });
    return;
  }

  const maxUsesVal = parseInt(maxUses) || null;
  const created = await db.createDiscountCode(
    code, type.toUpperCase(), parseFloat(value), null,
    parseInt(minQty) || 1, maxUsesVal === 0 ? null : maxUsesVal, null
  );

  try { await ctx.telegram.deleteMessage(ctx.chat.id, sess.data.lastMsgId); } catch (e) {}
  await db.clearSession(ADMIN_ID);

  const msg = await ctx.reply(
    `✅ *Discount Code Created!*\n\n🏷 Code: \`${created.code}\`\n💰 Type: ${type.toUpperCase() === 'PERCENT' ? `${value}% off` : `₹${value} off`}\n📦 Min Qty: ${minQty}\n🔢 Max Uses: ${maxUsesVal === 0 || !maxUses ? '∞ Unlimited' : maxUses}`,
    { parse_mode: 'Markdown', reply_markup: { inline_keyboard: [[{ text: '↩️ Back to Discounts', callback_data: 'admin_discounts' }]] } }
  );
  await db.setSession(ADMIN_ID, 'IDLE', { lastMsgId: msg.message_id });
}

async function showDeleteDiscountMenu(ctx) {
  const codes = await db.getAllDiscountCodes();
  if (!codes.length) {
    return ctx.answerCbQuery('No discount codes to delete.', { show_alert: true });
  }
  const buttons = codes.map(c => [{ text: `🗑 ${c.code} (${c.is_active ? 'Active' : 'Inactive'})`, callback_data: `admin_disc_del_${c.id}` }]);
  buttons.push([{ text: '↩️ Back', callback_data: 'admin_discounts' }]);
  const opts = { reply_markup: { inline_keyboard: buttons } };
  if (ctx.callbackQuery) {
    try { return await ctx.editMessageText('🗑 *Select code to delete:*', { parse_mode: 'Markdown', ...opts }); } catch (e) {}
  }
  await ctx.reply('🗑 Select code to delete:', opts);
}

async function handleDeleteDiscount(ctx, id) {
  const allCodes = await db.getAllDiscountCodes();
  const found = allCodes.find(c => c.id == id);
  await db.deleteDiscountCode(id);
  await ctx.answerCbQuery(`✅ Code ${found?.code || ''} deleted.`);
  await showDiscountMenu(ctx);
}

async function showToggleDiscountMenu(ctx) {
  const codes = await db.getAllDiscountCodes();
  if (!codes.length) {
    return ctx.answerCbQuery('No discount codes.', { show_alert: true });
  }
  const buttons = codes.map(c => [{ text: `${c.is_active ? '🔴 Disable' : '🟢 Enable'} — ${c.code}`, callback_data: `admin_disc_tog_${c.id}_${c.is_active ? '0' : '1'}` }]);
  buttons.push([{ text: '↩️ Back', callback_data: 'admin_discounts' }]);
  const opts = { parse_mode: 'Markdown', reply_markup: { inline_keyboard: buttons } };
  if (ctx.callbackQuery) {
    try { return await ctx.editMessageText('🔄 *Toggle Discount Codes:*', opts); } catch (e) {}
  }
  await ctx.reply('🔄 Toggle Discount Codes:', opts);
}

async function handleToggleDiscount(ctx, id, active) {
  await db.toggleDiscountCode(id, active === '1');
  await ctx.answerCbQuery(`✅ Code ${active === '1' ? 'enabled ✅' : 'disabled ❌'}`);
  await showDiscountMenu(ctx);
}

module.exports = {
  showDiscountMenu, promptCreateDiscount, handleCreateDiscountInput,
  showDeleteDiscountMenu, handleDeleteDiscount, showToggleDiscountMenu, handleToggleDiscount
};
