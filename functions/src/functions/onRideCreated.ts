import * as functions from 'firebase-functions';
import * as geofire from 'geofire-common';
import * as admin from 'firebase-admin';
import { db, messaging } from '../config/firebase';

export const onRideCreated = functions.firestore
    .document('rides/{rideId}')
    .onCreate(async (snap, context) => {
        const rideData = snap.data();
        const pickupPoint = rideData.pickup as admin.firestore.GeoPoint;
        
        const center = [pickupPoint.latitude, pickupPoint.longitude];
        const radiusInM = 5 * 1000; // 5km proximity radius

        // Geofirestore native radius bound generation
        const bounds = geofire.geohashQueryBounds(center, radiusInM);
        const promises = [];

        // Query active drivers matching generated bounding boxes
        for (const b of bounds) {
            const q = db.collection('drivers')
                .orderBy('geohash')
                .startAt(b[0])
                .endAt(b[1]);
            promises.push(q.get());
        }

        const snapshots = await Promise.all(promises);
        const matchingDrivers: string[] = [];

        for (const span of snapshots) {
            for (const doc of span.docs) {
                const driverLat = doc.data().lat;
                const driverLng = doc.data().lng;

                // False-positive verification (box overlap handling)
                const distanceInKm = geofire.distanceBetween([driverLat, driverLng], center);
                const distanceInM = distanceInKm * 1000;
                
                if (distanceInM <= radiusInM) {
                    matchingDrivers.push(doc.id);
                }
            }
        }

        if (matchingDrivers.length === 0) {
            console.log(`No drivers found inside 5km radius for ride ${context.params.rideId}`);
            return;
        }

        // Retrieve the FCM tokens array securely for resolving push bounds
        const fetchTokens = matchingDrivers.map(id => db.collection('users').doc(id).get());
        const userDocs = await Promise.all(fetchTokens);
        
        const tokens: string[] = [];
        userDocs.forEach(d => {
            const t = d.data()?.fcmToken;
            if (t) tokens.push(t);
        });

        if (tokens.length === 0) return;

        // Dispatch Multicast Firebase Push Payload
        try {
            await messaging.sendEachForMulticast({
                tokens: tokens,
                notification: {
                    title: 'New Ride Request Nearby!',
                    body: `Pickup requested exactly exactly ${(rideData.seats)} passengers.`
                },
                data: {
                    rideId: snap.id,
                    pickupLat: String(pickupPoint.latitude),
                    pickupLng: String(pickupPoint.longitude)
                }
            });
            console.log(`Notification blasted successfully to ${tokens.length} drivers.`);
        } catch (error) {
             console.error("Error dispatching FCM alerts", error);
        }
    });
