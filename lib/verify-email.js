/**
 * Sends the buyer's confirmation link.
 *
 * Firebase Auth's built-in sender is deliberately NOT used for this once a real
 * provider is available: it is an authentication channel with a small daily
 * quota, and a seller with a busy link would exhaust it on the first morning.
 * A transactional provider is what a link that hands out codes to thousands of
 * people a day actually needs.
 *
 * When no provider is configured the page falls back to Firebase's email link,
 * so the link still works out of the box; `isConfigured()` is what the API and
 * the page use to choose between the two.
 */

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

/**
 * True when a real sending address is configured.
 *
 * `onboarding@resend.dev` is deliberately excluded: Resend only delivers that
 * address to the account owner, so switching to it in production would fail
 * every real buyer with a hard error -- worse than the Firebase path it would
 * replace. It is a testing sender, so the working path stays in place until a
 * verified domain address is set.
 */
function isConfigured() {
    const from = String(process.env.RESEND_FROM_EMAIL || '').trim();
    if (!process.env.RESEND_API_KEY || !from) return false;
    if (from.toLowerCase().endsWith('@resend.dev')) return false;
    return true;
}

/** True when the only sender configured is Resend's testing address. */
function isTestSenderOnly() {
    const from = String(process.env.RESEND_FROM_EMAIL || '').trim().toLowerCase();
    return Boolean(process.env.RESEND_API_KEY) && from.endsWith('@resend.dev');
}

function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
}

/**
 * Emails the one-time confirmation link that proves the buyer owns the address.
 *
 * @returns {Promise<boolean>} true when the provider accepted the message.
 */
async function sendVerificationLink({ to, confirmUrl, sellerName, minutes }) {
    if (!isConfigured()) throw new Error('EMAIL_PROVIDER_NOT_CONFIGURED');

    const seller = escapeHtml(sellerName || 'this seller');
    const safeUrl = escapeHtml(confirmUrl);

    const html = `<!DOCTYPE html>
<html><body style="margin:0;background:#0A0A0C;color:#F5F1E8;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif">
  <div style="max-width:520px;margin:0 auto;padding:32px 24px">
    <p style="font-size:12px;letter-spacing:.22em;text-transform:uppercase;color:rgba(255,255,255,.45);margin:0 0 18px">WearAI</p>
    <h1 style="font-size:22px;line-height:1.3;margin:0 0 12px">Confirm your email to get your code</h1>
    <p style="font-size:15px;line-height:1.6;color:rgba(255,255,255,.7);margin:0 0 24px">
      ${seller} is giving you one free WearAI try-on code. Tap the button below and it will appear on the page.
    </p>
    <p style="margin:0 0 24px">
      <a href="${safeUrl}" style="display:inline-block;background:#fff;color:#000;text-decoration:none;font-weight:700;padding:14px 26px;border-radius:999px">Confirm my email</a>
    </p>
    <p style="font-size:13px;line-height:1.6;color:rgba(255,255,255,.45);margin:0 0 8px">
      The link works once and expires in ${minutes} minutes.
    </p>
    <p style="font-size:12px;line-height:1.6;color:rgba(255,255,255,.3);margin:0;word-break:break-all">
      If the button does not work, paste this into your browser:<br />${safeUrl}
    </p>
  </div>
</body></html>`;

    const response = await fetch(RESEND_ENDPOINT, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            from: process.env.RESEND_FROM_EMAIL,
            to: [to],
            subject: 'Confirm your email to get your WearAI code',
            html
        })
    });

    if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(`EMAIL_SEND_FAILED: ${response.status} ${detail.slice(0, 200)}`);
    }
    return true;
}

/**
 * Emails a six-digit confirmation code. Same provider and same gate as the link
 * version above: nothing is sent until a verified sending address is configured.
 */
async function sendVerificationCode({ to, code, sellerName, minutes }) {
    if (!isConfigured()) throw new Error('EMAIL_PROVIDER_NOT_CONFIGURED');

    const seller = escapeHtml(sellerName || 'this seller');
    const safeCode = escapeHtml(code);

    const html = `<!DOCTYPE html>
<html><body style="margin:0;background:#0A0A0C;color:#F5F1E8;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif">
  <div style="max-width:520px;margin:0 auto;padding:32px 24px">
    <p style="font-size:12px;letter-spacing:.22em;text-transform:uppercase;color:rgba(255,255,255,.45);margin:0 0 18px">WearAI</p>
    <h1 style="font-size:22px;line-height:1.3;margin:0 0 12px">Your confirmation code</h1>
    <p style="font-size:15px;line-height:1.6;color:rgba(255,255,255,.7);margin:0 0 20px">
      ${seller} is giving you one free WearAI try-on code. Enter this code on the page to confirm your email:
    </p>
    <p style="font-size:34px;letter-spacing:.28em;font-weight:800;color:#D4AF37;margin:0 0 22px">${safeCode}</p>
    <p style="font-size:13px;line-height:1.6;color:rgba(255,255,255,.45);margin:0">
      It works once and expires in ${minutes} minutes. If you did not ask for it, ignore this email.
    </p>
  </div>
</body></html>`;

    const response = await fetch(RESEND_ENDPOINT, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            from: process.env.RESEND_FROM_EMAIL,
            to: [to],
            subject: `Your WearAI confirmation code: ${code}`,
            html
        })
    });

    if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(`EMAIL_SEND_FAILED: ${response.status} ${detail.slice(0, 200)}`);
    }
    return true;
}

module.exports = { isConfigured, isTestSenderOnly, sendVerificationLink, sendVerificationCode };
