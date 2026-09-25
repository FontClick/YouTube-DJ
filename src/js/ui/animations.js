/* =========================================================================
   ANIMACIONES DE ENTRADA (GSAP)
   Regla del plan: leves y solo de entrada. Nada en bucle ni durante las mezclas.
   ========================================================================= */

// Respeta a quien tiene activado "reducir movimiento" en su sistema
export function animacionesPermitidas() {
    if (typeof gsap === 'undefined') return false;
    return !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

// objetivo: selector CSS, elemento o lista de elementos
export function animarEntrada(objetivo, opciones) {
    if (!animacionesPermitidas()) return;
    var els = (typeof objetivo === 'string') ? document.querySelectorAll(objetivo) : objetivo;
    if (!els || (els.length === 0)) return;
    gsap.from(els, Object.assign({
        opacity: 0,
        y: 12,
        duration: 0.35,
        ease: 'power2.out',
        stagger: 0.04,
        // Solo limpiar lo que anima GSAP: otros estilos inline (p. ej. los !important de YT Music) deben quedarse
        clearProps: 'opacity,transform',
        overwrite: 'auto'
    }, opciones || {}));
}

// Entrada de los bloques principales al cambiar de vista (y al abrir la app)
export function animarEntradaVista(modo) {
    if (modo === 'ytmusic') {
        animarEntrada('#ytmLeftSidebar, #ytmRightSidebar', { stagger: 0.06 });
        // Solo los primeros elementos visibles de la cola: con listas largas no merece la pena animar todo
        var items = Array.prototype.slice.call(document.querySelectorAll('#ytmQueueList .ytm-queue-item'), 0, 12);
        animarEntrada(items, { y: 8, stagger: 0.03, delay: 0.1 });
    } else {
        animarEntrada('#cardDeckA, .cockpit-center-tower, #cardDeckB', { stagger: 0.07 });
    }
}

// Entrada de las últimas `cantidad` canciones añadidas a la cola de un deck (Clásica y Hardware)
export function animarPistasNuevasDeck(deck, cantidad) {
    if (!cantidad) return;
    ['playlistItems' + deck, 'hwPlaylistItems' + deck].forEach(function (id) {
        var cont = document.getElementById(id);
        if (!cont) return;
        var items = cont.querySelectorAll('.queue-item');
        animarEntrada(Array.prototype.slice.call(items, -cantidad), { x: -10, y: 0 });
    });
}

// Entrada de las canciones recién añadidas a la cola de YT Music.
// La cola intercala A y B, así que las nuevas no siempre quedan al final: se buscan por ID.
export function animarPistasNuevasYtm(ids) {
    if (!ids || ids.length === 0) return;
    var items = document.querySelectorAll('#ytmQueueList .ytm-queue-item');
    var nuevos = [];
    var pendientes = ids.slice();
    // Recorrer desde el final: si un vídeo ya estaba en la cola, la copia nueva es la última
    for (var i = items.length - 1; i >= 0 && pendientes.length > 0; i--) {
        var pos = pendientes.indexOf(items[i].getAttribute('data-id'));
        if (pos !== -1) {
            nuevos.unshift(items[i]);
            pendientes.splice(pos, 1);
        }
    }
    animarEntrada(nuevos, { x: 10, y: 0 });
}
