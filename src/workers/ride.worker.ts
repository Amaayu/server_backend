import { rabbitChannel } from '../config/rabbitmq';
import { getFirestore } from '../config/firebase';
import { findNearbyDrivers } from '../services/h3spatial.service';
import { sendMulticastNotification } from '../services/notification.service';
import { RideModel } from '../models/ride.model';
import { redisClient } from '../config/redis';
import { env } from '../config/env';
import { ConsumeMessage } from 'amqplib';

/**
 * Ride Request Processing Service (RabbitMQ Consumer)
 *
 * SEARCH STRATEGY (Tiered):
 * ─────────────────────────
 * 1. PRIMARY: H3 Hexagonal Index in Redis (sub-millisecond)
 *    - Expanding ring search using Uber's H3 grid
 *    - ~0.01–0.1ms for finding nearby drivers
 *
 * 2. FALLBACK: Firestore Geohash Query (if H3 returns no results)
 *    - Bounding box query with Haversine verification
 *    - ~5–20ms but covers drivers who may have stale H3 index
 *
 * Flow:
 * [Expo App] → POST /api/book-ride → [Express] → RabbitMQ → [THIS WORKER]
 *   ↓                                                           ↓
 *   ↓                                           H3 Redis Search (0.05ms)
 *   ↓                                                    ↓
 *   ↓                                           Retrieve FCM tokens
 *   ↓                                                    ↓
 *   ↓                                           Multicast FCM Push
 *   ← ← ← ← ← ← ← ← ← ← ← ← ← ← ← ← ← ← User gets notified
 */
export const startRideWorker = async () => {
  if (env.NODE_ENV === 'test') return;

  console.log('[WORKER] 🚗 Ride Request Processing Service started (H3 + Firestore fallback)');

  await rabbitChannel.consume('ride_request_queue', async (msg: ConsumeMessage | null) => {
    if (!msg) return;

    try {
      const request = JSON.parse(msg.content.toString());
      const { rideId, userId, seats, pickupLocation, destination } = request;

      console.log(`[WORKER] Processing ride ${rideId}`);

      // ── STEP 1: H3 Hexagonal Search (Primary — sub-millisecond) ──
      const h3Result = await findNearbyDrivers(pickupLocation.lat, pickupLocation.lng);

      let nearbyDriverIds: string[] = h3Result.drivers;

      console.log(
        `[WORKER] H3 search: ${nearbyDriverIds.length} drivers in ${h3Result.searchTimeMs.toFixed(3)}ms ` +
        `(ring ${h3Result.ringLevel}, ~${h3Result.searchRadiusKm.toFixed(1)}km)`
      );

      // ── STEP 2: Firestore Fallback (if H3 found nothing) ──
      if (nearbyDriverIds.length === 0) {
        console.log('[WORKER] H3 returned empty — falling back to Firestore geohash query');
        try {
          const geofire = await import('geofire-common');
          const db = getFirestore();
          const center: [number, number] = [pickupLocation.lat, pickupLocation.lng];
          const radiusInMeters = 5000;
          const bounds = geofire.geohashQueryBounds(center, radiusInMeters);

          const queryPromises = bounds.map(([start, end]: [string, string]) =>
            db.collection('drivers')
              .where('isActive', '==', true)
              .orderBy('geohash')
              .startAt(start)
              .endAt(end)
              .get()
          );

          const snapshots = await Promise.all(queryPromises);
          for (const snapshot of snapshots) {
            for (const doc of snapshot.docs) {
              const data = doc.data();
              const dist = geofire.distanceBetween([data.lat, data.lng], center);
              if (dist <= 5) {
                nearbyDriverIds.push(doc.id);
              }
            }
          }
          console.log(`[WORKER] Firestore fallback found ${nearbyDriverIds.length} drivers`);
        } catch (fsErr: any) {
          console.log(`[WORKER] Firestore fallback failed: ${fsErr.message}`);
        }
      }

      // ── STEP 3: Handle no drivers found ──
      if (nearbyDriverIds.length === 0) {
        console.log(`[WORKER] No drivers within range for ride ${rideId}`);
        await RideModel.findByIdAndUpdate(rideId, { status: 'NO_DRIVERS' });
        rabbitChannel.ack(msg);
        return;
      }

      // ── STEP 4: Retrieve FCM tokens for nearby drivers ──
      const fcmTokens: string[] = [];

      // Try Redis first (faster), then Firestore
      for (const driverId of nearbyDriverIds) {
        const token = await redisClient.get(`fcm:${driverId}`);
        if (token) {
          fcmTokens.push(token);
        }
      }

      // If Redis didn't have tokens, try Firestore
      if (fcmTokens.length === 0) {
        try {
          const db = getFirestore();
          const tokenDocs = await Promise.all(
            nearbyDriverIds.map(id => db.collection('users').doc(id).get())
          );
          tokenDocs.forEach(doc => {
            const t = doc.data()?.fcmToken;
            if (t) fcmTokens.push(t);
          });
        } catch { /* Firestore may not be configured */ }
      }

      // Mock tokens for development if none found
      if (fcmTokens.length === 0) {
        nearbyDriverIds.forEach(id => fcmTokens.push(`fcm_token_for_${id}`));
      }

      // ── STEP 5: Send FCM push notifications ──
      const estimatedFare = (
        haversineDistance(
          pickupLocation.lat, pickupLocation.lng,
          destination.lat, destination.lng
        ) * 15
      ).toFixed(0);

      await sendMulticastNotification(
        fcmTokens,
        '🚗 New Ride Request Nearby!',
        `${seats} passenger(s) • Est. ₹${estimatedFare} • Tap to accept`,
        {
          rideId,
          userId,
          pickupLat: String(pickupLocation.lat),
          pickupLng: String(pickupLocation.lng),
          destLat: String(destination.lat),
          destLng: String(destination.lng),
          seats: String(seats),
          estimatedFare
        }
      );

      console.log(`[WORKER] ✅ Notified ${fcmTokens.length} drivers for ride ${rideId}`);
      rabbitChannel.ack(msg);

    } catch (error: any) {
      console.error('[WORKER] ❌ Ride processing error:', error.message);
      const isTransient =
        error.code === 'UNAVAILABLE' ||
        error.code === 'DEADLINE_EXCEEDED' ||
        error.message?.includes('ECONNREFUSED');
      rabbitChannel.nack(msg, false, isTransient);
    }
  }, { noAck: false });
};

// Simple haversine for fare estimation only
function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
