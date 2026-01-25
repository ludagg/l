import { initializeApp, getApps, App } from 'firebase-admin/app';
import { getFirestore, Firestore } from 'firebase-admin/firestore';

let app: App;

if (getApps().length === 0) {
  // By leaving initializeApp() empty, it will automatically use Application
  // Default Credentials in a managed environment like Firebase App Hosting.
  // This is the most robust way to initialize on the server.
  app = initializeApp();
} else {
  app = getApps()[0];
}

const db: Firestore = getFirestore(app);

export { db };
