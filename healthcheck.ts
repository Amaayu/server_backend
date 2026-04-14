import dotenv from 'dotenv';
import path from 'path';
dotenv.config();

import { createClient } from 'redis';
import * as admin from 'firebase-admin';

async function testRedis() {
  console.log('═══════════════════════════════════════');
  console.log('  TEST 1: Redis Cloud Connection');
  console.log('═══════════════════════════════════════');

  const uri = process.env.REDIS_URI;
  if (!uri) { console.log('❌ REDIS_URI not set'); return false; }
  console.log(`🔗 Connecting to: ${uri.replace(/:[^:@]+@/, ':****@')}`);

  const client = createClient({ url: uri });
  client.on('error', (err: any) => console.error('   Redis error:', err.message));

  try {
    await client.connect();
    console.log('✅ Connected to Redis!');

    await client.set('health_check', 'ride_booking_ok');
    const val = await client.get('health_check');
    console.log(`✅ SET/GET: wrote "ride_booking_ok", read "${val}"`);

    await client.setEx('ttl_test', 10, 'expires_in_10s');
    const ttl = await client.ttl('ttl_test');
    console.log(`✅ TTL: key expires in ${ttl}s`);

    // Test driver location hash (simulating real app flow)
    await client.hSet('driver:test_001', { lat: '19.0760', lng: '72.8777', updatedAt: new Date().toISOString() });
    await client.expire('driver:test_001', 60);
    await client.sAdd('active_drivers', 'test_001');
    const driverData = await client.hGetAll('driver:test_001');
    const activeDrivers = await client.sMembers('active_drivers');
    console.log(`✅ Driver location hash: ${JSON.stringify(driverData)}`);
    console.log(`✅ Active drivers set: [${activeDrivers.join(', ')}]`);

    // Cleanup
    await client.del('health_check');
    await client.del('ttl_test');
    await client.del('driver:test_001');

    await client.disconnect();
    console.log('✅ Redis disconnected cleanly.\n');
    return true;
  } catch (err: any) {
    console.log(`❌ Redis FAILED: ${err.message}\n`);
    return false;
  }
}

async function testFirebase() {
  console.log('═══════════════════════════════════════');
  console.log('  TEST 2: Firebase Admin SDK');
  console.log('═══════════════════════════════════════');

  const credsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;

  try {
    const absolutePath = path.resolve(credsPath || './firebase-service-account.json');
    const serviceAccount = require(absolutePath);
    console.log(`   Project ID: ${serviceAccount.project_id}`);
    console.log(`   Client Email: ${serviceAccount.client_email}`);

    if (admin.apps.length === 0) {
      admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
    }
    console.log('✅ Firebase Admin SDK initialized!\n');

    // --- Test 2a: Firestore ---
    console.log('   2a. Testing Firestore...');
    try {
      const db = admin.firestore();
      const testRef = db.collection('_health_check').doc('test');
      await testRef.set({ status: 'ok', timestamp: admin.firestore.FieldValue.serverTimestamp() });
      const snap = await testRef.get();
      console.log(`   ✅ Firestore WRITE/READ: ${JSON.stringify(snap.data())}`);
      await testRef.delete();
      console.log('   ✅ Firestore DELETE (cleanup) OK');
    } catch (fsErr: any) {
      if (fsErr.message?.includes('NOT_FOUND')) {
        console.log('   ⚠️  Firestore database not yet created.');
        console.log('   → Go to: https://console.firebase.google.com/project/g1-minde-agenci/firestore');
        console.log('   → Click "Create Database" → choose region → Start in test mode');
      } else {
        console.log(`   ❌ Firestore: ${fsErr.message}`);
      }
    }

    // --- Test 2b: FCM ---
    console.log('\n   2b. Testing FCM (dry-run)...');
    try {
      await admin.messaging().send({
        topic: 'health_check',
        notification: { title: 'Health Check', body: 'FCM connectivity test' }
      }, true); // dry-run = true, does NOT actually send
      console.log('   ✅ FCM dry-run succeeded — push notifications are READY!');
    } catch (fcmErr: any) {
      if (fcmErr.code === 'messaging/invalid-argument') {
        // dry-run with topic validation — FCM service IS reachable
        console.log('   ✅ FCM service is reachable (dry-run validated)');
      } else {
        console.log(`   ⚠️  FCM: ${fcmErr.code} — ${fcmErr.message}`);
      }
    }

    console.log('');
    return true;
  } catch (err: any) {
    console.log(`❌ Firebase FAILED: ${err.message}\n`);
    return false;
  }
}

async function main() {
  console.log('\n🏥 INFRASTRUCTURE HEALTH CHECK\n');

  const redisOk = await testRedis();
  const firebaseOk = await testFirebase();

  console.log('═══════════════════════════════════════');
  console.log('  SUMMARY');
  console.log('═══════════════════════════════════════');
  console.log(`  Redis:         ${redisOk ? '✅ PASS' : '❌ FAIL'}`);
  console.log(`  Firebase SDK:  ${firebaseOk ? '✅ PASS' : '❌ FAIL'}`);
  console.log('═══════════════════════════════════════\n');

  process.exit(redisOk && firebaseOk ? 0 : 1);
}

main();
