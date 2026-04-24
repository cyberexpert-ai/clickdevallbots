const axios=require('axios');
const db=require('../database/database');
async function call(ep,method='get',params={}){
  const key=await db.getSetting('5sim_api_key')||process.env.OTP_5SIM_KEY||'';
  if(!key)return{ok:false,error:'5sim API key not configured'};
  try{
    const cfg={headers:{Authorization:`Bearer ${key}`,Accept:'application/json'},timeout:15000};
    const res=method==='get'?await axios.get(`https://5sim.net/v1/${ep}`,{...cfg,params}):await axios.post(`https://5sim.net/v1/${ep}`,params,cfg);
    return{ok:true,data:res.data};
  }catch(e){return{ok:false,error:e.response?.data?.message||e.message};}
}
async function getCountries(){return call('guest/countries');}
async function getProducts(country='any'){return call(`guest/products/${country}/any`);}
async function buyNumber(country,product){return call(`user/buy/activation/${country}/any/${product}`);}
async function checkSms(id){return call(`user/check/${id}`);}
async function cancelNumber(id){return call(`user/cancel/${id}`);}
module.exports={getCountries,getProducts,buyNumber,checkSms,cancelNumber};
