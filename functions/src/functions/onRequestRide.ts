import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { db } from '../config/firebase';

export const onRequestRide = functions.https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'User must be logged in.');
    }

    const { pickupLat, pickupLng, destinationLat, destinationLng, seats } = data;

    if (!pickupLat || !pickupLng || !destinationLat || !destinationLng) {
        throw new functions.https.HttpsError('invalid-argument', 'Missing coordinates.');
    }

    try {
        const rideRef = await db.collection('rides').add({
            userId: context.auth.uid,
            pickup: new admin.firestore.GeoPoint(pickupLat, pickupLng),
            destination: new admin.firestore.GeoPoint(destinationLat, destinationLng),
            seats: seats || 1,
            status: 'PENDING',
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        });

        return { success: true, rideId: rideRef.id };
    } catch (error) {
        console.error('Error recording ride:', error);
        throw new functions.https.HttpsError('internal', 'Unable to request ride.');
    }
});
