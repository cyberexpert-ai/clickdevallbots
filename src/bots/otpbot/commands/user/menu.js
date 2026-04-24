const {Markup}=require('telegraf');
const db=require('../../database/database');
const {safeDelete,fmtAmt}=require('../../utils/helpers');
function mainKb(){return Markup.keyboard([['⭐️ Get OTP','💰 Deposit'],['👨‍💻 Profile','📧 Get Gmail','📈 Status'],['👥 Support','⚙ Settings']]).resize().persistent();}
async function showMain(ctx){
  const userId=ctx.from.id;
  const sess=await db.getSession(userId);
  const oldMsgId=sess.data.lastMsgId;
  const user=await db.getUser(userId);
  const vip=user?.is_vip?' 👑':'';
  const msg=await ctx.reply(`🤖 *ClickDev OTP Bot*${vip}\n\n💵 Balance: *$${fmtAmt(user?.balance)}*\n\n📌 Select an option:`,{parse_mode:'Markdown',...mainKb()});
  if(oldMsgId){try{await ctx.telegram.deleteMessage(ctx.chat.id,oldMsgId);}catch(e){}}
  await db.setSession(userId,'IDLE',{lastMsgId:msg.message_id});
}
module.exports={mainKb,showMain};
