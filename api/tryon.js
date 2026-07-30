const admin = require('firebase-admin');

if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n")
        })
    });
}

module.exports = async (req, res) => {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const { uid, personImageBase64, clothingImageBase64 } = req.body;

        if (!uid || !personImageBase64 || !clothingImageBase64) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        const db = admin.firestore();
        const userDoc = await db.collection('users').doc(uid).get();

        if (!userDoc.exists) {
            return res.status(404).json({ error: 'User not found' });
        }

        const userData = userDoc.data();
        const freeUsesRemaining = userData.freeUsesRemaining || 0;

        if (freeUsesRemaining <= 0) {
            return res.status(403).json({ error: 'Insufficient credits. Please purchase more codes.' });
        }

        const replicateApiKey = process.env.REPLICATE_API_KEY;
        
        if (!replicateApiKey) {
            console.error('REPLICATE_API_KEY not configured');
            return res.status(500).json({ error: 'API key not configured' });
        }

        const replicateResponse = await fetch('https://api.replicate.com/v1/predictions', {
            method: 'POST',
            headers: {
                'Authorization': `Token ${replicateApiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                version: 'r8_WaO70kAHPJifVR2G9tPF1eVYI4q9KBj2Mz9c0',
                input: {
                    person_img: `data:image/jpeg;base64,${personImageBase64}`,
                    cloth_img: `data:image/jpeg;base64,${clothingImageBase64}`,
                    category: 'upper_body'
                }
            })
        });

        const replicateData = await replicateResponse.json();

        if (!replicateResponse.ok) {
            throw new Error(`Replicate API error: ${replicateData.detail || replicateResponse.statusText}`);
        }

        await db.collection('users').doc(uid).update({
            freeUsesRemaining: freeUsesRemaining - 1
        });

        const resultRef = await db.collection('tryon_results').add({
            uid: uid,
            personImage: personImageBase64,
            clothingImage: clothingImageBase64,
            resultUrl: replicateData.output || null,
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        });

        console.log(`Try-on successful for user ${uid}, result: ${resultRef.id}`);

        return res.status(200).json({
            success: true,
            resultId: resultRef.id,
            resultUrl: replicateData.output,
            remainingCredits: freeUsesRemaining - 1
        });

    } catch (error) {
        console.error('TryOn API Error:', error.message);
        return res.status(500).json({ error: 'Failed to process try-on', details: error.message });
    }
};
