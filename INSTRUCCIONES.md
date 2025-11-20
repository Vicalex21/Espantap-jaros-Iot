# 🚀 Iniciar el Servidor Web

## Opción 1: Doble clic en el archivo BAT
1. Haz **doble clic** en `iniciar_servidor.bat`
2. Abre tu navegador en: **http://localhost:8080**

## Opción 2: Desde PowerShell
```powershell
node server.js
```

---

## 📋 Requisitos

### Si NO tienes Node.js instalado:

1. **Descarga Node.js**: https://nodejs.org
2. Instala la versión LTS (recomendada)
3. Reinicia la computadora
4. Ejecuta `iniciar_servidor.bat`

---

## ✅ Cómo Funciona

El servidor local hace de **puente** entre tu navegador y el ESP32:

```
Navegador → Servidor Local (puerto 8080) → ESP32 (10.209.109.98)
```

Esto evita los problemas de CORS que teníamos antes.

---

## 🔧 Solución de Problemas

### "Node.js no está instalado"
- Descarga e instala Node.js desde: https://nodejs.org
- Versión recomendada: LTS (Long Term Support)

### El servidor no inicia
1. Verifica que estés en la carpeta correcta
2. Abre PowerShell en esta carpeta
3. Ejecuta: `node server.js`

### No carga los datos del ESP32
1. Verifica que el ESP32 esté encendido
2. Confirma que la IP es correcta: `10.209.109.98`
3. Prueba hacer ping: `ping 10.209.109.98`
4. Verifica que estés en la misma red WiFi

### Cambiar la IP del ESP32
Edita `server.js` línea 6:
```javascript
const ESP32_IP = 'http://TU_IP_AQUI';
```

---

## 🛑 Detener el Servidor

Presiona **Ctrl + C** en la ventana del servidor
