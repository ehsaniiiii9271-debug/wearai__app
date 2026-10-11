// Exercises the seller referral link end to end with no network and no Firebase
// project: `firebase-admin` is swapped for an in-memory Firestore before
// lib/link-pool.js loads, so the real pool logic runs (drain, refill, one code
// per email, credit accounting) rather than a mock of it.
//
//   node scripts/verify-link-endpoints.cjs
//
// Honest limitation: the fake transaction commits writes only after the callback
// returns and does not implement Firestore's optimistic-retry-on-conflict, so
// concurrent races are not simulated here. Everything else -- the read/write
// ordering, the sentinel FieldValues, the collection shapes -- matches what the
// production code expects.
const path = require('path');
const vm = require('vm');

const PROJECT = path.resolve(__dirname, '..');
const ADMIN_ENTRY = require.resolve('firebase-admin', { paths: [PROJECT] });

// ---------------------------------------------------------------------------
// In-memory Firestore
// ---------------------------------------------------------------------------
let store = new Map(); // "collection/doc/sub/doc" -> plain object

function resolveValue(existing, value) {
    if (!value || typeof value !== 'object' || !value.__op) return value;
    switch (value.__op) {
        case 'increment':
            // link-pool always increments with {merge:true}, so `existing` is the
            // committed value. A non-merge increment would start from 0.
            return Number(existing || 0) + value.n;
        case 'arrayUnion': {
            const arr = Array.isArray(existing) ? [...existing] : [];
            for (const item of value.items) if (!arr.includes(item)) arr.push(item);
            return arr;
        }
        case 'arrayRemove':
            return (Array.isArray(existing) ? existing : []).filter((x) => x !== value.item);
        case 'serverTimestamp':
            return new Date();
        default:
            return value;
    }
}

function applyWrite(docPath, data, options) {
    const existing = options && options.merge ? (store.get(docPath) || {}) : {};
    const next = { ...existing };
    for (const [key, value] of Object.entries(data)) {
        next[key] = resolveValue(existing[key], value);
    }
    store.set(docPath, next);
}

function docRef(docPath) {
    return {
        __path: docPath,
        id: docPath.split('/').pop(),
        collection: (name) => makeQuery(`${docPath}/${name}`),
        async get() {
            const data = store.get(docPath);
            return {
                exists: data !== undefined,
                id: docPath.split('/').pop(),
                data: () => (data === undefined ? undefined : { ...data })
            };
        }
    };
}

function makeQuery(collectionPath, where = null, limit = null) {
    return {
        doc: (id) => docRef(`${collectionPath}/${id}`),
        where(field, op, value) {
            if (op !== '==') throw new Error(`fake firestore: unsupported operator ${op}`);
            return makeQuery(collectionPath, { field, value }, limit);
        },
        limit(n) { return makeQuery(collectionPath, where, n); },
        async get() {
            const docs = [];
            const prefix = `${collectionPath}/`;
            for (const [docPath, data] of store) {
                const rest = docPath.slice(prefix.length);
                // Direct children only; a document's own subcollections are not
                // returned by a collection query.
                if (!docPath.startsWith(prefix) || rest.includes('/')) continue;
                if (where && data[where.field] !== where.value) continue;
                docs.push({ id: rest, data: () => ({ ...data }) });
            }
            const page = limit ? docs.slice(0, limit) : docs;
            return { empty: page.length === 0, docs: page, size: page.length };
        }
    };
}

const FieldValue = {
    increment: (n) => ({ __op: 'increment', n }),
    arrayUnion: (...items) => ({ __op: 'arrayUnion', items }),
    arrayRemove: (item) => ({ __op: 'arrayRemove', item }),
    serverTimestamp: () => ({ __op: 'serverTimestamp' })
};

const firestore = () => ({
    collection: (name) => makeQuery(name),
    async runTransaction(callback) {
        const pending = [];
        const tx = {
            async get(ref) { return ref.get(); },
            set(ref, data, options) { pending.push({ path: ref.__path, data, options }); },
            update(ref, data) { pending.push({ path: ref.__path, data, options: { merge: true } }); }
        };
        const result = await callback(tx);
        for (const write of pending) applyWrite(write.path, write.data, write.options);
        return result;
    }
});
firestore.FieldValue = FieldValue;

require.cache[ADMIN_ENTRY] = {
    id: ADMIN_ENTRY,
    filename: ADMIN_ENTRY,
    loaded: true,
    exports: {
        apps: [],
        initializeApp() { this.apps.push({}); },
        credential: { cert: (serviceAccount) => ({ __serviceAccount: serviceAccount }) },
        firestore
    }
};

const SUPABASE_ENTRY = require.resolve(path.join(PROJECT, 'lib', 'supabase.js'));
require.cache[SUPABASE_ENTRY] = {
    id: SUPABASE_ENTRY,
    filename: SUPABASE_ENTRY,
    loaded: true,
    exports: {
        admin: require(ADMIN_ENTRY),
        async verifyFirebaseRequest(req) {
            const header = req.headers?.authorization || '';
            if (header === 'Bearer test-seller-token') {
                return { uid: 'seller-uid-1', email: 'seller@example.com', email_verified: true };
            }
            // The referral link proves the inbox with a Firebase email-link ID
            // token. The stub encodes the confirmed address in the token so the
            // "token must match the address being claimed" check is exercised;
            // an address starting with "unverified" comes back unconfirmed.
            const buyer = header.match(/^Bearer buyer:(.+)$/);
            if (buyer) {
                const email = buyer[1].trim().toLowerCase();
                return { uid: `buyer-${email}`, email, email_verified: !email.startsWith('unverified') };
            }
            throw new Error('Missing Firebase bearer token');
        }
    }
};

const generateCodeHandler = require(path.join(PROJECT, 'pages', 'api', 'generate-code.js'));
const listCodesHandler = require(path.join(PROJECT, 'pages', 'api', 'list-codes.js'));
const rHandler = require(path.join(PROJECT, 'pages', 'api', 'r.js'));
const claimHandler = require(path.join(PROJECT, 'pages', 'api', 'claim-code.js'));

// ---------------------------------------------------------------------------
// Test doubles and assertions
// ---------------------------------------------------------------------------
function makeRes() {
    return {
        statusCode: null,
        headers: {},
        body: undefined,
        status(code) { this.statusCode = code; return this; },
        setHeader(name, value) { this.headers[name.toLowerCase()] = value; return this; },
        json(payload) { this.body = payload; return this; },
        send(payload) { this.body = payload; return this; },
        redirect(code, url) { this.statusCode = code; this.body = url; return this; },
        end() { return this; }
    };
}

const results = [];
function check(name, actual, expected) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    results.push({ ok, name });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}` + (ok ? '' : `\n      expected ${JSON.stringify(expected)}\n      actual   ${JSON.stringify(actual)}`));
}
const includes = (haystack, needle) => String(haystack).includes(needle);

const PK = 'pk_live_abcdef123456';
const SELLER_UID = 'seller-uid-1';
const START_CREDITS = 25;

function seedSeller(credits = START_CREDITS, publicKey = PK, uid = SELLER_UID) {
    applyWrite(`sellers/${uid}`, {
        uid,
        email: `${uid}@example.com`,
        name: 'Seller One',
        public_key: publicKey,
        credits
    });
}
const creditsLeft = () => store.get(`sellers/${SELLER_UID}`).credits;
const openCodes = () => (store.get(`link_pool/${PK}`)?.open || []);
// The link now proves the inbox before issuing anything, so a claim carries the
// buyer's email-link ID token; the stub encodes the confirmed address in it.
const claim = (email) => claimHandler({
    method: 'POST',
    headers: { authorization: `Bearer buyer:${String(email).trim().toLowerCase()}` },
    body: { pk: PK, email }
}, makeRes());

async function main() {
    // ===================== authenticated 30-code batch generation =====================

    store = new Map();
    seedSeller(60);

    let batchRes = makeRes();
    await generateCodeHandler({ method: 'GET', headers: {}, body: {} }, batchRes);
    check('generate-code: GET -> 405', batchRes.statusCode, 405);

    batchRes = makeRes();
    await generateCodeHandler({ method: 'POST', headers: {}, body: { count: 30 } }, batchRes);
    check('generate-code: missing Firebase token -> 401', batchRes.statusCode, 401);

    batchRes = makeRes();
    await generateCodeHandler({
        method: 'POST',
        headers: { authorization: 'Bearer test-seller-token' },
        body: { count: 30, uid: 'someone-else' }
    }, batchRes);
    check('generate-code: a batch succeeds', [batchRes.statusCode, batchRes.body.success], [200, true]);
    check('generate-code: exactly 30 codes are returned', batchRes.body.codes.length, 30);
    check('generate-code: all codes in a batch are unique', new Set(batchRes.body.codes).size, 30);
    check('generate-code: credits are deducted once for 30 codes', store.get(`sellers/${SELLER_UID}`).credits, 30);
    check('generate-code: request uid cannot change the authenticated seller', store.get('sellers/someone-else'), undefined);
    check('generate-code: every code is redeemable from both collections', batchRes.body.codes.every((code) =>
        store.has(`codes/${code}`) && store.has(`referral_codes/${code}`)), true);

    const codesBeforeInvalidBatch = store.size;
    batchRes = makeRes();
    await generateCodeHandler({
        method: 'POST',
        headers: { authorization: 'Bearer test-seller-token' },
        body: { count: 31 }
    }, batchRes);
    // generate-code.js documents "Maximum 30 codes per request" and only rejects
    // anything larger; the Android dashboard always asks for 30.
    check('generate-code: more than 30 in one request -> 400', batchRes.statusCode, 400);
    check('generate-code: an over-large batch does not write codes', store.size, codesBeforeInvalidBatch);

    store = new Map();
    seedSeller(29);
    batchRes = makeRes();
    await generateCodeHandler({
        method: 'POST',
        headers: { authorization: 'Bearer test-seller-token' },
        body: { count: 30 }
    }, batchRes);
    check('generate-code: fewer than 30 credits -> 409', batchRes.statusCode, 409);
    check('generate-code: insufficient credits are not deducted', store.get(`sellers/${SELLER_UID}`).credits, 29);
    check('generate-code: insufficient credits create no codes',
        [...store.keys()].some((key) => key.startsWith('codes/')), false);

    // ===================== authenticated code listing =====================

    store = new Map();
    seedSeller(30);
    batchRes = makeRes();
    await generateCodeHandler({
        method: 'POST',
        headers: { authorization: 'Bearer test-seller-token' },
        body: { count: 30 }
    }, batchRes);
    const generatedCodes = batchRes.body.codes;

    let listRes = makeRes();
    await listCodesHandler({ method: 'GET', headers: {}, query: { uid: SELLER_UID } }, listRes);
    check('list-codes: missing Firebase token -> 401', listRes.statusCode, 401);

    listRes = makeRes();
    await listCodesHandler({
        method: 'GET',
        headers: { authorization: 'Bearer test-seller-token' },
        query: { uid: 'someone-else' }
    }, listRes);
    check('list-codes: another seller uid -> 403', listRes.statusCode, 403);

    listRes = makeRes();
    await listCodesHandler({
        method: 'GET',
        headers: { authorization: 'Bearer test-seller-token' },
        query: { uid: SELLER_UID }
    }, listRes);
    check('list-codes: owner sees all 30 generated codes', [listRes.statusCode, listRes.body.codes.length], [200, 30]);
    check('list-codes: response codes match generated batch',
        new Set(listRes.body.codes.map((code) => code.code)).size, generatedCodes.length);

    // ===================== GET /r =====================

    store = new Map();
    let res = makeRes();
    await rHandler({ method: 'GET', query: { pk: 'nonsense' } }, res);
    check('r.js: malformed key -> 400', res.statusCode, 400);

    res = makeRes();
    await rHandler({ method: 'GET', query: { pk: 'nonsense', format: 'json' } }, res);
    check('r.js: malformed key + json -> 400 json', [res.statusCode, res.body.error], [400, 'Invalid seller key']);

    res = makeRes();
    await rHandler({ method: 'POST', query: { pk: PK } }, res);
    check('r.js: POST -> 405', res.statusCode, 405);

    // Key that matches no seller.
    res = makeRes();
    await rHandler({ method: 'GET', query: { pk: PK } }, res);
    check('r.js: unknown seller -> 404', res.statusCode, 404);
    check('r.js: unknown seller renders a page', includes(res.body, 'Link not recognised'), true);

    res = makeRes();
    await rHandler({ method: 'GET', query: { pk: PK, format: 'json' } }, res);
    check('r.js: unknown seller + json -> 404 json', [res.statusCode, res.body.error], [404, 'Seller not found']);

    // Happy path.
    seedSeller();
    res = makeRes();
    await rHandler({ method: 'GET', query: { pk: PK } }, res);
    check('r.js: happy path -> 200', res.statusCode, 200);
    check('r.js: served as html', res.headers['content-type'], 'text/html; charset=utf-8');
    check('r.js: not cached', res.headers['cache-control'], 'no-store');
    // Sellers embed this in an <iframe>, so blocking framing would break it.
    check('r.js: framing is not blocked', res.headers['x-frame-options'], undefined);
    check('r.js: no CSP that forbids framing', res.headers['content-security-policy'], undefined);
    check('r.js: seller name is shown', includes(res.body, 'Seller One'), true);
    check('r.js: the seller key is embedded for the fetch call', includes(res.body, PK), true);
    // The old behaviour was a 302 into the app; buyers must now stay put.
    check('r.js: no redirect into the app', includes(res.body, 'wearai://'), false);
    check('r.js: posts back to the claim endpoint', includes(res.body, '/api/claim-code'), true);
    check('r.js: offers log in and sign up', includes(res.body, 'id="tab-signup"'), true);
    check('r.js: asks for a password', includes(res.body, 'id="password"'), true);
    check('r.js: offers Google sign-in', includes(res.body, 'GoogleAuthProvider'), true);
    check('r.js: the claim carries the id token', includes(res.body, 'Authorization'), true);
    check('r.js: waits for the SDK before using it',
        includes(res.body, 'SDK_WAIT_MS') && includes(res.body, 'setTimeout(boot, 250)'), true);
    check('r.js: a spent code is explained without the login form',
        includes(res.body, 'alreadyUsed') && includes(res.body, 'id="code-hint"'), true);

    const script = String(res.body).match(/<script>([\s\S]*?)<\/script>/);
    check('r.js: exactly one inline script', Array.isArray(script), true);
    let parseError = null;
    try { new vm.Script(script[1]); } catch (error) { parseError = error.message; }
    check('r.js: inline script parses', parseError, null);

    // A seller name is attacker-influenced, so it must not inject markup.
    applyWrite(`sellers/${SELLER_UID}`, { name: '<img src=x onerror=alert(1)>' }, { merge: true });
    res = makeRes();
    await rHandler({ method: 'GET', query: { pk: PK } }, res);
    check('r.js: seller name is html-escaped', includes(res.body, '<img src=x'), false);
    check('r.js: seller name survives as text', includes(res.body, '&lt;img src=x'), true);

    // JSON status used by the Android dashboard.
    applyWrite(`sellers/${SELLER_UID}`, { name: 'Seller One' }, { merge: true });
    res = makeRes();
    await rHandler({ method: 'GET', query: { pk: PK, format: 'json' } }, res);
    check('r.js: json status -> 200', res.statusCode, 200);
    check('r.js: json status shape', res.body, {
        success: true,
        sellerName: 'Seller One',
        openCodes: 0,
        totalRemaining: 25,
        batchSize: 10
    });

    // ===================== POST /api/claim-code =====================

    res = makeRes();
    await claimHandler({ method: 'GET', body: {} }, res);
    check('claim: GET -> 405', res.statusCode, 405);

    res = makeRes();
    await claimHandler({ method: 'POST', body: { pk: 'bad', email: 'a@b.co' } }, res);
    check('claim: malformed key -> 400', res.statusCode, 400);

    res = makeRes();
    await claimHandler({ method: 'POST', body: { pk: PK, email: 'not-an-email' } }, res);
    check('claim: malformed email -> 400', res.statusCode, 400);

    res = makeRes();
    await claimHandler({ method: 'POST', body: { pk: PK, email: `${'a'.repeat(250)}@b.co` } }, res);
    check('claim: over-long email -> 400', res.statusCode, 400);

    res = makeRes();
    await claimHandler({
        method: 'POST',
        headers: { authorization: 'Bearer buyer:a@b.co' },
        body: { pk: 'pk_live_nobody', email: 'a@b.co' }
    }, res);
    check('claim: unknown seller -> 404', res.statusCode, 404);
    check('claim: unknown seller leaks nothing', includes(res.body.error, 'pk_live_nobody'), false);

    // ---------------------------------------------------------------------
    // The hole this endpoint used to have: anyone who typed an address was
    // handed a code, so a made-up email still cost the seller a credit and a
    // script could walk the link. A code now requires proof of the inbox.
    // ---------------------------------------------------------------------
    store = new Map();
    seedSeller();

    res = makeRes();
    await claimHandler({ method: 'POST', headers: {}, body: { pk: PK, email: 'fake@example.com' } }, res);
    check('security: no token -> 401', res.statusCode, 401);
    check('security: no token issues no code', res.body.code, undefined);
    check('security: no token minted nothing', openCodes().length, 0);
    check('security: no token spent no credit', creditsLeft(), START_CREDITS);

    res = makeRes();
    await claimHandler({
        method: 'POST',
        headers: { authorization: 'Bearer buyer:someone-else@example.com' },
        body: { pk: PK, email: 'fake@example.com' }
    }, res);
    check('security: token for another address -> 403', res.statusCode, 403);
    check('security: mismatched token issues no code', res.body.code, undefined);
    check('security: mismatched token spent no credit', creditsLeft(), START_CREDITS);

    // An email/password account arrives unconfirmed, and there is no way to
    // confirm it without a sending domain, so it is accepted by default --
    // otherwise every buyer without a Google account would be dead-ended.
    res = makeRes();
    await claimHandler({
        method: 'POST',
        headers: { authorization: 'Bearer buyer:unverified@example.com' },
        body: { pk: PK, email: 'unverified@example.com' }
    }, res);
    check('security: an unconfirmed email/password account is accepted by default', res.statusCode, 200);
    check('security: and it receives a code', /^[A-Z0-9]{8}$/.test(res.body.code), true);

    // Opt in to the stricter rule once a sending domain exists.
    store = new Map();
    seedSeller();
    process.env.REQUIRE_VERIFIED_EMAIL = 'true';
    res = makeRes();
    await claimHandler({
        method: 'POST',
        headers: { authorization: 'Bearer buyer:unverified@example.com' },
        body: { pk: PK, email: 'unverified@example.com' }
    }, res);
    check('security: REQUIRE_VERIFIED_EMAIL refuses it -> 403', res.statusCode, 403);
    check('security: and that refusal spends no credit', creditsLeft(), START_CREDITS);
    delete process.env.REQUIRE_VERIFIED_EMAIL;
    store = new Map();
    seedSeller();

    // The legitimate path still works end to end.
    res = makeRes();
    await claimHandler({
        method: 'POST',
        headers: { authorization: 'Bearer buyer:real@example.com' },
        body: { pk: PK, email: 'real@example.com' }
    }, res);
    check('security: confirmed address -> 200', res.statusCode, 200);
    check('security: confirmed address gets a code', /^[A-Z0-9]{8}$/.test(res.body.code), true);
    check('security: confirmed address paid one credit', creditsLeft(), START_CREDITS - 10);

    // ---------------------------------------------------------------------
    // Two things a buyer actually hit: a code whose 0 looked like an O, and a
    // code that had already been redeemed being handed back as if it were fresh.
    // ---------------------------------------------------------------------
    check('codes: the alphabet drops the characters that look alike',
        /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/.test(res.body.code), true);

    store = new Map();
    seedSeller();
    const spent = await claim('spent@example.com');
    check('used code: a first claim returns a code', spent.statusCode, 200);
    applyWrite(`codes/${spent.body.code}`, { isUsed: true, usedByUid: 'someone' }, { merge: true });
    res = makeRes();
    await claimHandler({
        method: 'POST',
        headers: { authorization: 'Bearer buyer:spent@example.com' },
        body: { pk: PK, email: 'spent@example.com' }
    }, res);
    check('used code: a repeat claim is refused with 409', res.statusCode, 409);
    check('used code: and it says why', res.body.alreadyUsed, true);
    check('used code: no dead code is handed back', res.body.code, undefined);
    check('used code: and nothing further is spent', creditsLeft(), START_CREDITS - 10);

    store = new Map();
    seedSeller();

    // ===================== email-provider confirmation path =====================
    //
    // With an email provider configured the server mails a single-use token and
    // the page trades it back for a code. This is the path that scales to a busy
    // link, so it gets the same abuse checks as the Firebase fallback.

    const realFetch = global.fetch;
    let sentMail = null;
    process.env.RESEND_API_KEY = 'test-key';
    process.env.RESEND_FROM_EMAIL = 'codes@example.com';
    global.fetch = async (url, options) => {
        if (String(url).includes('api.resend.com')) {
            sentMail = JSON.parse(options.body);
            return { ok: true, status: 200, text: async () => '' };
        }
        return realFetch(url, options);
    };

    store = new Map();
    seedSeller();

    res = makeRes();
    await claimHandler({ method: 'POST', headers: {}, body: { pk: PK, email: 'shopper@example.com' } }, res);
    check('link mode: asking for a code sends a confirmation mail', res.statusCode, 200);
    check('link mode: the response only asks for confirmation', res.body.step, 'verify');
    check('link mode: no code is returned yet', res.body.code, undefined);
    check('link mode: nothing minted before confirmation', openCodes().length, 0);
    check('link mode: no credit spent before confirmation', creditsLeft(), START_CREDITS);
    check('link mode: the mail went to the buyer', sentMail && sentMail.to, ['shopper@example.com']);

    const confirmUrl = sentMail ? (String(sentMail.html).match(/href="([^"]+)"/) || [])[1] : '';
    // The href is HTML-escaped in the mail body, which is correct for markup but
    // has to be decoded before it is parsed as a URL.
    const decodedUrl = confirmUrl ? confirmUrl.replace(/&amp;/g, '&') : '';
    const token = decodedUrl ? new URL(decodedUrl).searchParams.get('vc') : '';
    check('link mode: the mail carries a single-use token', /^[a-f0-9]{48}$/.test(token || ''), true);

    res = makeRes();
    await claimHandler({ method: 'POST', headers: {}, body: { pk: PK, email: 'shopper@example.com', vc: 'not-a-real-token' } }, res);
    check('link mode: a bogus token -> 403', res.statusCode, 403);
    check('link mode: a bogus token spends no credit', creditsLeft(), START_CREDITS);

    res = makeRes();
    await claimHandler({ method: 'POST', headers: {}, body: { pk: PK, email: 'someone-else@example.com', vc: token } }, res);
    check('link mode: a token used for another address -> 403', res.statusCode, 403);
    check('link mode: a mismatched token spends no credit', creditsLeft(), START_CREDITS);

    res = makeRes();
    await claimHandler({ method: 'POST', headers: {}, body: { pk: PK, email: 'shopper@example.com', vc: token } }, res);
    check('link mode: the real token -> 200', res.statusCode, 200);
    check('link mode: the real token yields a code', /^[A-Z0-9]{8}$/.test(res.body.code), true);
    check('link mode: a confirmed buyer paid one credit', creditsLeft(), START_CREDITS - 10);

    res = makeRes();
    await claimHandler({ method: 'POST', headers: {}, body: { pk: PK, email: 'shopper@example.com', vc: token } }, res);
    check('link mode: replaying the token -> 403', res.statusCode, 403);
    check('link mode: replaying spends nothing more', creditsLeft(), START_CREDITS - 10);

    // One address cannot be used to flood an inbox.
    res = makeRes();
    await claimHandler({ method: 'POST', headers: {}, body: { pk: PK, email: 'shopper@example.com' } }, res);
    check('link mode: a second mail inside the cooldown -> 429', res.statusCode, 429);

    // The page is the same whatever the email configuration is: the buyer signs
    // in, and the code is issued against that account.
    res = makeRes();
    await rHandler({ method: 'GET', query: { pk: PK } }, res);
    check('page: the account flow is used in both configurations',
        includes(res.body, 'id="password"') && !includes(res.body, 'var MODE'), true);

    // An ID token owns the request even when a provider is configured for the
    // other flow, so the account flow is what answers here.
    store = new Map();
    seedSeller();

    res = makeRes();
    await claimHandler({
        method: 'POST',
        headers: { authorization: 'Bearer buyer:shopper@example.com' },
        body: { pk: PK, email: 'shopper@example.com' }
    }, res);
    check('policy: a signed-in buyer still gets a code with a provider configured', res.statusCode, 200);
    check('policy: and it is a code, not a mail request', res.body.step, undefined);
    check('policy: and it costs one credit', creditsLeft(), START_CREDITS - 10);

    store = new Map();
    seedSeller();

    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_FROM_EMAIL;
    global.fetch = realFetch;

    res = makeRes();
    await rHandler({ method: 'GET', query: { pk: PK } }, res);
    check('page: without a provider the account flow is still what is served',
        includes(res.body, 'id="password"'), true);
    check('page: the Firebase SDK is loaded for it', includes(res.body, 'firebase-app-compat'), true);

    // ===================== the batch itself =====================

    store = new Map();
    seedSeller();

    const first = await claim('buyer1@example.com');
    check('batch: first claim succeeds', first.statusCode, 200);
    check('batch: a code is returned', /^[A-Z0-9]{8}$/.test(first.body.code), true);
    check('batch: first claim is not a repeat', first.body.alreadyClaimed, false);
    // Bootstrapping must mint exactly one batch, paid for out of credits.
    check('batch: 10 codes minted on first use', openCodes().length, 9);
    check('batch: credits paid for the minted batch', creditsLeft(), START_CREDITS - 10);

    // A code must be redeemable later, so claiming must NOT mark it used.
    const claimedCode = first.body.code;
    check('batch: claimed code is left redeemable', store.get(`codes/${claimedCode}`).isUsed, false);
    check('batch: claimed code exists in codes/', store.has(`codes/${claimedCode}`), true);
    check('batch: claimed code is mirrored into referral_codes/', store.has(`referral_codes/${claimedCode}`), true);
    // list-codes.js sorts on this numerically and the Android DTO wants a Long.
    check('batch: referral_codes.createdAt is a number',
        typeof store.get(`referral_codes/${claimedCode}`).createdAt, 'number');
    check('batch: codes.createdAt is a server timestamp',
        store.get(`codes/${claimedCode}`).createdAt instanceof Date, true);

    // One code per email.
    const repeat = await claim('buyer1@example.com');
    check('batch: same email gets the SAME code', repeat.body.code, claimedCode);
    check('batch: same email is flagged as a repeat', repeat.body.alreadyClaimed, true);
    check('batch: repeat spent no credit', creditsLeft(), START_CREDITS - 10);
    check('batch: repeat did not touch the batch', openCodes().length, 9);
    const sloppy = await claim('  BUYER1@Example.COM ');
    check('batch: email is normalised before the uniqueness check', sloppy.body.code, claimedCode);

    // Drain 10 -> 1, then auto-recharge to 10.
    const issued = [claimedCode];
    for (let n = 2; n <= 9; n++) {
        const r = await claim(`buyer${n}@example.com`);
        issued.push(r.body.code);
    }
    check('batch: every buyer got a distinct code', new Set(issued).size, issued.length);
    check('batch: drained to 1 then recharged to 10', openCodes().length, 10);
    check('batch: 9 claims consumed 9 codes', creditsLeft(), START_CREDITS - 19);
    check('batch: the batch never exceeds its size', openCodes().length <= 10, true);

    // Keep going until the seller's balance is gone.
    let granted = 9;
    let lastStatus = 200;
    for (let n = 10; n <= 40; n++) {
        const r = await claim(`buyer${n}@example.com`);
        lastStatus = r.statusCode;
        if (r.statusCode === 200) granted++;
        else break;
    }
    check('batch: exactly the seller balance is handed out', granted, START_CREDITS);
    check('batch: the next buyer is refused with 409', lastStatus, 409);
    check('batch: credits never went negative', creditsLeft(), 0);
    check('batch: nothing left on the link', openCodes().length, 0);

    // A seller with no credits at all must not be able to bootstrap.
    store = new Map();
    seedSeller(0, PK, SELLER_UID);
    const broke = await claim('buyer@example.com');
    check('batch: zero-credit seller -> 409', broke.statusCode, 409);
    check('batch: zero-credit seller mints nothing', openCodes().length, 0);
    check('batch: zero-credit seller stays at zero', creditsLeft(), 0);

    // Two sellers must not see each other's pool.
    store = new Map();
    seedSeller(25, PK, SELLER_UID);
    seedSeller(5, 'pk_live_other999', 'seller-uid-2');
    await claim('buyer@example.com');
    const otherRes = makeRes();
    await rHandler({ method: 'GET', query: { pk: 'pk_live_other999', format: 'json' } }, otherRes);
    check('batch: a second seller has its own empty link', otherRes.body.openCodes, 0);
    check('batch: a second seller keeps its own credits', otherRes.body.totalRemaining, 5);

    // ===================== seller provisioning =====================
    //
    // This is the path that broke the link card. /api/seller-provision used to
    // call a Supabase RPC that no longer exists, so it answered 500, the app's
    // ensurePublicKey() swallowed the failure and returned null, and the
    // dashboard showed "preparing your link" forever.

    const { provisionSeller } = require(path.join(PROJECT, 'lib', 'link-pool.js'));

    store = new Map();
    const fresh = await provisionSeller({
        uid: 'new-seller',
        email: 'New.Seller@Example.COM',
        name: '',
        publicKey: 'pk_live_brandnew123'
    });
    check('provision: a new seller is created', fresh.created, true);
    check('provision: the key is stored', store.get('sellers/new-seller').public_key, 'pk_live_brandnew123');
    check('provision: the email is lower-cased', store.get('sellers/new-seller').email, 'new.seller@example.com');
    // No name supplied, so the local part stands in -- the link page shows this.
    check('provision: a name is derived from the email', store.get('sellers/new-seller').name, 'new.seller');
    // Credits are granted by the payment/top-up paths, not here; double-counting
    // would hand the seller codes they never paid for.
    check('provision: no credits are invented', store.get('sellers/new-seller').credits, 0);

    // Re-provisioning must not rotate a key the seller has already published,
    // otherwise every link they shared would die.
    const again = await provisionSeller({
        uid: 'new-seller',
        email: 'new.seller@example.com',
        name: 'Renamed',
        publicKey: 'pk_live_someoneelse999'
    });
    check('provision: an existing key wins over the offered one', again.publicKey, 'pk_live_brandnew123');
    check('provision: the stored key is unchanged', store.get('sellers/new-seller').public_key, 'pk_live_brandnew123');
    check('provision: a repeat call is not a new seller', again.created, false);
    check('provision: other fields still update', store.get('sellers/new-seller').name, 'Renamed');

    // Top-ups happen after registration, so provisioning must never reset them.
    applyWrite('sellers/new-seller', { credits: 40 }, { merge: true });
    await provisionSeller({
        uid: 'new-seller',
        email: 'new.seller@example.com',
        name: 'Renamed',
        publicKey: 'pk_live_brandnew123'
    });
    check('provision: an existing balance survives re-provisioning', store.get('sellers/new-seller').credits, 40);
    check('provision: the caller is told the balance', (await provisionSeller({
        uid: 'new-seller',
        email: 'new.seller@example.com',
        name: 'Renamed',
        publicKey: 'pk_live_brandnew123'
    })).credits, 40);

    // A provisioned seller must be reachable by the link straight away. This is
    // the exact chain that was broken end to end: register -> /r -> claim.
    store = new Map();
    await provisionSeller({
        uid: 'chain-seller',
        email: 'chain@example.com',
        name: 'Chain Seller',
        publicKey: 'pk_live_chain777'
    });
    applyWrite('sellers/chain-seller', { credits: 12 }, { merge: true });

    const chainR = makeRes();
    await rHandler({ method: 'GET', query: { pk: 'pk_live_chain777', format: 'json' } }, chainR);
    check('provision: a freshly provisioned link resolves', chainR.statusCode, 200);
    check('provision: the fresh link reports its credits', chainR.body.totalRemaining, 12);
    check('provision: the fresh link names the seller', chainR.body.sellerName, 'Chain Seller');

    const chainClaim = makeRes();
    await claimHandler({
        method: 'POST',
        headers: { authorization: 'Bearer buyer:shopper@example.com' },
        body: { pk: 'pk_live_chain777', email: 'shopper@example.com' }
    }, chainClaim);
    check('provision: a code can be claimed from the fresh link', chainClaim.statusCode, 200);
    check('provision: the claimed code is redeemable', store.get(`codes/${chainClaim.body.code}`).isUsed, false);

    // ===================== the buyer redeems in the app =====================
    //
    // The point of the whole feature: a code handed out on the link has to be
    // redeemable by the buyer inside the app. api/redeem-code.js reads
    // referral_codes/{code} and rejects isUsed === true, which is exactly why
    // claiming must leave the code unflagged.

    const redeemHandler = require(path.join(PROJECT, 'pages', 'api', 'redeem-code.js'));

    store = new Map();
    seedSeller();
    const handoff = await claim('redeemer@example.com');
    const redeemCodeValue = handoff.body.code;
    applyWrite('users/buyer-uid-9', { freeUsesRemaining: 0 }, { merge: true });

    let redeemRes = makeRes();
    await redeemHandler({ method: 'POST', body: { code: redeemCodeValue, buyerUid: 'buyer-uid-9' } }, redeemRes);
    check('redeem: a claimed code is accepted', redeemRes.body.success, true);
    check('redeem: the buyer receives the free uses', redeemRes.body.freeUsesAdded, 10);
    check('redeem: the buyer balance lands', redeemRes.body.freeUsesRemaining, 10);
    // The app resolves the buyer's seller from this, so it must be the seller uid.
    check('redeem: the buyer is linked to the seller', store.get('users/buyer-uid-9').seller_id, SELLER_UID);
    check('redeem: the code is now marked used', store.get(`referral_codes/${redeemCodeValue}`).isUsed, true);
    check('redeem: the Firestore mirror is marked used too', store.get(`codes/${redeemCodeValue}`).isUsed, true);

    // Same code twice must not pay out twice.
    redeemRes = makeRes();
    await redeemHandler({ method: 'POST', body: { code: redeemCodeValue, buyerUid: 'buyer-uid-10' } }, redeemRes);
    check('redeem: reuse is refused', redeemRes.body.success, false);
    check('redeem: reuse adds no uses', store.get('users/buyer-uid-10'), undefined);

    // A seller redeeming their own code would be free credits.
    store = new Map();
    seedSeller();
    const ownCode = (await claim('someone@example.com')).body.code;
    redeemRes = makeRes();
    await redeemHandler({ method: 'POST', body: { code: ownCode, buyerUid: SELLER_UID } }, redeemRes);
    check('redeem: a seller cannot redeem their own code', redeemRes.body.success, false);

    const failed = results.filter((r) => !r.ok).length;
    console.log(`\n${results.length - failed}/${results.length} checks passed`);
    process.exitCode = failed === 0 ? 0 : 1;
}

main().catch((error) => {
    console.error('\nHARNESS ERROR:', error.stack || error.message);
    process.exitCode = 1;
});
