import { rabbitChannel } from '../config/rabbitmq';
import { getFirestore } from '../config/firebase';
import * as geofire from 'geofire-common';
import { env } from '../config/env';
import { ConsumeMessage } from 'amqplib';

/**
 * Location Processing Service (RabbitMQ Consumer)
 *
 * Consumes messages from the `driver_locations_queue`.
 * For each message, it writes the driver's position to Cloud Firestore
 * with a geohash index, enabling efficient proximity queries.
 *
 * Flow:
 * [Expo App] → HTTP POST /api/update-location → [Express API] → RabbitMQ → [THIS WORKER] → Firestore
 *
 * Manual acknowledgment strategy:
 * - ack() only AFTER Firestore write succeeds
 * - nack(requeue=true) on transient errors so the message is retried
 * - nack(requeue=false) on permanent errors, routing to the Dead Letter Queue
 */
export const startLocationWorker = async () => {
  if (env.NODE_ENV === 'test') return;

  console.log('[WORKER] 📍 Location Processing Service started. Consuming driver_locations_queue...');

  await rabbitChannel.consume('driver_locations_queue', async (msg: ConsumeMessage | null) => {
    if (!msg) return;

    try {
      const { driverId, lat, lng, timestamp } = JSON.parse(msg.content.toString());

      // Generate a geohash for the driver's coordinates.
      // This enables bounding-box queries in Firestore without full-table scans.
      const hash = geofire.geohashForLocation([lat, lng]);

      const db = getFirestore();
      await db.collection('drivers').doc(driverId).set({
        geohash: hash,
        lat,
        lng,
        updatedAt: timestamp,
        isActive: true
      }, { merge: true });

      // Only acknowledge AFTER Firestore confirms the write.
      // If the worker crashes before ack(), RabbitMQ redelivers the message.
      rabbitChannel.ack(msg);

    } catch (error: any) {
      console.error('[WORKER] ❌ Location processing error:', error.message);

      // Transient errors (network blip, Firestore timeout) → requeue
      // Permanent errors (bad JSON) → send to Dead Letter Queue
      const isTransient = error.code === 'UNAVAILABLE' || error.code === 'DEADLINE_EXCEEDED';
      rabbitChannel.nack(msg, false, isTransient);
    }
  }, { noAck: false }); // Manual acknowledgment mode
};
