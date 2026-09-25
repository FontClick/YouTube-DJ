/* =========================================================================
   PWA: service worker, botón "Instalar app" y avisos de conexión
   ========================================================================= */
import { store } from './store.js';
import { notificar } from '../ui/notifications.js';
import { cambiarModoVista } from '../ui/views.js';

var eventoInstalacion = null; // Evento beforeinstallprompt guardado para lanzarlo desde nuestro botón

export function registrarServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return; // p. ej. file://
    navigator.serviceWorker.register('sw.js')
        .then(function () { return navigator.serviceWorker.ready; })
        .then(function (registro) {
            // Guardar para uso sin conexión los archivos propios que ha cargado esta página (módulos JS
            // incluidos) y las librerías de CDN: así el service worker no necesita una lista mantenida a mano
            var hostsLibrerias = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];
            var urls = performance.getEntriesByType('resource')
                .map(function (e) { return e.name; })
                .filter(function (u) {
                    try {
                        var h = new URL(u);
                        return h.origin === location.origin || hostsLibrerias.indexOf(h.hostname) !== -1;
                    } catch (e) { return false; }
                });
            urls.push(location.href.split('#')[0]);
            if (registro.active) registro.active.postMessage({ tipo: 'guardar', urls: urls });
        })
        .catch(function (e) {
            console.warn('No se pudo registrar el service worker:', e);
        });
}

export function mostrarBotonesInstalar(visible) {
    var botones = document.querySelectorAll('.js-btn-instalar');
    for (var i = 0; i < botones.length; i++) {
        // Se intercambian: tw:hidden y tw:inline-flex a la vez chocan (ambas fijan display)
        botones[i].classList.toggle('tw:hidden', !visible);
        botones[i].classList.toggle('tw:inline-flex', visible);
    }
}

export function instalarApp() {
    if (!eventoInstalacion) return;
    eventoInstalacion.prompt();
    eventoInstalacion.userChoice.then(function () {
        eventoInstalacion = null;
        mostrarBotonesInstalar(false);
    });
}

function avisarSinConexion() {
    notificar('📡 Sin conexión: la interfaz funciona, pero YouTube necesita internet para reproducir.', 'aviso');
}

// El navegador indica que la app se puede instalar: mostrar nuestro botón en lugar de su aviso
window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    eventoInstalacion = e;
    mostrarBotonesInstalar(true);
});

window.addEventListener('appinstalled', function () {
    eventoInstalacion = null;
    mostrarBotonesInstalar(false);
    notificar('✅ DjFlow Studio instalado', 'exito');
});

window.addEventListener('offline', avisarSinConexion);
window.addEventListener('online', function () {
    notificar('✅ Conexión recuperada', 'exito');
});

// Sin internet la API de YouTube nunca avisa de que está lista, y es ella quien aplica la vista guardada:
// en ese caso se aplica aquí para que la cola restaurada se vea en su vista
function aplicarVistaSinYouTube() {
    if (store.isApiReady) return;
    cambiarModoVista(localStorage.getItem('djflow_view_mode') || 'classic');
}

document.addEventListener('DOMContentLoaded', function () {
    if (!navigator.onLine) {
        avisarSinConexion();
        aplicarVistaSinYouTube();
        return;
    }
    // navigator.onLine no es fiable (puede decir "conectado" sin internet): si YouTube no responde, lo mismo
    setTimeout(function () {
        if (store.isApiReady) return;
        notificar('📡 YouTube no responde: revisa tu conexión. La interfaz funciona, pero no se puede reproducir.', 'aviso');
        aplicarVistaSinYouTube();
    }, 6000);
});

window.addEventListener('load', registrarServiceWorker);
