const tls = require('tls');

/**
 * A tiny SMTP client over implicit TLS (port 465), enough to send one
 * transactional HTML email through Gmail.
 *
 * Why not nodemailer: it could not be installed in this environment, and the
 * job here is one AUTH LOGIN + one DATA. Node's own tls module does that with
 * no dependency to keep in sync.
 */

function connect(host, port, timeoutMs) {
    return new Promise((resolve, reject) => {
        const socket = tls.connect({ host, port, servername: host, rejectUnauthorized: true }, () => {
            socket.removeListener('error', reject);
            resolve(socket);
        });
        socket.setTimeout(timeoutMs, () => socket.destroy(new Error('SMTP_TIMEOUT')));
        socket.once('error', reject);
    });
}

class Session {
    constructor(socket) {
        this.socket = socket;
        this.buffer = '';
        this.waiters = [];
        socket.on('data', (chunk) => { this.buffer += chunk.toString('utf8'); this.pump(); });
        socket.on('error', () => {});
    }

    findFinalLine() {
        let pos = 0;
        while (true) {
            const nl = this.buffer.indexOf('\r\n', pos);
            if (nl === -1) return -1;
            const line = this.buffer.slice(pos, nl);
            if (/^\d{3} /.test(line)) return nl + 2;
            pos = nl + 2;
        }
    }

    pump() {
        if (!this.waiters.length) return;
        const end = this.findFinalLine();
        if (end === -1) return;
        const response = this.buffer.slice(0, end);
        this.buffer = this.buffer.slice(end);
        const waiter = this.waiters.shift();
        waiter(response);
        this.pump();
    }

    read() {
        return new Promise((resolve) => { this.waiters.push(resolve); this.pump(); });
    }

    async cmd(line, expect) {
        if (line !== null) this.socket.write(line + '\r\n');
        const response = await this.read();
        const code = parseInt(response.slice(0, 3), 10);
        if (expect && !expect.includes(code)) {
            throw new Error('SMTP_' + code + ': ' + response.trim().slice(0, 160));
        }
        return response;
    }
}

function buildMessage({ from, to, subject, html }) {
    const body = Buffer.from(html, 'utf8').toString('base64').replace(/.{76}/g, '$&\r\n');
    const encodedSubject = /^[\x20-\x7E]*$/.test(subject)
        ? subject
        : '=?UTF-8?B?' + Buffer.from(subject, 'utf8').toString('base64') + '?=';
    return [
        'From: WearAI <' + from + '>',
        'To: <' + to + '>',
        'Subject: ' + encodedSubject,
        'MIME-Version: 1.0',
        'Content-Type: text/html; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
        '',
        body
    ].join('\r\n');
}

async function sendMail({ user, pass, to, subject, html, host = 'smtp.gmail.com', port = 465 }) {
    const socket = await connect(host, port, 15000);
    const session = new Session(socket);
    try {
        await session.cmd(null, [220]);
        await session.cmd('EHLO wearai-app.vercel.app', [250]);
        await session.cmd('AUTH LOGIN', [334]);
        await session.cmd(Buffer.from(user, 'utf8').toString('base64'), [334]);
        await session.cmd(Buffer.from(pass, 'utf8').toString('base64'), [235]);
        await session.cmd('MAIL FROM:<' + user + '>', [250]);
        await session.cmd('RCPT TO:<' + to + '>', [250, 251]);
        await session.cmd('DATA', [354]);
        await session.cmd(buildMessage({ from: user, to, subject, html }) + '\r\n.', [250]);
        await session.cmd('QUIT', [221]).catch(() => {});
        return true;
    } finally {
        socket.end();
    }
}

module.exports = { sendMail };
