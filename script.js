// ====== CONFIGURACIÓN ======
// Comunicación directa con el servidor proxy
const ESP32_IP = ''; // El servidor proxy maneja las rutas directamente
const UPDATE_INTERVAL = 2000; // Actualizar cada 2 segundos

// ====== FUNCIONES AUXILIARES ======
function interpretarHumedad(valor) {
  if (valor > 3000) return "🌵 Seco (baja humedad)";
  if (valor > 2000) return "🌤 Semi-seco (necesita riego pronto)";
  if (valor > 1500) return "🌱 Húmedo (óptimo para la planta)";
  return "💧 Muy húmedo (exceso de agua)";
}

function interpretarNivelAgua(valor) {
  if (valor < 500) return "🚨 Crítico - Sin agua";
  if (valor < 1500) return "⚠️ Bajo - Rellenar pronto";
  if (valor < 2500) return "📊 Medio - Nivel aceptable";
  return "✅ Alto - Tanque lleno";
}

function formatearHora() {
  const ahora = new Date();
  return ahora.toLocaleTimeString('es-ES');
}

function calcularPorcentajeHumedad(valor) {
  // Convierte el valor del sensor a porcentaje visual
  // Valores altos = seco (baja humedad)
  // Valores bajos = húmedo (alta humedad)
  const porcentaje = Math.min(100, Math.max(0, (4000 - valor) / 40));
  return porcentaje;
}

function calcularPorcentajeAgua(valor) {
  // Convierte el valor del sensor de agua a porcentaje
  // Valores bajos = poco agua
  // Valores altos = mucha agua
  const porcentaje = Math.min(100, Math.max(0, (valor / 40)));
  return porcentaje;
}

// ====== ACTUALIZACIÓN DE DATOS ======
async function actualizarDatos() {
  try {
    const res = await fetch('/estado');
    
    if (!res.ok) {
      throw new Error('Error al conectar con el ESP32');
    }

    // Leer como texto primero para manejar JSON inválido
    const texto = await res.text();
    
    // Reemplazar nan por null para que sea JSON válido
    const textoLimpio = texto.replace(/:\s*nan\s*,/g, ':null,').replace(/:\s*nan\s*}/g, ':null}');
    
    const data = JSON.parse(textoLimpio);
    
    // Debug: ver datos recibidos
    console.log('📊 Datos recibidos:', data);

    // Actualizar humedad del suelo
    document.getElementById('humedad').textContent = data.humedad;
    document.getElementById('descripcionHumedad').textContent = interpretarHumedad(data.humedad);

    // Actualizar barra de progreso
    const porcentaje = calcularPorcentajeHumedad(data.humedad);
    document.getElementById('barraHumedad').style.width = porcentaje + "%";

    // Actualizar nivel de agua
    const nivelAgua = data.nivelAgua || 0;
    document.getElementById('nivelAgua').textContent = nivelAgua;
    document.getElementById('descripcionAgua').textContent = interpretarNivelAgua(nivelAgua);
    
    const porcentajeAgua = calcularPorcentajeAgua(nivelAgua);
    document.getElementById('barraNivelAgua').style.width = porcentajeAgua + "%";

    // Actualizar temperatura
    const tempValue = parseFloat(data.temp);
    document.getElementById('temp').textContent = isNaN(tempValue) ? '--' : tempValue.toFixed(1);

    // Actualizar humedad del aire
    const humAireValue = parseFloat(data.humAire);
    document.getElementById('humedadAire').textContent = isNaN(humAireValue) ? '--' : humAireValue.toFixed(1);

    // Actualizar estado de la bomba (convertir string "true"/"false" a booleano)
    const bombaEncendida = (data.bomba === true || data.bomba === 'true' || data.bomba === 1);
    console.log('💧 Estado bomba:', data.bomba, '→', bombaEncendida);
    document.getElementById('bomba').textContent = bombaEncendida ? '💧 Encendida' : '⛔ Apagada';

    // Actualizar modo y botón
    const modoManual = (data.modoManual === true || data.modoManual === 'true' || data.modoManual === 1);
    const btnModo = document.getElementById('btnModo');
    if (modoManual) {
      btnModo.textContent = '🖐️ Modo Manual';
      btnModo.style.background = '#ff9800';
    } else {
      btnModo.textContent = '🤖 Modo Automático';
      btnModo.style.background = '#0288d1';
    }

    // Actualizar botón del sensor ultrasónico
    const sensorActivo = (data.sensorUltrasonico === true || data.sensorUltrasonico === 'true' || data.sensorUltrasonico === 1);
    const btnSensor = document.getElementById('btnSensor');
    btnSensor.dataset.estado = sensorActivo;
    if (sensorActivo) {
      btnSensor.textContent = '🔴 Desactivar Sensor';
      btnSensor.style.background = 'linear-gradient(135deg, #f77062 0%, #fe5196 100%)';
    } else {
      btnSensor.textContent = '🟢 Activar Sensor';
      btnSensor.style.background = 'linear-gradient(135deg, #56ab2f 0%, #a8e063 100%)';
    }

    // Actualizar detección de movimiento REAL con colores intensos
    const movimientoSpan = document.getElementById('movimiento');
    const movimientoDetectado = (data.movimiento === true || data.movimiento === 'true' || data.movimiento === 1);
    
    if (movimientoDetectado) {
      movimientoSpan.textContent = '⚠️ DETECTADO';
      movimientoSpan.style.color = '#FFFFFF';
      movimientoSpan.style.backgroundColor = '#FF0000';
      movimientoSpan.style.padding = '5px 10px';
      movimientoSpan.style.borderRadius = '5px';
      movimientoSpan.style.fontWeight = 'bold';
      movimientoSpan.classList.add('activo');
    } else {
      movimientoSpan.textContent = '✅ Ninguno';
      movimientoSpan.style.color = '#FFFFFF';
      movimientoSpan.style.backgroundColor = '#00AA00';
      movimientoSpan.style.padding = '5px 10px';
      movimientoSpan.style.borderRadius = '5px';
      movimientoSpan.style.fontWeight = 'bold';
      movimientoSpan.classList.remove('activo');
    }

    // Actualizar estado del servo motor
    const servoSpan = document.getElementById('estadoServo');
    const servoEncendido = (data.servoActivo === true || data.servoActivo === 'true' || data.servoActivo === 1);
    
    if (servoEncendido) {
      servoSpan.textContent = '✅ Activado';
      servoSpan.style.color = '#FFFFFF';
      servoSpan.style.backgroundColor = '#00AA00';
      servoSpan.style.padding = '5px 10px';
      servoSpan.style.borderRadius = '5px';
      servoSpan.style.fontWeight = 'bold';
    } else {
      servoSpan.textContent = '⛔ Desactivado';
      servoSpan.style.color = '#FFFFFF';
      servoSpan.style.backgroundColor = '#FF0000';
      servoSpan.style.padding = '5px 10px';
      servoSpan.style.borderRadius = '5px';
      servoSpan.style.fontWeight = 'bold';
    }

    // Actualizar timestamp
    document.getElementById('lastUpdate').textContent = formatearHora();

    // Remover mensaje de error si existía
    removerMensajeError();

  } catch (error) {
    console.error('Error al actualizar datos:', error);
    mostrarMensajeError('Error de conexión con el ESP32. Verifica la IP y que esté conectado.');
  }
}

// ====== MANEJO DE ERRORES ======
function mostrarMensajeError(mensaje) {
  let errorDiv = document.getElementById('errorMessage');
  
  if (!errorDiv) {
    errorDiv = document.createElement('div');
    errorDiv.id = 'errorMessage';
    errorDiv.style.cssText = `
      background: #ffebee;
      color: #c62828;
      padding: 15px;
      border-radius: 8px;
      margin: 20px 0;
      border-left: 4px solid #c62828;
      font-size: 0.95em;
    `;
    document.querySelector('.container').insertBefore(
      errorDiv, 
      document.querySelector('.data')
    );
  }
  
  errorDiv.textContent = '⚠️ ' + mensaje;
}

function removerMensajeError() {
  const errorDiv = document.getElementById('errorMessage');
  if (errorDiv) {
    errorDiv.remove();
  }
}

// ====== OBTENER IP DEL ESP32 ======
function mostrarIP() {
  // Extraer la IP de la configuración o detectarla del host actual
  const ip = window.location.hostname || 'No detectada';
  document.getElementById('ipAddress').textContent = ip;
}

// ====== INICIALIZACIÓN ======
document.addEventListener('DOMContentLoaded', function() {
  console.log('🌿 Panel de Riego Inteligente - Iniciado');
  
  // Mostrar IP
  mostrarIP();
  
  // Primera actualización inmediata
  actualizarDatos();
  
  // Actualizar periódicamente
  setInterval(actualizarDatos, UPDATE_INTERVAL);
  
  console.log(`Actualizando datos cada ${UPDATE_INTERVAL/1000} segundos`);
});

// ====== CONTROL DE BOMBA ======
async function controlarBomba(accion) {
  try {
    const respuesta = await fetch(`/bomba/${accion}`);
    if (respuesta.ok) {
      console.log(`✅ Bomba ${accion === 'on' ? 'encendida' : 'apagada'}`);
      // Actualizar datos inmediatamente
      setTimeout(actualizarDatos, 500);
    }
  } catch (error) {
    console.error('Error al controlar la bomba:', error);
    alert('Error al controlar la bomba');
  }
}

// ====== CAMBIAR ESTADO DEL SENSOR ULTRASÓNICO ======
async function cambiarSensorUltrasonico() {
    const estadoActual = document.getElementById('btnSensor').dataset.estado;
    const endpoint = estadoActual === 'true' ? '/ultrasonico/off' : '/ultrasonico/on';
    
    try {
        const respuesta = await fetch(endpoint, { method: 'POST' });
        if (respuesta.ok) {
            console.log('✅ Sensor ultrasónico ' + (estadoActual === 'true' ? 'desactivado' : 'activado'));
            // Actualizar datos inmediatamente
            setTimeout(actualizarDatos, 500);
        }
    } catch (error) {
        console.error('Error al cambiar sensor ultrasónico:', error);
        alert('Error al cambiar el sensor');
    }
}

// ====== CAMBIAR MODO AUTOMÁTICO/MANUAL ======
async function cambiarModo() {
  try {
    const respuesta = await fetch('/bomba/auto');
    if (respuesta.ok) {
      console.log('✅ Cambiado a modo automático');
      // Actualizar datos inmediatamente
      setTimeout(actualizarDatos, 500);
    }
  } catch (error) {
    console.error('Error al cambiar modo:', error);
    alert('Error al cambiar modo');
  }
}

// ====== CONTROLAR SERVO MOTOR ======
async function controlarServo(accion) {
  try {
    const respuesta = await fetch(`/servo/${accion}`, { method: 'POST' });
    if (respuesta.ok) {
      console.log(`✅ Servo ${accion === 'on' ? 'encendido' : 'apagado'}`);
      alert(`Servo ${accion === 'on' ? 'encendido' : 'apagado'} correctamente`);
    }
  } catch (error) {
    console.error('Error al controlar servo:', error);
    alert('Error al controlar el servo');
  }
}

// ====== ESTILOS DINÁMICOS ADICIONALES ======
const style = document.createElement('style');
style.textContent = `
  #movimiento.activo {
    color: #2e7d32 !important;
    font-weight: bold;
    animation: parpadeo 1s infinite;
  }
  
  @keyframes parpadeo {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.5; }
  }
`;
document.head.appendChild(style);
