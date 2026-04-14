import * as admin from 'firebase-admin';
import { env } from './env';

let firebaseInitialized = false;

export const connectFirebase = () => {
    if (env.NODE_ENV === 'test' || env.FCM_SERVER_KEY === 'mock_key') {
        console.log('⚡ Skipping real Firebase initialization (using mock/test mode).');
        return;
    }

    if (firebaseInitialized) return;

    try {
        let credential: admin.credential.Credential;

        if (env.FIREBASE_SERVICE_ACCOUNT) {
            // Production: base64-encoded service account JSON in env var
            const serviceAccount = JSON.parse(
                Buffer.from(env.FIREBASE_SERVICE_ACCOUNT, 'base64').toString('utf-8')
            );
            credential = admin.credential.cert(serviceAccount);
        } else {
            // Development: uses GOOGLE_APPLICATION_CREDENTIALS env var (file path)
            credential = admin.credential.applicationDefault();
        }

        admin.initializeApp({ credential });
        firebaseInitialized = true;
        console.log('✅ Firebase Admin initialized');
    } catch (error) {
        console.error('❌ Firebase Admin init failed', error);
    }
};

/**
 * Returns the Firestore database instance.
 * Used by workers to store/query driver locations with geospatial indexing.
 */
export const getFirestore = (): admin.firestore.Firestore => {
    return admin.firestore();
};

