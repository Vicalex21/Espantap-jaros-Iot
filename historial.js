// Script para visualizar historial y estadísticas

let charts = {};

// Cargar todos los datos
async function cargarDatos() {
    try {
        // Limpiar errores previos
        document.getElementById('errorContainer').innerHTML = '';
        
        // Cargar estadísticas
        await cargarEstadisticas();
        
        // Cargar lecturas para gráficas
        await cargarGraficas();
        
        // Cargar tabla de lecturas
        await cargarTablaLecturas();
        
    } catch (error) {
        mostrarError('Error cargando datos: ' + error.message);
    }
}

// Mostrar error
function mostrarError(mensaje) {
    const errorDiv = document.getElementById('errorContainer');
    errorDiv.innerHTML = `<div class="error">⚠️ ${mensaje}</div>`;
}

// Cargar estadísticas del día
async function cargarEstadisticas() {
    try {
        const response = await fetch('/api/estadisticas');
        
        if (!response.ok) {
            throw new Error('Error obteniendo estadísticas');
        }
        
        const data = await response.json();
        const stats = data.lecturas;
        const bomba = data.bomba;
        
        const container = document.getElementById('estadisticas');
        container.innerHTML = `
            <div class="stat-card">
                <h3>📊 Lecturas de Hoy</h3>
                <p class="valor">${stats.total_lecturas || 0}</p>
            </div>
            
            <div class="stat-card" style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);">
                <h3>🌡️ Temperatura Promedio</h3>
                <p class="valor">${stats.promedio_temperatura ? stats.promedio_temperatura.toFixed(1) + '°C' : 'N/A'}</p>
            </div>
            
            <div class="stat-card" style="background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%);">
                <h3>💧 Humedad Suelo Promedio</h3>
                <p class="valor">${stats.promedio_humedad ? stats.promedio_humedad.toFixed(0) : 'N/A'}</p>
            </div>
            
            <div class="stat-card" style="background: linear-gradient(135deg, #43e97b 0%, #38f9d7 100%);">
                <h3>💦 Nivel Agua Promedio</h3>
                <p class="valor">${stats.promedio_nivel_agua ? stats.promedio_nivel_agua.toFixed(0) + '%' : 'N/A'}</p>
            </div>
            
            <div class="stat-card" style="background: linear-gradient(135deg, #fa709a 0%, #fee140 100%);">
                <h3>⚡ Bomba Encendida</h3>
                <p class="valor">${bomba.total_encendidas || 0} veces</p>
            </div>
        `;
        
    } catch (error) {
        console.error('Error cargando estadísticas:', error);
        document.getElementById('estadisticas').innerHTML = 
            '<div class="loading">Error cargando estadísticas</div>';
    }
}

// Cargar gráficas
async function cargarGraficas() {
    try {
        const response = await fetch('/api/historial?limite=50');
        
        if (!response.ok) {
            throw new Error('Error obteniendo historial');
        }
        
        const lecturas = await response.json();
        
        // Invertir para mostrar cronológicamente
        lecturas.reverse();
        
        // Preparar datos
        const labels = lecturas.map(l => {
            const fecha = new Date(l.fecha_hora);
            return fecha.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
        });
        
        const temperaturas = lecturas.map(l => l.temperatura);
        const humedadAire = lecturas.map(l => l.humedad_aire);
        const humedadSuelo = lecturas.map(l => l.humedad_suelo);
        const nivelAgua = lecturas.map(l => l.porcentaje_agua);
        
        // Gráfica Temperatura y Humedad del Aire
        crearGrafica('chartTempHum', {
            labels: labels,
            datasets: [
                {
                    label: 'Temperatura (°C)',
                    data: temperaturas,
                    borderColor: 'rgb(255, 99, 132)',
                    backgroundColor: 'rgba(255, 99, 132, 0.2)',
                    yAxisID: 'y',
                },
                {
                    label: 'Humedad Aire (%)',
                    data: humedadAire,
                    borderColor: 'rgb(54, 162, 235)',
                    backgroundColor: 'rgba(54, 162, 235, 0.2)',
                    yAxisID: 'y1',
                }
            ]
        }, {
            y: { position: 'left', title: { display: true, text: 'Temperatura (°C)' } },
            y1: { position: 'right', title: { display: true, text: 'Humedad (%)' }, grid: { drawOnChartArea: false } }
        });
        
        // Gráfica Humedad del Suelo
        crearGrafica('chartSuelo', {
            labels: labels,
            datasets: [{
                label: 'Humedad del Suelo',
                data: humedadSuelo,
                borderColor: 'rgb(139, 69, 19)',
                backgroundColor: 'rgba(139, 69, 19, 0.2)',
                fill: true
            }]
        });
        
        // Gráfica Nivel de Agua
        crearGrafica('chartAgua', {
            labels: labels,
            datasets: [{
                label: 'Nivel de Agua (%)',
                data: nivelAgua,
                borderColor: 'rgb(0, 128, 255)',
                backgroundColor: 'rgba(0, 128, 255, 0.2)',
                fill: true
            }]
        });
        
        // Cargar historial de bomba para gráfica
        await cargarGraficaBomba();
        
    } catch (error) {
        console.error('Error cargando gráficas:', error);
    }
}

// Cargar gráfica de bomba
async function cargarGraficaBomba() {
    try {
        const response = await fetch('/api/bomba/historial?limite=20');
        
        if (!response.ok) return;
        
        const historial = await response.json();
        historial.reverse();
        
        const labels = historial.map(h => {
            const fecha = new Date(h.fecha_hora);
            return fecha.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
        });
        
        const estados = historial.map(h => h.estado === 'encendida' ? 1 : 0);
        
        crearGrafica('chartBomba', {
            labels: labels,
            datasets: [{
                label: 'Estado de la Bomba',
                data: estados,
                borderColor: 'rgb(75, 192, 192)',
                backgroundColor: 'rgba(75, 192, 192, 0.2)',
                stepped: true,
                fill: true
            }]
        }, null, {
            y: {
                ticks: {
                    callback: function(value) {
                        return value === 1 ? 'ON' : 'OFF';
                    }
                }
            }
        });
        
    } catch (error) {
        console.error('Error cargando gráfica de bomba:', error);
    }
}

// Función auxiliar para crear gráficas
function crearGrafica(canvasId, data, scales = null, extraOptions = {}) {
    const ctx = document.getElementById(canvasId);
    
    // Destruir gráfica anterior si existe
    if (charts[canvasId]) {
        charts[canvasId].destroy();
    }
    
    const config = {
        type: 'line',
        data: data,
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: true,
                    position: 'top'
                }
            },
            scales: scales || {
                y: {
                    beginAtZero: false
                }
            },
            ...extraOptions
        }
    };
    
    charts[canvasId] = new Chart(ctx, config);
}

// Cargar tabla de lecturas
async function cargarTablaLecturas() {
    try {
        const response = await fetch('/api/historial?limite=50');
        
        if (!response.ok) {
            throw new Error('Error obteniendo lecturas');
        }
        
        const lecturas = await response.json();
        
        const tbody = document.getElementById('tablaLecturas');
        
        if (lecturas.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6">No hay lecturas disponibles</td></tr>';
            return;
        }
        
        tbody.innerHTML = lecturas.map(l => {
            const fecha = new Date(l.fecha_hora);
            return `
                <tr>
                    <td>${fecha.toLocaleString('es-ES')}</td>
                    <td>${l.humedad_suelo}</td>
                    <td>${l.temperatura ? l.temperatura.toFixed(1) + '°C' : 'N/A'}</td>
                    <td>${l.humedad_aire ? l.humedad_aire.toFixed(1) + '%' : 'N/A'}</td>
                    <td>${l.porcentaje_agua}%</td>
                    <td>${l.distancia_ultrasonica ? l.distancia_ultrasonica + ' cm' : 'N/A'}</td>
                </tr>
            `;
        }).join('');
        
    } catch (error) {
        console.error('Error cargando tabla:', error);
        document.getElementById('tablaLecturas').innerHTML = 
            '<tr><td colspan="6">Error cargando lecturas</td></tr>';
    }
}

// Cargar datos al iniciar
document.addEventListener('DOMContentLoaded', () => {
    cargarDatos();
    
    // Actualizar cada 30 segundos
    setInterval(cargarDatos, 30000);
});
