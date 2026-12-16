const { admin } = require('./supabase');

/**
 * Is this signed-in account an admin?
 *
 * A document at admins/{uid}, or any admins document carrying the account's
 * email.
 *
 * The email fallback exists because a recreated account gets a new uid: the
 * owner's hastamesy@gmail.com was signed up again, the admins document still
 * pointed at the old uid, and admin silently stopped working -- the wallet
 * screen came back and the preview renders were spent again.
 */
async function isAdminUser(user) {
    if (!user || !user.uid) return false;

    const db = admin.firestore();
    const byUid = await db.collection('admins').doc(user.uid).get();
    if (byUid.exists) return true;

    const email = String(user.email || '').trim().toLowerCase();
    if (!email) return false;

    const byEmail = await db.collection('admins').where('email', '==', email).limit(1).get();
    return !byEmail.empty;
}

module.exports = { isAdminUser };
