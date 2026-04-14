import { redisClient } from '../config/redis';
import { publishWithConfirm } from '../config/rabbitmq';
import { publishToKafka, KAFKA_TOPICS } from '../config/kafka';
import { LocationModel } from '../models/location.model';
import { indexDriverLocation } from './h3spatial.service';

/**
 * Location update flow (Dual-broker architecture):
 * 1. Express API receives location from the React Native Expo app (HTTP POST).
 * 2. For drivers:
 *    a) Index into H3 hexagonal grid in Redis (sub-ms nearest-driver search)
 *    b) Publish to Kafka `driver.locations` topic (multi-consumer streaming)
 *       → H3 Indexer, Firestore Writer, Analytics, Surge Pricing all read this
 *    c) Publish to RabbitMQ `driver_locations_queue` (legacy/backup task queue)
 *    d) Cache in Redis hash (quick single-driver lookups)
 * 3. MongoDB keeps a historical backup log asynchronously.
 */
export const updateClientLocation = async (
  clientId: string,
  clientType: 'user' | 'driver',
  lat: number,
  lng: number,
  timestamp: Date
): Promise<void> => {

  if (clientType === 'driver') {
    if (process.env.NODE_ENV !== 'test') {
      // H3 Spatial Index — the primary structure for nearest-driver search
      await indexDriverLocation(clientId, lat, lng);

      // Kafka Event Stream — all consumer groups receive this event
      // Key = driverId ensures ordering per-driver within a partition
      await publishToKafka(KAFKA_TOPICS.DRIVER_LOCATIONS, clientId, {
        driverId: clientId,
        lat,
        lng,
        timestamp: timestamp.toISOString()
      });

      // RabbitMQ Task Queue — legacy Firestore backup worker
      await publishWithConfirm('driver_locations_queue', {
        driverId: clientId,
        lat,
        lng,
        timestamp: timestamp.toISOString()
      });

      // Redis ephemeral cache for quick single-driver lookups (60s TTL)
      await redisClient.hSet(`driver:${clientId}`, {
        lat: lat.toString(),
        lng: lng.toString(),
        updatedAt: timestamp.toISOString()
      });
      await redisClient.expire(`driver:${clientId}`, 60);
      await redisClient.sAdd('active_drivers', clientId);
    } else {
      console.log(`[TESTING] Mocked driver location update for ${clientId}`);
    }
  }

  // Non-blocking historical backup to MongoDB
  LocationModel.findOneAndUpdate(
    { clientId, clientType },
    { lat, lng, timestamp },
    { upsert: true, new: true }
  ).catch(err => console.error(err));
};

export const getActiveDrivers = async () => {
  // Placeholder — in production you would query Firestore or Redis 
  const { DriverModel } = await import('../models/driver.model');
  return DriverModel.find({ isAvailable: true }).select('username vehicleDetails lastLocation isAvailable');
};
