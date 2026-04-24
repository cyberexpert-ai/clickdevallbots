# ClickDev All Bots — Environment Variables
## Render Setup: Build `npm install` | Start `node src/index.js`

---

## ✅ Copy-paste these directly into Render → Environment

| Variable | Value |
|----------|-------|
| `NODE_ENV` | `production` |
| `PORT` | `3000` |
| `RENDER_EXTERNAL_URL` | `https://clickdevallbots.onrender.com` |
| `SHARED_DATABASE_URL` | `postgresql://clickdevallbots_db_user:AEmnIH1P3DyGPXkVIrJF6INPl4BDrVZ8@dpg-d7k4a977f7vs73eialog-a.oregon-postgres.render.com/clickdevallbots_db` |

---

### 1️⃣ Shein Voucher Bot
| Variable | Value |
|----------|-------|
| `SHEIN_BOT_TOKEN` | `8453561758:AAGggt49Xpb_2JdDg2N7Az3aFqoz3wGh4sE` |
| `SHEIN_ADMIN_ID` | `8004114088` |
| `SHEIN_DATABASE_URL` | *(Shein bot PostgreSQL URL)* |
| `SHEIN_MAIN_CHANNEL_ID` | `-1003738478035` |
| `SHEIN_ORDERS_CHANNEL_ID` | `-1002862139182` |

### 2️⃣ BigBasket Voucher Bot
| Variable | Value |
|----------|-------|
| `BB_BOT_TOKEN` | `8515227033:AAH1WPeW5aoZKMZ2NbkzoqNcbcTWezAnZZ0` |
| `BB_ADMIN_ID` | `8004114088` |
| `BB_DATABASE_URL` | *(BigBasket PostgreSQL URL)* |
| `BB_MAIN_CHANNEL_ID` | `-1003503808231` |
| `BB_ORDERS_CHANNEL_ID` | `-1002862139182` |

### 3️⃣ Free Shein Bot
| Variable | Value |
|----------|-------|
| `FS_BOT_TOKEN` | `8645376747:AAGdcQ7kuUIIwB6zXVGrqZPoeH1tQIz0buM` |
| `FS_ADMIN_ID` | `8004114088` |
| `FS_DATABASE_URL` | `postgresql://freeshein_db_user:x6JrjdR4lYoWexDqwYPG3jGlTHEp8raH@dpg-d78glnh5pdvs73b13v60-a/freeshein_db` |
| `FS_MAIN_CHANNEL_ID` | `-1003738478035` |
| `FS_NOTIFY_CHANNEL_ID` | `-1002862139182` |
| `FS_VERIFY_URL` | `https://freesheinvoucherverify.rf.gd` |

### 4️⃣ Free BigBasket Bot
| Variable | Value |
|----------|-------|
| `FBB_BOT_TOKEN` | `8515227033:AAH1WPeW5aoZKMZ2NbkzoqNcbcTWezAnZZ0` |
| `FBB_ADMIN_ID` | `8004114088` |
| `FBB_DATABASE_URL` | `postgresql://freebigbusket_db_user:jnGq1GYNRq9qR5QohQj7YJdgWQxFqIPh@dpg-d78gn5tactks73chudgg-a/freebigbusket_db` |
| `FBB_MAIN_CHANNEL_ID` | `-1003503808231` |
| `FBB_NOTIFY_CHANNEL_ID` | `-1002862139182` |
| `FBB_VERIFY_URL` | `https://freebigbusketvoucherverify.rf.gd` |

### 5️⃣ Social Booster Pro
| Variable | Value |
|----------|-------|
| `SMM_BOT_TOKEN` | `8214563255:AAFoSXhNhOXBPdOR38MrpMifzb3J1kikF64` |
| `SMM_ADMIN_ID` | `8004114088` |
| `SMM_DATABASE_URL` | `postgresql://socialboosterprorobot_db_user:SJFFztee8N37K8VXd72gLJYhP6aUWTd0@dpg-d7c6qol8nd3s73f922eg-a.oregon-postgres.render.com/socialboosterprorobot_db` |
| `SMM_MAIN_CHANNEL_ID` | `-1003942535526` |
| `SMM_ORDER_CHANNEL_ID` | `-1002862139182` |
| `SMM_JOIN_CHANNEL_LINK` | `https://t.me/SocialBoosterProHub` |
| `SMM_API_URL` | `https://mysmmshop.com/api/v2` |
| `SMM_API_KEY` | `dbccfea8564452e42a6bf1d81a36af66ef929ebf` |
| `SMM_MARKUP_PERCENT` | `50` |
| `SMM_UPI_ID` | *(তোমার UPI ID)* |
| `SMM_UPI_QR_FILE_ID` | `AgACAgUAAxkBAAEdZMJp57cuwQhfeIAKSsFAwShBp1fH3AAC2g9rG86HQFevOdeSY_0p6AEAAwIAA3kAAzsE` |
| `SMM_USDT_ADDRESS` | *(তোমার USDT wallet)* |
| `SMM_USDT_NETWORK` | `TRC20` |
| `SMM_USDT_QR_FILE_ID` | *(USDT QR file_id)* |

### 6️⃣ ClickDev OTP Bot
| Variable | Value |
|----------|-------|
| `OTP_BOT_TOKEN` | `8014835188:AAF0zD7GK0kxSfyR7vwr8t820hxGzBZ3nM0` |
| `OTP_ADMIN_ID` | `8004114088` |
| `OTP_DATABASE_URL` | *(OTP bot PostgreSQL URL — নতুন create করো)* |
| `OTP_MAIN_CHANNEL_ID` | `-1002432193386` |
| `OTP_ORDER_CHANNEL_ID` | `-1002862139182` |
| `OTP_5SIM_KEY` | *(5sim.net dashboard থেকে API key)* |
| `OTP_UPI_QR_FILE_ID` | `AgACAgUAAxkBAAEdZMJp57cuwQhfeIAKSsFAwShBp1fH3AAC2g9rG86HQFevOdeSY_0p6AEAAwIAA3kAAzsE` |
| `OTP_USDT_QR_FILE_ID` | *(USDT QR file_id)* |

---

## 📌 Notes
- `SHARED_DATABASE_URL` — Bot Builder এর জন্য (plans, user bots)। Auto-create হবে।
- `OTP_DATABASE_URL` — Render এ নতুন PostgreSQL create করো
- UPI QR file_id already set করা আছে (provided by you)
- SHEIN + FREE SHEIN এর main channel একই: `-1003738478035`
