const axios=require('axios');
const crypto=require('crypto');
async function createEmail(){
  const domains=['1secmail.com','1secmail.org','1secmail.net'];
  const domain=domains[Math.floor(Math.random()*domains.length)];
  const user=crypto.randomBytes(5).toString('hex');
  return{ok:true,email:`${user}@${domain}`,user,domain};
}
async function getEmails(user,domain){
  try{const r=await axios.get(`https://www.1secmail.com/api/v1/?action=getMessages&login=${user}&domain=${domain}`,{timeout:10000});return{ok:true,emails:r.data};}
  catch(e){return{ok:false,error:e.message};}
}
async function readEmail(user,domain,id){
  try{const r=await axios.get(`https://www.1secmail.com/api/v1/?action=readMessage&login=${user}&domain=${domain}&id=${id}`,{timeout:10000});return{ok:true,data:r.data};}
  catch(e){return{ok:false,error:e.message};}
}
module.exports={createEmail,getEmails,readEmail};
