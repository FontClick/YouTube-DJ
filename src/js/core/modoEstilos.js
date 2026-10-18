/* =========================================================================
   DISEÑO: el recreado con Tailwind (css/diseno-tailwind.out.css, el predeterminado) o el original
   (css/style.css). Se elige en la ventana de atajos de teclado (⌨️, fila «Diseño»).
   Script clásico en <head>: aplica el modo guardado ANTES de pintar la página (sin parpadeo).
   ========================================================================= */
(function () {
    var CLAVE = 'djflow_modo_estilos';

    function leerModo() {
        // Tailwind es el predeterminado: solo se usa el CSS original si se eligió expresamente
        try { return localStorage.getItem(CLAVE) === 'css' ? 'css' : 'tailwind'; } catch (e) { return 'tailwind'; }
    }

    function aplicarModo(modo) {
        var hojaCss = document.getElementById('hojaDisenoCss');
        var hojaTailwind = document.getElementById('hojaDisenoTailwind');
        // media="not all" (y no disabled): el navegador descarga igualmente la hoja inactiva y el cambio es
        // instantáneo; con disabled no la descarga hasta activarla y se ve un instante sin estilos
        if (hojaCss) hojaCss.media = (modo === 'tailwind') ? 'not all' : 'all';
        if (hojaTailwind) hojaTailwind.media = (modo === 'tailwind') ? 'all' : 'not all';
        document.documentElement.setAttribute('data-diseno', modo);
        // Botones de la ventana de atajos (si está abierta): marcar el diseño activo
        var botones = document.querySelectorAll('.js-modo-estilos');
        for (var i = 0; i < botones.length; i++) {
            botones[i].setAttribute('aria-pressed', botones[i].getAttribute('data-modo') === modo ? 'true' : 'false');
        }
    }

    window.modoEstilosActual = leerModo;

    // modo: 'tailwind' | 'css'
    window.elegirModoEstilos = function (modo) {
        modo = (modo === 'css') ? 'css' : 'tailwind';
        try { localStorage.setItem(CLAVE, modo); } catch (e) {}
        aplicarModo(modo);
    };

    aplicarModo(leerModo());
})();
