// mongodb-services.js
// Servicios para gestionar pedidos en MongoDB Atlas

const { getDB } = require('./mongodb-config');
const { ObjectId } = require('mongodb');

// ================================================================
// GUARDAR PEDIDO
// ================================================================

/**
 * Guarda un pedido en MongoDB
 * @param {Object} pedidoData - Datos del pedido
 * @returns {Promise<string>} ID del pedido guardado
 */
async function guardarPedidoEnMongo(pedidoData) {
  try {
    const db = getDB();

    const pedido = {
      fecha: pedidoData.fecha,
      hora: pedidoData.hora,
      cliente: pedidoData.cliente,
      telefono: pedidoData.telefono,
      productos: pedidoData.productos,
      cantidades: pedidoData.cantidades,
      subtotal: pedidoData.subtotal,
      envio: pedidoData.envio,
      total: pedidoData.total,
      tipo_entrega: pedidoData.tipo_entrega,
      direccion: pedidoData.direccion || 'N/A',
      forma_pago: pedidoData.forma_pago,
      estado: 'Completado',
      timestamp: new Date(),
      createdAt: new Date().toISOString()
    };

    const result = await db.collection('pedidos').insertOne(pedido);
    const id = result.insertedId.toString();

    console.log(`✅ Pedido guardado en MongoDB con ID: ${id}`);
    return id;

  } catch (error) {
    console.error('❌ Error al guardar en MongoDB:', error.message);
    throw error;
  }
}

// ================================================================
// OBTENER PEDIDOS
// ================================================================

/**
 * Obtiene todos los pedidos de MongoDB
 * @returns {Promise<Array>} Array de pedidos
 */
async function obtenerPedidosDeMongo() {
  try {
    const db = getDB();

    const pedidos = await db.collection('pedidos')
      .find({})
      .sort({ timestamp: -1 })
      .toArray();

    // Convertir _id de ObjectId a string
    const pedidosFormateados = pedidos.map(p => ({
      ...p,
      id: p._id.toString()
    }));

    console.log(`📊 Se obtuvieron ${pedidosFormateados.length} pedidos de MongoDB`);
    return pedidosFormateados;

  } catch (error) {
    console.error('❌ Error al obtener pedidos de MongoDB:', error.message);
    throw error;
  }
}

// ================================================================
// ESTADÍSTICAS
// ================================================================

/**
 * Obtiene estadísticas de ventas usando aggregation pipeline de MongoDB
 * @returns {Promise<Object>} Estadísticas
 */
async function obtenerEstadisticasMongo() {
  try {
    const db = getDB();

    // Usando el aggregation pipeline de MongoDB (más eficiente que traer todo)
    const stats = await db.collection('pedidos').aggregate([
      {
        $group: {
          _id: null,
          total_pedidos: { $sum: 1 },
          total_ventas: { $sum: '$total' }
        }
      }
    ]).toArray();

    if (stats.length === 0) {
      return {
        total_pedidos: 0,
        total_ventas: '0.00',
        producto_mas_vendido: 'N/A'
      };
    }

    // Obtener el producto más vendido con aggregation
    const productosAgg = await db.collection('pedidos').aggregate([
      { $project: { productosArray: { $split: ['$productos', ', '] } } },
      { $unwind: '$productosArray' },
      { $group: { _id: '$productosArray', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 1 }
    ]).toArray();

    const productoMasVendido = productosAgg.length > 0
      ? `${productosAgg[0]._id} (${productosAgg[0].count} veces)`
      : 'N/A';

    return {
      total_pedidos: stats[0].total_pedidos,
      total_ventas: stats[0].total_ventas.toFixed(2),
      producto_mas_vendido: productoMasVendido
    };

  } catch (error) {
    console.error('❌ Error al obtener estadísticas:', error.message);
    return { total_pedidos: 0, total_ventas: '0.00', producto_mas_vendido: 'N/A' };
  }
}

// ================================================================
// ACTUALIZAR ESTADO
// ================================================================

/**
 * Actualiza el estado de un pedido
 * @param {string} pedidoId - ID del pedido
 * @param {string} nuevoEstado - Nuevo estado
 */
async function actualizarEstadoPedido(pedidoId, nuevoEstado) {
  try {
    const db = getDB();

    await db.collection('pedidos').updateOne(
      { _id: new ObjectId(pedidoId) },
      {
        $set: {
          estado: nuevoEstado,
          updatedAt: new Date()
        }
      }
    );

    console.log(`✅ Pedido ${pedidoId} actualizado a estado: ${nuevoEstado}`);

  } catch (error) {
    console.error('❌ Error al actualizar estado:', error.message);
    throw error;
  }
}

module.exports = {
  guardarPedidoEnMongo,
  obtenerPedidosDeMongo,
  obtenerEstadisticasMongo,
  actualizarEstadoPedido
};