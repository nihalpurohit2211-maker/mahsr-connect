// Twilio WhatsApp Sandbox & OTP helper for MAHSR Connect.
// Falls back cleanly to simulated_sms_log when TWILIO_* env vars are absent.
const crypto = require('crypto');

const OTP_TTL_MS = 10 * 60 * 1000;

function isConfigured() {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_WHATSAPP_FROM
  );
}

function getWhatsAppStatus() {
  const configured = isConfigured();
  return {
    configured,
    provider: configured ? 'twilio-whatsapp' : 'simulated',
    sandboxFrom: configured ? process.env.TWILIO_WHATSAPP_FROM : null,
    joinCode: process.env.TWILIO_SANDBOX_JOIN_CODE || null,
  };
}

function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function hashOtp(phoneE164, code) {
  const secret = process.env.QR_SECRET || 'mahsr-otp-dev-secret';
  return crypto
    .createHmac('sha256', secret)
    .update(`${phoneE164}:${String(code).trim()}`)
    .digest('hex');
}

async function sendWhatsAppMessage(phoneE164, body) {
  if (!isConfigured()) {
    return { sent: false, provider: 'simulated', fallback: true };
  }

  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const fromRaw = process.env.TWILIO_WHATSAPP_FROM;
  const from = fromRaw.startsWith('whatsapp:') ? fromRaw : `whatsapp:${fromRaw}`;
  const to = phoneE164.startsWith('whatsapp:') ? phoneE164 : `whatsapp:${phoneE164}`;

  const auth = Buffer.from(`${sid}:${token}`).toString('base64');
  const contentSid = (process.env.TWILIO_CONTENT_SID || '').trim();
  const form = new URLSearchParams(
    contentSid
      ? {
          From: from,
          To: to,
          ContentSid: contentSid,
          ContentVariables: JSON.stringify({ '1': String(body), '2': 'MAHSR Connect' }),
        }
      : { From: from, To: to, Body: String(body) }
  );

  try {
    const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return {
        sent: false,
        provider: 'simulated',
        fallback: true,
        error: data.message || `Twilio HTTP ${resp.status}`,
      };
    }
    return { sent: true, provider: 'twilio-whatsapp', sid: data.sid || null };
  } catch (err) {
    return {
      sent: false,
      provider: 'simulated',
      fallback: true,
      error: err && err.message ? err.message : 'Twilio request failed',
    };
  }
}

module.exports = {
  OTP_TTL_MS,
  isConfigured,
  getWhatsAppStatus,
  generateOtpCode,
  hashOtp,
  sendWhatsAppMessage,
};
