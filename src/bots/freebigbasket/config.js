require('dotenv').config();
module.exports = {
  BOT_TOKEN: process.env.FBB_BOT_TOKEN,
  ADMIN_ID: parseInt(process.env.FBB_ADMIN_ID) || 8004114088,
  BOT_NAME: 'BigBasket Free Vouchers',
  BOT_USERNAME: 'BigBasketFreeVouchersHub_Bot',
  BRAND: 'BIGBASKET',
  BRAND_EMOJI: '🛒',
  CHANNELS: [
    { id: process.env.FBB_MAIN_CHANNEL_ID || '-1003503808231', link: 'https://t.me/BigBasketVoucherHub', name: 'BigBasket Voucher Hub' },
    { id: process.env.FBB_NOTIFY_CHANNEL_ID || '-1002862139182', link: 'https://t.me/OrdersNotify', name: 'Orders Notify' }
  ],
  NOTIFY_CHANNEL_ID: process.env.FBB_NOTIFY_CHANNEL_ID || '-1002862139182',
  ORDER_PREFIX: 'BBK',
  VERIFY_URL: process.env.FBB_VERIFY_URL || 'https://freebigbusketvoucherverify.rf.gd',
};
