const config = require('../config/env');

async function sendReadyEmail({ recipient, subject, html }) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + config.resendApiKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ from: config.emailFrom, to: [recipient], subject, html })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || payload.error || 'Resend returned HTTP ' + response.status + '.');
  return payload.id || null;
}

module.exports = { sendReadyEmail };
