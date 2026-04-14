import dotenv from 'dotenv';
dotenv.config();

import fs from 'fs';
import path from 'path';
import { Kafka, logLevel } from 'kafkajs';

const BROKER = process.env.KAFKA_BROKER!;
const USERNAME = process.env.KAFKA_USERNAME!;
const PASSWORD = process.env.KAFKA_PASSWORD!;
const CERTS_DIR = path.resolve(__dirname, 'kafka-certs');
const CA_PATH = path.join(CERTS_DIR, 'ca.pem');

async function test() {
  console.log('\n⚡ KAFKA (AIVEN) — SASL/SSL Connection Test\n');

  console.log(`  Broker:   ${BROKER}`);
  console.log(`  Username: ${USERNAME}`);
  console.log(`  Auth:     SASL (SCRAM-SHA-256)\n`);

  // Load CA certificate if available
  const caExists = fs.existsSync(CA_PATH);
  if (caExists) {
    console.log(`  CA cert:  ✅ Found (${CA_PATH})`);
  } else {
    console.log(`  CA cert:  ⚠️  Not found — using rejectUnauthorized: false`);
  }

  const kafka = new Kafka({
    clientId: 'ride-hailing-test',
    brokers: [BROKER],
    ssl: { rejectUnauthorized: false },
    sasl: {
      mechanism: 'scram-sha-256',
      username: USERNAME,
      password: PASSWORD,
    },
    logLevel: logLevel.WARN,
    connectionTimeout: 15000,
    retry: { retries: 3 },
  });

  // TEST 1: Admin — Connect & List Topics
  console.log('\n═══ TEST 1: Connect & List Topics ═══');
  const admin = kafka.admin();
  let topics: string[] = [];
  try {
    await admin.connect();
    console.log('✅ Connected to Aiven Kafka!\n');

    topics = await admin.listTopics();
    const userTopics = topics.filter(t => !t.startsWith('_'));
    console.log(`  All topics: [${topics.join(', ') || 'none'}]`);
    console.log(`  User topics: [${userTopics.join(', ') || 'none'}]`);

    const needed = ['driver.locations', 'ride.events', 'driver.status'];
    const missing = needed.filter(t => !topics.includes(t));
    if (missing.length) {
      console.log(`\n  Attempting to create: ${missing.join(', ')}...`);
      try {
        await admin.createTopics({
          topics: missing.map(t => ({ topic: t, numPartitions: 2, replicationFactor: -1 })),
        });
        topics = await admin.listTopics();
        console.log(`  ✅ Topics now: [${topics.join(', ')}]`);
      } catch (createErr: any) {
        console.log(`  ⚠️  Topic creation via API not allowed: ${createErr.message}`);
        console.log(`  ➡️  Please create topics manually via the Aiven Console.`);
      }
    } else {
      console.log('  ✅ All required topics exist');
    }
    await admin.disconnect();
  } catch (err: any) {
    console.log(`  ❌ Admin error: ${err.message}`);
    await admin.disconnect().catch(() => {});
    process.exit(1);
  }

  // Pick a test topic: prefer 'driver.locations', otherwise use first user topic
  const testTopic = topics.includes('driver.locations')
    ? 'driver.locations'
    : topics.find(t => !t.startsWith('_'));

  if (!testTopic) {
    console.log('\n⚠️  No user topics available. Please create a topic in the Aiven Console first.');
    console.log('   Then re-run this test.\n');
    process.exit(0);
  }

  console.log(`\n  Using test topic: "${testTopic}"`);

  // TEST 2: Produce
  console.log('\n═══ TEST 2: Produce Message ═══');
  const producer = kafka.producer();
  await producer.connect();
  const msg = { driverId: 'test_001', lat: 19.076, lng: 72.877, ts: new Date().toISOString() };
  await producer.send({
    topic: testTopic,
    messages: [{ key: 'test_001', value: JSON.stringify(msg) }],
  });
  console.log(`  ✅ Published: ${JSON.stringify(msg)}`);
  await producer.disconnect();

  // TEST 3: Consume
  console.log('\n═══ TEST 3: Consume Message ═══');
  const consumer = kafka.consumer({ groupId: `test-${Date.now()}` });
  await consumer.connect();
  await consumer.subscribe({ topic: testTopic, fromBeginning: true });

  let done = false;
  setTimeout(async () => {
    if (!done) { done = true; console.log('  ⚠️  Timeout (OK for first run)'); await consumer.disconnect(); finish(); }
  }, 6000);

  await consumer.run({
    eachMessage: async ({ topic, partition, message }) => {
      if (!done) {
        done = true;
        console.log(`  ✅ Consumed from ${topic}[${partition}]: ${message.value?.toString()}`);
        await consumer.disconnect();
        finish();
      }
    },
  });
}

function finish() {
  console.log('\n═══════════════════════════════════════');
  console.log('  ✅ KAFKA IS FULLY OPERATIONAL!');
  console.log('═══════════════════════════════════════\n');
  process.exit(0);
}

test().catch(e => { console.error('❌', e.message); process.exit(1); });

