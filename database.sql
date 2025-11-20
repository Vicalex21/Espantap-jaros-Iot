-- Base de datos para sistema de riego ESP32
-- Ejecutar este script en phpMyAdmin

CREATE DATABASE IF NOT EXISTS esp32_riego CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE esp32_riego;

-- Tabla principal de lecturas de sensores
CREATE TABLE IF NOT EXISTS lecturas_sensores (
    id INT AUTO_INCREMENT PRIMARY KEY,
    fecha_hora DATETIME DEFAULT CURRENT_TIMESTAMP,
    humedad_suelo INT NOT NULL COMMENT 'Sensor YL-69 (0-4095)',
    temperatura FLOAT NULL COMMENT 'DHT11 en °C',
    humedad_aire FLOAT NULL COMMENT 'DHT11 en %',
    distancia_ultrasonica INT NULL COMMENT 'HC-SR04 en cm',
    nivel_agua INT NOT NULL COMMENT 'Sensor analógico (0-4095)',
    porcentaje_agua INT NOT NULL COMMENT 'Nivel de agua en %',
    INDEX idx_fecha (fecha_hora)
) ENGINE=InnoDB;

-- Tabla de estados de la bomba
CREATE TABLE IF NOT EXISTS historial_bomba (
    id INT AUTO_INCREMENT PRIMARY KEY,
    fecha_hora DATETIME DEFAULT CURRENT_TIMESTAMP,
    estado ENUM('encendida', 'apagada') NOT NULL,
    modo ENUM('manual', 'automatico') NOT NULL,
    humedad_suelo INT NULL COMMENT 'Humedad del suelo al momento del cambio',
    INDEX idx_fecha (fecha_hora)
) ENGINE=InnoDB;

-- Tabla de detección de movimiento
CREATE TABLE IF NOT EXISTS deteccion_movimiento (
    id INT AUTO_INCREMENT PRIMARY KEY,
    fecha_hora DATETIME DEFAULT CURRENT_TIMESTAMP,
    tipo_sensor ENUM('PIR', 'ultrasonico') NOT NULL,
    detectado BOOLEAN NOT NULL,
    distancia_previa INT NULL COMMENT 'Solo para ultrasónico',
    distancia_actual INT NULL COMMENT 'Solo para ultrasónico',
    INDEX idx_fecha (fecha_hora)
) ENGINE=InnoDB;

-- Tabla de eventos del sistema
CREATE TABLE IF NOT EXISTS eventos_sistema (
    id INT AUTO_INCREMENT PRIMARY KEY,
    fecha_hora DATETIME DEFAULT CURRENT_TIMESTAMP,
    tipo_evento VARCHAR(50) NOT NULL,
    descripcion TEXT NOT NULL,
    nivel ENUM('info', 'warning', 'error') DEFAULT 'info',
    INDEX idx_fecha (fecha_hora),
    INDEX idx_tipo (tipo_evento)
) ENGINE=InnoDB;

-- Vista para resumen diario
CREATE OR REPLACE VIEW resumen_diario AS
SELECT 
    DATE(fecha_hora) as fecha,
    AVG(humedad_suelo) as promedio_humedad_suelo,
    MIN(humedad_suelo) as min_humedad_suelo,
    MAX(humedad_suelo) as max_humedad_suelo,
    AVG(temperatura) as promedio_temperatura,
    AVG(humedad_aire) as promedio_humedad_aire,
    AVG(porcentaje_agua) as promedio_nivel_agua,
    COUNT(*) as total_lecturas
FROM lecturas_sensores
GROUP BY DATE(fecha_hora)
ORDER BY fecha DESC;

-- Vista para tiempo de uso de la bomba por día
CREATE OR REPLACE VIEW uso_bomba_diario AS
SELECT 
    DATE(h1.fecha_hora) as fecha,
    SUM(TIMESTAMPDIFF(SECOND, h1.fecha_hora, IFNULL(h2.fecha_hora, NOW()))) / 60 as minutos_encendida,
    COUNT(*) as veces_encendida
FROM historial_bomba h1
LEFT JOIN historial_bomba h2 ON h2.id = (
    SELECT MIN(id) FROM historial_bomba 
    WHERE id > h1.id AND estado = 'apagada'
)
WHERE h1.estado = 'encendida'
GROUP BY DATE(h1.fecha_hora)
ORDER BY fecha DESC;

-- Insertar evento inicial
INSERT INTO eventos_sistema (tipo_evento, descripcion, nivel) 
VALUES ('inicializacion', 'Base de datos creada e inicializada correctamente', 'info');
