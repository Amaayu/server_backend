import { createClient } from 'redis';
import { env } from './env';

export const redisClient = createClient({
  url: env.REDIS_URI
});

redisClient.on('error', (err) => console.log('Redis Client Error', err));
redisClient.on('connect', () => console.log('✅ Connected to Redis Master'));

export const connectRedis = async () => {
  if (env.NODE_ENV !== 'test') { // Will mock connection in tests automatically
      await redisClient.connect();
  } else {
      console.log('⚡ Skipping real Redis connection for tests.');
  }
};
