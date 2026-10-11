const admin = require('firebase-admin');

function getSupabaseConfig() {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('Supabase server configuration is missing');
    return { url: url.replace(/\/$/, ''), key };
}

async function supabaseRequest(path, options = {}) {
    const { url, key } = getSupabaseConfig();
    const response = await fetch(`${url}/rest/v1/${path}`, {
        method: options.method || 'GET',
        headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
            ...(options.prefer ? { Prefer: options.prefer } : {})
        },
        ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) })
    });
    const text = await response.text();
    const data = text ? JSON.parse(text) : null;
    if (!response.ok) {
        const error = new Error(data?.message || data?.error || `Supabase request failed (${response.status})`);
        error.status = response.status;
        throw error;
    }
    return data;
}

async function verifyFirebaseRequest(req) {
    const authorization = req.headers.authorization || '';
    const match = authorization.match(/^Bearer (.+)$/i);
    if (!match) throw new Error('Missing Firebase bearer token');

    if (!admin.apps.length) {
        const privateKey = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
        if (!process.env.FIREBASE_PROJECT_ID || !process.env.FIREBASE_CLIENT_EMAIL || !privateKey) {
            throw new Error('Firebase server configuration is missing');
        }
        admin.initializeApp({
            credential: admin.credential.cert({
                projectId: process.env.FIREBASE_PROJECT_ID,
                clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
                privateKey
            })
        });
    }

    return admin.auth().verifyIdToken(match[1]);
}

function queryString(values) {
    return new URLSearchParams(values).toString();
}

module.exports = { admin, supabaseRequest, verifyFirebaseRequest, queryString };