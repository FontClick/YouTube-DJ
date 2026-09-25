/* =========================================================================
   NOTIFICACIÓN TOAST FLOTANTE VISUAL (YOUTUBE MUSIC FEEDBACK)
   ========================================================================= */
export function mostrarNotificacionFeedback(mensaje) {
    notificar(mensaje, 'info');
}
/* =========================================================================
   NOTIFICACIONES (Toastify) Y CONFIRMACIONES (SweetAlert2)
   Regla del plan: SweetAlert2 solo para confirmaciones; el resto con Toastify.
   ========================================================================= */

var ultimoToast = null; // Solo un aviso visible a la vez: uno nuevo reemplaza al anterior

// tipo: 'info' | 'exito' | 'error' | 'aviso'
export function notificar(mensaje, tipo) {
    if (!mensaje) return;
    var colores = {
        info:  'linear-gradient(135deg, #2b2b2b, #1c1c1c)',
        exito: 'linear-gradient(135deg, #00b35f, #00e676)',
        error: 'linear-gradient(135deg, #c62828, #ff5252)',
        aviso: 'linear-gradient(135deg, #ef6c00, #ffb300)'
    };
    if (typeof Toastify !== 'function') {
        console.log('[Aviso]', mensaje);
        return;
    }
    if (ultimoToast) {
        try { ultimoToast.hideToast(); } catch (e) {}
    }
    ultimoToast = Toastify({
        text: mensaje,
        duration: 2600,
        gravity: 'bottom',
        position: 'center',
        stopOnFocus: true,
        offset: { y: 70 }, // no tapar la barra inferior de YT Music
        className: 'djflow-toast djflow-toast-' + (tipo || 'info'),
        style: { background: colores[tipo] || colores.info }
    }).showToast();
}

// Devuelve una Promise<boolean>. true = el usuario confirmó.
export function confirmar(titulo, texto, textoBoton) {
    if (typeof Swal === 'undefined') {
        return Promise.resolve(window.confirm(titulo + (texto ? '\n\n' + texto : '')));
    }
    return Swal.fire({
        title: titulo,
        text: texto || '',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: textoBoton || 'Sí, continuar',
        cancelButtonText: 'Cancelar',
        reverseButtons: true,
        focusCancel: true,
        background: '#1c1c1c',
        color: '#ffffff',
        confirmButtonColor: '#ff5252',
        cancelButtonColor: '#3a3a3a'
    }).then(function (r) { return r.isConfirmed === true; });
}
