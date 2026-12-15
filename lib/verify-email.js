/**
 * Sends the buyer's confirmation email (a link or a 6-digit code).
 *
 * Two providers, both over plain HTTP so no SDK is needed:
 *
 *   Resend  -- needs a verified sending DOMAIN (RESEND_API_KEY + RESEND_FROM_EMAIL)
 *   Brevo   -- needs only a verified sender ADDRESS (BREVO_API_KEY + BREVO_FROM_EMAIL),
 *              which is what works when the owner has no domain of their own.
 *
 * `isConfigured()` is what the API and the page use to decide whether the email
 * flow can run at all. When neither is set the page falls back to Google
 * sign-in, which is verified by the provider.
 */

const { sendMail } = require('./smtp-send');

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';

function resendFrom() {
    const from = String(process.env.RESEND_FROM_EMAIL || '').trim();
    if (!process.env.RESEND_API_KEY || !from) return '';
    // onboarding@resend.dev only delivers to the account owner, so it is not a
    // real sender for buyers.
    if (from.toLowerCase().endsWith('@resend.dev')) return '';
    return from;
}

function brevoFrom() {
    const from = String(process.env.BREVO_FROM_EMAIL || '').trim();
    if (!process.env.BREVO_API_KEY || !from) return '';
    return from;
}

// Any mailbox that speaks SMTP over implicit TLS on 465: Gmail, Yahoo, and
// whatever else. The host is derived from the address unless SMTP_HOST is set.
function smtpHostFor(user) {
    const explicit = String(process.env.SMTP_HOST || '').trim();
    if (explicit) return explicit;
    const domain = user.split('@')[1] || '';
    if (domain === 'yahoo.com' || domain.endsWith('.yahoo.com')) return 'smtp.mail.yahoo.com';
    if (domain === 'outlook.com' || domain === 'hotmail.com' || domain === 'live.com') return 'smtp-mail.outlook.com';
    return 'smtp.gmail.com';
}

function smtpCredentials() {
    const user = String(process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
    // Providers show the app password in groups of four; spaces are cosmetic.
    const pass = String(process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
    if (!user || !pass) return null;
    return { user, pass, host: smtpHostFor(user), port: Number(process.env.SMTP_PORT) || 465 };
}

function isConfigured() {
    return Boolean(resendFrom() || brevoFrom() || smtpCredentials());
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

async function deliver({ to, subject, html }) {
    const from = resendFrom();
    if (from) {
        const response = await fetch(RESEND_ENDPOINT, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ from, to: [to], subject, html })
        });
        if (!response.ok) {
            const detail = await response.text().catch(() => '');
            throw new Error(`EMAIL_SEND_FAILED: ${response.status} ${detail.slice(0, 200)}`);
        }
        return true;
    }

    const brevoSender = brevoFrom();
    if (brevoSender) {
        const response = await fetch(BREVO_ENDPOINT, {
            method: 'POST',
            headers: {
                'api-key': process.env.BREVO_API_KEY,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                sender: { name: 'WearAI', email: brevoSender },
                to: [{ email: to }],
                subject,
                htmlContent: html
            })
        });
        if (!response.ok) {
            const detail = await response.text().catch(() => '');
            throw new Error(`EMAIL_SEND_FAILED: ${response.status} ${detail.slice(0, 200)}`);
        }
        return true;
    }

    const smtp = smtpCredentials();
    if (smtp) {
        try {
            await sendMail({ user: smtp.user, pass: smtp.pass, host: smtp.host, port: smtp.port, to, subject, html });
            return true;
        } catch (error) {
            throw new Error(`EMAIL_SEND_FAILED: ${error.message}`);
        }
    }

    throw new Error('EMAIL_PROVIDER_NOT_CONFIGURED');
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

    return deliver({ to, subject: 'Confirm your email to get your WearAI code', html });
}

/**
 * Emails a six-digit confirmation code.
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

    return deliver({ to, subject: `Your WearAI confirmation code: ${code}`, html });
}

module.exports = { isConfigured, isTestSenderOnly, sendVerificationLink, sendVerificationCode };
