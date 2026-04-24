const axios = require('axios');
const logger = require('../utils/logger');

function getApiConfig() {
  return {
    url: process.env.SMM_API_URL || 'https://mysmmshop.com/api/v2',
    key: process.env.SMM_API_KEY || 'dbccfea8564452e42a6bf1d81a36af66ef929ebf'
  };
}

async function smmCall(params) {
  const cfg = getApiConfig();
  try {
    const form = new URLSearchParams({ key: cfg.key, ...params });
    const res = await axios.post(cfg.url, form.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      timeout: 15000
    });
    return { ok: true, data: res.data };
  } catch(e) {
    logger.error('SMM API error: ' + e.message);
    return { ok: false, error: e.message };
  }
}

async function getServices() {
  return smmCall({ action: 'services' });
}

async function placeOrder(serviceId, link, quantity, extras = {}) {
  return smmCall({ action: 'add', service: serviceId, link, quantity, ...extras });
}

async function getOrderStatus(orderId) {
  return smmCall({ action: 'status', order: orderId });
}

async function getMultipleOrderStatus(orderIds) {
  return smmCall({ action: 'status', orders: orderIds.join(',') });
}

async function refillOrder(orderId) {
  return smmCall({ action: 'refill', order: orderId });
}

async function cancelOrder(orderId) {
  return smmCall({ action: 'cancel', order: orderId });
}

async function getBalance() {
  return smmCall({ action: 'balance' });
}

module.exports = { getServices, placeOrder, getOrderStatus, getMultipleOrderStatus, refillOrder, cancelOrder, getBalance };
