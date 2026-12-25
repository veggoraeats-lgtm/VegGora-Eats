const nodemailer = require('nodemailer');
const env = require('../config/env');
const logger = require('../utils/logger');

let transporter;
const getTransporter = () => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: { user: env.EMAIL_USER, pass: env.EMAIL_PASS },
    });
  }
  return transporter;
};

/** Sends an email. Never throws: mail problems must not break business flows. */
async function sendMail(to, subject, html, text = '') {
  if (!env.mailEnabled) {
    logger.info(`[mail disabled] to=${to} subject="${subject}"`);
    return false;
  }
  try {
    if (env.resendEnabled) {
      // Resend HTTP API (free plan: 100 emails/day). No SDK needed.
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, html, text: text || subject, ...(env.BCC_EMAIL ? { bcc: [env.BCC_EMAIL] } : {}) }),
      });
      if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 200)}`);
      return true;
    }
    await getTransporter().sendMail({
      from: `"${env.MAIL_FROM_NAME}" <${env.EMAIL_USER}>`,
      to,
      ...(env.BCC_EMAIL ? { bcc: env.BCC_EMAIL } : {}),
      subject,
      text: text || subject,
      html,
    });
    return true;
  } catch (err) {
    logger.warn('sendMail failed:', err.message);
    return false;
  }
}

const wrap = (title, body) => `
<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;border:1px solid #eee;border-radius:8px">
  <h2 style="color:#2e7d32;margin-top:0">${title}</h2>${body}
  <p style="color:#999;font-size:12px;margin-top:24px">${env.MAIL_FROM_NAME}</p>
</div>`;

const templates = {
  applicationStatus: (vendor, title, note) => wrap(title,
    `<p>Hi, an update on your VegGora application for <b>${vendor.storeName}</b>.</p>${note ? `<p style="background:#f3f7f1;padding:12px;border-radius:8px">${note}</p>` : ''}<p>Sign in to your vendor dashboard to see the details.</p>`),
  otp: (code, minutes = 5) => wrap('Your verification code',
    `<p>Use this code to continue:</p><p style="font-size:28px;letter-spacing:6px"><b>${code}</b></p><p>It expires in ${minutes} minutes. Do not share it with anyone.</p>`),
  orderPlaced: (order) => wrap(`Order ${order.orderNumber} placed`,
    `<p>Hi ${order.shippingAddress?.name || ''}, thank you for your order.</p>
     <p>Total: <b>₹${order.totalAmount}</b> (${order.paymentMode})</p>`),
  orderStatus: (order, message) => wrap(`Order ${order.orderNumber} update`,
    `<p>${message}</p><p>Status: <b>${order.orderStatus.replace(/_/g, ' ')}</b></p>`),
  refund: (order, amount) => wrap('Refund initiated',
    `<p>A refund of <b>₹${amount}</b> for order ${order.orderNumber} has been initiated. It usually reaches your account in 5-7 working days.</p>`),
  vendorStatus: (vendor, status, reason) => wrap(`Your store is ${status}`,
    `<p>Hi, your store <b>${vendor.storeName}</b> is now <b>${status}</b>.</p>${reason ? `<p>Note: ${reason}</p>` : ''}`),
};

module.exports = { sendMail, templates };
