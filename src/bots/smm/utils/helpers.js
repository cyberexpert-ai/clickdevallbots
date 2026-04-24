const crypto = require('crypto');

function genReferCode() { return crypto.randomBytes(4).toString('hex').toUpperCase(); }
function genOrderRef() { const d=new Date().toISOString().slice(0,10).replace(/-/g,''); const r=crypto.randomBytes(3).toString('hex').toUpperCase(); return `SBP-${d}-${r}`; }
function genPaymentId() { const d=new Date().toISOString().slice(0,10).replace(/-/g,''); const r=crypto.randomBytes(3).toString('hex').toUpperCase(); return `PAY-${d}-${r}`; }
function genTicketId() { const r=crypto.randomBytes(3).toString('hex').toUpperCase(); return `TKT-${r}`; }

function formatDate(d) {
  return new Date(d).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:true});
}

// Delete old message safely (never blocks)
async function safeDelete(ctx, chatId, msgId) {
  try { if (msgId) await ctx.telegram.deleteMessage(chatId, msgId); } catch(e) {}
}

// Delete user's own typed message
async function delUserMsg(ctx) {
  try { if (ctx.message?.message_id) await ctx.telegram.deleteMessage(ctx.chat.id, ctx.message.message_id); } catch(e) {}
}

function getUserName(u) {
  if (!u) return 'Unknown';
  return u.username ? `@${u.username}` : (u.first_name || 'User');
}

function fmtNum(n) { return parseFloat(n||0).toFixed(2); }
function fmtInt(n) { return parseFloat(n||0).toFixed(0); }

function getCategoryEmoji(cat='') {
  const c = cat.toLowerCase();
  if (c.includes('instagram')) return '📸';
  if (c.includes('youtube')) return '▶️';
  if (c.includes('facebook')) return '📘';
  if (c.includes('twitter')||c.includes('x.com')) return '🐦';
  if (c.includes('tiktok')) return '🎵';
  if (c.includes('telegram')) return '✈️';
  if (c.includes('spotify')) return '🎧';
  if (c.includes('linkedin')) return '💼';
  if (c.includes('discord')) return '💬';
  if (c.includes('pinterest')) return '📌';
  if (c.includes('snapchat')) return '👻';
  if (c.includes('reddit')) return '🔴';
  return '⚡';
}

// Generate a random realistic order notification
function genRandomOrderNotif() {
  const services = [
    'Instagram Followers - Premium Quality','Instagram Likes - Real & Fast',
    'YouTube Views - High Retention','YouTube Subscribers - Real',
    'TikTok Followers - Active','TikTok Likes - Fast Delivery',
    'Facebook Page Likes','Facebook Post Likes',
    'Twitter/X Followers','Twitter/X Likes',
    'Telegram Channel Members','Telegram Post Views',
    'Spotify Followers','Spotify Streams',
    'Instagram Reel Views','Instagram Story Views',
    'YouTube Comments','LinkedIn Connections',
    'Pinterest Followers','Discord Members',
  ];
  const qtys = [100,250,500,1000,2000,5000,10000,25000,50000,100000];
  const costs = [5,8,10,15,20,25,30,40,50,75,100,150,200,250];
  const svc = services[Math.floor(Math.random()*services.length)];
  const qty = qtys[Math.floor(Math.random()*qtys.length)];
  const cost = costs[Math.floor(Math.random()*costs.length)];
  const d = new Date().toISOString().slice(0,10).replace(/-/g,'');
  const r = crypto.randomBytes(3).toString('hex').toUpperCase();
  const orderId = `SBP-${d}-${r}`;
  return { svc, qty, cost, orderId };
}

module.exports = {
  genReferCode, genOrderRef, genPaymentId, genTicketId,
  formatDate, safeDelete, delUserMsg, getUserName,
  fmtNum, fmtInt, getCategoryEmoji, genRandomOrderNotif
};
