// azuresql-config.js
// Configuración de Azure SQL Database para el chatbot

const sql = require('mssql');
const config = {
  server: 'chatbot-tienda.database.windows.net',
  database: 'chatbot_tienda',
  user: process.env.AZURE_SQL_USER,
  password: process.env.AZURE_SQL_PASSWORD,
  port: 1433,
  connectionTimeout: 30000,   
  requestTimeout: 30000,      
  options: {
    encrypt: true,
    trustServerCertificate: false,
    enableArithAbort: true
  },
  pool: {
    max: 10,
    min: 0,
    idleTimeoutMillis: 30000
  }
};
let pool;

async function connectAzureSQL() {
  try {
    pool = await sql.connect(config);
    console.log(' Azure SQL Database conectado correctamente');

    // Crear la tabla de pedidos si no existe
    await pool.request().query(`
      IF NOT EXISTS (
        SELECT * FROM sysobjects WHERE name='pedidos' AND xtype='U'
      )
      CREATE TABLE pedidos (
        id          INT IDENTITY(1,1) PRIMARY KEY,
        fecha       VARCHAR(10)   NOT NULL,
        hora        VARCHAR(5)    NOT NULL,
        cliente     VARCHAR(100)  NOT NULL,
        telefono    VARCHAR(30)   NOT NULL,
        productos   VARCHAR(500)  NOT NULL,
        cantidades  VARCHAR(100)  NOT NULL,
        subtotal    DECIMAL(10,2) NOT NULL,
        envio       DECIMAL(10,2) NOT NULL,
        total       DECIMAL(10,2) NOT NULL,
        tipo_entrega VARCHAR(30)  NOT NULL,
        direccion   VARCHAR(300)  NOT NULL,
        forma_pago  VARCHAR(30)   NOT NULL,
        estado      VARCHAR(30)   NOT NULL DEFAULT 'Completado',
        createdAt   DATETIME      NOT NULL DEFAULT GETDATE()
      )
    `);

    console.log('✅ Tabla "pedidos" lista en Azure SQL');

    // Crear tabla de logs de auditoría si no existe
    await pool.request().query(`
      IF NOT EXISTS (
        SELECT * FROM sysobjects WHERE name='logs' AND xtype='U'
      )
      CREATE TABLE logs (
        id        INT IDENTITY(1,1) PRIMARY KEY,
        telefono  VARCHAR(30),
        accion    VARCHAR(100),
        ip        VARCHAR(50),
        fecha     DATETIME NOT NULL DEFAULT GETDATE()
      )
    `);

    console.log('✅ Tabla "logs" lista en Azure SQL');
    return pool;

  } catch (error) {
    console.error('❌ Error al conectar con Azure SQL:', error.message);
    throw error;
  }
}

function getPool() {
  if (!pool) throw new Error('Azure SQL no está conectado. Llama connectAzureSQL() primero.');
  return pool;
}

async function closeAzureSQL() {
  if (pool) {
    await pool.close();
    console.log('🔌 Conexión a Azure SQL cerrada');
  }
}

module.exports = { connectAzureSQL, getPool, closeAzureSQL, sql };