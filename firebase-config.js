// firebase-config.js
// Configuración de Firebase para el chatbot

const admin = require('firebase-admin');
const path = require('path');

let firebaseApp;

function initializeFirebase() {
  try {
    // Si tienes el archivo de credenciales
    const serviceAccount = require('./firebase-credentials.json');
    
    const config = {
      credential: admin.credential.cert(serviceAccount)
    };
    
    // Solo agregar databaseURL si existe (para Realtime Database)
    if (process.env.FIREBASE_DATABASE_URL) {
      config.databaseURL = process.env.FIREBASE_DATABASE_URL;
    }
    
    firebaseApp = admin.initializeApp(config);
    
    console.log('✅ Firebase inicializado correctamente');
    return firebaseApp;
  } catch (error) {
    console.error('❌ Error al inicializar Firebase:', error.message);
    
    // Opción 2: Usando variables de entorno
    try {
      const privateKey = process.env.FIREBASE_PRIVATE_KEY 
        ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n') 
        : undefined;
      
      if (!privateKey || !process.env.FIREBASE_CLIENT_EMAIL || !process.env.FIREBASE_PROJECT_ID) {
        throw new Error('Faltan credenciales de Firebase en variables de entorno');
      }
      
      firebaseApp = admin.initializeApp({
        credential: admin.credential.cert({
          projectId: process.env.FIREBASE_PROJECT_ID,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey: privateKey
        }),
        databaseURL: process.env.FIREBASE_DATABASE_URL
      });
      
      console.log('✅ Firebase inicializado con variables de entorno');
      return firebaseApp;
    } catch (envError) {
      console.error('❌ Error con variables de entorno:', envError.message);
      throw new Error('No se pudo inicializar Firebase. Verifica tus credenciales.');
    }
  }
}

// Obtener instancia de Firestore
function getFirestore() {
  if (!firebaseApp) {
    throw new Error('Firebase no está inicializado');
  }
  return admin.firestore();
}

// Obtener instancia de Realtime Database
function getDatabase() {
  if (!firebaseApp) {
    throw new Error('Firebase no está inicializado');
  }
  return admin.database();
}

module.exports = {
  initializeFirebase,
  getFirestore,
  getDatabase,
  admin
};