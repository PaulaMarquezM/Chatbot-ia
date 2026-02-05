require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const twilio = require('twilio');
const OpenAI = require('openai');
const path = require('path');
const ExcelJS = require('exceljs');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Cliente de Twilio
const twilioClient = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

// Cliente de DeepSeek IA
const deepseek = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY,
  baseURL: 'https://api.deepseek.com'
});

// Middleware
app.use(bodyParser.urlencoded({ extended: false }));
app.use(bodyParser.json());

// Servir PDF con headers especiales para evitar bloqueo de ngrok
app.get('/public/MENU.pdf', (req, res) => {
  const rutaPDF = path.join(__dirname, 'public', 'MENU.pdf');
  if (fs.existsSync(rutaPDF)) {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="MENU.pdf"');
    res.sendFile(rutaPDF);
  } else {
    res.status(404).send('PDF no encontrado');
  }
});

app.use('/public', express.static(path.join(__dirname, 'public')));

// ═══════════════════════════════════════════════════════════════
// 📊 CONFIGURACIÓN DE EXCEL
// ═══════════════════════════════════════════════════════════════

const RUTA_EXCEL = path.join(__dirname, 'pedidos.xlsx');

async function inicializarExcel() {
  if (fs.existsSync(RUTA_EXCEL)) {
    console.log('✅ Archivo Excel existente encontrado');
    return;
  }

  console.log('📊 Creando nuevo archivo Excel...');
  
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Pedidos');

  worksheet.columns = [
    { header: 'ID', key: 'id', width: 10 },
    { header: 'Fecha', key: 'fecha', width: 12 },
    { header: 'Hora', key: 'hora', width: 10 },
    { header: 'Cliente', key: 'cliente', width: 20 },
    { header: 'Teléfono', key: 'telefono', width: 15 },
    { header: 'Productos', key: 'productos', width: 30 },
    { header: 'Cantidades', key: 'cantidades', width: 15 },
    { header: 'Subtotal', key: 'subtotal', width: 12 },
    { header: 'Envío', key: 'envio', width: 10 },
    { header: 'Total', key: 'total', width: 12 },
    { header: 'Tipo Entrega', key: 'tipo_entrega', width: 15 },
    { header: 'Dirección', key: 'direccion', width: 35 },
    { header: 'Forma Pago', key: 'forma_pago', width: 15 },
    { header: 'Estado', key: 'estado', width: 12 }
  ];

  worksheet.getRow(1).font = { bold: true, size: 12 };
  worksheet.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF25D366' }
  };
  worksheet.getRow(1).alignment = { vertical: 'middle', horizontal: 'center' };

  await workbook.xlsx.writeFile(RUTA_EXCEL);
  console.log('✅ Archivo Excel creado exitosamente');
}

async function guardarPedidoEnExcel(pedidoData) {
  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(RUTA_EXCEL);
    const worksheet = workbook.getWorksheet('Pedidos');
    
    // 🔍 CORRECCIÓN: Contar las filas reales con datos
    // worksheet.rowCount incluye la fila de encabezado (fila 1)
    const numeroDeFilas = worksheet.rowCount;
    
    // Si solo existe la fila de encabezado (fila 1), el primer ID es 1
    // Si hay más filas, el nuevo ID es el total de filas (porque la fila 1 es el encabezado)
    const nuevoId = numeroDeFilas; // Esta es la corrección clave

    // 📝 Añadir la nueva fila en la última posición
    const nuevaFila = worksheet.addRow({
      id: nuevoId,
      fecha: pedidoData.fecha,
      hora: pedidoData.hora,
      cliente: pedidoData.cliente,
      telefono: pedidoData.telefono,
      productos: pedidoData.productos,
      cantidades: pedidoData.cantidades,
      subtotal: `$${pedidoData.subtotal.toFixed(2)}`,
      envio: `$${pedidoData.envio.toFixed(2)}`,
      total: `$${pedidoData.total.toFixed(2)}`,
      tipo_entrega: pedidoData.tipo_entrega,
      direccion: pedidoData.direccion || 'N/A',
      forma_pago: pedidoData.forma_pago,
      estado: 'Completado'
    });

    // 🎨 Formato alternado para filas
    if (nuevoId % 2 === 0) {
      nuevaFila.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF0F0F0' }
      };
    }
    
    nuevaFila.alignment = { vertical: 'middle', horizontal: 'left' };
    
    // 💾 Guardar el archivo
    await workbook.xlsx.writeFile(RUTA_EXCEL);
    console.log(`✅ Pedido #${nuevoId} guardado en Excel correctamente.`);
    return nuevoId;
    
  } catch (error) {
    console.error('❌ Error al guardar en Excel:', error.message);
    console.error('Stack trace:', error.stack); // Para más detalles
    return null;
  }
}

async function obtenerEstadisticas() {
  try {
    if (!fs.existsSync(RUTA_EXCEL)) {
      return {
        total_pedidos: 0,
        total_ventas: 0,
        producto_mas_vendido: 'N/A'
      };
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(RUTA_EXCEL);
    const worksheet = workbook.getWorksheet('Pedidos');

    let totalPedidos = 0;
    let totalVentas = 0;
    const contadorProductos = {};

    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;

      totalPedidos++;
      
      const total = row.getCell('total').value;
      if (total) {
        const numero = parseFloat(total.toString().replace('$', ''));
        totalVentas += numero;
      }

      const productos = row.getCell('productos').value;
      if (productos) {
        productos.split(',').forEach(prod => {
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
      total_pedidos: totalPedidos,
      total_ventas: totalVentas.toFixed(2),
      producto_mas_vendido: `${productoMasVendido} (${maxVentas} veces)`
    };

  } catch (error) {
    console.error('❌ Error al obtener estadísticas:', error.message);
    return { total_pedidos: 0, total_ventas: 0, producto_mas_vendido: 'N/A' };
  }
}

// ═══════════════════════════════════════════════════════════════
// 🗄️ BASE DE DATOS EN MEMORIA
// ═══════════════════════════════════════════════════════════════

const usuarios = new Map();

// ═══════════════════════════════════════════════════════════════
// 📋 CONFIGURACIÓN DE LA TIENDA
// ═══════════════════════════════════════════════════════════════

const PRODUCTOS = {
  'pizza_peperoni': { nombre: 'Pizza de Peperoni', precio: 12.00, emoji: '🍕' },
  'pizza_salami': { nombre: 'Pizza de Salami', precio: 12.00, emoji: '🍕' },
  'pizza_margarita': { nombre: 'Pizza Margarita', precio: 10.00, emoji: '🍕' },
  'pizza_pollo_bbq': { nombre: 'Pizza de Pollo BBQ', precio: 15.00, emoji: '🍕' },
  'hamburguesa_clasica': { nombre: 'Hamburguesa Clásica', precio: 4.00, emoji: '🍔' },
  'hamburguesa_bacana': { nombre: 'Hamburguesa Bacana', precio: 5.00, emoji: '🍔' },
  'hamburguesa_diabla': { nombre: 'Hamburguesa La Diabla', precio: 5.50, emoji: '🍔' },
  'hamburguesa_hawaiana': { nombre: 'Hamburguesa Hawaiana', precio: 4.50, emoji: '🍔' },
  'alitas_12': { nombre: 'Alitas (12 unidades)', precio: 12.00, emoji: '🍗' },
  'alitas_6': { nombre: 'Alitas (6 unidades)', precio: 6.00, emoji: '🍗' },
  'alitas_24': { nombre: 'Alitas (24 unidades)', precio: 18.00, emoji: '🍗' },
  'cola_personal': { nombre: 'Cola Personal', precio: 1.00, emoji: '🥤' },
  'batido': { nombre: 'Batido', precio: 2.50, emoji: '🥤' },
  'jugo': { nombre: 'Jugo', precio: 1.50, emoji: '🥤' },
  'te': { nombre: 'Té', precio: 1.00, emoji: '🥤' },
  'agua': { nombre: 'Agua', precio: 0.50, emoji: '🥤' },
  'papas_fritas': { nombre: 'Papas Fritas Grande', precio: 3.00, emoji: '🍟' }
};

const COSTO_ENVIO = 1.50;
const NUMERO_DUENO = process.env.NUMERO_DUENO;
let URL_BASE_PUBLICA = process.env.URL_BASE || 'http://localhost:3000';

// ═══════════════════════════════════════════════════════════════
// 🧠 FUNCIONES DE IA
// ═══════════════════════════════════════════════════════════════

/**
 * Usa IA para interpretar el pedido del usuario en lenguaje natural
 */
async function interpretarPedidoConIA(mensaje) {
  try {
    const listaProductos = Object.entries(PRODUCTOS)
      .map(([key, p]) => `- ${p.nombre}: $${p.precio}`)
      .join('\n');

    const prompt = `Eres un asistente que interpreta pedidos de comida en lenguaje natural.

=== CATÁLOGO COMPLETO DE PRODUCTOS ===

🍕 PIZZAS FAMILIARES:
- Pizza de Peperoni: $12.00
- Pizza de Salami: $12.00
- Pizza Margarita: $10.00
- Pizza de Pollo BBQ: $15.00

🍔 HAMBURGUESAS:
- Hamburguesa Clásica: $4.00
- Hamburguesa Bacana: $5.00
- Hamburguesa La Diabla: $5.50
- Hamburguesa Hawaiana: $4.50

🍗 ALITAS (con sabores BBQ, Honey Mustard, Buffalo):
- Alitas (6 unidades): $6.00
- Alitas (12 unidades): $12.00
- Alitas (24 unidades): $18.00

🥤 BEBIDAS:
- Cola Personal: $1.00
- Batido (oreo, chocolate, menta): $2.50
- Jugo (maracuyá, naranja, limón): $1.50
- Té: $1.00
- Agua: $0.50

🍟 ACOMPAÑAMIENTOS:
- Papas Fritas Grande: $3.00

=== REGLAS DE INTERPRETACIÓN ===

1. PIZZAS:
   - Si el usuario dice solo "pizza" → "pizza_peperoni"
   - "pizza de pepperoni" o "pizza peperoni" → "pizza_peperoni"
   - "pizza de salami" → "pizza_salami"
   - "pizza margarita" o "pizza margherita" → "pizza_margarita"
   - "pizza de pollo" o "pizza pollo bbq" → "pizza_pollo_bbq"

2. HAMBURGUESAS:
   - "hamburguesa" solo → "hamburguesa_clasica"
   - "hamburguesa clásica" → "hamburguesa_clasica"
   - "hamburguesa bacana" → "hamburguesa_bacana"
   - "hamburguesa diabla" o "la diabla" → "hamburguesa_diabla"
   - "hamburguesa hawaiana" → "hamburguesa_hawaiana"

3. ALITAS:
   - "alitas" solo → "alitas_12" (12 unidades)
   - "alitas 6" o "6 alitas" → "alitas_6"
   - "alitas 12" o "12 alitas" → "alitas_12"
   - "alitas 24" o "24 alitas" → "alitas_24"

4. BEBIDAS:
   - "coca" o "cola" → "cola_personal"
   - "batido" → "batido"
   - "jugo" → "jugo"
   - "té" → "te"
   - "agua" → "agua"

5. ACOMPAÑAMIENTOS:
   - "papas" o "papas fritas" → "papas_fritas"

=== INSTRUCCIONES ESPECÍFICAS ===

1. Cantidades:
   - "un par de" = 2
   - "una docena" = 12
   - "media docena" = 6
   - "un par de docenas" = 24

2. SINÓNIMOS:
   - "peperoni" = "pepperoni"
   - "margarita" = "margherita"
   - "salami" = "salame"
   - "batido" = "milkshake"
   - "jugo" = "jugo natural"
   - "agua" = "agua embotellada"

3. COMBOS COMUNES:
   - "combo personal" = 1 hamburguesa + 1 bebida
   - "combo familiar" = 1 pizza + 2 bebidas

=== FORMATO DE SALIDA ===

Responde SOLO con un JSON en este formato exacto:
{
  "pedido_detectado": true/false,
  "items": [
    {"producto_key": "clave_exacta", "cantidad": numero, "nombre": "Nombre completo", "precio_unitario": precio},
    ...
  ]
}

=== EJEMPLOS ===

Usuario: "Quiero una pizza hawaiana y 2 colas"
Respuesta: {"pedido_detectado": true, "items": [{"producto_key": "pizza_hawaiana", "cantidad": 1, "nombre": "Pizza Hawaiana", "precio_unitario": 12.00}, {"producto_key": "cola_personal", "cantidad": 2, "nombre": "Cola Personal", "precio_unitario": 1.00}]}

Usuario: "Dame 3 hamburguesas clásicas"
Respuesta: {"pedido_detectado": true, "items": [{"producto_key": "hamburguesa_clasica", "cantidad": 3, "nombre": "Hamburguesa Clásica", "precio_unitario": 4.00}]}

Usuario: "¿Qué tal estás?"
Respuesta: {"pedido_detectado": false, "items": []}

Usuario: "Necesito 12 alitas bbq y 1 pizza de salami"
Respuesta: {"pedido_detectado": true, "items": [{"producto_key": "alitas_12", "cantidad": 1, "nombre": "Alitas (12 unidades)", "precio_unitario": 12.00}, {"producto_key": "pizza_salami", "cantidad": 1, "nombre": "Pizza de Salami", "precio_unitario": 12.00}]}

=== MENSAJE DEL USUARIO A ANALIZAR ===

"${mensaje}"

Analiza detalladamente el mensaje y extrae TODOS los productos que el usuario quiere pedir con sus cantidades exactas.
Si no es un pedido, marca "pedido_detectado": false.

Responde SOLO el JSON, sin texto adicional.`;

    const completion = await deepseek.chat.completions.create({
      model: 'deepseek-chat',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.2, // Reducido para mayor precisión
      max_tokens: 800
    });

    const respuesta = completion.choices[0].message.content.trim();
    const jsonLimpio = respuesta.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    
    // Validación extra
    try {
      const resultado = JSON.parse(jsonLimpio);
      
      // Verificar que las claves existan
      if (resultado.pedido_detectado && resultado.items) {
        resultado.items = resultado.items.filter(item => {
          const existe = PRODUCTOS.hasOwnProperty(item.producto_key);
          if (!existe) {
            console.warn(`⚠️ Producto no encontrado: ${item.producto_key}`);
          }
          return existe;
        });
        
        // Si no quedan items válidos
        if (resultado.items.length === 0) {
          resultado.pedido_detectado = false;
        }
      }
      
      return resultado;
      
    } catch (parseError) {
      console.error('❌ Error parseando JSON de IA:', parseError.message);
      console.log('Respuesta cruda:', respuesta);
      return { pedido_detectado: false, items: [] };
    }
    
  } catch (error) {
    console.error('❌ Error interpretando pedido con IA:', error.message);
    return { pedido_detectado: false, items: [] };
  }
}

async function generarRespuestaConIA(mensaje) {
  try {
    const listaProductos = Object.entries(PRODUCTOS)
      .map(([key, p]) => `${p.emoji} ${p.nombre} - $${p.precio}`)
      .join('\n');

    const prompt = `Eres un asistente amigable de una tienda de comida.

PRODUCTOS:
${listaProductos}

MENSAJE: "${mensaje}"

Genera una respuesta breve y útil en ESPAÑOL (máximo 2-3 líneas).
Si preguntan por productos, menciona los que tenemos.
Sé amable y servicial.

Responde directamente, sin formato JSON.`;

    const completion = await deepseek.chat.completions.create({
      model: 'deepseek-chat',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.8,
      max_tokens: 200
    });

    return completion.choices[0].message.content.trim();
    
  } catch (error) {
    console.error('❌ Error generando respuesta IA:', error.message);
    return null;
  }
}

// ═══════════════════════════════════════════════════════════════
// 🔧 FUNCIONES AUXILIARES
// ═══════════════════════════════════════════════════════════════

/**
 * Delay para evitar rate limiting
 */
function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Envía el PDF del menú al usuario
 */
/**
 * Envía el PDF del menú como archivo adjunto
 */
/**
 * Envía el PDF del menú como archivo adjunto
 */
async function enviarMenuPDF(numero) {
  try {
    // Verificar que el archivo existe
    const rutaPDF = path.join(__dirname, 'public', 'MENU.pdf');
    
    if (!fs.existsSync(rutaPDF)) {
      console.error('❌ Archivo MENU.pdf NO encontrado en public/');
      // ENVIAR UN SOLO MENSAJE - NO el saludo completo
      await twilioClient.messages.create({
        from: `whatsapp:${process.env.TWILIO_WHATSAPP_NUMBER}`,
        to: `whatsapp:${numero}`,
        body: `📋 *MENÚ NO DISPONIBLE*\n\nEl menú en PDF no está disponible temporalmente.\n\n💬 Escribe tu pedido directamente.\n\nEjemplo: "Quiero 2 hamburguesas y 1 pizza"`
      });
      return false;
    }

    // Construir URL pública del PDF
    const urlPDF = `${URL_BASE_PUBLICA}/public/MENU.pdf`;
    
    console.log('📄 Enviando PDF desde:', urlPDF);

    // Enviar SOLO el PDF - EL SALUDO VA EN EL WEBHOOK
    await twilioClient.messages.create({
      from: `whatsapp:${process.env.TWILIO_WHATSAPP_NUMBER}`,
      to: `whatsapp:${numero}`,
      mediaUrl: [urlPDF]  // Twilio descarga el PDF de esta URL
    });
    
    console.log('✅ PDF del menú enviado como adjunto');
    return true;
    
  } catch (error) {
    console.error('❌ Error al enviar PDF:', error.message);
    
    // Fallback: enviar solo link
    try {
      const urlPDF = `${URL_BASE_PUBLICA}/public/MENU.pdf`;
      await twilioClient.messages.create({
        from: `whatsapp:${process.env.TWILIO_WHATSAPP_NUMBER}`,
        to: `whatsapp:${numero}`,
        body: `📋 *Ver menú:*\n${urlPDF}\n\n💬 Escribe tu pedido en un mensaje.`
      });
      console.log('⚠️ PDF enviado como link (fallback)');
    } catch (fallbackError) {
      console.error('❌ Error en fallback:', fallbackError.message);
    }
    
    return false;
  }
}

function generarMensajeBienvenida() {
  return `¡Hola! 👋 *Bienvenido/a a nuestra tienda*

📋 Te enviaré nuestro menú en PDF.

💬 *Luego escribe tu pedido en un solo mensaje*

Ejemplo: _"Quiero 2 hamburguesas hawaianas y 1 pizza"_`;
}


function calcularPedido(items) {
  let subtotal = 0;
  const detalles = [];
  
  items.forEach(item => {
    const producto = PRODUCTOS[item.producto_key];
    const precioLinea = producto.precio * item.cantidad;
    subtotal += precioLinea;
    detalles.push({
      texto: `${item.cantidad}x ${producto.nombre} - $${precioLinea.toFixed(2)}`,
      emoji: producto.emoji,
      cantidad: item.cantidad,
      nombre: producto.nombre
    });
  });
  
  return { subtotal, detalles };
}

function generarResumenPedido(items, incluirEnvio = false, entrega = null) {
  const { subtotal, detalles } = calcularPedido(items);
  let resumen = `📝 *RESUMEN DE TU PEDIDO*\n\n`;
  detalles.forEach(detalle => {
    resumen += `${detalle.emoji} ${detalle.texto}\n`;
  });
  resumen += `\n💵 Subtotal: $${subtotal.toFixed(2)}`;
  
  if (incluirEnvio && entrega === 'domicilio') {
    resumen += `\n🚚 Envío: $${COSTO_ENVIO.toFixed(2)}`;
    resumen += `\n\n💰 *TOTAL: $${(subtotal + COSTO_ENVIO).toFixed(2)}*`;
  } else if (incluirEnvio) {
    resumen += `\n\n💰 *TOTAL: $${subtotal.toFixed(2)}*`;
  }
  
  return resumen;
}

function inicializarUsuario(numero) {
  usuarios.set(numero, {
    estado: 'inicio',
    pedidoItems: [],
    nombre: '',
    direccion: '',
    entrega: '',
    formaPago: ''
  });
  return usuarios.get(numero);
}

// ═══════════════════════════════════════════════════════════════
// 🤖 LÓGICA CONVERSACIONAL
// ═══════════════════════════════════════════════════════════════

async function procesarMensaje(numero, mensaje) {
  const msgLower = mensaje.trim().toLowerCase();
  const msgOriginal = mensaje.trim();
  
  if (!usuarios.has(numero)) {
    inicializarUsuario(numero);
  }
  
  const usuario = usuarios.get(numero);
  
  // Comando global: HOLA / MENU
  if (['hola', 'hi', 'inicio', 'menu', 'menú', 'start'].some(cmd => msgLower.includes(cmd))) {
    inicializarUsuario(numero);

    // URL del PDF - usar URL_PDF_EXTERNA si está configurada, sino usar la local
    const urlPDF = process.env.URL_PDF_EXTERNA || `${URL_BASE_PUBLICA}/public/MENU.pdf`;
    return {
      texto: `¡Hola! 👋 *Bienvenido/a a nuestra tienda*\n\n📋 *Aquí tienes nuestro menú* 📄\n\n💬 *Escribe tu pedido en un solo mensaje*\n\n📝 *Ejemplo:*\n"Quiero 2 hamburguesas hawaianas y 1 pizza de peperoni"`,
      mediaUrl: urlPDF
    };
  }
  
  // FLUJO SEGÚN ESTADO
  switch (usuario.estado) {
    case 'inicio':
      // Intentar interpretar como pedido con IA
      console.log('🧠 Interpretando pedido con IA...');
      const interpretacion = await interpretarPedidoConIA(msgOriginal);
      
      if (interpretacion.pedido_detectado && interpretacion.items.length > 0) {
        usuario.pedidoItems = interpretacion.items;
        usuario.estado = 'confirmando_pedido';
        usuarios.set(numero, usuario);
        
        return `${generarResumenPedido(interpretacion.items)}\n\n────────────────\n*¿Es correcto tu pedido?*\n\n*1* - Sí, confirmar ✅\n*2* - No, modificar ❌`;
      } else {
        // No se detectó pedido válido
        const respuestaIA = await generarRespuestaConIA(msgOriginal);
        if (respuestaIA) {
          return respuestaIA + `\n\n💡 Escribe *MENU* para ver el menú.`;
        }
        return `No entendí tu pedido 😅\n\nEscribe *MENU* para ver el menú y hacer un pedido.`;
      }
    
    case 'confirmando_pedido':
      if (msgOriginal === '1') {
        usuario.estado = 'preguntando_entrega';
        usuarios.set(numero, usuario);
        return `🚀\n\n*¿Cómo recibes tu pedido?*\n\n*1* - 🚚 Domicilio (+$${COSTO_ENVIO})\n*2* - 🏪 Recoger (GRATIS)`;
      }
      if (msgOriginal === '2') {
        inicializarUsuario(numero);
        return `De acuerdo 📝\n\nEscribe tu nuevo pedido o escribe *MENU* para ver el menú.`;
      }
      return `Por favor responde:\n*1* - Confirmar pedido\n*2* - Modificar pedido`;
    
    case 'preguntando_entrega':
      if (msgOriginal === '1') {
        usuario.entrega = 'domicilio';
        usuario.estado = 'pidiendo_direccion';
        usuarios.set(numero, usuario);
        return `📍 Envío a domicilio.\n\nEscribe tu *dirección completa*:`;
      }
      if (msgOriginal === '2') {
        usuario.entrega = 'recoger';
        usuario.estado = 'pidiendo_nombre';
        usuarios.set(numero, usuario);
        return `✅ Retiro en tienda\n\n¿Cuál es tu *nombre completo*?`;
      }
      return `Por favor responde:\n*1* - Domicilio\n*2* - Recoger`;
    
    case 'pidiendo_direccion':
      if (msgOriginal.length < 10) {
        return `Dirección muy corta. Por favor incluye calle, número y referencia.`;
      }
      usuario.direccion = msgOriginal;
      usuario.estado = 'pidiendo_nombre';
      usuarios.set(numero, usuario);
      return `Dirección guardada ✅\n\n📍 ${msgOriginal}\n\n¿Cuál es tu *nombre completo*?`;
    
    case 'pidiendo_nombre':
      console.log(`👤 Recibiendo nombre: "${msgOriginal}" (longitud: ${msgOriginal.length})`);
      
      if (msgOriginal.length < 3) {
        console.log(`⚠️ Nombre demasiado corto`);
        return `Por favor escribe tu nombre completo.`;
      }
      
      usuario.nombre = msgOriginal;
      usuario.estado = 'preguntando_pago';
      usuarios.set(numero, usuario);
      
      const respuestaNombre = `Gracias *${msgOriginal}*! 😊\n\n💳 *¿Forma de pago?*\n\n*1* - 💵 Efectivo\n*2* - 🏦 Transferencia`;
      console.log(`✅ Nombre guardado: ${msgOriginal}, nuevo estado: preguntando_pago`);
      console.log(`📤 Enviando pregunta de pago...`);
      
      return respuestaNombre;
    
    case 'preguntando_pago':
  console.log(`💰 Usuario ${numero} seleccionó forma de pago: ${msgOriginal}`);
  
  if (msgOriginal === '1') {
    usuario.formaPago = 'Efectivo';
    usuarios.set(numero, usuario);
    console.log(`✅ Procesando pago en efectivo para ${usuario.nombre}`);
    return await finalizarPedido(usuario, numero);
  }
  if (msgOriginal === '2') {
    usuario.formaPago = 'Transferencia';
    usuario.estado = 'esperando_comprobante';
    usuarios.set(numero, usuario);
    console.log(`✅ Usuario ${usuario.nombre} seleccionó transferencia`);
    
    const respuestaTransferencia = `💳 *DATOS BANCARIOS*\n\n🏦 Banco: Pichincha\n🔢 Cuenta: 2100123456\n👤 Titular: Paula Márquez\n\nEscribe *LISTO* cuando hayas transferido.`;
    console.log(`📤 Enviando datos bancarios a ${numero}`);
    return respuestaTransferencia;
  }
  console.log(`❌ Opción de pago no válida: ${msgOriginal}`);
  return `Por favor responde:\n*1* - Efectivo\n*2* - Transferencia`;
    
    case 'esperando_comprobante':
      if (msgLower === 'listo') {
        return await finalizarPedido(usuario, numero);
      }
      return `Escribe *LISTO* cuando hayas realizado la transferencia.`;
    
    default:
      return `No entendí 😅\n\nEscribe *MENU* para empezar.`;
  }
}

// ═══════════════════════════════════════════════════════════════
// 💾 FUNCIÓN DE FINALIZACIÓN
// ═══════════════════════════════════════════════════════════════

async function finalizarPedido(usuario, numero) {
  try {
    console.log(`🎯 Iniciando finalización de pedido para ${usuario.nombre} (${numero})`);
    
    const { subtotal, detalles } = calcularPedido(usuario.pedidoItems);
    const envio = usuario.entrega === 'domicilio' ? COSTO_ENVIO : 0;
    const total = subtotal + envio;
    
    console.log(`📦 Detalles del pedido: ${detalles.length} items, Total: $${total}`);
    
    // Preparar datos para Excel
    const ahora = new Date();
    const fecha = ahora.toISOString().split('T')[0];
    const hora = ahora.toTimeString().split(' ')[0].substring(0, 5);
    
    const productos = detalles.map(d => d.nombre).join(', ');
    const cantidades = detalles.map(d => d.cantidad).join(', ');
    
    const datosExcel = {
      fecha,
      hora,
      cliente: usuario.nombre,
      telefono: numero,
      productos,
      cantidades,
      subtotal,
      envio,
      total,
      tipo_entrega: usuario.entrega === 'domicilio' ? 'Domicilio' : 'Retiro en tienda',
      direccion: usuario.direccion || 'N/A',
      forma_pago: usuario.formaPago
    };
    
    // GUARDAR EN EXCEL
    console.log(`💾 Guardando en Excel...`);
    const pedidoId = await guardarPedidoEnExcel(datosExcel);
    console.log(`📝 Pedido #${pedidoId} guardado en Excel`);
    
    // Mensaje de confirmación
    let conf = `🎉 *¡PEDIDO CONFIRMADO!*\n\n`;
    if (pedidoId) {
      conf += `📋 *Pedido #${pedidoId}*\n\n`;
    }
    conf += `👤 ${usuario.nombre}\n`;
    conf += `${generarResumenPedido(usuario.pedidoItems, true, usuario.entrega)}\n\n`;
    
    if (usuario.entrega === 'domicilio') {
      conf += `📍 ${usuario.direccion}\n`;
    } else {
      conf += `🏪 Retiro en tienda\n`;
    }
    
    conf += `\n💵 Pago: ${usuario.formaPago.toUpperCase()}`;
    conf += `\n\n⏰ Listo en 30-45 min`;
    conf += `\n\n¡Gracias por tu compra! 🙏`;
    
    // Reiniciar usuario
    console.log(`🔄 Reiniciando usuario ${numero}`);
    inicializarUsuario(numero);
    
    return conf;
    
  } catch (error) {
    console.error('🔥 ERROR CRÍTICO en finalizarPedido:', error);
    console.error('Stack trace:', error.stack);
    return `❌ Hubo un error procesando tu pedido. Por favor escribe *MENU* para empezar de nuevo.`;
  }
}

// ═══════════════════════════════════════════════════════════════
// 🌐 SERVIDOR EXPRESS
// ═══════════════════════════════════════════════════════════════

app.post('/webhook', async (req, res) => {
  try {
    const mensaje = req.body.Body || '';
    const numero = (req.body.From || '').replace('whatsapp:', '');
    
    console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(`📩 MENSAJE RECIBIDO`);
    console.log(`👤 De: ${numero}`);
    console.log(`💬 Texto: "${mensaje}"`);
    
    // Verificar estado actual del usuario
    if (usuarios.has(numero)) {
      const usuario = usuarios.get(numero);
      console.log(`📊 Estado actual: ${usuario.estado}`);
    }
    
    // Procesar mensaje con timeout de 8 segundos
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error('Timeout')), 8000)
    );
    
    const procesarPromise = procesarMensaje(numero, mensaje);
    
    const respuesta = await Promise.race([procesarPromise, timeoutPromise]);

    const twiml = new twilio.twiml.MessagingResponse();

    // Si la respuesta es un objeto con mediaUrl, enviar texto + PDF juntos via TwiML
    if (respuesta && typeof respuesta === 'object' && respuesta.mediaUrl) {
      console.log(`✅ RESPUESTA CON PDF: "${respuesta.texto.substring(0, 50)}..."`);
      console.log(`📄 PDF URL: ${respuesta.mediaUrl}`);

      // Crear mensaje con texto y media juntos
      const message = twiml.message();
      message.body(respuesta.texto);
      message.media(respuesta.mediaUrl);
    } else {
      console.log(`✅ RESPUESTA GENERADA: "${respuesta.substring(0, 100)}..."`);
      twiml.message(respuesta);
    }

    res.writeHead(200, { 'Content-Type': 'text/xml' });
    res.end(twiml.toString());
    
    console.log(`📤 Respuesta enviada a Twilio`);
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);
    
  } catch (error) {
    console.error(`\n🔥 ERROR EN WEBHOOK:`);
    console.error(`Tipo: ${error.message}`);
    console.error(`Stack: ${error.stack}`);
    
    const twiml = new twilio.twiml.MessagingResponse();
    twiml.message('⚠️ Error temporal. Por favor reintenta en unos segundos.\n\nEscribe *MENU* para empezar de nuevo.');
    
    res.writeHead(200, { 'Content-Type': 'text/xml' });
    res.end(twiml.toString());
    
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);
  }
});

app.get('/', (req, res) => {
  res.send(`
    <html>
      <head><title>Chatbot IA + PDF + Excel</title></head>
      <body style="font-family: Arial; max-width: 600px; margin: 50px auto; text-align: center;">
        <h1 style="color: #25D366;">🤖 Chatbot Definitivo</h1>
        <div style="background: #e8f5e9; padding: 20px; border-radius: 10px;">
          <h2>✅ Servidor Activo</h2>
          <p>🧠 IA: ${process.env.DEEPSEEK_API_KEY ? '✅' : '❌'}</p>
          <p>📱 Twilio: ${process.env.TWILIO_ACCOUNT_SID ? '✅' : '❌'}</p>
          <p>📄 <a href="/public/MENU.pdf">Ver Menú PDF</a></p>
          <p>📊 <a href="/pedidos">Ver Pedidos Excel</a></p>
          <p>📈 <a href="/estadisticas">Ver Estadísticas</a></p>
        </div>
      </body>
    </html>
  `);
});

app.get('/pedidos', (req, res) => {
  if (fs.existsSync(RUTA_EXCEL)) {
    res.download(RUTA_EXCEL, 'pedidos.xlsx');
  } else {
    res.send('No hay pedidos registrados aún.');
  }
});

app.get('/estadisticas', async (req, res) => {
  const stats = await obtenerEstadisticas();
  res.send(`
    <html>
      <head><title>Estadísticas</title></head>
      <body style="font-family: Arial; max-width: 600px; margin: 50px auto;">
        <h1 style="color: #25D366;">📊 Estadísticas de Ventas</h1>
        <div style="background: #f0f0f0; padding: 20px; border-radius: 10px;">
          <h2>📦 Total de Pedidos: ${stats.total_pedidos}</h2>
          <h2>💰 Total de Ventas: $${stats.total_ventas}</h2>
          <h2>🏆 Producto Más Vendido: ${stats.producto_mas_vendido}</h2>
        </div>
        <br>
        <a href="/pedidos">📥 Descargar Excel completo</a>
      </body>
    </html>
  `);
});

inicializarExcel().then(() => {
  app.listen(PORT, () => {
    console.log(`
╔════════════════════════════════════════════╗
║   🤖 CHATBOT COMPLETO                    ║
║   IA + PDF + EXCEL                       ║
╠════════════════════════════════════════════╣
║   ✅ Servidor: puerto ${PORT}                 ║
║   🧠 IA DeepSeek: ${process.env.DEEPSEEK_API_KEY ? '✅' : '❌'}              ║
║   📱 Twilio: ${process.env.TWILIO_ACCOUNT_SID ? '✅' : '❌'}                     ║
║   📄 PDF: /public/MENU.pdf                ║
║   📊 Excel: pedidos.xlsx                  ║
╚════════════════════════════════════════════╝

📊 Ver pedidos: http://localhost:${PORT}/pedidos
📈 Ver estadísticas: http://localhost:${PORT}/estadisticas
    `);
  });
});

module.exports = app;