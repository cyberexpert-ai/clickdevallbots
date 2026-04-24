const db=require('../../database/database');
const fivesim=require('../../api/fivesim');
const tempmail=require('../../api/tempmail');
const {safeDelete,formatDate,fmtAmt,delUserMsg,getUserName}=require('../../utils/helpers');
const {mainKb}=require('./menu');
const ADMIN_ID=parseInt(process.env.OTP_ADMIN_ID)||8004114088;
const ORDER_CH=process.env.OTP_ORDER_CHANNEL_ID||'-1002862139182';

// ── GET OTP MENU ──
async function showGetOtp(ctx){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const msg=await ctx.reply(`⭐️ *Get OTP*\n\n━━━━━━━━━━━━━━━━━\nSelect a service:`,{parse_mode:'Markdown',reply_markup:{remove_keyboard:true,inline_keyboard:[
    [{text:'📋 Service List',callback_data:'otp_svc_list_0'}],
    [{text:'📖 API Documentation',callback_data:'otp_api_docs'}],
    [{text:'🌍 Select Country',callback_data:'otp_select_country'}],
    [{text:'🌐 Buy via Web',web_app:{url:`https://clickdevotp.rf.gd`}}],
    [{text:'🔙 Back',callback_data:'otp_back_main'}]
  ]}});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(userId,'OTP_MENU',{lastMsgId:msg.message_id});
}

// ── SERVICE LIST ──
async function showServiceList(ctx,page=0){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const otpEnabled=await db.getSetting('otp_enabled');
  const otpPrice=await db.getSetting('pricing_otp')||'1.00';
  const defaultServices=[
    {name:'whatsapp',label:'WhatsApp'},{name:'telegram',label:'Telegram'},
    {name:'google',label:'Google'},{name:'facebook',label:'Facebook'},
    {name:'instagram',label:'Instagram'},{name:'twitter',label:'Twitter/X'},
    {name:'amazon',label:'Amazon'},{name:'netflix',label:'Netflix'},
    {name:'uber',label:'Uber'},{name:'tinder',label:'Tinder'},
    {name:'discord',label:'Discord'},{name:'linkedin',label:'LinkedIn'},
    {name:'snapchat',label:'Snapchat'},{name:'tiktok',label:'TikTok'},
    {name:'microsoft',label:'Microsoft'},{name:'paypal',label:'PayPal'},
  ];
  // Try 5sim API
  let services=defaultServices;
  const result=await fivesim.getProducts('any');
  if(result.ok&&typeof result.data==='object'){
    const svcMap=result.data;
    services=Object.keys(svcMap).slice(0,50).map(name=>({name,label:name.charAt(0).toUpperCase()+name.slice(1),price:svcMap[name]?.Price||otpPrice}));
  }
  const PAGE_SIZE=8;const start=page*PAGE_SIZE;const paged=services.slice(start,start+PAGE_SIZE);
  const btns=paged.map(s=>[{text:`📱 ${s.label||s.name} — $${s.price||otpPrice}`,callback_data:`otp_buy_${s.name}`}]);
  const nav=[];
  if(page>0)nav.push({text:'⬅️',callback_data:`otp_svc_list_${page-1}`});
  if(start+PAGE_SIZE<services.length)nav.push({text:'➡️',callback_data:`otp_svc_list_${page+1}`});
  if(nav.length)btns.push(nav);
  btns.push([{text:'🔙 Back',callback_data:'otp_getotp'}]);
  const msg=await ctx.reply(`📋 *Service List* (${services.length}) — Page ${page+1}\n\n_Tap to buy OTP:_`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:btns}});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(userId,'OTP_SVC_LIST',{lastMsgId:msg.message_id,services,page});
}

// ── SELECT COUNTRY ──
async function showSelectCountry(ctx){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const countries=[['🇮🇳 India','india'],['🇷🇺 Russia','russia'],['🇮🇩 Indonesia','indonesia'],['🇺🇦 Ukraine','ukraine'],['🇵🇭 Philippines','philippines'],['🇻🇳 Vietnam','vietnam'],['🇵🇰 Pakistan','pakistan'],['🇧🇷 Brazil','brazil'],['🇳🇬 Nigeria','nigeria'],['🇰🇪 Kenya','kenya']];
  const btns=countries.map(([label,code])=>[{text:label,callback_data:`otp_country_${code}`}]);
  btns.push([{text:'🔙 Back',callback_data:'otp_getotp'}]);
  const msg=await ctx.reply(`🌍 *Select Country*\n\nChoose country for temp number:`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:btns}});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(userId,'OTP_SELECT_COUNTRY',{lastMsgId:msg.message_id});
}

// ── BUY OTP ──
async function promptBuyOtp(ctx,serviceName,country='any'){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const otpPrice=parseFloat(await db.getSetting('pricing_otp')||'1.00');
  const user=await db.getUser(userId);const canAfford=parseFloat(user?.balance||0)>=otpPrice;
  const msg=await ctx.reply(`⭐️ *Buy OTP*\n\n━━━━━━━━━━━━━━━━━\n📱 *Service:* ${serviceName}\n🌍 *Country:* ${country==='any'?'Auto':country}\n💰 *Cost:* $${otpPrice}\n💵 *Balance:* $${fmtAmt(user?.balance)}\n${!canAfford?'\n❌ *Insufficient balance!*':'\n✅ *Ready to order*'}\n━━━━━━━━━━━━━━━━━`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[canAfford?[{text:'✅ Get Number',callback_data:`otp_confirm_${serviceName}_${country}`},{text:'🔙 Back',callback_data:'otp_svc_list_0'}]:[{text:'💰 Deposit',callback_data:'otp_deposit'},{text:'🔙 Back',callback_data:'otp_svc_list_0'}]]}});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(userId,'OTP_CONFIRM',{lastMsgId:msg.message_id,serviceName,country,otpPrice});
}

async function confirmBuyOtp(ctx,serviceName,country){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const otpPrice=parseFloat(await db.getSetting('pricing_otp')||'1.00');
  const user=await db.getUser(userId);
  if(parseFloat(user?.balance||0)<otpPrice){const msg=await ctx.reply('❌ Insufficient balance!',{reply_markup:{inline_keyboard:[[{text:'💰 Deposit',callback_data:'otp_deposit'}]]}});if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});return;}
  const loadMsg=await ctx.reply('⏳ *Getting number...*',{parse_mode:'Markdown'});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  const result=await fivesim.buyNumber(country==='any'?'any':country,serviceName);
  try{await ctx.telegram.deleteMessage(ctx.chat.id,loadMsg.message_id);}catch(e){}
  if(!result.ok||result.data?.error){const msg=await ctx.reply(`❌ *Failed!*\n\n${result.error||'Could not get number.'}\n_Balance not deducted._`,{parse_mode:'Markdown',...mainKb()});await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});return;}
  const d=result.data;const orderId=db.genOrderId();const expires=new Date(Date.now()+20*60000);
  await db.deductBalance(userId,otpPrice,'OTP_ORDER',`OTP: ${serviceName}`,orderId);
  await db.createOrder(orderId,userId,'OTP',String(d.id),serviceName,d.country||country,otpPrice,String(d.id),expires);
  await db.updateOrderPhone(orderId,d.phone);
  const msg=await ctx.reply(`✅ *Number Ready!*\n\n━━━━━━━━━━━━━━━━━\n🆔 \`${orderId}\`\n📱 *Number:* \`${d.phone}\`\n📋 ${serviceName} | ${d.country||country}\n⏰ Expires: 20 min\n━━━━━━━━━━━━━━━━━\n\n📲 Use this number then tap *Check OTP*`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'🔄 Check OTP',callback_data:`otp_check_${orderId}`}],[{text:'❌ Cancel',callback_data:`otp_cancel_${orderId}`}],[{text:'🔙 Menu',callback_data:'otp_back_main'}]]}}); 
  await db.setSession(userId,'OTP_WAITING',{lastMsgId:msg.message_id,orderId,providerOrderId:d.id});
  try{await ctx.telegram.sendMessage(ORDER_CH,`📱 *New OTP Order*\n━━━━━━━━━━━━━━━━━\n👤 ${getUserName(user)} (\`${userId}\`)\n🆔 \`${orderId}\`\n📋 ${serviceName} | ${d.country||country}\n📱 \`${d.phone}\`\n💰 $${otpPrice}`,{parse_mode:'Markdown'});}catch(e){}
}

async function checkOtp(ctx,orderId){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const order=await db.getOrder(orderId);if(!order){await ctx.answerCbQuery('Order not found.');return;}
  const result=await fivesim.checkSms(order.provider_order_id);
  if(!result.ok||!result.data?.sms?.length){await ctx.answerCbQuery('⏳ No OTP yet. Please wait...',{show_alert:true});return;}
  const otp=result.data.sms[0].text;
  await db.updateOrderOtp(orderId,otp,'COMPLETED');
  const msg=await ctx.reply(`✅ *OTP Received!*\n\n━━━━━━━━━━━━━━━━━\n🆔 \`${orderId}\`\n📱 \`${order.phone_number}\`\n🔐 *OTP:* \`${otp}\`\n━━━━━━━━━━━━━━━━━\n\n_Tap OTP to copy!_`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'🔙 Menu',callback_data:'otp_back_main'}]]}});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}

// ── GET GMAIL ──
async function showGetGmail(ctx){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const emailEnabled=await db.getSetting('email_enabled');
  const emailPrice=parseFloat(await db.getSetting('pricing_email')||'2.00');
  const user=await db.getUser(userId);const canAfford=parseFloat(user?.balance||0)>=emailPrice;
  if(emailEnabled!=='true'){const msg=await ctx.reply('⚠️ Email service is currently disabled.',{reply_markup:{inline_keyboard:[[{text:'🔙 Back',callback_data:'otp_back_main'}]]}});if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});return;}
  const msg=await ctx.reply(`📧 *Get Temp Email*\n\n━━━━━━━━━━━━━━━━━\n💰 *Cost:* $${emailPrice}\n💵 *Balance:* $${fmtAmt(user?.balance)}\n\n📬 Get a temp email, use it, then check inbox here.\n━━━━━━━━━━━━━━━━━`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[canAfford?[{text:'📧 Get Email',callback_data:'otp_buy_email'},{text:'🔙 Back',callback_data:'otp_back_main'}]:[{text:'💰 Deposit',callback_data:'otp_deposit'},{text:'🔙 Back',callback_data:'otp_back_main'}]]}});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}

async function buyEmail(ctx){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const emailPrice=parseFloat(await db.getSetting('pricing_email')||'2.00');
  const user=await db.getUser(userId);
  if(parseFloat(user?.balance||0)<emailPrice){const msg=await ctx.reply('❌ Insufficient balance!',{reply_markup:{inline_keyboard:[[{text:'💰 Deposit',callback_data:'otp_deposit'}]]}});if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});return;}
  const result=await tempmail.createEmail();const orderId=db.genOrderId();
  await db.deductBalance(userId,emailPrice,'EMAIL_ORDER',`Email: ${result.email}`,orderId);
  await db.createOrder(orderId,userId,'EMAIL',result.domain,result.email,'global',emailPrice,`${result.user}@${result.domain}`,new Date(Date.now()+3600000));
  await db.updateOrderEmail(orderId,result.email,'ACTIVE');
  const msg=await ctx.reply(`📧 *Email Ready!*\n\n━━━━━━━━━━━━━━━━━\n📬 *Your Email:*\n\`${result.email}\`\n_(Tap to copy)_\n⏰ Valid: 1 hour\n━━━━━━━━━━━━━━━━━\n\nUse this email then tap *Check Inbox*`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'📬 Check Inbox',callback_data:`otp_check_email_${result.user}||${result.domain}`}],[{text:'🔙 Menu',callback_data:'otp_back_main'}]]}});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(userId,'EMAIL_WAITING',{lastMsgId:msg.message_id,emailUser:result.user,emailDomain:result.domain,orderId});
}

async function checkEmailInbox(ctx,emailUser,emailDomain){
  const result=await tempmail.getEmails(emailUser,emailDomain);
  if(!result.ok||!result.emails?.length){await ctx.answerCbQuery('📬 No emails yet. Wait...',{show_alert:true});return;}
  const latest=result.emails[0];const er=await tempmail.readEmail(emailUser,emailDomain,latest.id);
  const body=er.ok?(er.data.textBody||er.data.htmlBody||latest.subject).slice(0,500):latest.subject;
  const sess=await db.getSession(ctx.from.id);const oldMsgId=sess.data.lastMsgId;
  const msg=await ctx.reply(`📬 *Email Received!*\n\n━━━━━━━━━━━━━━━━━\n📤 From: ${latest.from}\n📋 Subject: ${latest.subject}\n\n📝 Content:\n${body}\n━━━━━━━━━━━━━━━━━`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'🔄 Check Again',callback_data:`otp_check_email_${emailUser}||${emailDomain}`}],[{text:'🔙 Menu',callback_data:'otp_back_main'}]]}});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(ctx.from.id,'IDLE',{lastMsgId:msg.message_id});
}

// ── STATUS ──
async function showStatus(ctx){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const stats=await db.getStats();const tb=stats.buyersBase+parseInt(stats.users||0);const tob=stats.boughtBase+parseInt(stats.total||0);
  const msg=await ctx.reply(`📈 *Status*\n\n━━━━━━━━━━━━━━━━━\n👥 *Overall OTP Buyers:* ${tb.toLocaleString()}\n📦 *Overall OTP Bought:* ${tob.toLocaleString()}\n⭐️ *OTP Orders:* ${parseInt(stats.otp_orders||0).toLocaleString()}\n📧 *Email Orders:* ${parseInt(stats.email_orders||0).toLocaleString()}\n✅ *Completed:* ${parseInt(stats.completed||0).toLocaleString()}\n━━━━━━━━━━━━━━━━━\n\n💯 *Trusted. Fast. Reliable.*`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'🔙 Back',callback_data:'otp_back_main'}]]}});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}

// ── API DOCS ──
async function showApiDocs(ctx){
  const userId=ctx.from.id;const sess=await db.getSession(userId);const oldMsgId=sess.data.lastMsgId;
  const user=await db.getUser(userId);
  const msg=await ctx.reply(`📖 *API Documentation*\n\n━━━━━━━━━━━━━━━━━\n🔑 Your API Key:\n\`${user?.api_key||'N/A'}\`\n\n*Base URL:*\n\`https://clickdevotp.rf.gd/api/v1\`\n\n*Buy OTP:*\n\`GET /buy?key=API_KEY&service=whatsapp\`\n\n*Check OTP:*\n\`GET /check?key=API_KEY&id=ORDER_ID\`\n\n*Get Email:*\n\`GET /email?key=API_KEY\`\n\n*Check Inbox:*\n\`GET /inbox?key=API_KEY&email=EMAIL\`\n━━━━━━━━━━━━━━━━━`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'🔄 Reset API Key',callback_data:'otp_reset_apikey'},{text:'🔙 Back',callback_data:'otp_getotp'}]]}});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}

module.exports={showGetOtp,showServiceList,showSelectCountry,promptBuyOtp,confirmBuyOtp,checkOtp,showGetGmail,buyEmail,checkEmailInbox,showStatus,showApiDocs};
