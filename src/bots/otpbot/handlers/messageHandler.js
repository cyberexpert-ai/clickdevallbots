const db=require('../database/database');
const {delUserMsg}=require('../utils/helpers');
const {ADMIN_ID}=require('../middlewares/auth');
const {mainKb,showMain}=require('../commands/user/menu');
const {showGetOtp}=require('../commands/user/otp');
const {showDeposit,handleDepScreenshot,handleDepTxn,submitDeposit}=require('../commands/user/deposit');
const {showProfile}=require('../commands/user/profile');
const {showGetGmail}=require('../commands/user/otp');
const {showStatus}=require('../commands/user/otp');
const {showSupport,handleSupportMsg}=require('../commands/user/settings');
const {showSettings}=require('../commands/user/settings');
const {handleRedeemInput}=require('../commands/user/profile');
const adm=require('../commands/admin/panel');

const MENU={
  '⭐️ Get OTP':async(ctx)=>{await db.clearSession(ctx.from.id);return showGetOtp(ctx);},
  '💰 Deposit':async(ctx)=>{await db.clearSession(ctx.from.id);return showDeposit(ctx);},
  '👨‍💻 Profile':async(ctx)=>{await db.clearSession(ctx.from.id);return showProfile(ctx);},
  '📧 Get Gmail':async(ctx)=>{await db.clearSession(ctx.from.id);return showGetGmail(ctx);},
  '📈 Status':async(ctx)=>{await db.clearSession(ctx.from.id);return showStatus(ctx);},
  '👥 Support':async(ctx)=>{await db.clearSession(ctx.from.id);return showSupport(ctx);},
  '⚙ Settings':async(ctx)=>{await db.clearSession(ctx.from.id);return showSettings(ctx);},
};

async function handleMessage(ctx){
  if(!ctx.message||!ctx.from)return;
  const userId=ctx.from.id;const isAdmin=userId===ADMIN_ID;
  const msgText=ctx.message?.text||'';
  const sess=await db.getSession(userId);

  if(!isAdmin&&MENU[msgText]){await delUserMsg(ctx);return MENU[msgText](ctx);}

  if(isAdmin&&adm.STATES_MAP[sess.state])return adm.STATES_MAP[sess.state](ctx);

  if(!isAdmin){
    if(sess.state==='OTP_DEP_SCREENSHOT'){await delUserMsg(ctx);return handleDepScreenshot(ctx);}
    if(sess.state==='OTP_DEP_TXN'){await delUserMsg(ctx);return handleDepTxn(ctx);}
    if(sess.state==='OTP_SUPPORT_MSG'){await delUserMsg(ctx);return handleSupportMsg(ctx);}
    if(sess.state==='OTP_REDEEM'){await delUserMsg(ctx);return handleRedeemInput(ctx);}
  }

  if(!isAdmin&&sess.state==='IDLE'){await delUserMsg(ctx);const h=await ctx.reply('❓ Use menu buttons.',{reply_markup:{inline_keyboard:[[{text:'🏠 Menu',callback_data:'otp_back_main'}]]}});setTimeout(async()=>{try{await ctx.telegram.deleteMessage(ctx.chat.id,h.message_id);}catch(e){}},4000);}
}
module.exports={handleMessage};
