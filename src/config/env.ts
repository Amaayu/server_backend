import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.string().default('3000'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  MONGODB_URI: z.string().default('mongodb+srv://<username>:<password>@<cluster>.mongodb.net/ride_booking'),
  JWT_SECRET: z.string().default('yoursecretkey_changethisinproduction'),
  REDIS_URI: z.string().default('redis://localhost:6379'),
  RABBITMQ_URI: z.string().default('amqp://localhost'),
  FCM_SERVER_KEY: z.string().default('mock_key'),
  // Kafka (Aiven) — optional, gracefully skipped if not set
  KAFKA_BROKER: z.string().default(''),
  KAFKA_USERNAME: z.string().default(''),
  KAFKA_PASSWORD: z.string().default(''),
  // Production: base64-encoded CA certificate (avoids needing kafka-certs/ folder)
  KAFKA_CA_CERT: z.string().default(''),
  // Production: base64-encoded Firebase service account JSON (avoids needing .json file)
  FIREBASE_SERVICE_ACCOUNT: z.string().default(''),
  // Email Service
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default('')
});

const _env = envSchema.safeParse(process.env);

if (!_env.success) {
  console.error('❌ Invalid environment variables:', _env.error.format());
  process.exit(1);
}

export const env = _env.data;
