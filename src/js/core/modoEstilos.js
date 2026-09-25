/* =========================================================================
   BOTÓN TEMPORAL: alternar entre el diseño original (css/style.css) y el mismo
   diseño recreado con Tailwind (css/diseno-tailwind.out.css).
   Script clásico en <head>: aplica el modo guardado ANTES de pintar la página (sin parpadeo).
   ========================================================================= */
(function () {
    var CLAVE = 'djflow_modo_estilos';

    function leerModo() {
        try { return localStorage.getItem(CLAVE) === 'tailwind' ? 'tailwind' : 'css'; } catch (e) { return 'css'; }
    }

    function aplicarModo(modo) {
        var hojaCss = document.getElementById('hojaDisenoCss');
        var hojaTailwind = document.getElementById('hojaDisenoTailwind');
        // media="not all" (y no disabled): el navegador descarga igualmente la hoja inactiva y el cambio es
        // instantáneo; con disabled no la descarga hasta activarla y se ve un instante sin estilos
        if (hojaCss) hojaCss.media = (modo === 'tailwind') ? 'not all' : 'all';
        if (hojaTailwind) hojaTailwind.media = (modo === 'tailwind') ? 'all' : 'not all';
        document.documentElement.setAttribute('data-diseno', modo);
        var texto = document.getElementById('modoEstilosTexto');
        if (texto) texto.textContent = (modo === 'tailwind') ? 'Tailwind' : 'CSS';
    }

    window.cambiarModoEstilos = function () {
        var nuevo = (leerModo() === 'tailwind') ? 'css' : 'tailwind';
        try { localStorage.setItem(CLAVE, nuevo); } catch (e) {}
        aplicarModo(nuevo);
    };

    aplicarModo(leerModo());
    // El botón aún no existe al ejecutarse en <head>: actualizar su texto cuando esté el HTML
    document.addEventListener('DOMContentLoaded', function () { aplicarModo(leerModo()); });
})();
