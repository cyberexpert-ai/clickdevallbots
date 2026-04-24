const db=require('../database/database');
const {checkChannels,getJoinKeyboard,ADMIN_ID}=require('../middlewares/auth');
const {mainKb,showMain}=require('../commands/user/menu');
const {showGetOtp,showServiceList,showSelectCountry,promptBuyOtp,confirmBuyOtp,checkOtp,showGetGmail,buyEmail,checkEmailInbox,showStatus,showApiDocs}=require('../commands/user/otp');
const {showDeposit,showUpiDeposit,showUsdtDeposit,handleDepScreenshot,handleDepTxn,submitDeposit}=require('../commands/user/deposit');
const {showProfile,showOtpHistory,showDepHistory,showTerms,showRedeemPrompt}=require('../commands/user/profile');
const {showSettings,showApiSection,showInfoLinks,showSupport}=require('../commands/user/settings');
const adm=require('../commands/admin/panel');

async function handleCallback(ctx){
  const data=ctx.callbackQuery?.data;if(!data)return;
  const userId=ctx.from.id;const isAdmin=userId===ADMIN_ID;
  await ctx.answerCbQuery().catch(()=>{});

  if(data==='otp_verify_join'){
    const{allJoined,notJoined}=await checkChannels(ctx);
    if(!allJoined){await ctx.answerCbQuery('❌ Join ALL channels!',{show_alert:true});try{await ctx.editMessageReplyMarkup(getJoinKeyboard(notJoined));}catch(e){}return;}
    await db.setChannelVerified(userId);try{await ctx.deleteMessage();}catch(e){}return showMain(ctx);
  }
  if(data==='otp_back_main'){try{await ctx.deleteMessage();}catch(e){}await db.clearSession(userId);return showMain(ctx);}

  // ── USER ──
  if(data==='otp_getotp')return showGetOtp(ctx);
  if(/^otp_svc_list_\d+$/.test(data))return showServiceList(ctx,parseInt(data.replace('otp_svc_list_','')));
  if(data==='otp_select_country')return showSelectCountry(ctx);
  if(data.startsWith('otp_buy_'))return promptBuyOtp(ctx,data.replace('otp_buy_',''));
  if(data.startsWith('otp_country_')){
    const sess=await db.getSession(userId);const svc=sess.data.serviceName||'whatsapp';
    return promptBuyOtp(ctx,svc,data.replace('otp_country_',''));
  }
  if(data.startsWith('otp_confirm_')){const rest=data.replace('otp_confirm_','');const li=rest.lastIndexOf('_');return confirmBuyOtp(ctx,rest.substring(0,li),rest.substring(li+1));}
  if(data.startsWith('otp_check_')&&!data.startsWith('otp_check_email'))return checkOtp(ctx,data.replace('otp_check_',''));
  if(data.startsWith('otp_check_email_')){const rest=data.replace('otp_check_email_','');const[u,d]=rest.split('||');return checkEmailInbox(ctx,u,d);}
  if(data==='otp_api_docs')return showApiDocs(ctx);
  if(data==='otp_deposit')return showDeposit(ctx);
  if(data==='otp_dep_upi')return showUpiDeposit(ctx);
  if(data==='otp_dep_usdt')return showUsdtDeposit(ctx);
  if(data.startsWith('otp_dep_proof_')){const rest=data.replace('otp_dep_proof_','');const method=rest.startsWith('upi')?'UPI':'USDT';return ctx.reply('📸 Send your payment screenshot now.',{reply_markup:{inline_keyboard:[[{text:'🔙 Back',callback_data:'otp_deposit'}]]}}).then(async m=>{const sess=await db.getSession(userId);const oldId=sess.data.lastMsgId;if(oldId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldId);}catch(e){}}await db.setSession(userId,'OTP_DEP_SCREENSHOT',{...sess.data,lastMsgId:m.message_id,method})});}
  if(data==='otp_dep_skip_txn'){const sess=await db.getSession(userId);return submitDeposit(ctx,sess.data.screenshotId||null,null,sess.data.lastMsgId);}
  if(data==='otp_profile')return showProfile(ctx);
  if(data==='otp_otp_history')return showOtpHistory(ctx);
  if(data==='otp_dep_history')return showDepHistory(ctx);
  if(data==='otp_terms')return showTerms(ctx);
  if(data==='otp_redeem')return showRedeemPrompt(ctx);
  if(data==='otp_status')return showStatus(ctx);
  if(data==='otp_settings')return showSettings(ctx);
  if(data==='otp_api_section')return showApiSection(ctx);
  if(data==='otp_info_links')return showInfoLinks(ctx);
  if(data==='otp_support')return showSupport(ctx);
  if(data==='otp_getgmail')return showGetGmail(ctx);
  if(data==='otp_buy_email')return buyEmail(ctx);
  if(data==='otp_reset_apikey'){const newKey=await db.resetApiKey(userId);const sess=await db.getSession(userId);const oldId=sess.data.lastMsgId;const msg=await ctx.reply(`✅ *API Key Reset!*\n\n🔐 New Key:\n\`${newKey}\`\n_(Tap to copy)_`,{parse_mode:'Markdown',reply_markup:{inline_keyboard:[[{text:'🔙 Back',callback_data:'otp_api_section'}]]}});if(oldId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldId);}catch(e){}}await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});return;}

  // ── ADMIN ──
  if(!isAdmin)return;
  if(data==='otp_adm_back')return adm.showPanel(ctx,true);
  if(data==='otp_adm_payments')return adm.showPayments(ctx);
  if(data.startsWith('otp_adm_pay_list_'))return adm.showPayList(ctx,data.replace('otp_adm_pay_list_',''));
  if(data.startsWith('otp_adm_pay_detail_'))return adm.showPayDetail(ctx,data.replace('otp_adm_pay_detail_',''));
  if(data.startsWith('otp_adm_pay_approve_'))return adm.approvePayment(ctx,data.replace('otp_adm_pay_approve_',''));
  if(data.startsWith('otp_adm_pay_reject_'))return adm.promptRejectPay(ctx,data.replace('otp_adm_pay_reject_',''));
  if(data.startsWith('otp_adm_pay_ss_')){const p=await db.getPayment(data.replace('otp_adm_pay_ss_',''));if(p?.screenshot_file_id)await ctx.replyWithPhoto(p.screenshot_file_id);return;}
  if(data==='otp_adm_users')return adm.showUsers(ctx);
  if(data.startsWith('otp_adm_user_list_'))return adm.showUserList(ctx,parseInt(data.replace('otp_adm_user_list_','')));
  if(data.startsWith('otp_adm_user_'))return adm.showUserProfile(ctx,parseInt(data.replace('otp_adm_user_','')),true);
  if(data.startsWith('otp_adm_block_'))return adm.promptBlock(ctx,parseInt(data.replace('otp_adm_block_','')));
  if(data.startsWith('otp_adm_unblock_'))return adm.handleUnblock(ctx,parseInt(data.replace('otp_adm_unblock_','')));
  if(data.startsWith('otp_adm_freeze_'))return adm.handleFreeze(ctx,parseInt(data.replace('otp_adm_freeze_','')));
  if(data.startsWith('otp_adm_unfreeze_'))return adm.handleUnfreeze(ctx,parseInt(data.replace('otp_adm_unfreeze_','')));
  if(data.startsWith('otp_adm_vip_on_'))return adm.setVIP(ctx,parseInt(data.replace('otp_adm_vip_on_','')),true);
  if(data.startsWith('otp_adm_vip_off_'))return adm.setVIP(ctx,parseInt(data.replace('otp_adm_vip_off_','')),false);
  if(data.startsWith('otp_adm_adj_'))return adm.promptAdjBal(ctx,parseInt(data.replace('otp_adm_adj_','')));
  if(data.startsWith('otp_adm_msg_'))return adm.promptMsgUser(ctx,parseInt(data.replace('otp_adm_msg_','')));
  if(data==='otp_adm_stats')return adm.showStats(ctx);
  if(data==='otp_adm_broadcast')return adm.showBroadcast(ctx);
  if(data==='otp_adm_bc_all')return adm.promptBroadcast(ctx);
  if(data==='otp_adm_settings')return adm.showSettings(ctx);
  if(data.startsWith('otp_adm_tog_')){const rest=data.replace('otp_adm_tog_','');const li=rest.lastIndexOf('_');return adm.handleToggle(ctx,rest.substring(0,li),rest.substring(li+1));}
  if(data.startsWith('otp_adm_set_')){const key=data.replace('otp_adm_set_','');const labels={pricing_otp:'OTP Price ($)',pricing_email:'Email Price ($)',upi_id:'UPI ID',usdt_address:'USDT Wallet',usdt_network:'USDT Network',min_deposit:'Min Deposit ($)','5sim_api_key':'5sim API Key'};const msgId=await adm.promptSetValue(ctx,key,labels[key]||key);if(msgId)await db.setSession(ADMIN_ID,adm.S.ADM_SET_VALUE,{key,lastMsgId:msgId});return;}
  if(data==='otp_adm_redeems')return adm.showRedeems(ctx);
  if(data==='otp_adm_redeem_create')return adm.promptCreateRedeem(ctx);
  if(data.startsWith('otp_adm_redeem_tog_')){const id=parseInt(data.replace('otp_adm_redeem_tog_',''));const codes=await db.getAllRedeemCodes();const c=codes.find(x=>x.id===id);if(c){await db.toggleRedeemCode(id,!c.is_active);await ctx.answerCbQuery(`✅ ${!c.is_active?'Enabled':'Disabled'}!`);return adm.showRedeems(ctx);}}
  if(data.startsWith('otp_adm_redeem_del_')){await db.deleteRedeemCode(parseInt(data.replace('otp_adm_redeem_del_','')));await ctx.answerCbQuery('✅ Deleted!');return adm.showRedeems(ctx);}
  if(data==='otp_adm_tickets')return adm.showTickets(ctx);
  if(data.startsWith('otp_adm_ticket_reply_'))return adm.promptTicketReply(ctx,data.replace('otp_adm_ticket_reply_',''));
  if(data.startsWith('otp_adm_ticket_close_'))return adm.closeTicket(ctx,data.replace('otp_adm_ticket_close_',''));
  if(data.startsWith('otp_adm_ticket_'))return adm.showTicketDetail(ctx,data.replace('otp_adm_ticket_',''));
module.exports={handleCallback};
}
