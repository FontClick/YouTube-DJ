/* =========================================================================
   BÚSQUEDA EN YOUTUBE: panel de resultados y botón "Iniciar sesión con Google"
   - Se busca al escribir texto (no un enlace) en cualquiera de los campos de añadir pistas.
   - Sin sesión, la primera búsqueda abre la ventana de Google (va en el mismo Enter/clic).
   - En YT Music los resultados se ven en el centro, en tarjetas cuadradas, y van a la cola; si sonaba
     un vídeo, pasa a una ventanita flotante abajo a la derecha (✕ pausa y la cierra, ⤢ la devuelve
     al centro y cierra los resultados).
   - En Clásica/Hardware se ven en una ventana y van al DECK A o B.
   ========================================================================= */
import { esMeGusta } from '../core/listas.js';
import { store } from '../core/store.js';
import { confirmar, notificar } from './notifications.js';
import { agregarPistasALista } from './playlist.js';
import { ytmActualizarPlayState, ytmAgregarPistasACola, ytmDeckSonando, ytmSelectQueueTrack } from './ytmusic.js';
import { escaparHtml, extraerMultiplesIds } from '../utils/helpers.js';
import {
    alCambiarSesionGoogle,
    cerrarSesionGoogleSilencioso,
    haySesionGoogle,
    invalidarTokenGoogle,
    mensajeErrorSesion,
    obtenerTokenGoogle,
    perfilGoogle
} from '../youtube/googleAuth.js';
import { buscarVideosYoutube, obtenerTendenciasMusica, regionDelNavegador } from '../youtube/busquedaYoutube.js';

var resultados = [];
var textoActual = '';
var ultimaConsulta = null; // para "Reintentar": la última búsqueda o Explorar
var numeroPeticion = 0; // descarta respuestas de búsquedas anteriores si el usuario busca otra vez

function panel() {
    return document.getElementById('panelBusqueda');
}

// La ventana de resultados (Clásica / Hardware). Con ella abierta no funcionan los atajos de teclado.
export function busquedaAbierta() {
    var p = panel();
    return !!p && !p.classList.contains('tw:hidden');
}

// Resultados en el centro de YT Music (los atajos siguen funcionando: Espacio pausa la canción)
export function busquedaEnCentro() {
    return document.body.classList.contains('ytm-busqueda-activa');
}

function usarCentro() {
    return store.currentStudioViewMode === 'ytmusic' && !!document.getElementById('ytmResultadosCentro');
}

function algoSonando() {
    return ytmDeckSonando('A') || ytmDeckSonando('B');
}

function abrirCentro(texto, tituloTexto) {
    var titulo = document.getElementById('ytmResultadosTitulo');
    if (titulo) titulo.textContent = tituloTexto || ('Resultados para «' + texto + '»');
    if (!busquedaEnCentro()) {
        // Si sonaba un vídeo, pasa a la ventanita flotante; si no, simplemente se quita del centro
        document.body.classList.toggle('ytm-mini-visible', algoSonando());
        document.body.classList.add('ytm-busqueda-activa');
    }
    var lista = contenedorResultados();
    if (lista) lista.scrollTop = 0;
}

// ⤢: el vídeo vuelve al centro y se cierran los resultados
export function ytmMiniAlCentro() {
    cerrarBusqueda();
}

// ✕: pausa lo que suena y cierra la ventanita (los resultados siguen a la vista)
export function ytmMiniCerrar() {
    [store.playerA, store.playerB].forEach(function (p) {
        try {
            if (p && typeof p.getPlayerState === 'function' && p.getPlayerState() === YT.PlayerState.PLAYING) p.pauseVideo();
        } catch (e) {}
    });
    document.body.classList.remove('ytm-mini-visible');
    ytmActualizarPlayState(false);
}

// Lo llama ytmActualizarPlayState: si empieza a sonar algo con los resultados abiertos, se ve en la ventanita
export function busquedaAlCambiarReproduccion(sonando) {
    if (sonando && busquedaEnCentro()) document.body.classList.add('ytm-mini-visible');
}

function contenedorResultados() {
    return document.getElementById(busquedaEnCentro() ? 'ytmResultadosLista' : 'panelBusquedaLista');
}

function abrirPanel(texto, titulo) {
    if (usarCentro()) {
        abrirCentro(texto, titulo);
        return;
    }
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

// Barra lateral de YT Music: Inicio (el reproductor) o Explorar; con una búsqueda, ninguno
function marcarNavegacion(cual) {
    var inicio = document.getElementById('ytmNavInicio');
    var explorar = document.getElementById('ytmNavExplorar');
    if (inicio) inicio.classList.toggle('active', cual === 'inicio');
    if (explorar) explorar.classList.toggle('active', cual === 'explorar');
}

// Cierra la ventana y los resultados del centro (el vídeo vuelve a su sitio)
export function cerrarBusqueda() {
    document.body.classList.remove('ytm-busqueda-activa', 'ytm-mini-visible');
    marcarNavegacion('inicio');
    var p = panel();
    if (!p) return;
    p.classList.add('tw:hidden');
    p.classList.remove('tw:flex');
    numeroPeticion++; // una respuesta que llegue tarde ya no reabre nada
}

function pintarMensaje(icono, titulo, texto, botonHtml) {
    var lista = contenedorResultados();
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

// YT Music: a la cola (al deck que tenga menos). Clásica / Hardware: el usuario elige el deck.
function botonesDestino(i) {
    var base = 'tw:rounded-lg tw:border tw:px-2.5 tw:py-1.5 tw:font-sans tw:text-xs tw:font-bold tw:cursor-pointer tw:transition-colors tw:whitespace-nowrap';
    if (store.currentStudioViewMode === 'ytmusic') {
        return `<button type="button" class="${base} tw:border-white/20 tw:bg-white/5 tw:text-main tw:hover:bg-white/15" onclick="agregarResultadoBusqueda(${i}, 'cola', this)" title="Añadir a la cola">+ Cola</button>`;
    }
    return `
        <button type="button" class="${base} tw:border-cyan-primary/50 tw:bg-cyan-primary/10 tw:text-cyan-primary tw:hover:bg-cyan-primary/25" onclick="agregarResultadoBusqueda(${i}, 'A', this)" title="Añadir al DECK A">+ A</button>
        <button type="button" class="${base} tw:border-magenta-primary/50 tw:bg-magenta-primary/10 tw:text-magenta-primary tw:hover:bg-magenta-primary/25" onclick="agregarResultadoBusqueda(${i}, 'B', this)" title="Añadir al DECK B">+ B</button>`;
}

// ♡ (Me gusta de DJFlow) y ≡+ (guardar en una lista): las acciones están en ui/biblioteca.js
function botonesListas(r, i) {
    var icono = 'tw:h-8 tw:w-8 tw:shrink-0 tw:rounded-full tw:border-0 tw:bg-transparent tw:text-[16px] tw:text-[#aaaaaa] tw:cursor-pointer tw:hover:bg-white/10 tw:hover:text-white';
    var dentro = esMeGusta(r.id);
    return `<button type="button" class="${icono}${dentro ? ' tw:text-[#ff3355]' : ''}" onclick="alternarMeGustaDe('busqueda', ${i}, event)" title="${dentro ? 'Quitar de Me gusta' : 'Me gusta'}" aria-pressed="${dentro}">${dentro ? '♥' : '♡'}</button>` +
        `<button type="button" class="${icono}" onclick="guardarPistaDe('busqueda', ${i}, event)" title="Guardar en una lista">≡+</button>`;
}

export function resultadoBusqueda(i) {
    return resultados[i] || null;
}

// Repinta los resultados que se ven (p. ej. tras marcar Me gusta) sin mover el scroll
export function pintarResultadosBusqueda() {
    if (!(busquedaAbierta() || busquedaEnCentro()) || resultados.length === 0) return;
    var lista = contenedorResultados();
    var scroll = lista ? lista.scrollTop : 0;
    pintarResultados();
    if (lista) lista.scrollTop = scroll;
}

// Tarjeta cuadrada de un resultado (centro de YT Music). Tocar la portada o el título lo reproduce ya.
function tarjetaResultado(r, i) {
    var titulo = escaparHtml(r.title);
    return `
        <div class="tw:group tw:flex tw:min-w-0 tw:flex-col tw:gap-2" data-resultado="${i}">
            <button type="button" class="tw:relative tw:block tw:aspect-square tw:w-full tw:overflow-hidden tw:rounded-lg tw:border-0 tw:bg-[#181818] tw:p-0 tw:cursor-pointer" onclick="reproducirResultadoBusqueda(${i})" title="Reproducir ahora">
                <img class="tw:h-full tw:w-full tw:object-cover tw:transition-transform tw:duration-300 tw:group-hover:scale-105" src="https://img.youtube.com/vi/${r.id}/hqdefault.jpg" alt="" loading="lazy"
                     onerror="this.onerror=null; this.src='https://img.youtube.com/vi/${r.id}/mqdefault.jpg'" />
                <span class="tw:absolute tw:inset-0 tw:flex tw:items-center tw:justify-center tw:bg-black/40 tw:text-3xl tw:text-white tw:opacity-0 tw:transition-opacity tw:group-hover:opacity-100">▶</span>
                <span class="tw:absolute tw:right-1.5 tw:bottom-1.5 tw:rounded tw:bg-black/80 tw:px-1.5 tw:py-0.5 tw:font-mono tw:text-[11px] tw:text-white">${escaparHtml(r.duration)}</span>
            </button>
            <div class="tw:min-w-0">
                <div class="tw:line-clamp-2 tw:text-[13px] tw:font-semibold tw:leading-snug tw:text-white tw:cursor-pointer" title="${titulo}" onclick="reproducirResultadoBusqueda(${i})">${titulo}</div>
                <div class="tw:truncate tw:text-[11px] tw:text-[#aaaaaa]">${escaparHtml(r.author)}</div>
            </div>
            <div class="tw:flex tw:items-center tw:gap-1">${botonesListas(r, i)}<span class="tw:flex-1"></span>${botonesDestino(i)}</div>
        </div>`;
}

// YT Music: la canción entra en la cola y suena ya (mezclando si sonaba otra); el vídeo se ve en la ventanita
export function reproducirResultadoBusqueda(i) {
    var r = resultados[i];
    if (!r) return;
    ytmAgregarPistasACola([{ id: r.id, title: r.title, author: r.author, thumbnail: r.thumbnail, duration: r.duration }]);
    ytmSelectQueueTrack(store.ytmQueue.length - 1);
    document.body.classList.add('ytm-mini-visible');
}

function pintarResultados() {
    var lista = contenedorResultados();
    if (!lista) return;
    if (resultados.length === 0) {
        pintarMensaje('🔍', 'Sin resultados', 'No hay vídeos que se puedan reproducir aquí para "' + textoActual + '". Prueba con otras palabras.');
        return;
    }
    if (busquedaEnCentro()) {
        lista.innerHTML = '<div class="tw:grid tw:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] tw:gap-x-4 tw:gap-y-6">' +
            resultados.map(tarjetaResultado).join('') + '</div>';
        lista.scrollTop = 0;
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
                <div class="tw:flex tw:shrink-0 tw:items-center tw:gap-1.5">${botonesListas(r, i)}${botonesDestino(i)}</div>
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
    consultar(texto, null, 'Buscando en YouTube…', function (token) { return buscarVideosYoutube(texto, token); });
}

// Explorar (YT Music): canciones de moda en el país del navegador, en el centro. Cuesta 1 unidad de cuota.
export function explorarTendencias() {
    textoActual = '';
    var region = regionDelNavegador();
    var nombre = region;
    try { nombre = new Intl.DisplayNames(['es'], { type: 'region' }).of(region) || region; } catch (e) {}
    consultar('', 'Explorar · Música de moda en ' + nombre, 'Cargando la música de moda…', function (token) {
        return obtenerTendenciasMusica(token, region);
    });
}

// Abre el panel (o el centro), pide el token dentro del clic del usuario y pinta lo que devuelva leer(token)
function consultar(texto, titulo, textoCargando, leer) {
    ultimaConsulta = { titulo: titulo, leer: leer, texto: texto, cargando: textoCargando };
    abrirPanel(texto, titulo);
    if (busquedaEnCentro()) marcarNavegacion(texto ? null : 'explorar');
    var peticion = ++numeroPeticion;
    resultados = []; // mientras llega la respuesta no hay resultados que repintar
    var conSesion = haySesionGoogle();
    pintarMensaje('⏳', conSesion ? textoCargando : 'Inicia sesión con Google para buscar',
        conSesion ? '' : 'Se ha abierto la ventana de Google. Solo pedimos permiso para ver (no modificar) tu cuenta de YouTube.');

    obtenerTokenGoogle()
        .then(function (token) {
            if (peticion !== numeroPeticion) return null;
            pintarMensaje('⏳', textoCargando, '');
            return leer(token);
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
    if (!ultimaConsulta) return;
    consultar(ultimaConsulta.texto, ultimaConsulta.titulo, ultimaConsulta.cargando, ultimaConsulta.leer);
}

// Buscador de las vistas Clásica y Hardware. Texto: busca en YouTube (resultados con + A / + B).
// Enlaces: se añaden directamente, cada uno al deck que tenga menos canciones.
export function buscarDesdeDecks(event) {
    if (event) event.preventDefault();
    var input = document.getElementById('busquedaDecksInput');
    if (!input) return;
    var texto = input.value.trim();
    if (!texto) return;
    var ids = extraerMultiplesIds(texto);
    if (ids.length > 0) {
        input.value = '';
        agregarPistasALista(ids.map(function (id) { return { id: id }; }));
    } else {
        buscarEnYoutube(texto); // el texto se queda en el campo para poder afinarlo
    }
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
    // Misma lista en todas las vistas: con + A / + B la canción queda en ese deck
    if (destino === 'A' || destino === 'B') agregarPistasALista([pista], destino);
    else ytmAgregarPistasACola([pista]);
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
    if (e.key === 'Escape' && (busquedaAbierta() || busquedaEnCentro())) {
        e.preventDefault();
        cerrarBusqueda();
    }
});
