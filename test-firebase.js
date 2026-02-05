// test-firebase.js
// Script para probar conexión con Firestore

require('dotenv').config();
const { initializeFirebase, getFirestore } = require('./firebase-config');

async function probarFirestore() {
  console.log('\n🔥 ========================================');
  console.log('   PROBANDO CONEXIÓN CON FIRESTORE');
  console.log('========================================\n');
  
  try {
    // Paso 1: Inicializar Firebase
    console.log('1️⃣  Inicializando Firebase...');
    initializeFirebase();
    console.log('✅ Firebase inicializado correctamente\n');
    
    // Paso 2: Obtener referencia a Firestore
    console.log('2️⃣  Conectando a Firestore...');
    const db = getFirestore();
    console.log('✅ Conexión a Firestore establecida\n');
    
    // Paso 3: Guardar un pedido de prueba
    console.log('3️⃣  Guardando pedido de prueba...');
    const pedidoPrueba = {
      fecha: '2025-01-30',
      hora: '15:30',
      cliente: 'Juan Pérez (PRUEBA)',
      telefono: '+593999999999',
      productos: 'Pizza Peperoni, Cola Personal',
      cantidades: '1, 2',
      subtotal: 14.00,
      envio: 1.50,
      total: 15.50,
      tipo_entrega: 'Domicilio',
      direccion: 'Av. Principal #123 (PRUEBA)',
      forma_pago: 'Efectivo'
    };
    
    const docRef = await db.collection('pedidos').add({
      ...pedidoPrueba,
      timestamp: new Date().toISOString(),
      createdAt: new Date()
    });
    
    console.log(`✅ Pedido guardado con ID: ${docRef.id}\n`);
    
    // Paso 4: Leer el pedido que acabamos de guardar
    console.log('4️⃣  Leyendo pedidos de Firestore...');
    const snapshot = await db.collection('pedidos')
      .orderBy('createdAt', 'desc')
      .limit(5)
      .get();
    
    console.log(`✅ Se encontraron ${snapshot.size} pedidos\n`);
    
    // Mostrar los pedidos
    console.log('📋 ÚLTIMOS PEDIDOS:\n');
    snapshot.forEach((doc, index) => {
      const pedido = doc.data();
      console.log(`   ${index + 1}. ${pedido.cliente} - $${pedido.total} - ${pedido.fecha}`);
    });
    
    console.log('\n🎉 ========================================');
    console.log('   ¡PRUEBA EXITOSA! TODO FUNCIONA');
    console.log('========================================\n');
    
    console.log('📝 PRÓXIMOS PASOS:');
    console.log('   1. Ejecuta: node server-firebase.js');
    console.log('   2. Abre: http://localhost:3000');
    console.log('   3. Prueba enviar un mensaje por WhatsApp\n');
    
    process.exit(0);
    
  } catch (error) {
    console.error('\n❌ ========================================');
    console.error('   ERROR EN LA PRUEBA');
    console.error('========================================\n');
    console.error('Error:', error.message);
    console.error('\n📋 POSIBLES SOLUCIONES:\n');
    
    if (error.message.includes('Cannot find module')) {
      console.error('   ❌ No se encuentra firebase-credentials.json');
      console.error('   ✅ Solución: Descarga el archivo desde Firebase Console');
      console.error('      y guárdalo en la raíz del proyecto\n');
    } else if (error.message.includes('PERMISSION_DENIED')) {
      console.error('   ❌ Permisos denegados en Firestore');
      console.error('   ✅ Solución: Ve a Firestore > Reglas');
      console.error('      y pon las reglas en modo de prueba\n');
    } else if (error.message.includes('credential')) {
      console.error('   ❌ Credenciales inválidas');
      console.error('   ✅ Solución: Descarga nuevamente el archivo');
      console.error('      de credenciales desde Firebase Console\n');
    } else {
      console.error('   ❌ Error desconocido');
      console.error('   ✅ Verifica que Firestore esté activado');
      console.error('      en Firebase Console\n');
    }
    
    process.exit(1);
  }
}

// Ejecutar la prueba
probarFirestore();