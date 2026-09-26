/* =========================================================================
   BÚSQUEDA EN YOUTUBE: panel de resultados y botón "Iniciar sesión con Google"
   - Se busca al escribir texto (no un enlace) en cualquiera de los campos de añadir pistas.
   - Sin sesión, la primera búsqueda abre la ventana de Google (va en el mismo Enter/clic).
   - En YT Music los resultados van a la cola; en Clásica/Hardware, al DECK A o B.
   ========================================================================= */
import { store } from '../core/store.js';
import { confirmar, notificar } from './notifications.js';
import { agregarPistasADeck } from './playlist.js';
import { ytmAgregarPistasACola } from './ytmusic.js';
import { escaparHtml } from '../utils/helpers.js';
import {
    alCambiarSesionGoogle,
    cerrarSesionGoogleSilencioso,
    haySesionGoogle,
    invalidarTokenGoogle,
    mensajeErrorSesion,
    obtenerTokenGoogle,
    perfilGoogle
} from '../youtube/googleAuth.js';
import { buscarVideosYoutube } from '../youtube/busquedaYoutube.js';

var resultados = [];
var textoActual = '';
var numeroPeticion = 0; // descarta respuestas de búsquedas anteriores si el usuario busca otra vez

function panel() {
    return document.getElementById('panelBusqueda');
}

export function busquedaAbierta() {
    var p = panel();
    return !!p && !p.classList.contains('tw:hidden');
}

function abrirPanel(texto) {
    var p = panel();
    if (!p) return;
    var input = document.getElementById('panelBusquedaInput');
    if (input) input.value = texto;
    if (!busquedaAbierta()) {
        p.classList.remove('tw:hidden');
        p.classList.add('tw:flex');
        var caja = document.getElementById('panelBusquedaCaja');
        if (caja) caja.focus({ preventScroll: true });
    }
}

export function cerrarBusqueda() {
    var p = panel();
    if (!p) return;
    p.classList.add('tw:hidden');
    p.classList.remove('tw:flex');
    numeroPeticion++; // una respuesta que llegue tarde ya no reabre nada
}

function pintarMensaje(icono, titulo, texto, botonHtml) {
    var lista = document.getElementById('panelBusquedaLista');
    if (!lista) return;
    lista.innerHTML = `
        <div class="tw:flex tw:flex-col tw:items-center tw:gap-2 tw:px-6 tw:py-10 tw:text-center">
            <div class="tw:text-4xl tw:opacity-60">${icono}</div>
            <strong class="tw:text-sm tw:text-main">${escaparHtml(titulo)}</strong>
            ${texto ? `<p class="tw:m-0 tw:max-w-sm tw:text-xs tw:leading-relaxed tw:text-muted">${escaparHtml(texto)}</p>` : ''}
            ${botonHtml || ''}
        </div>`;
}

var CLASE_BOTON_REINTENTAR = 'tw:mt-2 tw:rounded-full tw:border tw:border-cyan-primary/60 tw:bg-cyan-primary/10 tw:px-4 tw:py-1.5 tw:font-sans tw:text-xs tw:font-bold tw:text-cyan-primary tw:cursor-pointer tw:transition-colors tw:hover:bg-cyan-primary/25';

function botonReintentar(texto) {
    return `<button type="button" class="${CLASE_BOTON_REINTENTAR}" onclick="reintentarBusqueda()">${escaparHtml(texto)}</button>`;
}

function botonesDestino(i) {
    var base = 'tw:rounded-lg tw:border tw:px-2.5 tw:py-1.5 tw:font-sans tw:text-xs tw:font-bold tw:cursor-pointer tw:transition-colors tw:whitespace-nowrap';
    if (store.currentStudioViewMode === 'ytmusic') {
        return `<button type="button" class="${base} tw:border-white/20 tw:bg-white/5 tw:text-main tw:hover:bg-white/15" onclick="agregarResultadoBusqueda(${i}, 'cola', this)" title="Añadir a la cola">+ Cola</button>`;
    }
    return `
        <button type="button" class="${base} tw:border-cyan-primary/50 tw:bg-cyan-primary/10 tw:text-cyan-primary tw:hover:bg-cyan-primary/25" onclick="agregarResultadoBusqueda(${i}, 'A', this)" title="Añadir al DECK A">+ A</button>
        <button type="button" class="${base} tw:border-magenta-primary/50 tw:bg-magenta-primary/10 tw:text-magenta-primary tw:hover:bg-magenta-primary/25" onclick="agregarResultadoBusqueda(${i}, 'B', this)" title="Añadir al DECK B">+ B</button>`;
}

function pintarResultados() {
    var lista = document.getElementById('panelBusquedaLista');
    if (!lista) return;
    if (resultados.length === 0) {
        pintarMensaje('🔍', 'Sin resultados', 'No hay vídeos que se puedan reproducir aquí para "' + textoActual + '". Prueba con otras palabras.');
        return;
    }
    var html = '';
    resultados.forEach(function (r, i) {
        var titulo = escaparHtml(r.title);
        html += `
            <li class="tw:flex tw:items-center tw:gap-3 tw:rounded-lg tw:px-2 tw:py-1.5 tw:hover:bg-white/5">
                <img class="tw:h-[45px] tw:w-20 tw:shrink-0 tw:rounded-md tw:object-cover tw:bg-black tw:max-sm:h-9 tw:max-sm:w-16" src="${escaparHtml(r.thumbnail)}" alt="" loading="lazy"
                     onerror="this.onerror=null; this.src='https://img.youtube.com/vi/${r.id}/mqdefault.jpg'" />
                <div class="tw:min-w-0 tw:flex-1">
                    <div class="tw:truncate tw:text-[13px] tw:font-semibold tw:text-main" title="${titulo}">${titulo}</div>
                    <div class="tw:truncate tw:text-[11px] tw:text-muted">${escaparHtml(r.author)} · <span class="tw:font-mono">${escaparHtml(r.duration)}</span></div>
                </div>
                <div class="tw:flex tw:shrink-0 tw:gap-1.5">${botonesDestino(i)}</div>
            </li>`;
    });
    lista.innerHTML = '<ul class="tw:m-0 tw:flex tw:list-none tw:flex-col tw:gap-0.5 tw:p-2">' + html + '</ul>';
    lista.scrollTop = 0;
}

// Llamarla dentro de un Enter o un clic: si no hay sesión, abre la ventana de Google en ese momento
export function buscarEnYoutube(texto) {
    texto = String(texto || '').trim();
    if (!texto) return;
    textoActual = texto;
    abrirPanel(texto);
    var peticion = ++numeroPeticion;
    var conSesion = haySesionGoogle();
    pintarMensaje('⏳', conSesion ? 'Buscando en YouTube…' : 'Inicia sesión con Google para buscar',
        conSesion ? '' : 'Se ha abierto la ventana de Google. Solo pedimos permiso para ver (no modificar) tu cuenta de YouTube.');

    obtenerTokenGoogle()
        .then(function (token) {
            if (peticion !== numeroPeticion) return null;
            pintarMensaje('⏳', 'Buscando en YouTube…', '');
            return buscarVideosYoutube(texto, token);
        })
        .then(function (lista) {
            if (!lista || peticion !== numeroPeticion) return;
            resultados = lista;
            pintarResultados();
        })
        .catch(function (err) {
            if (peticion !== numeroPeticion) return;
            mostrarErrorBusqueda(err);
        });
}

function mostrarErrorBusqueda(err) {
    var codigo = err && err.codigo;
    if (codigo === 'sesion_caducada') {
        invalidarTokenGoogle();
        pintarMensaje('🔑', 'Tu sesión de Google caducó', 'Vuelve a entrar para seguir buscando.', botonReintentar('Iniciar sesión y buscar'));
    } else if (codigo === 'cuota_agotada') {
        pintarMensaje('⛽', 'Se acabaron las búsquedas de hoy',
            'YouTube permite unas 100 búsquedas al día para toda la app. Se renueva a medianoche (hora del Pacífico). Mientras tanto puedes pegar enlaces de YouTube.');
    } else if (codigo === 'sin_permiso') {
        pintarMensaje('🚫', 'YouTube no permitió la búsqueda', err.message, botonReintentar('Reintentar'));
    } else if (codigo === 'red') {
        pintarMensaje('📡', 'Sin conexión', 'No se pudo contactar con YouTube. Revisa tu conexión.', botonReintentar('Reintentar'));
    } else if (codigo === 'api') {
        pintarMensaje('⚠️', 'Error de YouTube', err.message, botonReintentar('Reintentar'));
    } else {
        // Errores de la ventana de Google (cerrada, bloqueada, permiso sin marcar...)
        var msg = mensajeErrorSesion(err);
        pintarMensaje('🔑', 'No se inició sesión', msg || 'Para buscar en YouTube hay que iniciar sesión con Google.', botonReintentar('Iniciar sesión con Google'));
    }
}

export function reintentarBusqueda() {
    buscarEnYoutube(textoActual);
}

export function buscarDesdePanel(event) {
    if (event) event.preventDefault();
    var input = document.getElementById('panelBusquedaInput');
    if (input) buscarEnYoutube(input.value);
}

// destino: 'cola' (YT Music), 'A' o 'B'
export function agregarResultadoBusqueda(i, destino, boton) {
    var r = resultados[i];
    if (!r) return;
    var pista = { id: r.id, title: r.title, author: r.author, thumbnail: r.thumbnail, duration: r.duration };
    if (destino === 'cola') {
        ytmAgregarPistasACola([pista]);
    } else {
        agregarPistasADeck(destino, [pista]);
        notificar('Añadida al DECK ' + destino + ': ' + r.title, 'exito');
    }
    if (boton) {
        boton.textContent = '✓';
        boton.disabled = true;
        boton.classList.add('tw:opacity-60', 'tw:cursor-default');
    }
}

/* --- Botón de sesión (cabeceras de las vistas Clásica/Hardware y YT Music) --- */

var LOGO_GOOGLE = '<svg viewBox="0 0 48 48" width="16" height="16" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

export function renderizarBotonesSesion() {
    var perfil = perfilGoogle();
    var conectado = haySesionGoogle();
    var html;
    if (conectado) {
        var nombre = perfil ? perfil.nombre : 'Google';
        var inicial = escaparHtml(nombre.charAt(0).toUpperCase());
        var avatar = (perfil && perfil.foto)
            ? `<img src="${escaparHtml(perfil.foto)}" alt="" referrerpolicy="no-referrer" class="tw:h-full tw:w-full tw:object-cover" onerror="this.remove()">`
            : '';
        html = `<button type="button" onclick="menuSesionGoogle()" title="Conectado como ${escaparHtml(nombre)} (clic para cerrar sesión)" aria-label="Cuenta de Google: ${escaparHtml(nombre)}"
                    class="tw:relative tw:flex tw:h-8 tw:w-8 tw:shrink-0 tw:items-center tw:justify-center tw:overflow-hidden tw:rounded-full tw:border tw:border-white/20 tw:bg-[#9c4221] tw:p-0 tw:font-sans tw:text-sm tw:font-bold tw:text-white tw:cursor-pointer">
                    <span class="tw:absolute">${inicial}</span>${avatar ? `<span class="tw:absolute tw:inset-0">${avatar}</span>` : ''}
                </button>`;
    } else {
        html = `<button type="button" onclick="iniciarSesionGoogle()" title="Iniciar sesión con Google para buscar en YouTube"
                    class="tw:inline-flex tw:h-8 tw:shrink-0 tw:items-center tw:gap-2 tw:rounded-full tw:border tw:border-[#dadce0] tw:bg-white tw:px-3 tw:font-sans tw:text-xs tw:font-semibold tw:text-[#1f1f1f] tw:cursor-pointer tw:transition-colors tw:hover:bg-[#f2f2f2] tw:max-lg:px-2">
                    ${LOGO_GOOGLE}<span class="tw:max-lg:hidden">Iniciar sesión</span>
                </button>`;
    }
    document.querySelectorAll('.js-sesion-google').forEach(function (el) { el.innerHTML = html; });
}

export function menuSesionGoogle() {
    var perfil = perfilGoogle();
    var quien = perfil ? (perfil.email || perfil.nombre) : 'tu cuenta de Google';
    confirmar('¿Cerrar sesión de Google?', 'Conectado como ' + quien + '. Podrás seguir pegando enlaces, pero no buscar en YouTube hasta volver a entrar.', 'Cerrar sesión')
        .then(function (ok) {
            if (!ok) return;
            cerrarSesionGoogleSilencioso();
            notificar('Sesión de Google cerrada', 'info');
        });
}

alCambiarSesionGoogle(renderizarBotonesSesion);
renderizarBotonesSesion();

document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && busquedaAbierta()) {
        e.preventDefault();
        cerrarBusqueda();
    }
});
