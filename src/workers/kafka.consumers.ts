import { getKafka, KAFKA_TOPICS } from '../config/kafka';
import { indexDriverLocation } from '../services/h3spatial.service';
import { env } from '../config/env';

/**
 * ══════════════════════════════════════════════════════════════
 *  Kafka Consumer Groups — Event Stream Processors
 * ══════════════════════════════════════════════════════════════
 *
 * Each consumer group reads the SAME Kafka topic independently.
 * This is the core advantage over RabbitMQ:
 *
 *   Kafka Topic: driver.locations
 *       │
 *       ├── Consumer Group A: h3-indexer       → Updates Redis H3 grid
 *       ├── Consumer Group B: firestore-writer → Persists to Firestore
 *       ├── Consumer Group C: analytics        → Feeds dashboard
 *       └── Consumer Group D: surge-pricing    → Adjusts pricing
 *
 * All four groups process the SAME events. Adding a new group
 * doesn't affect existing consumers. New groups can replay
 * from any offset (including the very beginning).
 */

/**
 * Consumer Group A: H3 Spatial Indexer
 *
 * Reads driver.locations → updates Redis H3 hexagonal index
 * This is the HOT PATH for nearest-driver search (sub-ms)
 */
export const startH3IndexerConsumer = async (): Promise<void> => {
  if (env.NODE_ENV === 'test') return;

  const kafka = getKafka();
  if (!kafka) {
    console.log('⚠️  Kafka not available — H3 indexer consumer skipped');
    return;
  }

  const consumer = kafka.consumer({ groupId: 'h3-spatial-indexer' });
  await consumer.connect();
  await consumer.subscribe({ topic: KAFKA_TOPICS.DRIVER_LOCATIONS, fromBeginning: false });

  console.log('[KAFKA] 📍 H3 Indexer Consumer started (Group: h3-spatial-indexer)');

  await consumer.run({
    eachMessage: async ({ message }) => {
      try {
        const { driverId, lat, lng } = JSON.parse(message.value!.toString());
        await indexDriverLocation(driverId, lat, lng);
      } catch (err: any) {
        console.error('[KAFKA] H3 indexer error:', err.message);
      }
    },
  });
};

/**
 * Consumer Group B: Firestore Geo Writer
 *
 * Reads driver.locations → writes geohash-indexed docs to Cloud Firestore
 * This serves as the persistent backup and enables Firestore-based queries
 */
export const startFirestoreWriterConsumer = async (): Promise<void> => {
  if (env.NODE_ENV === 'test') return;

  const kafka = getKafka();
  if (!kafka) return;

  try {
    const geofire = await import('geofire-common');
    const { getFirestore } = await import('../config/firebase');

    const consumer = kafka.consumer({ groupId: 'firestore-geo-writer' });
    await consumer.connect();
    await consumer.subscribe({ topic: KAFKA_TOPICS.DRIVER_LOCATIONS, fromBeginning: false });

    console.log('[KAFKA] 🔥 Firestore Writer Consumer started (Group: firestore-geo-writer)');

    await consumer.run({
      eachMessage: async ({ message }) => {
        try {
          const { driverId, lat, lng, timestamp } = JSON.parse(message.value!.toString());
          const hash = geofire.geohashForLocation([lat, lng]);
          const db = getFirestore();

          await db.collection('drivers').doc(driverId).set({
            geohash: hash,
            lat,
            lng,
            updatedAt: timestamp,
            isActive: true,
          }, { merge: true });
        } catch (err: any) {
          console.error('[KAFKA] Firestore writer error:', err.message);
        }
      },
    });
  } catch {
    console.log('[KAFKA] Firestore writer skipped (Firebase not configured)');
  }
};

/**
 * Consumer Group C: Ride Events Processor
 *
 * Reads ride.events → tracks ride lifecycle for analytics & monitoring
 * Events: ride_created, ride_accepted, ride_started, ride_completed, ride_cancelled
 */
export const startRideEventsConsumer = async (): Promise<void> => {
  if (env.NODE_ENV === 'test') return;

  const kafka = getKafka();
  if (!kafka) return;

  const consumer = kafka.consumer({ groupId: 'ride-events-tracker' });
  await consumer.connect();
  await consumer.subscribe({ topic: KAFKA_TOPICS.RIDE_EVENTS, fromBeginning: false });

  console.log('[KAFKA] 🚗 Ride Events Consumer started (Group: ride-events-tracker)');

  await consumer.run({
    eachMessage: async ({ message }) => {
      try {
        const event = JSON.parse(message.value!.toString());
        console.log(`[KAFKA] Ride Event: ${event.type} — rideId: ${event.rideId}`);

        // Future: write to analytics DB, update dashboards, trigger alerts
      } catch (err: any) {
        console.error('[KAFKA] Ride events error:', err.message);
      }
    },
  });
};

/**
 * Consumer Group D: Driver Status Monitor
 *
 * Reads driver.status → tracks online/offline/busy state
 * Used for fleet management and availability metrics
 */
export const startDriverStatusConsumer = async (): Promise<void> => {
  if (env.NODE_ENV === 'test') return;

  const kafka = getKafka();
  if (!kafka) return;

  const consumer = kafka.consumer({ groupId: 'driver-status-monitor' });
  await consumer.connect();
  await consumer.subscribe({ topic: KAFKA_TOPICS.DRIVER_STATUS, fromBeginning: false });

  console.log('[KAFKA] 🟢 Driver Status Consumer started (Group: driver-status-monitor)');

  await consumer.run({
    eachMessage: async ({ message }) => {
      try {
        const { driverId, status, timestamp } = JSON.parse(message.value!.toString());
        console.log(`[KAFKA] Driver ${driverId} → ${status} at ${timestamp}`);

        // Future: update fleet dashboard, trigger surge pricing if many go offline
      } catch (err: any) {
        console.error('[KAFKA] Driver status error:', err.message);
      }
    },
  });
};

/**
 * Start all Kafka consumer groups.
 */
export const startAllKafkaConsumers = async (): Promise<void> => {
  if (env.NODE_ENV === 'test') return;

  const kafka = getKafka();
  if (!kafka) {
    console.log('⚠️  Kafka not available — all consumers skipped');
    return;
  }

  await Promise.all([
    startH3IndexerConsumer(),
    startFirestoreWriterConsumer(),
    startRideEventsConsumer(),
    startDriverStatusConsumer(),
  ]);
};
