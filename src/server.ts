import app from './app';
import { env } from './config/env';
import { connectDB } from './config/db';
import { connectRedis } from './config/redis';
import { connectRabbitMQ } from './config/rabbitmq';
import { connectKafka } from './config/kafka';
import { connectFirebase } from './config/firebase';
import { startEmailWorker } from './workers/email.worker';
import { startRideWorker } from './workers/ride.worker';
import { startLocationWorker } from './workers/location.worker';
import { startAllKafkaConsumers } from './workers/kafka.consumers';
import { createHttpsServer } from './config/https';

const startServer = async () => {
  // ── Infrastructure Connections ──
  await connectDB();       // MongoDB Atlas — ride state, user profiles
  await connectRedis();    // Redis — H3 spatial index + ephemeral caching
  await connectRabbitMQ(); // RabbitMQ — task queue broker (OTP, ride matching)
  await connectKafka();    // Kafka (Aiven) — event streaming (locations, ride events)
  connectFirebase();       // Firebase Admin — FCM + Firestore geospatial backup

  // ── RabbitMQ Workers (Task Consumers) ──
  startEmailWorker();      // Consumes email_queue → sends Email
  startLocationWorker();   // Consumes driver_locations_queue → writes to Firestore
  startRideWorker();       // Consumes ride_request_queue → H3 query → FCM push

  // ── Kafka Consumer Groups (Event Stream Processors) ──
  await startAllKafkaConsumers();
  // → h3-spatial-indexer:    driver.locations → Redis H3 grid
  // → firestore-geo-writer:  driver.locations → Firestore backup
  // → ride-events-tracker:   ride.events → analytics
  // → driver-status-monitor: driver.status → fleet management

  // ── HTTPS Server ──
  try {
    const server = await createHttpsServer(app);
    server.listen(env.PORT, () => {
      console.log(`🚀 HTTPS Server running on port ${env.PORT}`);
    });
  } catch (error) {
    console.error('Failed to start HTTPS server:', error);
    process.exit(1);
  }
};

startServer();
