import * as functions from 'firebase-functions';
import * as geofire from 'geofire-common';
import { db } from '../config/firebase';

export const updateDriverLocation = functions.https.onCall(async (data, context) => {
    // Auth check
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'User must be logged in.');
    }

    const { latitude, longitude } = data;
    if (typeof latitude !== 'number' || typeof longitude !== 'number') {
        throw new functions.https.HttpsError('invalid-argument', 'Latitude and longitude must be numbers.');
    }

    const driverId = context.auth.uid;
    const hash = geofire.geohashForLocation([latitude, longitude]);

    try {
        await db.collection('drivers').doc(driverId).set({
            geohash: hash,
            lat: latitude,
            lng: longitude,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });

        return { success: true, message: 'Location updated securely.' };
    } catch (error) {
        console.error('Error updating location:', error);
        throw new functions.https.HttpsError('internal', 'Unable to update location.');
    }
});
