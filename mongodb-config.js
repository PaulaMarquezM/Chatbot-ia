// mongodb-config.js
// Configuración de MongoDB Atlas para el chatbot

const { MongoClient } = require('mongodb');

let client;
let db;

async function connectMongoDB() {
  try {
    const uri = process.env.MONGODB_URI;

    if (!uri) {
      throw new Error('Falta la variable de entorno MONGODB_URI');
    }

    client = new MongoClient(uri);
    await client.connect();

    // Nombre de la base de datos
    db = client.db('chatbot_tienda');

    // Crear índices útiles para consultas
    await db.collection('pedidos').createIndex({ timestamp: -1 });
    await db.collection('pedidos').createIndex({ telefono: 1 });

    console.log('✅ MongoDB Atlas conectado correctamente');
    return db;

  } catch (error) {
    console.error('❌ Error al conectar con MongoDB:', error.message);
    throw error;
  }
}

function getDB() {
  if (!db) {
    throw new Error('MongoDB no está conectado. Llama connectMongoDB() primero.');
  }
  return db;
}

async function closeMongoDB() {
  if (client) {
    await client.close();
    console.log('🔌 Conexión a MongoDB cerrada');
  }
}

module.exports = {
  connectMongoDB,
  getDB,
  closeMongoDB
};