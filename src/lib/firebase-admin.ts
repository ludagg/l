import * as admin from 'firebase-admin';

// Vérifie si l'application est déjà initialisée pour éviter les erreurs.
if (!admin.apps.length) {
  // Initialise le SDK Admin. Dans un environnement Google Cloud,
  // il utilise automatiquement les identifiants du compte de service de l'environnement.
  admin.initializeApp();
}

const db = admin.firestore();

export { db, admin };
