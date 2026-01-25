import admin from 'firebase-admin';

// Check if the app is already initialized to prevent errors.
if (!admin.apps.length) {
  try {
    // In a Google Cloud environment like App Hosting or Cloud Functions,
    // initializeApp() without arguments will automatically discover the credentials.
    admin.initializeApp();
  } catch (error: any) {
    console.error('Firebase Admin SDK initialization error:', error.message);
    // This catch block will help in debugging if the automatic initialization fails.
  }
}

let db: admin.firestore.Firestore;

try {
  // Attempt to get the Firestore instance.
  db = admin.firestore();
} catch (error: any) {
  // If getting Firestore fails, it's likely because initialization failed.
  // We'll create a proxy to throw a more descriptive error when `db` is accessed.
  db = new Proxy({} as admin.firestore.Firestore, {
    get: () => {
      throw new Error(
        `Firebase not initialized. This can happen if the app is not running in a Google Cloud environment or if Application Default Credentials are not configured for local development. Original error: ${error.message}`
      );
    },
  });
}

export { db };
