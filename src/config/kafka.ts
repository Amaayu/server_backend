import { Kafka, Producer, Consumer, logLevel } from 'kafkajs';
import { env } from './env';
import fs from 'fs';
import path from 'path';

let kafka: Kafka;
let kafkaProducer: Producer;

// Kafka Topics — your event streams
export const KAFKA_TOPICS = {
  DRIVER_LOCATIONS: 'driver.locations',   // High-freq GPS updates from all drivers
  RIDE_EVENTS: 'ride.events',             // ride_created, accepted, started, completed
  DRIVER_STATUS: 'driver.status',         // online, offline, busy state changes
} as const;

/**
 * Initialize the Kafka client with Aiven SASL/SSL credentials.
 * Uses kafkajs — a pure JavaScript client (no native OpenSSL dependency).
 */
export const connectKafka = async (): Promise<void> => {
  if (env.NODE_ENV === 'test') {
    console.log('⚡ Skipping Kafka connection for tests.');
    return;
  }

  if (!env.KAFKA_BROKER) {
    console.log('⚠️  KAFKA_BROKER not set — Kafka disabled.');
    return;
  }

  try {
    // Load CA certificate: process env var (production), else bypass (development)
    let sslConfig: object;
    if (env.KAFKA_CA_CERT) {
      // Production: base64-encoded CA cert in env var
      const ca = Buffer.from(env.KAFKA_CA_CERT, 'base64').toString('utf-8');
      sslConfig = { ca: [ca] };
    } else {
      // Development: Aiven SASL requires SSL, but we can bypass CA verification locally
      // The previous local ca.pem from mTLS setup disrupts the SASL handshake.
      sslConfig = { rejectUnauthorized: false };
    }

    kafka = new Kafka({
      clientId: 'ride-hailing-backend',
      brokers: [env.KAFKA_BROKER],
      ssl: sslConfig,
      sasl: {
        mechanism: 'scram-sha-256',
        username: env.KAFKA_USERNAME,
        password: env.KAFKA_PASSWORD,
      },
      connectionTimeout: 15000, // Aiven cloud endpoints need more than the 1s default
      logLevel: logLevel.WARN,
      // Retry configuration for resilience
      retry: {
        initialRetryTime: 300,
        retries: 8,
      },
    });

    // Initialize the producer (shared across the app)
    kafkaProducer = kafka.producer();
    await kafkaProducer.connect();

    console.log('✅ Connected to Apache Kafka (Aiven)');
  } catch (error) {
    console.error('❌ Kafka connection failed:', error);
  }
};

/**
 * Get the shared Kafka producer instance.
 */
export const getKafkaProducer = (): Producer => {
  return kafkaProducer;
};

/**
 * Get the Kafka client to create consumer groups.
 */
export const getKafka = (): Kafka => {
  return kafka;
};

/**
 * Publish an event to a Kafka topic.
 *
 * Messages are keyed by an entity ID (e.g., driverId) to guarantee
 * ordering within a partition — driver A's location updates are always
 * processed in sequence, even across consumer restarts.
 */
export const publishToKafka = async (
  topic: string,
  key: string,
  payload: object
): Promise<void> => {
  if (!kafkaProducer) {
    // Kafka not connected — silently skip (graceful degradation)
    return;
  }

  try {
    await kafkaProducer.send({
      topic,
      messages: [{
        key,                                    // Partition key (e.g., driverId)
        value: JSON.stringify(payload),         // Event data
        timestamp: String(Date.now()),          // Event time
      }],
    });
  } catch (error) {
    console.error(`❌ Kafka publish to ${topic} failed:`, error);
  }
};

/**
 * Graceful shutdown — flush pending messages and disconnect.
 */
export const disconnectKafka = async (): Promise<void> => {
  if (kafkaProducer) {
    await kafkaProducer.disconnect();
    console.log('🔌 Kafka producer disconnected');
  }
};
