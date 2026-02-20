require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const twilio = require('twilio');
const OpenAI = require('openai');
const path = require('path');

// 🍃 IMPORTAR MONGODB (reemplaza Firebase)
const { connectMongoDB } = require('./mongodb-config');
const {
  guardarPedidoEnMongo,
  obtenerPedidosDeMongo,
  obtenerEstadisticasMongo
} = require('./mongodb-services');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(bodyParser.urlencoded({ extended: false }));
app.use(bodyParser.json());
app.use('/public', express.static(path.join(__dirname, 'public')));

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

// ═══════════════════════════════════════════════════════════════
// 🗄️ BASE DE DATOS EN MEMORIA (para sesiones temporales)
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
const URL_PDF = process.env.URL_PDF_EXTERNA || `${URL_BASE_PUBLICA}/public/MENU.pdf`;

// ═══════════════════════════════════════════════════════════════
// 🧠 FUNCIONES DE IA
// ═══════════════════════════════════════════════════════════════

async function interpretarPedidoConIA(mensaje) {
  try {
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

=== FORMATO DE SALIDA ===

Responde SOLO con un JSON en este formato exacto:
{
  "pedido_detectado": true/false,
  "items": [
    {"producto_key": "clave_exacta", "cantidad": numero, "nombre": "Nombre completo", "precio_unitario": precio},
    ...
  ]
}

=== MENSAJE DEL USUARIO A ANALIZAR ===

"${mensaje}"

Analiza detalladamente el mensaje y extrae TODOS los productos que el usuario quiere pedir.
Si no es un pedido, marca "pedido_detectado": false.
Responde SOLO el JSON, sin texto adicional.`;

    const completion = await deepseek.chat.completions.create({
      model: 'deepseek-chat',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.2,
      max_tokens: 800
    });

    const respuesta = completion.choices[0].message.content.trim();
    const jsonLimpio = respuesta.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();

    try {
      const resultado = JSON.parse(jsonLimpio);

      if (resultado.pedido_detectado && resultado.items) {
        resultado.items = resultado.items.filter(item => {
          const existe = PRODUCTOS.hasOwnProperty(item.producto_key);
          if (!existe) console.warn(`⚠️ Producto no encontrado: ${item.producto_key}`);
          return existe;
        });

        if (resultado.items.length === 0) resultado.pedido_detectado = false;
      }

      return resultado;

    } catch (parseError) {
      console.error('❌ Error parseando JSON de IA:', parseError.message);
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

async function detectarIntencionConIA(mensaje, contextoUsuario) {
  try {
    const prompt = `Analiza este mensaje de un cliente en un chatbot de comida.

CONTEXTO DEL PEDIDO ACTUAL:
- Nombre del cliente: ${contextoUsuario.nombre || 'No proporcionado'}
- Dirección: ${contextoUsuario.direccion || 'No proporcionada'}
- Tipo de entrega: ${contextoUsuario.entrega || 'No seleccionado'}
- Estado actual: ${contextoUsuario.estado}

MENSAJE DEL CLIENTE: "${mensaje}"

Determina qué quiere hacer el cliente. Responde SOLO con un JSON:
{
  "intencion": "modificar_nombre" | "modificar_direccion" | "modificar_pedido" | "modificar_entrega" | "confirmar" | "cancelar" | "otro",
  "nuevo_valor": "valor extraído si aplica o null",
  "es_modificacion": true/false
}

Responde SOLO el JSON.`;

    const completion = await deepseek.chat.completions.create({
      model: 'deepseek-chat',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      max_tokens: 150
    });

    const respuesta = completion.choices[0].message.content.trim();
    const jsonLimpio = respuesta.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();

    return JSON.parse(jsonLimpio);

  } catch (error) {
    console.error('❌ Error detectando intención:', error.message);
    return { intencion: 'otro', nuevo_valor: null, es_modificacion: false };
  }
}

// ═══════════════════════════════════════════════════════════════
// 🔧 FUNCIONES AUXILIARES
// ═══════════════════════════════════════════════════════════════

async function enviarMenuPDF(numero) {
  try {
    await twilioClient.messages.create({
      from: `whatsapp:${process.env.TWILIO_WHATSAPP_NUMBER}`,
      to: `whatsapp:${numero}`,
      body: `🍽️ *MENÚ COMPLETO*\n\n🍕 *PIZZAS FAMILIARES*\n• Peperoni - $12.00\n• Salami - $12.00\n• Margarita - $10.00\n• Pollo BBQ - $15.00\n\n🍔 *HAMBURGUESAS*\n• Clásica - $4.00\n• Bacana - $5.00\n• La Diabla - $5.50\n• Hawaiana - $4.50\n\n🍗 *ALITAS*\n• 6 unidades - $6.00\n• 12 unidades - $12.00\n• 24 unidades - $18.00\n\n🥤 *BEBIDAS*\n• Cola - $1.00\n• Batido - $2.50\n• Jugo - $1.50\n• Té - $1.00\n• Agua - $0.50\n\n🍟 *Papas Fritas* - $3.00\n\n🚚 Domicilio: +$1.50\n🏪 Retiro: GRATIS`
    });

    await new Promise(resolve => setTimeout(resolve, 500));

    await twilioClient.messages.create({
      from: `whatsapp:${process.env.TWILIO_WHATSAPP_NUMBER}`,
      to: `whatsapp:${numero}`,
      body: `💬 *¿Cómo pedir?*\n\nEscribe tu pedido en un solo mensaje\n\n📝 *Ejemplo:*\n"Quiero 2 hamburguesas hawaianas y 1 pizza de peperoni"`
    });

    return true;
  } catch (error) {
    console.error('❌ Error al enviar menú:', error.message);
    return false;
  }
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

function generarResumenFinal(usuario) {
  const { subtotal, detalles } = calcularPedido(usuario.pedidoItems);
  const envio = usuario.entrega === 'domicilio' ? COSTO_ENVIO : 0;
  const total = subtotal + envio;

  let resumen = `📋 *RESUMEN FINAL DE TU PEDIDO*\n\n`;
  resumen += `🛒 *Productos:*\n`;
  detalles.forEach(d => { resumen += `   ${d.emoji} ${d.texto}\n`; });

  resumen += `\n👤 *Nombre:* ${usuario.nombre}`;
  resumen += `\n📦 *Entrega:* ${usuario.entrega === 'domicilio' ? '🚚 Domicilio' : '🏪 Retiro en tienda'}`;

  if (usuario.entrega === 'domicilio') {
    resumen += `\n📍 *Dirección:* ${usuario.direccion}`;
    resumen += `\n🚚 *Envío:* $${COSTO_ENVIO.toFixed(2)}`;
  }

  resumen += `\n💳 *Pago:* ${usuario.formaPago}`;
  resumen += `\n\n💰 *TOTAL: $${total.toFixed(2)}*`;
  resumen += `\n\n────────────────`;
  resumen += `\n*¿Todo correcto?*\n`;
  resumen += `\n*1* - ✅ Confirmar pedido`;
  resumen += `\n*2* - ✏️ Cambiar nombre`;
  resumen += `\n*3* - 📍 Cambiar dirección/entrega`;
  resumen += `\n*4* - 🛒 Cambiar productos`;
  resumen += `\n*5* - ❌ Cancelar pedido`;

  return resumen;
}

function inicializarUsuario(numero) {
  usuarios.set(numero, {
    estado: 'inicio',
    estadoAnterior: null,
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

  if (!usuarios.has(numero)) inicializarUsuario(numero);
  const usuario = usuarios.get(numero);

  // Comando global: HOLA / MENU
  if (['hola', 'hi', 'inicio', 'menu', 'menú', 'start'].some(cmd =>
    msgLower === cmd || (msgLower.includes(cmd) && msgLower.length < 15)
  )) {
    inicializarUsuario(numero);
    return {
      texto: `¡Hola! 👋 *Bienvenido/a a nuestra tienda*\n\n📋 *Aquí tienes nuestro menú* 📄\n\n💬 *Escribe tu pedido en un solo mensaje*\n\n📝 *Ejemplo:*\n"Quiero 2 hamburguesas hawaianas y 1 pizza de peperoni"`,
      mediaUrl: URL_PDF
    };
  }

  // Comando global de cancelación
  if (['cancelar', 'salir', 'exit'].includes(msgLower)) {
    inicializarUsuario(numero);
    return `❌ Pedido cancelado.\n\nEscribe *MENU* cuando quieras hacer un nuevo pedido.`;
  }

  // 🧠 Detección inteligente de modificaciones
  const estadosAvanzados = ['preguntando_pago', 'confirmacion_final', 'esperando_comprobante'];
  if (estadosAvanzados.includes(usuario.estado) && msgOriginal !== '1' && msgOriginal !== '2') {
    const intencion = await detectarIntencionConIA(msgOriginal, usuario);

    if (intencion.es_modificacion) {
      const estadoActual = usuario.estado;

      const generarRespuestaPostModificacion = (mensajeExito) => {
        if (estadoActual === 'preguntando_pago' || !usuario.formaPago) {
          usuario.estado = 'preguntando_pago';
          usuarios.set(numero, usuario);
          return `${mensajeExito}\n\n💳 *¿Forma de pago?*\n\n*1* - 💵 Efectivo\n*2* - 🏦 Transferencia`;
        } else {
          usuario.estado = 'confirmacion_final';
          usuarios.set(numero, usuario);
          return `${mensajeExito}\n\n${generarResumenFinal(usuario)}`;
        }
      };

      switch (intencion.intencion) {
        case 'modificar_nombre':
          if (intencion.nuevo_valor && intencion.nuevo_valor.length >= 3) {
            usuario.nombre = intencion.nuevo_valor;
            return generarRespuestaPostModificacion(`✅ Nombre actualizado a *${intencion.nuevo_valor}*`);
          }
          usuario.estadoAnterior = estadoActual;
          usuario.estado = 'modificando_nombre';
          usuarios.set(numero, usuario);
          return `📝 ¿Cuál es tu nuevo nombre?\n\n(Nombre actual: *${usuario.nombre}*)`;

        case 'modificar_direccion':
          if (intencion.nuevo_valor && intencion.nuevo_valor.length >= 10) {
            usuario.direccion = intencion.nuevo_valor;
            usuario.entrega = 'domicilio';
            return generarRespuestaPostModificacion(`✅ Dirección actualizada a *${intencion.nuevo_valor}*`);
          }
          usuario.estadoAnterior = estadoActual;
          usuario.estado = 'modificando_direccion';
          usuarios.set(numero, usuario);
          return `📍 ¿Cuál es tu nueva dirección?\n\n(O escribe *RECOGER* para retiro en tienda)`;

        case 'modificar_entrega':
          if (intencion.nuevo_valor === 'recoger') {
            usuario.entrega = 'recoger';
            usuario.direccion = '';
            return generarRespuestaPostModificacion(`✅ Cambiado a *retiro en tienda*`);
          } else if (intencion.nuevo_valor === 'domicilio') {
            usuario.estadoAnterior = estadoActual;
            usuario.estado = 'modificando_direccion';
            usuarios.set(numero, usuario);
            return `📍 Cambiado a domicilio. ¿Cuál es tu dirección?`;
          }
          return `*¿Cómo prefieres recibir tu pedido?*\n\n*1* - 🚚 Domicilio\n*2* - 🏪 Recoger en tienda`;

        case 'modificar_pedido':
          usuario.estadoAnterior = estadoActual;
          usuario.estado = 'inicio';
          usuario.pedidoItems = [];
          usuarios.set(numero, usuario);
          return `📝 De acuerdo, escribe tu nuevo pedido.\n\n(Conservo tu nombre: *${usuario.nombre}*)`;

        case 'cancelar':
          inicializarUsuario(numero);
          return `❌ Pedido cancelado.\n\nEscribe *MENU* cuando quieras hacer un nuevo pedido.`;
      }
    }
  }

  // FLUJO SEGÚN ESTADO
  switch (usuario.estado) {
    case 'inicio':
      const interpretacion = await interpretarPedidoConIA(msgOriginal);

      if (interpretacion.pedido_detectado && interpretacion.items.length > 0) {
        usuario.pedidoItems = interpretacion.items;
        usuario.estado = 'confirmando_pedido';
        usuarios.set(numero, usuario);
        return `${generarResumenPedido(interpretacion.items)}\n\n────────────────\n*¿Es correcto tu pedido?*\n\n*1* - Sí, confirmar ✅\n*2* - No, modificar ❌`;
      } else {
        const respuestaIA = await generarRespuestaConIA(msgOriginal);
        if (respuestaIA) return respuestaIA + `\n\n💡 Escribe *MENU* para ver el menú.`;
        return `No entendí tu pedido 😅\n\nEscribe *MENU* para ver el menú y hacer un pedido.`;
      }

    case 'confirmando_pedido':
      if (msgOriginal === '1') {
        if (usuario.estadoAnterior === 'confirmacion_final' && usuario.nombre && usuario.entrega && usuario.formaPago) {
          usuario.estado = 'confirmacion_final';
          usuario.estadoAnterior = null;
          usuarios.set(numero, usuario);
          return generarResumenFinal(usuario);
        }
        if (usuario.nombre && usuario.entrega) {
          usuario.estado = 'preguntando_pago';
          usuarios.set(numero, usuario);
          return `✅ Productos actualizados\n\n💳 *¿Forma de pago?*\n\n*1* - 💵 Efectivo\n*2* - 🏦 Transferencia`;
        }
        usuario.estado = 'preguntando_entrega';
        usuarios.set(numero, usuario);
        return `🚀\n\n*¿Cómo recibes tu pedido?*\n\n*1* - 🚚 Domicilio (+$${COSTO_ENVIO})\n*2* - 🏪 Recoger (GRATIS)`;
      }
      if (msgOriginal === '2') {
        usuario.estado = 'inicio';
        usuario.pedidoItems = [];
        usuarios.set(numero, usuario);
        return `De acuerdo 📝\n\nEscribe tu nuevo pedido:`;
      }
      return `Por favor responde:\n*1* - Confirmar pedido\n*2* - Modificar pedido`;

    case 'preguntando_entrega':
      if (msgOriginal === '1' || msgLower.includes('domicilio')) {
        usuario.entrega = 'domicilio';
        usuario.estado = 'pidiendo_direccion';
        usuarios.set(numero, usuario);
        return `📍 Envío a domicilio.\n\nEscribe tu *dirección completa*:`;
      }
      if (msgOriginal === '2' || msgLower.includes('recoger') || msgLower.includes('tienda')) {
        usuario.entrega = 'recoger';
        usuario.estado = 'pidiendo_nombre';
        usuarios.set(numero, usuario);
        return `✅ Retiro en tienda\n\n¿Cuál es tu *nombre completo*?`;
      }
      return `Por favor responde:\n*1* - Domicilio\n*2* - Recoger`;

    case 'pidiendo_direccion':
      if (msgOriginal.length < 10) return `Dirección muy corta. Por favor incluye calle, número y referencia.`;
      usuario.direccion = msgOriginal;
      usuario.estado = 'pidiendo_nombre';
      usuarios.set(numero, usuario);
      return `Dirección guardada ✅\n\n📍 ${msgOriginal}\n\n¿Cuál es tu *nombre completo*?`;

    case 'pidiendo_nombre':
      if (msgOriginal.length < 3) return `Por favor escribe tu nombre completo.`;
      usuario.nombre = msgOriginal;
      usuario.estado = 'preguntando_pago';
      usuarios.set(numero, usuario);
      return `Gracias *${msgOriginal}*! 😊\n\n💳 *¿Forma de pago?*\n\n*1* - 💵 Efectivo\n*2* - 🏦 Transferencia\n\n💡 _Puedes escribir "cambiar nombre" o "cambiar dirección" si necesitas modificar algo._`;

    case 'modificando_nombre':
      if (msgOriginal.length < 3) return `Por favor escribe tu nombre completo.`;
      usuario.nombre = msgOriginal;
      if (usuario.estadoAnterior === 'preguntando_pago' || !usuario.formaPago) {
        usuario.estado = 'preguntando_pago';
        usuario.estadoAnterior = null;
        usuarios.set(numero, usuario);
        return `✅ Nombre actualizado a *${msgOriginal}*\n\n💳 *¿Forma de pago?*\n\n*1* - 💵 Efectivo\n*2* - 🏦 Transferencia`;
      } else {
        usuario.estado = 'confirmacion_final';
        usuario.estadoAnterior = null;
        usuarios.set(numero, usuario);
        return `✅ Nombre actualizado a *${msgOriginal}*\n\n${generarResumenFinal(usuario)}`;
      }

    case 'modificando_direccion':
      if (msgLower === 'recoger' || msgLower.includes('tienda')) {
        usuario.entrega = 'recoger';
        usuario.direccion = '';
        if (usuario.estadoAnterior === 'preguntando_pago' || !usuario.formaPago) {
          usuario.estado = 'preguntando_pago';
          usuario.estadoAnterior = null;
          usuarios.set(numero, usuario);
          return `✅ Cambiado a retiro en tienda\n\n💳 *¿Forma de pago?*\n\n*1* - 💵 Efectivo\n*2* - 🏦 Transferencia`;
        } else {
          usuario.estado = 'confirmacion_final';
          usuario.estadoAnterior = null;
          usuarios.set(numero, usuario);
          return `✅ Cambiado a retiro en tienda\n\n${generarResumenFinal(usuario)}`;
        }
      }
      if (msgOriginal.length < 10) return `Dirección muy corta. Incluye calle, número y referencia.\n\n(O escribe *RECOGER* para retiro en tienda)`;
      usuario.direccion = msgOriginal;
      usuario.entrega = 'domicilio';
      if (usuario.estadoAnterior === 'preguntando_pago' || !usuario.formaPago) {
        usuario.estado = 'preguntando_pago';
        usuario.estadoAnterior = null;
        usuarios.set(numero, usuario);
        return `✅ Dirección actualizada a *${msgOriginal}*\n\n💳 *¿Forma de pago?*\n\n*1* - 💵 Efectivo\n*2* - 🏦 Transferencia`;
      } else {
        usuario.estado = 'confirmacion_final';
        usuario.estadoAnterior = null;
        usuarios.set(numero, usuario);
        return `✅ Dirección actualizada\n\n${generarResumenFinal(usuario)}`;
      }

    case 'preguntando_pago':
      if (msgOriginal === '1' || msgLower.includes('efectivo')) {
        usuario.formaPago = 'Efectivo';
        usuario.estado = 'confirmacion_final';
        usuarios.set(numero, usuario);
        return generarResumenFinal(usuario);
      }
      if (msgOriginal === '2' || msgLower.includes('transferencia')) {
        usuario.formaPago = 'Transferencia';
        usuario.estado = 'confirmacion_final';
        usuarios.set(numero, usuario);
        return generarResumenFinal(usuario);
      }
      return `Por favor responde:\n*1* - Efectivo\n*2* - Transferencia`;

    case 'confirmacion_final':
      if (msgOriginal === '1') {
        if (usuario.formaPago === 'Transferencia') {
          usuario.estado = 'esperando_comprobante';
          usuarios.set(numero, usuario);
          const { subtotal } = calcularPedido(usuario.pedidoItems);
          const total = subtotal + (usuario.entrega === 'domicilio' ? COSTO_ENVIO : 0);
          return `💳 *DATOS BANCARIOS*\n\n🏦 Banco: Pichincha\n🔢 Cuenta: 2100123456\n👤 Titular: Paula Márquez\n\n💵 Total a transferir: *$${total.toFixed(2)}*\n\nEscribe *LISTO* cuando hayas transferido.`;
        }
        return await finalizarPedido(usuario, numero);
      }
      if (msgOriginal === '2') {
        usuario.estadoAnterior = 'confirmacion_final';
        usuario.estado = 'modificando_nombre';
        usuarios.set(numero, usuario);
        return `📝 ¿Cuál es tu nuevo nombre?\n\n(Nombre actual: *${usuario.nombre}*)`;
      }
      if (msgOriginal === '3') {
        usuario.estadoAnterior = 'confirmacion_final';
        usuario.estado = 'modificando_direccion';
        usuarios.set(numero, usuario);
        return `📍 ¿Cuál es tu nueva dirección?\n\n(O escribe *RECOGER* para retiro en tienda)`;
      }
      if (msgOriginal === '4') {
        usuario.estadoAnterior = 'confirmacion_final';
        usuario.estado = 'inicio';
        usuario.pedidoItems = [];
        usuarios.set(numero, usuario);
        return `🛒 Escribe tu nuevo pedido:\n\n(Conservo tus datos: *${usuario.nombre}*${usuario.direccion ? `, ${usuario.direccion}` : ''})`;
      }
      if (msgOriginal === '5') {
        inicializarUsuario(numero);
        return `❌ Pedido cancelado.\n\nEscribe *MENU* cuando quieras hacer un nuevo pedido.`;
      }
      return generarResumenFinal(usuario);

    case 'esperando_comprobante':
      if (msgLower === 'listo') return await finalizarPedido(usuario, numero);
      return `Escribe *LISTO* cuando hayas realizado la transferencia.\n\n💡 _Si necesitas modificar algo, escríbelo (ej: "cambiar dirección")_`;

    default:
      return `No entendí 😅\n\nEscribe *MENU* para empezar.`;
  }
}

// ═══════════════════════════════════════════════════════════════
// 💾 FUNCIÓN DE FINALIZACIÓN - CON MONGODB 🍃
// ═══════════════════════════════════════════════════════════════

async function finalizarPedido(usuario, numero) {
  try {
    console.log(`🎯 Iniciando finalización de pedido para ${usuario.nombre} (${numero})`);

    const { subtotal, detalles } = calcularPedido(usuario.pedidoItems);
    const envio = usuario.entrega === 'domicilio' ? COSTO_ENVIO : 0;
    const total = subtotal + envio;

    const ahora = new Date();
    const fecha = ahora.toISOString().split('T')[0];
    const hora = ahora.toTimeString().split(' ')[0].substring(0, 5);

    const productos = detalles.map(d => d.nombre).join(', ');
    const cantidades = detalles.map(d => d.cantidad).join(', ');

    const datosMongo = {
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

    // 🍃 GUARDAR EN MONGODB
    console.log(`🍃 Guardando en MongoDB...`);
    const pedidoId = await guardarPedidoEnMongo(datosMongo);
    console.log(`✅ Pedido guardado en MongoDB con ID: ${pedidoId}`);

    // Mensaje de confirmación
    let conf = `🎉 *¡PEDIDO CONFIRMADO!*\n\n`;
    if (pedidoId) conf += `📋 *Pedido #${pedidoId.substring(0, 8)}*\n\n`;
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

    inicializarUsuario(numero);
    return conf;

  } catch (error) {
    console.error('🔥 ERROR CRÍTICO en finalizarPedido:', error);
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

    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Timeout')), 8000)
    );

    const respuesta = await Promise.race([procesarMensaje(numero, mensaje), timeoutPromise]);

    const twiml = new twilio.twiml.MessagingResponse();

    if (respuesta && typeof respuesta === 'object' && respuesta.mediaUrl) {
      const message = twiml.message();
      message.body(respuesta.texto);
      message.media(respuesta.mediaUrl);
    } else if (respuesta && respuesta.trim && respuesta.trim() !== '') {
      twiml.message(respuesta);
    }

    res.writeHead(200, { 'Content-Type': 'text/xml' });
    res.end(twiml.toString());
    console.log(`📤 Respuesta enviada a Twilio`);
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);

  } catch (error) {
    console.error(`\n🔥 ERROR EN WEBHOOK: ${error.message}`);
    const twiml = new twilio.twiml.MessagingResponse();
    twiml.message('⚠️ Error temporal. Por favor reintenta.\n\nEscribe *MENU* para empezar de nuevo.');
    res.writeHead(200, { 'Content-Type': 'text/xml' });
    res.end(twiml.toString());
  }
});

app.get('/', (req, res) => {
  res.send(`
    <html>
      <head><title>Chatbot con MongoDB 🍃</title></head>
      <body style="font-family: Arial; max-width: 600px; margin: 50px auto; text-align: center;">
        <h1 style="color: #25D366;">🤖 Chatbot con MongoDB</h1>
        <div style="background: #e8f5e9; padding: 20px; border-radius: 10px;">
          <h2>✅ Servidor Activo</h2>
          <p>🧠 IA: ${process.env.DEEPSEEK_API_KEY ? '✅' : '❌'}</p>
          <p>📱 Twilio: ${process.env.TWILIO_ACCOUNT_SID ? '✅' : '❌'}</p>
          <p>🍃 MongoDB: ✅ Conectado</p>
          <p>📄 <a href="/public/MENU.pdf">Ver Menú PDF</a></p>
          <p>📈 <a href="/estadisticas">Ver Estadísticas</a></p>
          <p>📊 <a href="/pedidos">Ver Pedidos</a></p>
        </div>
      </body>
    </html>
  `);
});

// 🍃 Ver pedidos desde MongoDB
app.get('/pedidos', async (req, res) => {
  try {
    const pedidos = await obtenerPedidosDeMongo();

    let html = `
      <html>
        <head>
          <title>Pedidos en MongoDB</title>
          <style>
            body { font-family: Arial; max-width: 1200px; margin: 20px auto; padding: 20px; }
            h1 { color: #25D366; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #ddd; padding: 12px; text-align: left; }
            th { background-color: #25D366; color: white; }
            tr:nth-child(even) { background-color: #f2f2f2; }
            .back-link { display: inline-block; margin-top: 20px; padding: 10px 20px; background: #25D366; color: white; text-decoration: none; border-radius: 5px; }
          </style>
        </head>
        <body>
          <h1>📊 Pedidos en MongoDB</h1>
          <p>Total de pedidos: <strong>${pedidos.length}</strong></p>
          <table>
            <thead>
              <tr>
                <th>ID</th><th>Fecha</th><th>Hora</th><th>Cliente</th>
                <th>Teléfono</th><th>Productos</th><th>Total</th><th>Entrega</th><th>Estado</th>
              </tr>
            </thead>
            <tbody>
    `;

    pedidos.forEach(pedido => {
      html += `
        <tr>
          <td>${pedido.id.substring(0, 8)}</td>
          <td>${pedido.fecha}</td>
          <td>${pedido.hora}</td>
          <td>${pedido.cliente}</td>
          <td>${pedido.telefono}</td>
          <td>${pedido.productos}</td>
          <td>$${pedido.total.toFixed(2)}</td>
          <td>${pedido.tipo_entrega}</td>
          <td>${pedido.estado}</td>
        </tr>
      `;
    });

    html += `</tbody></table><a href="/" class="back-link">← Volver al inicio</a></body></html>`;
    res.send(html);

  } catch (error) {
    res.status(500).send('Error al cargar pedidos desde MongoDB');
  }
});

app.get('/estadisticas', async (req, res) => {
  try {
    const stats = await obtenerEstadisticasMongo();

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
          <a href="/pedidos">📊 Ver todos los pedidos</a>
        </body>
      </html>
    `);
  } catch (error) {
    res.status(500).send('Error al cargar estadísticas');
  }
});

// ═══════════════════════════════════════════════════════════════
// 🚀 INICIAR SERVIDOR (conectar MongoDB primero)
// ═══════════════════════════════════════════════════════════════

connectMongoDB().then(() => {
  app.listen(PORT, () => {
    console.log(`
╔═══════════════════════════════════════════╗
║   🤖 CHATBOT CON MONGODB 🍃              ║
║   IA + MENU + MONGODB ATLAS               ║
╠═══════════════════════════════════════════╣
║   ✅ Servidor: puerto ${PORT}                 ║
║   🧠 IA DeepSeek: ${process.env.DEEPSEEK_API_KEY ? '✅' : '❌'}              ║
║   📱 Twilio: ${process.env.TWILIO_ACCOUNT_SID ? '✅' : '❌'}                     ║
║   🍃 MongoDB Atlas: ✅ Conectado          ║
╚═══════════════════════════════════════════╝

📊 Ver pedidos: http://localhost:${PORT}/pedidos
📈 Ver estadísticas: http://localhost:${PORT}/estadisticas
    `);
  });
}).catch(err => {
  console.error('❌ No se pudo conectar a MongoDB. El servidor no arrancará.', err.message);
  process.exit(1);
});

module.exports = app;