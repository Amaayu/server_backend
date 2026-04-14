import amqp from 'amqplib';
import { env } from './env';

// We store these as `any` because amqplib type definitions vary across versions.
// The runtime API is stable — it's purely a TS definition compatibility issue.
export let rabbitConnection: any;
export let rabbitChannel: any;

// Dead Letter Exchange for messages that fail processing repeatedly
const DLX_EXCHANGE = 'dlx_exchange';
const DLX_QUEUE = 'dead_letter_queue';

export const connectRabbitMQ = async () => {
  if (env.NODE_ENV === 'test') {
    console.log('⚡ Skipping real RabbitMQ connection for tests.');
    rabbitChannel = {
      assertQueue: async () => ({}),
      assertExchange: async () => ({}),
      bindQueue: async () => ({}),
      sendToQueue: (_q: string, _b: Buffer, _opts?: any, cb?: (err: any) => void) => { if (cb) cb(null); return true; },
      consume: async () => ({ consumerTag: 'mock' }),
      ack: () => {},
      nack: () => {},
      waitForConfirms: async () => {},
      prefetch: () => {}
    };
    return;
  }

  try {
    rabbitConnection = await amqp.connect(env.RABBITMQ_URI);

    // Use ConfirmChannel so publishing gets broker-level acknowledgment
    rabbitChannel = await rabbitConnection.createConfirmChannel();

    // Prefetch 1: workers will only receive one message at a time,
    // preventing a single slow consumer from hogging all messages
    rabbitChannel.prefetch(1);

    // Dead Letter Exchange — failed messages land here for debugging
    await rabbitChannel.assertExchange(DLX_EXCHANGE, 'direct', { durable: true });
    await rabbitChannel.assertQueue(DLX_QUEUE, { durable: true });
    await rabbitChannel.bindQueue(DLX_QUEUE, DLX_EXCHANGE, '');

    // Core application queues — durable so they survive broker restarts.
    // Messages rejected too many times get routed to the DLX.
    const queueOptions = {
      durable: true,
      arguments: {
        'x-dead-letter-exchange': DLX_EXCHANGE
      }
    };

    await rabbitChannel.assertQueue('otp_email_queue', queueOptions);
    await rabbitChannel.assertQueue('ride_request_queue', queueOptions);
    await rabbitChannel.assertQueue('driver_locations_queue', queueOptions);

    console.log('✅ Connected to RabbitMQ (ConfirmChannel + DLX enabled)');
  } catch (error) {
    console.error('❌ RabbitMQ Connection Failed', error);
  }
};

/**
 * Publish a message with broker-level delivery confirmation.
 * The caller awaits confirmation that RabbitMQ has persisted the message
 * before the Express API returns a success response to the mobile client.
 * Messages are marked `persistent: true` so they survive broker restarts.
 */
export const publishWithConfirm = async (queue: string, payload: object): Promise<boolean> => {
  return new Promise((resolve, reject) => {
    const buffer = Buffer.from(JSON.stringify(payload));
    rabbitChannel.sendToQueue(queue, buffer, { persistent: true }, (err: any) => {
      if (err) {
        console.error(`❌ Publish to ${queue} failed:`, err);
        reject(err);
      } else {
        resolve(true);
      }
    });
  });
};
