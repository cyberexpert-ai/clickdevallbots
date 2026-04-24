// ── BOT BUILDER SYSTEM ────────────────────────────────────────────────────────
// Used by both SMM and OTP parent bots
const { Telegraf } = require('telegraf');
const bb = require('../database/botbuilder');
const BASE_URL = process.env.RENDER_EXTERNAL_URL || 'https://clickdevallbots.onrender.com';
const CLICKDEV_CH = 'https://t.me/clickdeveloper';
const POWERED_BY = '@clickdeveloper';

// ── USER FACING ───────────────────────────────────────────────────────────────
async function showBotBuilder(ctx, parentBot, db) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const userBot = await bb.getUserBot(userId, parentBot);
  const plans = await bb.getPlans();

  let text, buttons;
  if (!userBot) {
    text = `🤖 *Create Your Own Bot*\n\n━━━━━━━━━━━━━━━━━\nWhite-label your own Telegram bot powered by our system!\n\n✅ Your own brand & username\n✅ Your own channels\n✅ Services from our panel\n✅ Powered by ${POWERED_BY}\n\n📋 *Available Plans:*\n`
      + plans.map(p=>`💎 *${p.name}* — ₹${p.price} for ${p.days} days`).join('\n')
      + `\n━━━━━━━━━━━━━━━━━`;
    buttons = [
      [{text:'🚀 Connect My Bot',callback_data:`bb_start_${parentBot}`}],
      [{text:'📖 How It Works',callback_data:`bb_howto_${parentBot}`}],
      [{text:'🔙 Back',callback_data:'back_main'}]
    ];
  } else {
    const active = userBot.is_active;
    const exp = userBot.plan_expires_at ? new Date(userBot.plan_expires_at).toLocaleDateString('en-IN') : 'N/A';
    const daysLeft = userBot.plan_expires_at ? Math.max(0,Math.ceil((new Date(userBot.plan_expires_at)-Date.now())/86400000)) : 0;
    text = `🤖 *Your Bot*\n\n━━━━━━━━━━━━━━━━━\n🤖 @${userBot.bot_username||'Not set'}\n📛 ${userBot.bot_name||'N/A'}\n${active?'✅ *Active*':'❌ *Inactive*'}\n${active?`⏰ Expires: *${exp}* (${daysLeft} days)`:'🔑 No active plan'}\n📢 Main Ch: ${userBot.main_channel_id?'✅ Set':'❌ Not set'}\n📋 Order Ch: ${userBot.order_channel_id?'✅ Set':'❌ Not set'}\n━━━━━━━━━━━━━━━━━`;
    buttons = [
      [{text:'📢 Set Main Channel',callback_data:`bb_set_main_${parentBot}`},{text:'📋 Set Order Channel',callback_data:`bb_set_order_${parentBot}`}],
      [{text:'💰 Set Markup %',callback_data:`bb_set_markup_${parentBot}`},{text:'📊 Bot Stats',callback_data:`bb_stats_${parentBot}`}],
      active ? [{text:'🔄 Renew Plan',callback_data:`bb_plans_${parentBot}`}] : [{text:'🔑 Activate Plan',callback_data:`bb_plans_${parentBot}`}],
      [{text:'❌ Disconnect Bot',callback_data:`bb_disconnect_${parentBot}`}],
      [{text:'🔙 Back',callback_data:'back_main'}]
    ];
  }

  const msg = await ctx.reply(text, { parse_mode:'Markdown', reply_markup:{ remove_keyboard:true, inline_keyboard:buttons }});
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
}

async function showHowItWorks(ctx, parentBot, db) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const msg = await ctx.reply(
    `📖 *How to Create Your Bot*\n\n━━━━━━━━━━━━━━━━━\n*Step 1️⃣ — Create Bot on Telegram*\n• Go to @BotFather\n• Send \`/newbot\`\n• Set name & username\n• Copy the bot token\n\n*Step 2️⃣ — Connect Here*\n• Tap "Connect My Bot"\n• Paste your bot token\n\n*Step 3️⃣ — Add Channels*\n• Set your main channel ID\n• Set your order channel ID\n⚠️ Your bot must be admin in order channel\n\n*Step 4️⃣ — Choose Plan & Activate*\n\n*Step 5️⃣ — Test Your Bot*\n• Open your bot\n• Send \`/connect\`\n• Join the required channels\n• Your bot is live! 🎉\n━━━━━━━━━━━━━━━━━\n💡 Services use our panel's API\n💡 You set your own markup %\n💡 Powered by ${POWERED_BY}`,
    { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{text:'🚀 Connect Now',callback_data:`bb_start_${parentBot}`},{text:'🔙 Back',callback_data:`bb_menu_${parentBot}`}]] }}
  );
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
}

async function promptBotToken(ctx, parentBot, db) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const msg = await ctx.reply(
    `🔑 *Connect Your Bot*\n\n━━━━━━━━━━━━━━━━━\nSend your bot token from @BotFather:\n\n_Example:_\n\`1234567890:AABBccDDeeFfGgHhIiJjKkLlMmNnOoPpQqRr\`\n━━━━━━━━━━━━━━━━━\n\n⚠️ Never share your token publicly!`,
    { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{text:'🔙 Back',callback_data:`bb_menu_${parentBot}`}]] }}
  );
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(userId, `BB_TOKEN_${parentBot.toUpperCase()}`, { lastMsgId: msg.message_id, parentBot });
}

async function handleTokenInput(ctx, parentBot, db) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const token = ctx.message?.text?.trim();
  try { await ctx.deleteMessage(); } catch(e) {}

  if (!token || !token.match(/^\d+:[A-Za-z0-9_-]{35,}$/)) {
    const warn = await ctx.reply('⚠️ Invalid token format. Please send a valid bot token from @BotFather.');
    setTimeout(async()=>{ try{await ctx.telegram.deleteMessage(ctx.chat.id,warn.message_id);}catch(e){} }, 4000);
    return;
  }

  const existing = await bb.getUserBotByToken(token);
  if (existing && existing.owner_id !== userId) {
    const msg = await ctx.reply('❌ This token is already connected by another user.', { reply_markup:{ inline_keyboard:[[{text:'🔙 Back',callback_data:`bb_menu_${parentBot}`}]] }});
    if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
    await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id}); return;
  }

  const verifyMsg = await ctx.reply('⏳ *Verifying bot token...*',{parse_mode:'Markdown'});
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }

  let botInfo;
  try {
    const testBot = new Telegraf(token);
    botInfo = await testBot.telegram.getMe();
    await testBot.telegram.deleteWebhook();
  } catch(e) {
    try{await ctx.telegram.deleteMessage(ctx.chat.id,verifyMsg.message_id);}catch(e2){}
    const msg = await ctx.reply('❌ Invalid token or bot unreachable. Check token and try again.', { reply_markup:{ inline_keyboard:[[{text:'🔙 Back',callback_data:`bb_menu_${parentBot}`}]] }});
    await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id}); return;
  }
  try{await ctx.telegram.deleteMessage(ctx.chat.id,verifyMsg.message_id);}catch(e){}

  const userBot = await bb.createUserBot(userId, parentBot, token, botInfo.username, botInfo.first_name);
  const plans = await bb.getPlans();
  const planBtns = plans.map(p=>[{text:`💎 ${p.name} — ₹${p.price} (${p.days} days)`,callback_data:`bb_buy_${userBot.id}_${p.id}`}]);
  planBtns.push([{text:'🔙 Back',callback_data:`bb_menu_${parentBot}`}]);

  const msg = await ctx.reply(
    `✅ *Bot Connected!*\n\n━━━━━━━━━━━━━━━━━\n🤖 *@${botInfo.username}*\n📛 ${botInfo.first_name}\n━━━━━━━━━━━━━━━━━\n\n🎯 *Select a plan to activate:*`,
    { parse_mode:'Markdown', reply_markup:{ inline_keyboard:planBtns }}
  );
  await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}

async function showPlans(ctx, parentBot, db) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const userBot = await bb.getUserBot(userId, parentBot);
  if (!userBot) { await showBotBuilder(ctx,parentBot,db); return; }
  const plans = await bb.getPlans();
  const btns = plans.map(p=>[{text:`💎 ${p.name} — ₹${p.price} (${p.days} days)`,callback_data:`bb_buy_${userBot.id}_${p.id}`}]);
  btns.push([{text:'🔙 Back',callback_data:`bb_menu_${parentBot}`}]);
  const msg = await ctx.reply(`📋 *Select Plan*\n\nChoose a plan for your bot:`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:btns}});
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}

async function handleBuyPlan(ctx, userBotId, planId, db, adminId) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const plan = await bb.getPlan(parseInt(planId));
  const userBot = await bb.getUserBotById(parseInt(userBotId));
  if (!plan||!userBot) { await ctx.answerCbQuery('Not found.'); return; }
  const upiId = process.env.SMM_UPI_ID || 'yourname@upi';
  const msg = await ctx.reply(
    `💰 *Plan Activation*\n\n━━━━━━━━━━━━━━━━━\n📋 *${plan.name}* — ${plan.days} days\n💵 *₹${plan.price}*\n📛 ${plan.description||''}\n━━━━━━━━━━━━━━━━━\n\n📱 Pay via UPI:\n\`${upiId}\`\n\nAfter payment, tap the button below to notify admin.`,
    { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[
      [{text:'✅ I Paid — Notify Admin',callback_data:`bb_paid_${userBotId}_${planId}`}],
      [{text:'🔙 Back',callback_data:`bb_plans_${userBot.parent_bot}`}]
    ]}}
  );
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}

async function handlePaidNotify(ctx, userBotId, planId, db, adminId) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const plan = await bb.getPlan(parseInt(planId));
  const userBot = await bb.getUserBotById(parseInt(userBotId));
  if (!plan||!userBot) { await ctx.answerCbQuery('Not found.'); return; }
  const user = await db.getUser(userId);
  const uname = user?.username?`@${user.username}`:(user?.first_name||'User');
  try {
    await ctx.telegram.sendMessage(adminId,
      `💰 *Bot Plan Payment*\n\n━━━━━━━━━━━━━━━━━\n👤 ${uname} (\`${userId}\`)\n🤖 @${userBot.bot_username}\n📋 *${plan.name}* — ₹${plan.price} (${plan.days} days)\n━━━━━━━━━━━━━━━━━`,
      { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[
        [{text:`✅ Activate ${plan.days} days`,callback_data:`bb_adm_activate_${userBotId}_${planId}`},{text:'❌ Reject',callback_data:`bb_adm_reject_${userId}`}]
      ]}}
    );
  } catch(e) {}
  const msg = await ctx.reply(`✅ *Notified!*\n\nAdmin will activate your bot after verifying payment.`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'🔙 Back',callback_data:`bb_menu_${userBot.parent_bot}`}]]}});
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}

async function promptSetChannel(ctx, parentBot, type, db) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const isMain = type==='main';
  const msg = await ctx.reply(
    `📢 *Set ${isMain?'Main':'Order'} Channel*\n\n━━━━━━━━━━━━━━━━━\nSend channel info in this format:\n\n\`CHANNEL_ID https://t.me/yourchannel\`\n\nExample:\n\`-1001234567890 https://t.me/mychannel\`\n━━━━━━━━━━━━━━━━━\n\n*Get channel ID:*\n• Add @userinfobot to your channel\n• Forward any message — it shows the ID`,
    { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{text:'🔙 Back',callback_data:`bb_menu_${parentBot}`}]] }}
  );
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(userId, `BB_CH_${type.toUpperCase()}_${parentBot.toUpperCase()}`, { lastMsgId:msg.message_id, parentBot, type });
}

async function handleSetChannel(ctx, db) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const { parentBot, type } = sess.data;
  const text = ctx.message?.text?.trim();
  try { await ctx.deleteMessage(); } catch(e) {}
  const parts = text?.split(/\s+/);
  if (!parts||parts.length<2||!parts[0].match(/^-?\d+$/)) {
    const warn=await ctx.reply('⚠️ Format: CHANNEL_ID https://t.me/yourchannel');
    setTimeout(async()=>{try{await ctx.telegram.deleteMessage(ctx.chat.id,warn.message_id);}catch(e){}},4000); return;
  }
  const [chanId, chanLink] = parts;
  const userBot = await bb.getUserBot(userId, parentBot);
  if (!userBot) return;
  if (type==='main') await bb.setUserBotChannels(userBot.id,chanId,chanLink,userBot.order_channel_id,userBot.order_channel_link);
  else await bb.setUserBotChannels(userBot.id,userBot.main_channel_id,userBot.main_channel_link,chanId,chanLink);
  const msg = await ctx.reply(`✅ *${type==='main'?'Main':'Order'} Channel Set!*\n\n🆔 \`${chanId}\`\n🔗 ${chanLink}`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'🔙 Back',callback_data:`bb_menu_${parentBot}`}]]}});
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.clearSession(userId);
  await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}

async function promptSetMarkup(ctx, parentBot, db) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const userBot = await bb.getUserBot(userId, parentBot);
  const msg = await ctx.reply(`💰 *Set Markup %*\n\nCurrent: *${userBot?.markup_percent||30}%*\n\nSend your markup percentage:\n_Example: 30 (means 30% markup on service price)_`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'🔙 Back',callback_data:`bb_menu_${parentBot}`}]]}});
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(userId,`BB_MARKUP_${parentBot.toUpperCase()}`,{lastMsgId:msg.message_id,parentBot});
}

async function handleSetMarkup(ctx, db) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const { parentBot } = sess.data;
  const pct = parseFloat(ctx.message?.text?.trim());
  try { await ctx.deleteMessage(); } catch(e) {}
  if (isNaN(pct)||pct<0||pct>500) {
    const warn=await ctx.reply('⚠️ Enter a valid percentage (0-500).');
    setTimeout(async()=>{try{await ctx.telegram.deleteMessage(ctx.chat.id,warn.message_id);}catch(e){}},3000); return;
  }
  const userBot = await bb.getUserBot(userId, parentBot);
  if (userBot) await bb.setUserBotMarkup(userBot.id, pct);
  const msg = await ctx.reply(`✅ *Markup Set to ${pct}%*`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'🔙 Back',callback_data:`bb_menu_${parentBot}`}]]}});
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.clearSession(userId);
  await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}

async function disconnectBot(ctx, parentBot, db) {
  const userId = ctx.from.id;
  const sess = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const userBot = await bb.getUserBot(userId, parentBot);
  if (userBot) {
    try { const b=new Telegraf(userBot.bot_token); await b.telegram.deleteWebhook(); } catch(e) {}
    await bb.deleteUserBot(userBot.id);
  }
  const msg = await ctx.reply(`✅ *Bot Disconnected.*\n\nYou can connect a new bot anytime.`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'🔙 Back',callback_data:`bb_menu_${parentBot}`}]]}});
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}

// ── USER BOT /connect COMMAND ─────────────────────────────────────────────────
async function handleUserBotConnect(ctx, userBotRecord) {
  const channels = [];
  if (userBotRecord.main_channel_id && userBotRecord.main_channel_link) {
    channels.push({ id:userBotRecord.main_channel_id, link:userBotRecord.main_channel_link, name:'📢 Main Channel' });
  }
  if (userBotRecord.order_channel_id && userBotRecord.order_channel_link) {
    channels.push({ id:userBotRecord.order_channel_id, link:userBotRecord.order_channel_link, name:'📋 Order Channel' });
  }
  // Always add ClickDev channel (user doesn't need to be admin here)
  channels.push({ id:'clickdeveloper', link:CLICKDEV_CH, name:'📣 ClickDev Official' });

  const btns = channels.map(ch=>[{text:`Join ${ch.name}`,url:ch.link}]);
  btns.push([{text:'✅ I Joined All — Verify',callback_data:'userbot_verify'}]);

  await ctx.reply(
    `✅ *Bot Connected Successfully!*\n\n━━━━━━━━━━━━━━━━━\n🤖 *${userBotRecord.bot_name}*\n\n_Powered by ${POWERED_BY}_\n━━━━━━━━━━━━━━━━━\n\n📢 Please join the required channels to continue:`,
    { parse_mode:'Markdown', reply_markup:{ inline_keyboard:btns }}
  );
}

// ── ADMIN PANEL BOT BUILDER ───────────────────────────────────────────────────
async function showAdminBotBuilder(ctx, parentBot, db, adminId) {
  const sess = await db.getSession(adminId);
  const oldMsgId = sess.data.lastMsgId;
  const allBots = await bb.getAllUserBots(parentBot);
  const plans = await bb.getPlans();
  const active = allBots.filter(b=>b.is_active).length;
  const text = `🤖 *Bot Builder Admin*\n\n━━━━━━━━━━━━━━━━━\n📊 Total Bots: *${allBots.length}*\n✅ Active: *${active}*\n📋 Plans: *${plans.length}*\n━━━━━━━━━━━━━━━━━`;
  const opts = { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[
    [{text:'📋 Manage Plans',callback_data:`bb_adm_plans_${parentBot}`},{text:'🤖 All User Bots',callback_data:`bb_adm_bots_${parentBot}_0`}],
    [{text:'↩️ Back',callback_data:'adm_back'}]
  ]}};
  const msg = await ctx.reply(text, opts);
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(adminId,'IDLE',{lastMsgId:msg.message_id});
}

async function showAdminPlans(ctx, parentBot, db, adminId) {
  const sess = await db.getSession(adminId);
  const oldMsgId = sess.data.lastMsgId;
  const plans = await bb.getPlans();
  let text = `📋 *Bot Builder Plans*\n\n`;
  if (!plans.length) text += '_No plans yet._';
  else text += plans.map((p,i)=>`${i+1}. 💎 *${p.name}* — ₹${p.price} / ${p.days} days\n   _${p.description||''}_`).join('\n\n');
  const btns = [[{text:'➕ Add Plan',callback_data:`bb_adm_add_plan_${parentBot}`}],
    ...plans.map(p=>[{text:`✏️ ${p.name}`,callback_data:`bb_adm_edit_plan_${p.id}_${parentBot}`},{text:'🗑',callback_data:`bb_adm_del_plan_${p.id}_${parentBot}`}]),
    [{text:'↩️ Back',callback_data:`bb_adm_${parentBot}`}]
  ];
  const msg = await ctx.reply(text,{parse_mode:'Markdown',reply_markup:{inline_keyboard:btns}});
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(adminId,'IDLE',{lastMsgId:msg.message_id});
}

async function showAdminUserBots(ctx, parentBot, db, adminId, page=0) {
  const sess = await db.getSession(adminId);
  const oldMsgId = sess.data.lastMsgId;
  const bots = await bb.getAllUserBots(parentBot);
  const ps=8; const paged=bots.slice(page*ps,(page+1)*ps);
  let text=`🤖 *User Bots* (${bots.length}) — Page ${page+1}\n\n`;
  if(!paged.length)text+='_None yet._';
  else text+=paged.map((b,i)=>`${page*ps+i+1}. ${b.is_active?'✅':'❌'} @${b.bot_username||'N/A'}\n   👤 \`${b.owner_id}\` | 📋 ${b.plan_name||'No plan'}`).join('\n\n');
  const nav=[];
  if(page>0)nav.push({text:'⬅️',callback_data:`bb_adm_bots_${parentBot}_${page-1}`});
  if((page+1)*ps<bots.length)nav.push({text:'➡️',callback_data:`bb_adm_bots_${parentBot}_${page+1}`});
  const btns=paged.map(b=>[{text:`@${b.bot_username||'N/A'} — ${b.is_active?'Active':'Inactive'}`,callback_data:`bb_adm_bot_${b.id}_${parentBot}`}]);
  if(nav.length)btns.push(nav);
  btns.push([{text:'↩️ Back',callback_data:`bb_adm_${parentBot}`}]);
  const msg=await ctx.reply(text,{parse_mode:'Markdown',reply_markup:{inline_keyboard:btns}});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(adminId,'IDLE',{lastMsgId:msg.message_id});
}

async function adminActivateBot(ctx, userBotId, planId, db) {
  const plan = await bb.getPlan(parseInt(planId));
  const userBot = await bb.getUserBotById(parseInt(userBotId));
  if (!plan||!userBot) { await ctx.answerCbQuery('Not found.'); return; }
  await bb.activateUserBot(userBot.id, plan.id, plan.days);
  // Set webhook
  try {
    const uBot = new Telegraf(userBot.bot_token);
    await uBot.telegram.setWebhook(`${BASE_URL}/webhook/ub/${userBot.id}`);
  } catch(e) {}
  // Notify user
  try {
    await ctx.telegram.sendMessage(userBot.owner_id,
      `✅ *Bot Plan Activated!*\n\n🤖 @${userBot.bot_username}\n📋 *${plan.name}* — ${plan.days} days\n⏰ Expires: ${new Date(Date.now()+plan.days*86400000).toLocaleDateString('en-IN')}\n\nOpen your bot and send \`/connect\` to get started!`,
      { parse_mode:'Markdown' }
    );
  } catch(e) {}
  await ctx.answerCbQuery(`✅ Activated ${plan.days} days!`);
  return showAdminBotBuilder(ctx, userBot.parent_bot, db, parseInt(process.env.SMM_ADMIN_ID||process.env.OTP_ADMIN_ID||'8004114088'));
}

async function promptAddPlan(ctx, parentBot, db, adminId) {
  const sess = await db.getSession(adminId);
  const oldMsgId = sess.data.lastMsgId;
  const msg = await ctx.reply(
    `➕ *Add Plan*\n\nSend in format:\n\`NAME DAYS PRICE\`\n\nExample:\n\`Weekly 7 99\`\n\`Monthly 30 299\``,
    { parse_mode:'Markdown', reply_markup:{ inline_keyboard:[[{text:'↩️ Cancel',callback_data:`bb_adm_plans_${parentBot}`}]] }}
  );
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(adminId, `BB_ADM_ADD_PLAN_${parentBot.toUpperCase()}`, {lastMsgId:msg.message_id, parentBot});
}

async function handleAddPlanInput(ctx, parentBot, db, adminId) {
  const sess = await db.getSession(adminId);
  const text = ctx.message?.text?.trim();
  try { await ctx.deleteMessage(); } catch(e) {}
  const parts = text?.split(/\s+/);
  if (!parts||parts.length<3) { const w=await ctx.reply('⚠️ Format: NAME DAYS PRICE'); setTimeout(async()=>{try{await ctx.telegram.deleteMessage(ctx.chat.id,w.message_id);}catch(e){}},3000); return; }
  const [name,...rest] = parts;
  const days = parseInt(rest[0]), price = parseFloat(rest[1]);
  if (isNaN(days)||isNaN(price)) { return ctx.reply('⚠️ Invalid days or price.'); }
  const p = await bb.createPlan(name, days, price, `${days} days plan`);
  const oldMsgId = sess.data.lastMsgId;
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.clearSession(adminId);
  const msg = await ctx.reply(`✅ Plan *${p.name}* created!\n₹${p.price} / ${p.days} days`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'📋 View Plans',callback_data:`bb_adm_plans_${parentBot}`}]]}});
  await db.setSession(adminId,'IDLE',{lastMsgId:msg.message_id});
}

module.exports = {
  showBotBuilder, showHowItWorks, promptBotToken, handleTokenInput,
  showPlans, handleBuyPlan, handlePaidNotify,
  promptSetChannel, handleSetChannel, promptSetMarkup, handleSetMarkup,
  disconnectBot, handleUserBotConnect,
  showAdminBotBuilder, showAdminPlans, showAdminUserBots, adminActivateBot,
  promptAddPlan, handleAddPlanInput
};

// ── USER BOT ADMIN: ADD BALANCE ───────────────────────────────────────────────
// Bot owner can add/deduct balance for their own bot's users
// This uses the parent bot's DB as the user's bot doesn't have its own DB
async function showUserBotUsers(ctx, botId, db, page=0) {
  const userId = ctx.from.id;
  const sess   = await db.getSession(userId);
  const oldMsgId = sess.data.lastMsgId;
  const userBot = await bb.getUserBotById(parseInt(botId));
  if (!userBot || userBot.owner_id !== userId) { await ctx.answerCbQuery('Not authorized.'); return; }

  // Get users from parent bot's DB who came from this user's bot
  const ps = 8;
  const offset = page * ps;
  const users = await db.q ? 
    (await db.q(`SELECT * FROM ${userBot.parent_bot === 'otp' ? 'otp_users' : 'users'} ORDER BY joined_at DESC LIMIT $1 OFFSET $2`, [ps, offset])).rows :
    [];

  let text = `👥 *Your Bot Users* (page ${page+1})\n\n`;
  if (!users.length) text += '_No users yet._';
  else text += users.map((u,i)=>
    `${offset+i+1}. \`${u.telegram_id}\` ${u.username?`@${u.username}`:u.first_name||'User'}\n   💰 ${u.balance||u.points||0}`
  ).join('\n\n');

  const btns = users.map(u=>[{text:`👤 ${u.username?`@${u.username}`:u.first_name||'User'} — Manage`,callback_data:`ub_usr_${botId}_${u.telegram_id}`}]);
  if (page > 0) btns.push([{text:'⬅️',callback_data:`ub_users_${botId}_${page-1}`},{text:'➡️',callback_data:`ub_users_${botId}_${page+1}`}]);
  else if (users.length === ps) btns.push([{text:'Next ➡️',callback_data:`ub_users_${botId}_${page+1}`}]);
  btns.push([{text:'🔙 Back',callback_data:`bb_menu_${userBot.parent_bot}`}]);

  const msg = await ctx.reply(text, { parse_mode:'Markdown', reply_markup:{ inline_keyboard:btns }});
  if (oldMsgId) { try { await ctx.telegram.deleteMessage(ctx.chat.id, oldMsgId); } catch(e) {} }
  await db.setSession(userId, 'IDLE', { lastMsgId: msg.message_id });
}

module.exports.showUserBotUsers = showUserBotUsers;
