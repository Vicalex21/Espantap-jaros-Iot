const http = require('http');
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const PORT = 8080;
const ESP32_IP = 'http://10.173.103.31';

// ====== CONFIGURACIÓN MYSQL ======
// IMPORTANTE: Ajusta estos valores según tu configuración de phpMyAdmin/MySQL
const dbConfig = {
  host: 'localhost',      // Cambiar si MySQL está en otro servidor
  user: 'root',           // Usuario de MySQL (por defecto 'root' en XAMPP/WAMP)
  password: '',           // Contraseña de MySQL (vacía por defecto en XAMPP)
  database: 'esp32_riego', // Nombre de la base de datos
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
};

// Pool de conexiones MySQL
let pool;

// Función para inicializar conexión con MySQL
async function initDatabase() {
  try {
    pool = mysql.createPool(dbConfig);
    const connection = await pool.getConnection();
    console.log('✅ Conectado a MySQL');
    connection.release();
    return true;
  } catch (error) {
    console.error('❌ Error conectando a MySQL:', error.message);
    console.error('⚠️ Asegúrate de:');
    console.error('   1. Tener XAMPP/WAMP con MySQL iniciado');
    console.error('   2. Ejecutar database.sql en phpMyAdmin');
    console.error('   3. Verificar usuario/contraseña en dbConfig');
    return false;
  }
}

// Función para guardar lectura de sensores
async function guardarLecturaSensores(datos) {
  if (!pool) return;
  
  try {
    const query = `
      INSERT INTO lecturas_sensores 
      (humedad_suelo, temperatura, humedad_aire, distancia_ultrasonica, nivel_agua, porcentaje_agua)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    await pool.execute(query, [
      datos.humedad,
      datos.temp || null,
      datos.humAire || null,
      datos.distancia || null,
      datos.nivelAgua,
      datos.porcentajeAgua
    ]);
    
    console.log('💾 Lectura guardada en BD');
  } catch (error) {
    console.error('❌ Error guardando lectura:', error.message);
  }
}

// Función para guardar cambio de estado de bomba
async function guardarEstadoBomba(estado, modo, humedadSuelo) {
  if (!pool) return;
  
  try {
    const query = `
      INSERT INTO historial_bomba (estado, modo, humedad_suelo)
      VALUES (?, ?, ?)
    `;
    
    await pool.execute(query, [
      estado ? 'encendida' : 'apagada',
      modo ? 'manual' : 'automatico',
      humedadSuelo
    ]);
    
    console.log(`💾 Estado bomba guardado: ${estado ? 'ON' : 'OFF'} (${modo ? 'manual' : 'auto'})`);
  } catch (error) {
    console.error('❌ Error guardando estado bomba:', error.message);
  }
}

// Función para guardar evento del sistema
async function guardarEvento(tipoEvento, descripcion, nivel = 'info') {
  if (!pool) return;
  
  try {
    const query = `
      INSERT INTO eventos_sistema (tipo_evento, descripcion, nivel)
      VALUES (?, ?, ?)
    `;
    
    await pool.execute(query, [tipoEvento, descripcion, nivel]);
    
    console.log(`📝 Evento guardado: ${tipoEvento}`);
  } catch (error) {
    console.error('❌ Error guardando evento:', error.message);
  }
}

// Variables para control de guardado
let ultimosDatos = {};
let ultimaLectura = 0;
const INTERVALO_LECTURA = 13000; // Guardar cada 13 segundos

const mimeTypes = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json'
};

const server = http.createServer(async (req, res) => {
  // Proxy para el endpoint /estado (datos JSON)
  if (req.url === '/estado') {
    const options = {
      hostname: '10.173.103.31',
      port: 80,
      path: '/estado',
      method: 'GET',
      timeout: 5000
    };

    const proxyReq = http.request(options, (proxyRes) => {
      let data = '';
      
      proxyRes.on('data', (chunk) => {
        data += chunk;
      });

      proxyRes.on('end', () => {
        res.writeHead(200, {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        });
        res.end(data);
        console.log('✅ Datos recibidos del ESP32:', data);
        
        // Guardar datos en base de datos cada 30 segundos
        try {
          const datos = JSON.parse(data);
          const ahora = Date.now();
          
          // Guardar lectura periódica
          if (ahora - ultimaLectura >= INTERVALO_LECTURA) {
            guardarLecturaSensores(datos);
            ultimaLectura = ahora;
          }
          
          // Detectar cambio de estado de bomba y guardar
          if (ultimosDatos.bomba !== undefined && ultimosDatos.bomba !== datos.bomba) {
            guardarEstadoBomba(datos.bomba, datos.modoManual, datos.humedad);
          }
          
          ultimosDatos = datos;
        } catch (error) {
          console.error('Error procesando datos para BD:', error.message);
        }
      });
    });

    proxyReq.on('timeout', () => {
      console.error('⏱️ Timeout obteniendo datos del ESP32');
      proxyReq.destroy();
      if (!res.headersSent) {
        res.writeHead(504, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Timeout' }));
      }
    });

    proxyReq.on('error', (e) => {
      console.error(`❌ Error obteniendo datos del ESP32: ${e.message}`);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Error de conexión' }));
      }
    });

    proxyReq.end();
    return;
  }

  // ====== ENDPOINTS DE HISTORIAL (API) ======
  
  // Obtener últimas lecturas
  if (req.url.startsWith('/api/historial')) {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const limite = parseInt(url.searchParams.get('limite')) || 100;
    
    if (!pool) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Base de datos no disponible' }));
      return;
    }
    
    try {
      const [rows] = await pool.execute(`
        SELECT * FROM lecturas_sensores 
        ORDER BY fecha_hora DESC 
        LIMIT ?
      `, [limite]);
      
      res.writeHead(200, { 
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      });
      res.end(JSON.stringify(rows));
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    }
    return;
  }
  
  // Obtener historial de bomba
  if (req.url.startsWith('/api/bomba/historial')) {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const limite = parseInt(url.searchParams.get('limite')) || 100;
    
    if (!pool) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Base de datos no disponible' }));
      return;
    }
    
    try {
      const [rows] = await pool.execute(`
        SELECT * FROM historial_bomba 
        ORDER BY fecha_hora DESC 
        LIMIT ?
      `, [limite]);
      
      res.writeHead(200, { 
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      });
      res.end(JSON.stringify(rows));
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    }
    return;
  }
  
  // Obtener estadísticas
  if (req.url === '/api/estadisticas') {
    if (!pool) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Base de datos no disponible' }));
      return;
    }
    
    try {
      // Obtener estadísticas de hoy
      const [estadisticas] = await pool.execute(`
        SELECT 
          COUNT(*) as total_lecturas,
          AVG(humedad_suelo) as promedio_humedad,
          AVG(temperatura) as promedio_temperatura,
          AVG(humedad_aire) as promedio_humedad_aire,
          AVG(porcentaje_agua) as promedio_nivel_agua,
          MIN(temperatura) as temp_minima,
          MAX(temperatura) as temp_maxima
        FROM lecturas_sensores
        WHERE DATE(fecha_hora) = CURDATE()
      `);
      
      // Obtener tiempo de uso de bomba hoy
      const [usoBomba] = await pool.execute(`
        SELECT 
          COUNT(*) as veces_encendida,
          SUM(CASE WHEN estado = 'encendida' THEN 1 ELSE 0 END) as total_encendidas
        FROM historial_bomba
        WHERE DATE(fecha_hora) = CURDATE()
      `);
      
      res.writeHead(200, { 
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      });
      res.end(JSON.stringify({
        lecturas: estadisticas[0],
        bomba: usoBomba[0]
      }));
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    }
    return;
  }
  
  // Obtener resumen diario
  if (req.url.startsWith('/api/resumen-diario')) {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const dias = parseInt(url.searchParams.get('dias')) || 7;
    
    if (!pool) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Base de datos no disponible' }));
      return;
    }
    
    try {
      const [rows] = await pool.execute(`
        SELECT * FROM resumen_diario
        ORDER BY fecha DESC
        LIMIT ?
      `, [dias]);
      
      res.writeHead(200, { 
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      });
      res.end(JSON.stringify(rows));
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    }
    return;
  }

  // Proxy para comandos de control (bomba, sensor ultrasónico y servo)
  if (req.url.startsWith('/bomba/') || req.url.startsWith('/ultrasonico/') || req.url.startsWith('/servo/')) {
    const options = {
      hostname: '10.173.103.31',
      port: 80,
      path: req.url,
      method: req.method,
      timeout: 5000
    };

    const proxyReq = http.request(options, (proxyRes) => {
      let data = '';
      
      proxyRes.on('data', (chunk) => {
        data += chunk;
      });
      
      proxyRes.on('end', () => {
        // Para servo, responder con JSON directamente
        if (req.url.startsWith('/servo/')) {
          res.writeHead(200, {
            'Content-Type': 'text/plain',
            'Access-Control-Allow-Origin': '*'
          });
          res.end(data);
        } else {
          // Para bomba y ultrasónico, redirigir
          res.writeHead(303, {
            'Location': '/',
            'Access-Control-Allow-Origin': '*'
          });
          res.end();
        }
        console.log(`🎮 Comando enviado: ${req.url}`);
      });
    });

    proxyReq.on('timeout', () => {
      console.error('Timeout en comando al ESP32');
      proxyReq.destroy();
      if (!res.headersSent) {
        if (req.url.startsWith('/servo/')) {
          res.writeHead(504, { 'Content-Type': 'text/plain' });
          res.end('Timeout');
        } else {
          res.writeHead(303, { 'Location': '/' });
          res.end();
        }
      }
    });

    proxyReq.on('error', (e) => {
      console.error(`Error en comando al ESP32: ${e.message}`);
      if (!res.headersSent) {
        if (req.url.startsWith('/servo/')) {
          res.writeHead(500, { 'Content-Type': 'text/plain' });
          res.end('Error');
        } else {
          res.writeHead(303, { 'Location': '/' });
          res.end();
        }
      }
    });

    proxyReq.end();
    return;
  }

  // Proxy para datos JSON del ESP32
  if (req.url.startsWith('/api/')) {
    const esp32Path = req.url.replace('/api', '');
    const options = {
      hostname: '10.173.103.31',
      port: 80,
      path: esp32Path,
      method: req.method,
      timeout: 5000
    };

    const proxyReq = http.request(options, (proxyRes) => {
      res.writeHead(proxyRes.statusCode, {
        'Content-Type': proxyRes.headers['content-type'] || 'application/json',
        'Access-Control-Allow-Origin': '*'
      });
      proxyRes.pipe(res);
    });

    proxyReq.on('timeout', () => {
      console.error('Timeout conectando al ESP32');
      proxyReq.destroy();
      res.writeHead(504, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Timeout - ESP32 no responde a tiempo' }));
    });

    proxyReq.on('error', (e) => {
      console.error(`Error conectando al ESP32: ${e.message}`);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'No se puede conectar al ESP32' }));
    });

    proxyReq.end();
    return;
  }

  // Servir archivos estáticos
  let filePath = '.' + req.url;
  if (filePath === './') {
    filePath = './index.html';
  }

  const extname = String(path.extname(filePath)).toLowerCase();
  const contentType = mimeTypes[extname] || 'application/octet-stream';

  fs.readFile(filePath, (error, content) => {
    if (error) {
      if (error.code == 'ENOENT') {
        res.writeHead(404);
        res.end('Archivo no encontrado');
      } else {
        res.writeHead(500);
        res.end('Error del servidor: ' + error.code);
      }
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content, 'utf-8');
    }
  });
});

// Inicializar conexión a MySQL y luego iniciar servidor
(async () => {
  const dbConnected = await initDatabase();
  
  server.listen(PORT, () => {
    console.log('========================================');
    console.log('🌿 Servidor de Riego Inteligente');
    console.log('========================================');
    console.log(`✅ Servidor corriendo en: http://localhost:${PORT}`);
    console.log(`🔌 Conectado al ESP32: ${ESP32_IP}`);
    
    if (dbConnected) {
      console.log(`💾 Base de datos MySQL: CONECTADA`);
      console.log(`   Guardando lecturas cada 30 segundos`);
    } else {
      console.log(`⚠️  Base de datos MySQL: NO CONECTADA`);
      console.log(`   El sistema funcionará sin historial`);
    }
    
    console.log('========================================');
    console.log('Presiona Ctrl+C para detener');
    
    // Guardar evento de inicio
    if (dbConnected) {
      guardarEvento('inicio_servidor', 'Servidor Node.js iniciado correctamente', 'info');
    }
  });
})();
