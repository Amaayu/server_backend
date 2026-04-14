import { publishWithConfirm } from '../config/rabbitmq';
import { publishToKafka, KAFKA_TOPICS } from '../config/kafka';
import { RideModel } from '../models/ride.model';
import { Coordinate } from '../types';
import mongoose from 'mongoose';

/**
 * Ride booking flow (Dual-broker):
 * 1. Create a PENDING ride record in MongoDB (source of truth).
 * 2. Publish to RabbitMQ `ride_request_queue` — triggers driver matching worker.
 * 3. Publish to Kafka `ride.events` — streams to analytics, monitoring, surge pricing.
 * 4. Express returns immediately with "Finding drivers..."
 */
export const bookRide = async (
  userId: string,
  seats: number,
  pickupLocation: Coordinate,
  destination: Coordinate
) => {
  const ride = await RideModel.create({
    userId: new mongoose.Types.ObjectId(userId),
    seats,
    pickupLocation,
    destination,
    status: 'PENDING'
  });

  const rideId = String(ride._id);

  if (process.env.NODE_ENV !== 'test') {
    // RabbitMQ — triggers the ride matching worker (task queue)
    await publishWithConfirm('ride_request_queue', {
      rideId, userId, seats, pickupLocation, destination
    });

    // Kafka — ride lifecycle event stream (analytics, monitoring)
    await publishToKafka(KAFKA_TOPICS.RIDE_EVENTS, rideId, {
      type: 'ride_created',
      rideId,
      userId,
      seats,
      pickupLocation,
      destination,
      timestamp: new Date().toISOString()
    });
  } else {
    console.log(`[TESTING] Mocked ride queue for ride ${ride._id}`);
  }

  return {
    rideId: ride._id,
    message: 'Finding closest drivers...'
  };
};

export const assignRide = async (rideId: string, driverId: string) => {
  const ride = await RideModel.findById(rideId);
  if (!ride) throw new Error('Ride not found');
  if (ride.status !== 'PENDING') throw new Error('Ride already accepted or canceled');

  ride.status = 'ACCEPTED';
  ride.assignedDriverId = new mongoose.Types.ObjectId(driverId);
  await ride.save();

  // Kafka — ride accepted event
  await publishToKafka(KAFKA_TOPICS.RIDE_EVENTS, rideId, {
    type: 'ride_accepted',
    rideId,
    driverId,
    userId: String(ride.userId),
    timestamp: new Date().toISOString()
  });

  // FCM push to the user
  const { sendPushNotification } = await import('../services/notification.service');
  await sendPushNotification(
    `fcm_token_user_${ride.userId}`,
    'Ride Accepted!',
    'Your driver is on the way.',
    { rideId, driverId }
  );
};
