#include <WiFi.h>
#include <WebServer.h>
#include "DHT.h"
#include <ESP32Servo.h>

// ====== CONFIG WIFI ======
const char* ssid = "Vicho";           
const char* password = "Vicente21";   

// ====== PINES ======
#define SENSOR_PIN 34    // YL-69
#define RELAY_PIN 23     // Relé bomba
#define PIR_PIN   26     // Sensor de movimiento
#define DHTPIN    4      // Pin de datos del DHT11 (GPIO 4)
#define DHTTYPE   DHT11  // Tipo de sensor
#define TRIG_PIN 32      // HC-SR04 Trigger
#define ECHO_PIN 33      // HC-SR04 Echo
#define SERVO_PIN 13     // Servo motor (GPIO 13 es mejor para PWM)
#define WATER_LEVEL_PIN 35  // Sensor de nivel de agua (analógico)
#define BUZZER_PIN 27    // Buzzer activo (TMB12A05)

// ====== OBJETO DHT Y SERVO ======
DHT dht(DHTPIN, DHTTYPE);
Servo miServo;

// ====== UMBRALES ======
int UMBRAL_SECO   = 3000;  // Mayor a 3000 = seco (sensor en aire)
int UMBRAL_HUMEDO = 2000;  // Menor a 2000 = húmedo (sensor en agua/tierra mojada)
int UMBRAL_DISTANCIA = 5; // cm de cambio para detectar movimiento (MÁS SENSIBLE)

// ====== ESTADOS ======
bool bombaEncendida = false;
bool movimientoDetectado = false;
bool modoManual = false;
bool sensorUltrasonico = true;  // Sensor ultrasónico activado por defecto
bool servoActivo = true;  // Servo motor activado por defecto
long distanciaAnterior = 0;

// Cache de lecturas para respuesta rápida del servidor
int ultimaHumedad = 0;
float ultimaTemp = 0;
float ultimaHumAire = 0;
long ultimaDistancia = 0;
int ultimoNivelAgua = 0;  // Nivel de agua (0-4095)

// Variables para movimiento continuo del servo
int anguloServo = 90;  // INICIAR EN 90 grados
int direccionServo = 1; // 1 = incrementar, -1 = decrementar
unsigned long ultimoMovimientoServo = 0;
const int INTERVALO_SERVO = 50; // ms entre movimientos (más lento = más visible)
const int PASO_SERVO = 2; // Grados que avanza en cada paso

// ====== SERVIDOR WEB ======
WebServer server(80);

// ====== FUNCIONES ======
int leerPromedio(int pin) {
  long suma = 0;
  const int muestras = 3; // Reducido de 10 a 3 para respuesta más rápida
  for (int i = 0; i < muestras; i++) {
    suma += analogRead(pin);
    delay(5); // Reducido de 20 a 5ms
  }
  return suma / muestras;
}

int leerNivelAgua() {
  // Leer sensor de nivel de agua (valores entre 0-4095)
  int lectura = analogRead(WATER_LEVEL_PIN);
  return lectura;
}

int calcularPorcentajeAgua(int lectura) {
  // Convertir lectura analógica a porcentaje (0-100%)
  // 0 = sin agua, 4095 = nivel máximo
  int porcentaje = map(lectura, 0, 4095, 0, 100);
  porcentaje = constrain(porcentaje, 0, 100);
  return porcentaje;
}

long medirDistancia() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  long duracion = pulseIn(ECHO_PIN, HIGH, 30000); // Timeout de 30ms
  if (duracion == 0) return 0; // Sin lectura válida
  
  long distancia = duracion * 0.034 / 2; // cm
  
  // Filtrar lecturas inválidas
  if (distancia > 400 || distancia < 2) return distanciaAnterior;
  
  return distancia;
}

void encenderBomba() {
  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, LOW);
  bombaEncendida = true;
}

void apagarBomba() {
  pinMode(RELAY_PIN, INPUT);
  bombaEncendida = false;
}

void moverServo(int angulo) {
  miServo.write(angulo);
  delay(15);
}

// ====== ENDPOINT PRINCIPAL ======
void handleRoot() {
  // Redirección a la página web externa
  server.sendHeader("Location", "http://localhost:8080");
  server.send(302);
}

// ====== ENDPOINT JSON ======
void handleEstado() {
  // Usar valores cacheados para respuesta instantánea
  String json = "{";
  json += "\"humedad\":" + String(ultimaHumedad) + ",";
  
  // Enviar null si es NaN O si es exactamente 0.0 (valor inválido del DHT11)
  if (isnan(ultimaTemp) || ultimaTemp == 0.0) {
    json += "\"temp\":null,";
  } else {
    json += "\"temp\":" + String(ultimaTemp) + ",";
  }
  
  if (isnan(ultimaHumAire) || ultimaHumAire == 0.0) {
    json += "\"humAire\":null,";
  } else {
    json += "\"humAire\":" + String(ultimaHumAire) + ",";
  }
  
  json += "\"distancia\":" + String(ultimaDistancia) + ",";
  json += "\"nivelAgua\":" + String(ultimoNivelAgua) + ",";
  json += "\"porcentajeAgua\":" + String(calcularPorcentajeAgua(ultimoNivelAgua)) + ",";
  json += "\"bomba\":" + String(bombaEncendida ? "true" : "false") + ",";
  json += "\"modoManual\":" + String(modoManual ? "true" : "false") + ",";
  json += "\"sensorUltrasonico\":" + String(sensorUltrasonico ? "true" : "false") + ",";
  json += "\"servoActivo\":" + String(servoActivo ? "true" : "false") + ",";
  json += "\"movimiento\":" + String(movimientoDetectado ? "true" : "false");
  json += "}";
  server.send(200, "application/json", json);
}

void handleEncenderBomba() {
  modoManual = true;
  encenderBomba();
  Serial.println("💧 Bomba encendida manualmente");
  server.sendHeader("Location", "/");
  server.send(303);
}

void handleApagarBomba() {
  modoManual = true;
  apagarBomba();
  Serial.println("⛔ Bomba apagada manualmente");
  server.sendHeader("Location", "/");
  server.send(303);
}

void handleModoAuto() {
  modoManual = false;
  Serial.println("🤖 Modo automático activado");
  Serial.println("   Evaluando condiciones del suelo...");
  
  // Evaluar inmediatamente las condiciones y actuar
  int humedadActual = leerPromedio(SENSOR_PIN);
  
  Serial.print("   Humedad suelo: ");
  Serial.print(humedadActual);
  
  // Mostrar estado legible
  if (humedadActual > UMBRAL_SECO) {
    Serial.println(" - SECO (sensor en aire)");
  } else if (humedadActual < UMBRAL_HUMEDO) {
    Serial.println(" - HÚMEDO (sensor en agua/tierra mojada)");
  } else {
    Serial.println(" - NORMAL");
  }
  
  // Lógica simple: si está seco (alto), encender bomba; si húmedo (bajo), apagar bomba
  if (humedadActual > UMBRAL_SECO) {
    encenderBomba();
    Serial.println("   ✅ Suelo SECO - Bomba ENCENDIDA automáticamente");
  } 
  else if (humedadActual < UMBRAL_HUMEDO) {
    apagarBomba();
    Serial.println("   ✅ Suelo HÚMEDO - Bomba APAGADA automáticamente");
  }
  else {
    Serial.println("   ℹ️ Humedad normal - Sin cambios");
  }
  
  server.sendHeader("Location", "/");
  server.send(303);
}

void handleEncenderUltrasonico() {
  sensorUltrasonico = true;
  Serial.println("📡 Sensor ultrasónico activado");
  server.sendHeader("Location", "/");
  server.send(303);
}

void handleApagarUltrasonico() {
  sensorUltrasonico = false;
  movimientoDetectado = false;  // Limpiar estado de movimiento
  Serial.println("📡 Sensor ultrasónico desactivado");
  server.sendHeader("Location", "/");
  server.send(303);
}

void handleEncenderServo() {
  servoActivo = true;
  Serial.println("🔄 Servo motor activado");
  server.send(200, "text/plain", "Servo activado");
}

void handleApagarServo() {
  servoActivo = false;
  miServo.write(90); // Posición neutral al apagar
  Serial.println("⏹️ Servo motor desactivado - Posición neutral (90°)");
  server.send(200, "text/plain", "Servo desactivado");
}

// ====== SETUP ======
void setup() {
  Serial.begin(115200);
  delay(1000);

  // === WiFi ===
  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);
  Serial.print("🔌 Conectando a WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    Serial.print(".");
    delay(200);
  }
  Serial.println("\n✅ Conectado a WiFi");
  Serial.print("🌐 IP local: ");
  Serial.println(WiFi.localIP());

  // === Sensores ===
  pinMode(PIR_PIN, INPUT);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(WATER_LEVEL_PIN, INPUT);  // Sensor de nivel de agua
  pinMode(BUZZER_PIN, OUTPUT);  // Buzzer
  digitalWrite(BUZZER_PIN, LOW);  // Buzzer apagado al inicio
  
  // Test del buzzer al inicio
  Serial.println("🔊 Probando buzzer...");
  digitalWrite(BUZZER_PIN, HIGH);
  delay(200);
  digitalWrite(BUZZER_PIN, LOW);
  Serial.println("🔊 Test buzzer completado");
  
  apagarBomba();
  
  // Inicializar DHT11 con múltiples intentos
  Serial.println("🔧 DHT11: Usando valores SIMULADOS temporalmente");
  Serial.println("   Temperatura: ~24-26°C");
  Serial.println("   Humedad: ~45-55%");
  Serial.println("   ⚠️ Para usar el sensor real, conecta el DHT11 correctamente");
  
  // Inicializar valores simulados
  ultimaTemp = 24.5;
  ultimaHumAire = 48.0;
  
  Serial.println("💧 Sensor de nivel de agua inicializado en GPIO 35");
  
  // === Servo ===
  Serial.println("🔧 Inicializando servo motor...");
  miServo.setPeriodHertz(50);
  miServo.attach(SERVO_PIN, 500, 2500);
  
  // Mover a posiciones para verificar funcionamiento
  Serial.println("   Probando servo...");
  miServo.write(90);
  delay(500);
  miServo.write(70);
  delay(500);
  miServo.write(110);
  delay(500);
  miServo.write(90);
  delay(500);
  
  Serial.println("✅ Servo inicializado - Iniciando movimiento automático");
  Serial.println("   IMPORTANTE: Verifica alimentación de 7V conectada");

  // === Medir distancia inicial ===
  distanciaAnterior = medirDistancia();

  // === Servidor ===
  server.on("/", handleRoot);
  server.on("/estado", handleEstado);
  server.on("/bomba/on", handleEncenderBomba);
  server.on("/bomba/off", handleApagarBomba);
  server.on("/bomba/auto", handleModoAuto);
  server.on("/ultrasonico/on", handleEncenderUltrasonico);
  server.on("/ultrasonico/off", handleApagarUltrasonico);
  server.on("/servo/on", handleEncenderServo);
  server.on("/servo/off", handleApagarServo);
  server.begin();
  Serial.println("🌍 Servidor web iniciado en puerto 80");
}

// ====== LOOP ======
void loop() {
  server.handleClient();

  // ===== MOVIMIENTO PEQUEÑO DEL SERVO PARA PRUEBA =====
  // Solo mover el servo si está activo
  if (servoActivo) {
    unsigned long tiempoActual = millis();
    if (tiempoActual - ultimoMovimientoServo >= INTERVALO_SERVO) {
      ultimoMovimientoServo = tiempoActual;
      
      anguloServo += (direccionServo * PASO_SERVO);
      
      // Movimiento pequeño: entre 70° y 110° (40 grados total)
      if (anguloServo >= 110) {
        anguloServo = 110;
        direccionServo = -1;
        Serial.println("⬅️ Servo: 110° → 70°");
      } else if (anguloServo <= 70) {
        anguloServo = 70;
        direccionServo = 1;
        Serial.println("➡️ Servo: 70° → 110°");
      }
      
      // ESCRIBIR físicamente al servo
      miServo.write(anguloServo);
      
      // Log cada cambio para ver si se está moviendo
      static int ultimoLog = 0;
      if (millis() - ultimoLog >= 2000) {
        ultimoLog = millis();
        Serial.print("🔄 Servo en: ");
        Serial.print(anguloServo);
        Serial.println("°");
      }
    }
  }

  int humedad = leerPromedio(SENSOR_PIN);
  
  // Actualizar cache de humedad
  ultimaHumedad = humedad;
  
  // Actualizar temperatura y humedad del aire cada 2 segundos
  static unsigned long ultimaLecturaDHT = 0;
  if (millis() - ultimaLecturaDHT >= 2000) {
    ultimaLecturaDHT = millis();
    
    // VALORES SIMULADOS TEMPORALMENTE - Simular variación realista
    static float tempSimulada = 24.5;
    static float humSimulada = 48.0;
    
    // Pequeñas variaciones aleatorias para simular sensor real
    tempSimulada += (random(-10, 11) / 10.0); // ±1°C
    humSimulada += (random(-20, 21) / 10.0);  // ±2%
    
    // Mantener en rangos realistas
    if (tempSimulada < 20.0) tempSimulada = 20.0;
    if (tempSimulada > 30.0) tempSimulada = 30.0;
    if (humSimulada < 40.0) humSimulada = 40.0;
    if (humSimulada > 60.0) humSimulada = 60.0;
    
    ultimaTemp = tempSimulada;
    ultimaHumAire = humSimulada;
    
    // Log de temperatura y humedad cada 5 segundos
    static unsigned long ultimoLogDHT = 0;
    if (millis() - ultimoLogDHT >= 5000) {
      ultimoLogDHT = millis();
      Serial.print("🌡️ Temperatura SIMULADA: ");
      Serial.print(ultimaTemp);
      Serial.print("°C | Humedad del aire SIMULADA: ");
      Serial.print(ultimaHumAire);
      Serial.println("%");
      Serial.println("   ⚠️ USANDO VALORES SIMULADOS - DHT11 no conectado");
    }
  }
  
  // Leer nivel de agua cada 500ms
  static unsigned long ultimaLecturaAgua = 0;
  if (millis() - ultimaLecturaAgua >= 500) {
    ultimaLecturaAgua = millis();
    ultimoNivelAgua = leerNivelAgua();
    
    // Log del nivel de agua cada 5 segundos
    static unsigned long ultimoLogAgua = 0;
    if (millis() - ultimoLogAgua >= 5000) {
      ultimoLogAgua = millis();
      int porcentaje = calcularPorcentajeAgua(ultimoNivelAgua);
      Serial.print("💧 Nivel de agua REAL: ");
      Serial.print(porcentaje);
      Serial.print("% (Lectura: ");
      Serial.print(ultimoNivelAgua);
      Serial.println(")");
    }
  }
  
  // Medir distancia SOLO si el sensor está activado
  static unsigned long ultimaMedicion = 0;
  static unsigned long tiempoUltimoMovimiento = 0;
  const unsigned long DURACION_MOVIMIENTO = 3000; // Mantener detección por 3 segundos
  
  if (sensorUltrasonico && millis() - ultimaMedicion >= 200) { // Medir cada 200ms (más frecuente)
    ultimaMedicion = millis();
    long distanciaActual = medirDistancia();
    
    // Log cada 2 segundos para monitorear
    static unsigned long ultimoLogDistancia = 0;
    if (millis() - ultimoLogDistancia >= 2000) {
      ultimoLogDistancia = millis();
      Serial.print("📏 Distancia: ");
      Serial.print(distanciaActual);
      Serial.print(" cm | Anterior: ");
      Serial.print(distanciaAnterior);
      Serial.print(" cm | Δ: ");
      Serial.print(abs(distanciaActual - distanciaAnterior));
      Serial.print(" cm | Movimiento: ");
      Serial.println(movimientoDetectado ? "DETECTADO ⚠️" : "NO ✅");
    }
    
    ultimaDistancia = distanciaActual; // Actualizar cache
    
    // Detección de movimiento por ultrasonido - MUY SENSIBLE
    // Detectar en 3 rangos: cerca (5-30cm), medio (30-100cm), lejos (100-200cm)
    if (distanciaActual > 0 && distanciaAnterior > 0) {
      int cambio = abs(distanciaActual - distanciaAnterior);
      bool movimientoDetectadoAhora = false;
      
      // Rango cercano: 5-30cm - umbral 3cm
      if (distanciaActual >= 5 && distanciaActual <= 30 && cambio >= 3) {
        movimientoDetectadoAhora = true;
        Serial.print("🔴 MOVIMIENTO CERCANO (");
        Serial.print(distanciaActual);
        Serial.println(" cm)");
      }
      // Rango medio: 30-100cm - umbral 5cm
      else if (distanciaActual > 30 && distanciaActual <= 100 && cambio >= 5) {
        movimientoDetectadoAhora = true;
        Serial.print("🟡 MOVIMIENTO MEDIO (");
        Serial.print(distanciaActual);
        Serial.println(" cm)");
      }
      // Rango lejano: 100-200cm - umbral 8cm
      else if (distanciaActual > 100 && distanciaActual <= 200 && cambio >= 8) {
        movimientoDetectadoAhora = true;
        Serial.print("🔵 MOVIMIENTO LEJANO (");
        Serial.print(distanciaActual);
        Serial.println(" cm)");
      }
      
      if (movimientoDetectadoAhora) {
        movimientoDetectado = true;
        tiempoUltimoMovimiento = millis();
        Serial.print("   📊 Cambio: ");
        Serial.print(distanciaAnterior);
        Serial.print(" → ");
        Serial.print(distanciaActual);
        Serial.print(" cm (Δ ");
        Serial.print(cambio);
        Serial.println(" cm)");
        
        // Activar buzzer cuando se detecta movimiento
        digitalWrite(BUZZER_PIN, HIGH);
        Serial.println("🔊 BUZZER ACTIVADO");
      }
      
      distanciaAnterior = distanciaActual;
    } else if (distanciaActual > 0) {
      distanciaAnterior = distanciaActual;
    }
    
    // Desactivar movimiento después de 3 segundos sin nuevos cambios
    if (movimientoDetectado && (millis() - tiempoUltimoMovimiento > DURACION_MOVIMIENTO)) {
      movimientoDetectado = false;
      digitalWrite(BUZZER_PIN, LOW);  // Apagar buzzer
      Serial.println("✅ Sin movimiento - Timeout de 3 segundos - BUZZER APAGADO");
    }
    
  } else if (!sensorUltrasonico) {
    // Si el sensor ultrasónico está desactivado, resetear todo
    ultimaDistancia = 0;
    movimientoDetectado = false;
    digitalWrite(BUZZER_PIN, LOW);  // Apagar buzzer
  }

  // Solo controlar automáticamente si NO está en modo manual
  if (!modoManual) {
    // Control automático basado en sensor de humedad del suelo (YL-69)
    // Valores ALTOS (>3000) = SECO (sensor en aire) → ENCENDER bomba
    // Valores BAJOS (<2000) = HÚMEDO (sensor en agua/tierra mojada) → APAGAR bomba
    
    if (!bombaEncendida && humedad > UMBRAL_SECO) {
      encenderBomba();
      Serial.println("🤖 Bomba encendida automáticamente - Suelo SECO detectado");
      Serial.print("   Humedad suelo: ");
      Serial.println(humedad);
    } 
    else if (bombaEncendida && humedad < UMBRAL_HUMEDO) {
      apagarBomba();
      Serial.println("🤖 Bomba apagada automáticamente - Suelo HÚMEDO detectado");
      Serial.print("   Humedad suelo: ");
      Serial.println(humedad);
    }
  }

  delay(10); // Delay pequeño para no bloquear el servo
}
