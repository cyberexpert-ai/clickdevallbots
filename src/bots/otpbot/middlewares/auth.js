const db=require('../database/database');
const ADMIN_ID=parseInt(process.env.OTP_ADMIN_ID)||8004114088;
const CHANNELS=[
  {id:process.env.OTP_MAIN_CHANNEL_ID||'-1002432193386',link:'https://t.me/+bJ0GqqrEdIQ2OTBl',name:'📢 ClickDev OTP Official'},
  {id:process.env.OTP_ORDER_CHANNEL_ID||'-1002862139182',link:'https://t.me/OrdersNotify',name:'📋 Orders Notify'}
];
async function isMember(ctx,cid){try{const m=await ctx.telegram.getChatMember(cid,ctx.from.id);return['member','administrator','creator'].includes(m.status);}catch(e){return true;}}
async function checkChannels(ctx){const r=await Promise.all(CHANNELS.map(c=>isMember(ctx,c.id)));const notJoined=CHANNELS.filter((_,i)=>!r[i]);return{allJoined:notJoined.length===0,notJoined};}
function getJoinKeyboard(list){const btns=(list||CHANNELS).map(c=>[{text:`📢 Join ${c.name}`,url:c.link}]);btns.push([{text:'✅ I Joined Both — Verify',callback_data:'otp_verify_join'}]);return{inline_keyboard:btns};}
async function authMiddleware(ctx,next){
  if(!ctx.from)return next();
  const tid=ctx.from.id;
  try{
    await db.upsertUser(tid,ctx.from.username,ctx.from.first_name,ctx.from.last_name);
    if(tid===ADMIN_ID)return next();
    const user=await db.getUser(tid);
    if(!user)return next();
    if(user.is_temp_blocked&&user.block_until&&new Date()>new Date(user.block_until)){await db.unblockUser(tid);return next();}
    if(user.is_blocked){if(ctx.callbackQuery)await ctx.answerCbQuery('🚫 Blocked',{show_alert:true});else await ctx.reply(`🚫 Blocked.\n${user.block_reason||''}`).catch(()=>{});return;}
    if(user.is_frozen){if(ctx.callbackQuery)await ctx.answerCbQuery('🧊 Frozen',{show_alert:true});else await ctx.reply('🧊 Account frozen.').catch(()=>{});return;}
    const maint=await db.getSetting('maintenance_mode');
    if(maint==='true'){const msg=await db.getSetting('maintenance_message')||'🔧 Maintenance.';if(ctx.callbackQuery)await ctx.answerCbQuery('🔧 Maintenance',{show_alert:true});else await ctx.reply(msg).catch(()=>{});return;}
    return next();
  }catch(e){return next();}
}
module.exports={authMiddleware,checkChannels,getJoinKeyboard,CHANNELS,ADMIN_ID};
