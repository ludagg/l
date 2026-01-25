import admin from 'firebase-admin';

if (!admin.apps.length) {
  try {
    if (
      !process.env.FIREBASE_PROJECT_ID ||
      !process.env.FIREBASE_CLIENT_EMAIL ||
      !process.env.FIREBASE_PRIVATE_KEY
    ) {
      throw new Error(
        'Firebase environment variables are not set. Please check your .env.local file.'
      );
    }

    const serviceAccount: admin.ServiceAccount = {
      projectId: process.env.FIREBASE_PROJECT_ID,
      privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    };

    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      databaseURL: `https://${process.env.FIREBASE_PROJECT_ID}.firebaseio.com`,
    });
  } catch (error: any) {
    // We log this error but don't rethrow, to allow the app to build.
    // The error will be caught and displayed in components that use `db`.
    console.error('Firebase Admin SDK initialization error:', error.message);
  }
}

let db: admin.firestore.Firestore;

try {
  db = admin.firestore();
} catch (error: any) {
    // This is a proxy to throw the error when `db` is actually used.
    db = new Proxy({} as admin.firestore.Firestore, {
        get: () => {
            throw new Error(`Firebase not initialized: ${error.message}`);
        }
    });
}


export { db };
