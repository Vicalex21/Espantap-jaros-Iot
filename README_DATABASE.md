# 🌿 Sistema de Riego Inteligente ESP32 con Base de Datos

Sistema completo de monitoreo y control de riego con ESP32, sensores múltiples y **almacenamiento histórico en MySQL**.

## 📋 Características

### Sensores Integrados
- **YL-69**: Sensor de humedad del suelo (analógico GPIO 34)
- **DHT11**: Temperatura y humedad del aire (GPIO 4) - *Actualmente simulado*
- **HC-SR04**: Sensor ultrasónico de distancia/movimiento (Trig: GPIO 32, Echo: GPIO 33)
- **PIR**: Sensor de movimiento infrarrojo (GPIO 26)
- **Sensor de Nivel de Agua**: Analógico (GPIO 35)

### Actuadores
- **Relé Bomba de Agua**: GPIO 23
- **Servo Motor**: GPIO 13 (deshabilitado - requiere fuente externa 5V)

### Funcionalidades
✅ Control manual/automático de bomba de agua  
✅ Monitoreo en tiempo real de todos los sensores  
✅ Interfaz web responsive  
✅ **Base de datos MySQL con historial completo**  
✅ **Gráficas y estadísticas interactivas**  
✅ Detección de movimiento por ultrasonido  
✅ Sistema automático de riego basado en humedad del suelo  

---

## 🗄️ Base de Datos MySQL

### Estructura de Tablas

#### `lecturas_sensores`
Almacena todas las lecturas de sensores cada 30 segundos.

#### `historial_bomba`
Registra cada cambio de estado de la bomba (encendida/apagada, manual/automático).

#### `eventos_sistema`
Log de eventos importantes del sistema.

### Vistas SQL
- **`resumen_diario`**: Estadísticas agregadas por día
- **`uso_bomba_diario`**: Tiempo de uso de bomba por día

---

## 🚀 Instalación Rápida

### 1. Configurar Base de Datos
1. Iniciar XAMPP/WAMP (MySQL)
2. Abrir phpMyAdmin: `http://localhost/phpmyadmin`
3. Importar `database.sql`

### 2. Instalar Dependencias
```bash
npm install mysql2
```

### 3. Configurar Conexión en server.js
```javascript
const dbConfig = {
  host: 'localhost',
  user: 'root',           // Usuario MySQL
  password: '',           // Contraseña MySQL
  database: 'esp32_riego'
};
```

### 4. Iniciar Servidor
```bash
node server.js
```

### 5. Acceder al Sistema
- **Control**: `http://localhost:8080`
- **Historial**: `http://localhost:8080/historial.html`

---

## 🌐 API Endpoints

### Historial y Estadísticas (NUEVOS)
```
GET /api/historial?limite=100        # Últimas lecturas
GET /api/bomba/historial?limite=100  # Historial de bomba
GET /api/estadisticas                # Estadísticas del día
GET /api/resumen-diario?dias=7       # Resumen semanal
```

---

## 📊 Página de Historial

Accede a `http://localhost:8080/historial.html` para ver:

- 📊 **Estadísticas del día** (lecturas totales, promedios)
- 📈 **Gráficas interactivas** (temperatura, humedad, nivel agua, bomba)
- 📋 **Tabla de últimas 50 lecturas**
- 🔄 **Actualización automática cada 30 segundos**

---

## ⚙️ Funcionamiento del Sistema

### Modo Automático
```
Sensor en AIRE (>3000) → Bomba ENCENDIDA
Sensor en AGUA (<2000) → Bomba APAGADA
```

El sensor YL-69 mide humedad inversamente:
- **Valores ALTOS**: Seco
- **Valores BAJOS**: Húmedo

### Almacenamiento
- ✅ **Lecturas**: Cada 30 segundos en `lecturas_sensores`
- ✅ **Cambios de bomba**: Inmediato en `historial_bomba`
- ✅ **Eventos**: Log automático en `eventos_sistema`

---

## 📝 Para Presentación

### Capturas Recomendadas
1. Interfaz principal con datos en tiempo real
2. **Página de historial con gráficas** ⭐
3. **phpMyAdmin mostrando tablas con datos** ⭐
4. Monitor Serial del ESP32
5. Gráfica de varios días

### Consultas SQL de Ejemplo
```sql
-- Ver últimas 10 lecturas
SELECT * FROM lecturas_sensores 
ORDER BY fecha_hora DESC LIMIT 10;

-- Estadísticas del día
SELECT AVG(temperatura), AVG(humedad_suelo)
FROM lecturas_sensores
WHERE DATE(fecha_hora) = CURDATE();
```

---

## 👤 Autor
Vicente - Sistema de Riego Inteligente ESP32

**¡Sistema con base de datos listo para presentación!** 🎉
