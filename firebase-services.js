// firebase-services.js
// Servicios para gestionar pedidos en Firebase

const { getFirestore, getDatabase, admin } = require('./firebase-config'); // ← CORREGIDO: agregado "admin"

// ================================================================
// OPCIÓN 1: FIRESTORE (Recomendado para datos estructurados)
// ================================================================

/**
 * Guarda un pedido en Firestore
 * @param {Object} pedidoData - Datos del pedido
 * @returns {Promise<string>} ID del pedido guardado
 */
async function guardarPedidoEnFirestore(pedidoData) {
  try {
    const db = getFirestore();
    
    // Preparar datos del pedido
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
      timestamp: new Date().toISOString(),
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    };
    
    // Guardar en colección "pedidos"
    const docRef = await db.collection('pedidos').add(pedido);
    
    console.log(`✅ Pedido guardado en Firestore con ID: ${docRef.id}`);
    return docRef.id;
    
  } catch (error) {
    console.error('❌ Error al guardar en Firestore:', error.message);
    throw error;
  }
}

/**
 * Obtiene todos los pedidos de Firestore
 * @returns {Promise<Array>} Array de pedidos
 */
async function obtenerPedidosDeFirestore() {
  try {
    const db = getFirestore();
    const snapshot = await db.collection('pedidos')
      .orderBy('timestamp', 'desc')
      .get();
    
    const pedidos = [];
    snapshot.forEach(doc => {
      pedidos.push({
        id: doc.id,
        ...doc.data()
      });
    });
    
    console.log(`📊 Se obtuvieron ${pedidos.length} pedidos de Firestore`);
    return pedidos;
    
  } catch (error) {
    console.error('❌ Error al obtener pedidos de Firestore:', error.message);
    throw error;
  }
}

/**
 * Obtiene estadísticas de pedidos desde Firestore
 * @returns {Promise<Object>} Estadísticas
 */
async function obtenerEstadisticasFirestore() {
  try {
    const pedidos = await obtenerPedidosDeFirestore();
    
    if (pedidos.length === 0) {
      return {
        total_pedidos: 0,
        total_ventas: 0,
        producto_mas_vendido: 'N/A'
      };
    }
    
    let totalVentas = 0;
    const contadorProductos = {};
    
    pedidos.forEach(pedido => {
      // Sumar ventas
      totalVentas += pedido.total || 0;
      
      // Contar productos
      if (pedido.productos) {
        const productosArray = pedido.productos.split(',');
        productosArray.forEach(prod => {
          const nombre = prod.trim();
          contadorProductos[nombre] = (contadorProductos[nombre] || 0) + 1;
        });
      }
    });
    
    // Encontrar producto más vendido
    let productoMasVendido = 'N/A';
    let maxVentas = 0;
    
    for (const [producto, cantidad] of Object.entries(contadorProductos)) {
      if (cantidad > maxVentas) {
        maxVentas = cantidad;
        productoMasVendido = producto;
      }
    }
    
    return {
      total_pedidos: pedidos.length,
      total_ventas: totalVentas.toFixed(2),
      producto_mas_vendido: `${productoMasVendido} (${maxVentas} veces)`
    };
    
  } catch (error) {
    console.error('❌ Error al obtener estadísticas:', error.message);
    return { total_pedidos: 0, total_ventas: 0, producto_mas_vendido: 'N/A' };
  }
}

/**
 * Actualiza el estado de un pedido
 * @param {string} pedidoId - ID del pedido
 * @param {string} nuevoEstado - Nuevo estado
 */
async function actualizarEstadoPedido(pedidoId, nuevoEstado) {
  try {
    const db = getFirestore();
    await db.collection('pedidos').doc(pedidoId).update({
      estado: nuevoEstado,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });
    
    console.log(`✅ Pedido ${pedidoId} actualizado a estado: ${nuevoEstado}`);
    
  } catch (error) {
    console.error('❌ Error al actualizar estado:', error.message);
    throw error;
  }
}

// ================================================================
// OPCIÓN 2: REALTIME DATABASE (Más simple, actualizaciones en tiempo real)
// ================================================================

/**
 * Guarda un pedido en Realtime Database
 * @param {Object} pedidoData - Datos del pedido
 * @returns {Promise<string>} Key del pedido guardado
 */
async function guardarPedidoEnRealtimeDB(pedidoData) {
  try {
    const db = getDatabase();
    
    // Preparar datos del pedido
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
      timestamp: Date.now(),
      createdAt: new Date().toISOString()
    };
    
    // Generar una nueva key y guardar
    const newPedidoRef = db.ref('pedidos').push();
    await newPedidoRef.set(pedido);
    
    console.log(`✅ Pedido guardado en Realtime DB con key: ${newPedidoRef.key}`);
    return newPedidoRef.key;
    
  } catch (error) {
    console.error('❌ Error al guardar en Realtime DB:', error.message);
    throw error;
  }
}

/**
 * Obtiene todos los pedidos de Realtime Database
 * @returns {Promise<Array>} Array de pedidos
 */
async function obtenerPedidosDeRealtimeDB() {
  try {
    const db = getDatabase();
    const snapshot = await db.ref('pedidos').orderByChild('timestamp').once('value');
    
    const pedidos = [];
    snapshot.forEach(childSnapshot => {
      pedidos.push({
        id: childSnapshot.key,
        ...childSnapshot.val()
      });
    });
    
    // Invertir para que los más recientes estén primero
    pedidos.reverse();
    
    console.log(`📊 Se obtuvieron ${pedidos.length} pedidos de Realtime DB`);
    return pedidos;
    
  } catch (error) {
    console.error('❌ Error al obtener pedidos de Realtime DB:', error.message);
    throw error;
  }
}

/**
 * Obtiene estadísticas de pedidos desde Realtime Database
 * @returns {Promise<Object>} Estadísticas
 */
async function obtenerEstadisticasRealtimeDB() {
  try {
    const pedidos = await obtenerPedidosDeRealtimeDB();
    
    if (pedidos.length === 0) {
      return {
        total_pedidos: 0,
        total_ventas: 0,
        producto_mas_vendido: 'N/A'
      };
    }
    
    let totalVentas = 0;
    const contadorProductos = {};
    
    pedidos.forEach(pedido => {
      totalVentas += pedido.total || 0;
      
      if (pedido.productos) {
        const productosArray = pedido.productos.split(',');
        productosArray.forEach(prod => {
          const nombre = prod.trim();
          contadorProductos[nombre] = (contadorProductos[nombre] || 0) + 1;
        });
      }
    });
    
    let productoMasVendido = 'N/A';
    let maxVentas = 0;
    
    for (const [producto, cantidad] of Object.entries(contadorProductos)) {
      if (cantidad > maxVentas) {
        maxVentas = cantidad;
        productoMasVendido = producto;
      }
    }
    
    return {
      total_pedidos: pedidos.length,
      total_ventas: totalVentas.toFixed(2),
      producto_mas_vendido: `${productoMasVendido} (${maxVentas} veces)`
    };
    
  } catch (error) {
    console.error('❌ Error al obtener estadísticas:', error.message);
    return { total_pedidos: 0, total_ventas: 0, producto_mas_vendido: 'N/A' };
  }
}

// ================================================================
// EXPORTAR FUNCIONES
// ================================================================

module.exports = {
  // Firestore
  guardarPedidoEnFirestore,
  obtenerPedidosDeFirestore,
  obtenerEstadisticasFirestore,
  actualizarEstadoPedido,
  
  // Realtime Database
  guardarPedidoEnRealtimeDB,
  obtenerPedidosDeRealtimeDB,
  obtenerEstadisticasRealtimeDB
};