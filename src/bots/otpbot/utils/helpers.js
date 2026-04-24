function formatDate(d){return new Date(d).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:true});}
async function safeDelete(ctx,chatId,msgId){try{if(msgId)await ctx.telegram.deleteMessage(chatId,msgId);}catch(e){}}
async function delUserMsg(ctx){try{if(ctx.message?.message_id)await ctx.telegram.deleteMessage(ctx.chat.id,ctx.message.message_id);}catch(e){}}
function getUserName(u){if(!u)return 'Unknown';return u.username?`@${u.username}`:(u.first_name||'User');}
function fmtAmt(n){return parseFloat(n||0).toFixed(2);}
module.exports={formatDate,safeDelete,delUserMsg,getUserName,fmtAmt};
