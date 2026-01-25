import * as admin from 'firebase-admin';
import { getApps, initializeApp, getApp, App } from 'firebase-admin/app';

let app: App;
if (getApps().length === 0) {
  app = initializeApp();
} else {
  app = getApp();
}

const db = admin.firestore();

export { db, admin };
