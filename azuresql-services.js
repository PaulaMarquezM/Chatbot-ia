// azuresql-services.js
// Servicios para gestionar pedidos en Azure SQL Database

const { getPool, sql } = require('./azuresql-config');

// ================================================================
// 🔒 SANITIZACIÓN DE INPUTS
// ================================================================

function sanitizarInput(texto, maxLength = 100) {
  if (typeof texto !== 'string') return '';
  return texto.trim().substring(0, maxLength).replace(/[<>'"%;()&]/g, '');
}

// ================================================================
// 📋 LOG DE AUDITORÍA
// ================================================================

async function guardarLog(telefono, accion, ip = 'N/A') {
  try {
    const pool = getPool();
    await pool.request()
      .input('telefono', sql.VarChar(30),  telefono || 'desconocido')
      .input('accion',   sql.VarChar(100), accion)
      .input('ip',       sql.VarChar(50),  ip)
      .query(`INSERT INTO logs (telefono, accion, ip) VALUES (@telefono, @accion, @ip)`);
  } catch (error) {
    console.error('⚠️ Error al guardar log:', error.message);
  }
}

// ================================================================
// GUARDAR PEDIDO
// ================================================================

async function guardarPedidoEnAzureSQL(pedidoData) {
  try {
    const pool = getPool();

    const result = await pool.request()
      .input('fecha',        sql.VarChar(10),   pedidoData.fecha)
      .input('hora',         sql.VarChar(5),    pedidoData.hora)
      .input('cliente',      sql.VarChar(100),  sanitizarInput(pedidoData.cliente, 100))
      .input('telefono',     sql.VarChar(30),   sanitizarInput(pedidoData.telefono, 30))
      .input('productos',    sql.VarChar(500),  pedidoData.productos)
      .input('cantidades',   sql.VarChar(100),  pedidoData.cantidades)
      .input('subtotal',     sql.Decimal(10,2), pedidoData.subtotal)
      .input('envio',        sql.Decimal(10,2), pedidoData.envio)
      .input('total',        sql.Decimal(10,2), pedidoData.total)
      .input('tipo_entrega', sql.VarChar(30),   pedidoData.tipo_entrega)
      .input('direccion',    sql.VarChar(300),  sanitizarInput(pedidoData.direccion || 'N/A', 300))
      .input('forma_pago',   sql.VarChar(30),   pedidoData.forma_pago)
      .query(`
        INSERT INTO pedidos
          (fecha, hora, cliente, telefono, productos, cantidades,
           subtotal, envio, total, tipo_entrega, direccion, forma_pago)
        OUTPUT INSERTED.id
        VALUES
          (@fecha, @hora, @cliente, @telefono, @productos, @cantidades,
           @subtotal, @envio, @total, @tipo_entrega, @direccion, @forma_pago)
      `);

    const id = result.recordset[0].id;
    await guardarLog(pedidoData.telefono, `pedido_creado #${id}`);
    console.log(`✅ Pedido guardado en Azure SQL con ID: ${id}`);
    return id;

  } catch (error) {
    console.error('❌ Error al guardar en Azure SQL:', error.message);
    throw error;
  }
}

// ================================================================
// OBTENER PEDIDOS
// ================================================================

async function obtenerPedidosDeAzureSQL() {
  try {
    const pool = getPool();
    const result = await pool.request().query(`SELECT * FROM pedidos ORDER BY createdAt DESC`);
    console.log(`📊 Se obtuvieron ${result.recordset.length} pedidos de Azure SQL`);
    return result.recordset;
  } catch (error) {
    console.error('❌ Error al obtener pedidos de Azure SQL:', error.message);
    throw error;
  }
}

// ================================================================
// ESTADÍSTICAS
// ================================================================

async function obtenerEstadisticasAzureSQL() {
  try {
    const pool = getPool();

    const statsResult = await pool.request().query(`
      SELECT
        COUNT(*)   AS total_pedidos,
        SUM(total) AS total_ventas,
        AVG(total) AS ticket_promedio,
        MAX(total) AS pedido_maximo,
        MIN(total) AS pedido_minimo
      FROM pedidos
    `);

    const stats = statsResult.recordset[0];
    if (stats.total_pedidos === 0) {
      return { total_pedidos: 0, total_ventas: '0.00', ticket_promedio: '0.00', producto_mas_vendido: 'N/A' };
    }

    const pagoResult = await pool.request().query(`
      SELECT TOP 1 forma_pago, COUNT(*) AS cantidad
      FROM pedidos
      GROUP BY forma_pago
      ORDER BY cantidad DESC
    `);

    return {
      total_pedidos: stats.total_pedidos,
      total_ventas: parseFloat(stats.total_ventas).toFixed(2),
      ticket_promedio: parseFloat(stats.ticket_promedio).toFixed(2),
      pedido_maximo: parseFloat(stats.pedido_maximo).toFixed(2),
      pedido_minimo: parseFloat(stats.pedido_minimo).toFixed(2),
      forma_pago_favorita: pagoResult.recordset[0]?.forma_pago || 'N/A'
    };

  } catch (error) {
    console.error('❌ Error al obtener estadísticas:', error.message);
    return { total_pedidos: 0, total_ventas: '0.00', ticket_promedio: '0.00', producto_mas_vendido: 'N/A' };
  }
}

// ================================================================
// ACTUALIZAR ESTADO
// ================================================================

async function actualizarEstadoPedido(pedidoId, nuevoEstado) {
  try {
    const pool = getPool();
    await pool.request()
      .input('id',     sql.Int,         pedidoId)
      .input('estado', sql.VarChar(30), nuevoEstado)
      .query(`UPDATE pedidos SET estado = @estado WHERE id = @id`);
    console.log(`✅ Pedido #${pedidoId} actualizado a estado: ${nuevoEstado}`);
  } catch (error) {
    console.error('❌ Error al actualizar estado:', error.message);
    throw error;
  }
}

// ================================================================
// OBTENER LOGS
// ================================================================

async function obtenerLogs() {
  try {
    const pool = getPool();
    const result = await pool.request().query(`SELECT TOP 50 * FROM logs ORDER BY fecha DESC`);
    return result.recordset;
  } catch (error) {
    console.error('❌ Error al obtener logs:', error.message);
    return [];
  }
}

module.exports = {
  guardarPedidoEnAzureSQL,
  obtenerPedidosDeAzureSQL,
  obtenerEstadisticasAzureSQL,
  actualizarEstadoPedido,
  guardarLog,
  obtenerLogs
};