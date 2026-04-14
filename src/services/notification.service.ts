import * as admin from 'firebase-admin';
import { env } from '../config/env';

/**
 * Send a push notification to a single device via Firebase Cloud Messaging.
 * Uses the Firebase Admin SDK — the standard, most robust method for server-side FCM.
 *
 * @param fcmToken - The device's FCM registration token
 * @param title    - Notification title shown on the device
 * @param body     - Notification body text
 * @param data     - Optional key-value payload the app can read silently
 */
export const sendPushNotification = async (
  fcmToken: string,
  title: string,
  body: string,
  data?: Record<string, string>
) => {
  if (env.NODE_ENV === 'test' || env.FCM_SERVER_KEY === 'mock_key') {
    console.log(`[FCM MOCK] → ${fcmToken}: "${title}" — ${body}`, data || '');
    return;
  }

  try {
    const response = await admin.messaging().send({
      token: fcmToken,
      notification: { title, body },
      data: data || {},
      // Android-specific high-priority delivery
      android: {
        priority: 'high',
        notification: { channelId: 'ride_requests' }
      }
    });
    console.log(`✅ FCM sent to ${fcmToken} — messageId: ${response}`);
  } catch (error: any) {
    // Token cleanup: if the token is invalid/expired, remove it from DB
    if (
      error.code === 'messaging/invalid-registration-token' ||
      error.code === 'messaging/registration-token-not-registered'
    ) {
      console.warn(`⚠️ Stale FCM token detected: ${fcmToken}. Should remove from DB.`);
    } else {
      console.error(`❌ FCM send failed for ${fcmToken}:`, error);
    }
  }
};

/**
 * Send FCM notifications to multiple devices at once.
 * Returns a summary of successes and failures.
 */
export const sendMulticastNotification = async (
  fcmTokens: string[],
  title: string,
  body: string,
  data?: Record<string, string>
) => {
  if (env.NODE_ENV === 'test' || env.FCM_SERVER_KEY === 'mock_key') {
    console.log(`[FCM MOCK] Multicast → ${fcmTokens.length} devices: "${title}"`);
    return;
  }

  try {
    const response = await admin.messaging().sendEachForMulticast({
      tokens: fcmTokens,
      notification: { title, body },
      data: data || {},
      android: {
        priority: 'high',
        notification: { channelId: 'ride_requests' }
      }
    });

    console.log(`✅ FCM multicast: ${response.successCount} sent, ${response.failureCount} failed`);

    // Log individual failures for debugging
    response.responses.forEach((resp, idx) => {
      if (!resp.success) {
        console.warn(`  ↳ Token ${fcmTokens[idx]} failed:`, resp.error?.code);
      }
    });
  } catch (error) {
    console.error('❌ FCM multicast failed entirely:', error);
  }
};
