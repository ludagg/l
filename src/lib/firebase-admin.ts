import { initializeApp, getApps, App } from 'firebase-admin/app';
import { getFirestore, Firestore } from 'firebase-admin/firestore';

const FIREBASE_PROJECT_ID = "studio-6980360992-1b50f";

let app: App;

if (getApps().length === 0) {
  // Explicitly providing the project ID can resolve ambiguity
  // and help the SDK locate the correct credentials in the environment.
  app = initializeApp({
    projectId: FIREBASE_PROJECT_ID,
  });
} else {
  app = getApps()[0];
}

const db: Firestore = getFirestore(app);

export { db };
