/* =========================================================================
   MIS LISTAS: "Música que me gusta", las listas propias de DJFlow y las listas de
   YouTube del usuario (Me gusta y playlists, solo lectura).
   Se pintan en dos sitios, cada uno con su propia navegación (contexto):
   - 'modal':   ventana "♥ Mis listas" (vistas Clásica y Hardware, y "Guardar en lista").
   - 'lateral': pestañas MIS LISTAS y YOUTUBE de la columna derecha de YT Music.
   - En YT Music las canciones van a la cola (+ Cola / Todo a la cola).
   - En Clásica / Hardware el usuario elige el deck (+ A / + B / Todo al Deck A o B).
   - "▶ Reproducir" (o tocar una canción en YT Music): la lista suena desde esa canción y sigue
     una por una (Auto-DJ y mezclas incluidos) SIN tocar la cola de A continuación (ytmReproducirLista).
     En Clásica / Hardware los decks tocan su cola, así que ahí la lista pasa a ser la cola.
   Vistas: inicio, lista (propia o Me gusta), ytMeGusta, ytPlaylists, ytPlaylist, guardar.
   Los onclick del HTML generado empiezan por bibliotecaEn('<contexto>') para que la
   acción se aplique al sitio donde se hizo clic.
   ========================================================================= */
import {
    ID_ME_GUSTA,
    alternarEnLista,
    alternarMeGusta,
    borrarLista,
    cargarListas,
    crearLista,
    esMeGusta,
    estaEnLista,
    listaPorId,
    quitarDeLista
} from '../core/listas.js';
import { anadirACola, vaciarCola } from '../core/cola.js';
import { store } from '../core/store.js';
import { aplicarNivelesVolumen } from '../dj/crossfader.js';
import { setDirection } from '../dj/mixer.js';
import { resultadoBusqueda, pintarResultadosBusqueda } from './busqueda.js';
import { confirmar, notificar } from './notifications.js';
import { agregarPistasALista, renderizarColas, reproducirTrackDePlaylist } from './playlist.js';
import { ytmActualizarBotonMeGusta, ytmAgregarPistasACola, ytmPistaActual, ytmReproducirLista } from './ytmusic.js';
import { escaparHtml } from '../utils/helpers.js';
import { actualizarBadgeEstado, crearOActualizarPlayer } from '../youtube/youtubeApi.js';
import { invalidarTokenGoogle, mensajeErrorSesion, obtenerTokenGoogle } from '../youtube/googleAuth.js';
import {
    obtenerMeGustaYoutube,
    obtenerPistasPlaylistYoutube,
    obtenerPlaylistsYoutube
} from '../youtube/busquedaYoutube.js';

function nuevoContexto(nombre, cuerpoId, raiz) {
    return {
        nombre: nombre,
        cuerpoId: cuerpoId,
        raiz: raiz,            // qué muestra el inicio: 'todo' | 'djflow' | 'youtube'
        vista: { tipo: 'inicio' },
        historial: [],         // vistas anteriores (botón ←)
        pistas: [],            // canciones de la lista de YouTube que se ve
        playlists: [],         // tus playlists de YouTube (vista ytPlaylists)
        pistaAGuardar: null,   // canción de la vista "guardar"
        peticion: 0            // descarta respuestas de YouTube que llegan tarde
    };
}

var contextos = {
    modal: nuevoContexto('modal', 'panelBibliotecaCuerpo', 'todo'),
    lateral: nuevoContexto('lateral', 'ytmPestanaListas', 'djflow')
};
var ctx = contextos.modal; // contexto de la acción en curso

var BOTON = 'tw:rounded-lg tw:border tw:px-2.5 tw:py-1.5 tw:font-sans tw:text-xs tw:font-bold tw:cursor-pointer tw:transition-colors tw:whitespace-nowrap';
var BOTON_NEUTRO = BOTON + ' tw:border-white/20 tw:bg-white/5 tw:text-white tw:hover:bg-white/15';
var BOTON_A = BOTON + ' tw:border-cyan-primary/50 tw:bg-cyan-primary/10 tw:text-cyan-primary tw:hover:bg-cyan-primary/25';
var BOTON_B = BOTON + ' tw:border-magenta-primary/50 tw:bg-magenta-primary/10 tw:text-magenta-primary tw:hover:bg-magenta-primary/25';
var BOTON_PELIGRO = BOTON + ' tw:border-[#ff5252]/40 tw:bg-transparent tw:text-[#ff8a80] tw:hover:bg-[#ff5252]/10';
var BOTON_ICONO = 'tw:h-8 tw:w-8 tw:shrink-0 tw:rounded-full tw:border-0 tw:bg-transparent tw:text-[16px] tw:text-[#aaaaaa] tw:cursor-pointer tw:hover:bg-white/10 tw:hover:text-white';

// Cambia el contexto antes de una acción (lo usan los onclick generados)
export function bibliotecaEn(nombre) {
    if (contextos[nombre]) ctx = contextos[nombre];
}

// onclick="..." que actúa en el contexto c (sin llegar al onclick de la fila que lo contiene)
function en(c, codigo) {
    return "event.stopPropagation(); bibliotecaEn('" + c.nombre + "'); " + codigo;
}

function panel() {
    return document.getElementById('panelBiblioteca');
}

export function bibliotecaAbierta() {
    var p = panel();
    return !!p && !p.classList.contains('tw:hidden');
}

function enYtm() {
    return store.currentStudioViewMode === 'ytmusic';
}

function idNombreNueva(c) {
    return c.nombre === 'modal' ? 'bibliotecaNombreNueva' : 'bibliotecaNombreNuevaLateral';
}

/* --- Pestañas de la columna derecha de YT Music --- */

var pestanaYtm = 'cola';

// pestana: 'cola' (A continuación) | 'djflow' (Mis listas) | 'youtube'
export function ytmCambiarPestana(pestana) {
    pestanaYtm = pestana;
    var cola = document.getElementById('ytmPestanaCola');
    var listas = document.getElementById('ytmPestanaListas');
    if (cola) {
        cola.classList.toggle('tw:hidden', pestana !== 'cola');
        cola.classList.toggle('tw:flex', pestana === 'cola');
    }
    if (listas) listas.classList.toggle('tw:hidden', pestana === 'cola');
    ['cola', 'djflow', 'youtube'].forEach(function (p) {
        var btn = document.getElementById('ytmTab_' + p);
        if (btn) {
            btn.classList.toggle('active', p === pestana);
            btn.setAttribute('aria-selected', p === pestana ? 'true' : 'false');
        }
    });
    if (pestana === 'cola') return;
    var c = contextos.lateral;
    c.peticion++;
    c.raiz = pestana;
    c.vista = { tipo: 'inicio' };
    c.historial = [];
    pintar(c);
    if (listas) listas.scrollTop = 0;
}

/* --- Abrir / cerrar / navegar --- */

// En YT Music se abre en la pestaña MIS LISTAS de la columna derecha; en las otras vistas, la ventana
export function abrirBiblioteca(tipo) {
    if (enYtm() && document.getElementById('ytmPestanaListas')) {
        ytmCambiarPestana('djflow');
        ctx = contextos.lateral;
        if (tipo === 'nueva') {
            var entrada = document.getElementById(idNombreNueva(ctx));
            if (entrada) entrada.focus();
        }
        return;
    }
    var p = panel();
    if (!p) return;
    ctx = contextos.modal;
    ctx.historial = [];
    ctx.vista = { tipo: 'inicio' };
    p.classList.remove('tw:hidden');
    p.classList.add('tw:flex');
    pintar(ctx);
    if (tipo === 'nueva') {
        var input = document.getElementById(idNombreNueva(ctx));
        if (input) input.focus();
    } else {
        var caja = document.getElementById('panelBibliotecaCaja');
        if (caja) caja.focus({ preventScroll: true });
    }
}

// Abre una lista desde la barra lateral izquierda de YT Music (o desde donde sea)
export function abrirListaDjflow(id) {
    abrirBiblioteca();
    bibliotecaAbrirLista(id);
}

export function abrirMeGustaYoutube() {
    if (enYtm() && document.getElementById('ytmPestanaListas')) {
        ytmCambiarPestana('youtube');
        ctx = contextos.lateral;
    } else {
        abrirBiblioteca();
    }
    bibliotecaMeGustaYoutube();
}

export function cerrarBiblioteca() {
    var p = panel();
    if (!p) return;
    p.classList.add('tw:hidden');
    p.classList.remove('tw:flex');
    contextos.modal.peticion++;
}

function irA(nueva) {
    ctx.historial.push(ctx.vista);
    ctx.vista = nueva;
    pintar(ctx);
    var cuerpo = document.getElementById(ctx.cuerpoId);
    if (cuerpo) cuerpo.scrollTop = 0;
}

export function bibliotecaAtras() {
    if (ctx.historial.length === 0) return;
    ctx.peticion++;
    ctx.vista = ctx.historial.pop();
    pintar(ctx);
}

/* --- Pintar --- */

function mensaje(icono, titulo, texto, extra) {
    return '<div class="tw:flex tw:flex-col tw:items-center tw:gap-2 tw:px-6 tw:py-10 tw:text-center">' +
        '<div class="tw:text-3xl">' + icono + '</div>' +
        '<div class="tw:text-sm tw:font-bold tw:text-white">' + escaparHtml(titulo) + '</div>' +
        (texto ? '<div class="tw:max-w-md tw:text-xs tw:text-[#aaaaaa]">' + escaparHtml(texto) + '</div>' : '') +
        (extra || '') + '</div>';
}

// Fila de una lista en el inicio
function filaLista(icono, nombre, sub, onclick) {
    return '<li class="tw:flex tw:items-center tw:gap-3 tw:rounded-lg tw:px-3 tw:py-2 tw:cursor-pointer tw:hover:bg-white/5" onclick="' + onclick + '">' +
        '<div class="tw:flex tw:h-10 tw:w-10 tw:shrink-0 tw:items-center tw:justify-center tw:rounded-md tw:bg-white/10 tw:text-lg">' + icono + '</div>' +
        '<div class="tw:min-w-0 tw:flex-1">' +
            '<div class="tw:truncate tw:text-[13px] tw:font-semibold tw:text-white">' + escaparHtml(nombre) + '</div>' +
            '<div class="tw:truncate tw:text-[11px] tw:text-[#aaaaaa]">' + escaparHtml(sub) + '</div>' +
        '</div></li>';
}

function textoCanciones(n) {
    return n + (n === 1 ? ' canción' : ' canciones');
}

// Botones para añadir una canción (i) o toda la lista (i = -1) según la vista de la app
function botonesAnadir(c, i) {
    var todo = (i === -1);
    if (enYtm()) {
        return '<button type="button" class="' + BOTON_NEUTRO + '" onclick="' + en(c, 'bibliotecaAgregar(' + i + ', \'cola\', this)') + '">' + (todo ? '+ Todo a la cola' : '+ Cola') + '</button>';
    }
    return '<button type="button" class="' + BOTON_A + '" onclick="' + en(c, 'bibliotecaAgregar(' + i + ', \'A\', this)') + '" title="Añadir al DECK A">' + (todo ? '+ Todo al Deck A' : '+ A') + '</button>' +
        '<button type="button" class="' + BOTON_B + '" onclick="' + en(c, 'bibliotecaAgregar(' + i + ', \'B\', this)') + '" title="Añadir al DECK B">' + (todo ? '+ Todo al Deck B' : '+ B') + '</button>';
}

function corazon(id, onclick) {
    var dentro = esMeGusta(id);
    return '<button type="button" class="' + BOTON_ICONO + (dentro ? ' tw:text-[#ff3355]' : '') + '" onclick="' + onclick + '" title="' +
        (dentro ? 'Quitar de Me gusta' : 'Me gusta') + '" aria-pressed="' + dentro + '">' + (dentro ? '♥' : '♡') + '</button>';
}

// Vídeo de la canción que suena en YT Music (para marcarla en las listas)
function idSonando() {
    var t = ytmPistaActual();
    return (enYtm() && t) ? t.id : null;
}

function filaCancion(c, t, i, propia) {
    var titulo = escaparHtml(t.title);
    var estrecho = (c.nombre === 'lateral'); // columna de YT Music: miniatura más pequeña
    var sonando = (t.id === idSonando());
    // En YT Music, tocar la canción reproduce la lista desde ella
    var fila = enYtm()
        ? ' tw:cursor-pointer" onclick="' + en(c, 'bibliotecaReproducir(' + i + ')') + '" title="Reproducir la lista desde esta canción'
        : '';
    return '<li class="tw:flex tw:items-center tw:gap-2 tw:rounded-lg tw:px-2 tw:py-1.5 tw:hover:bg-white/5' + (sonando ? ' tw:bg-white/10' : '') + fila + '">' +
        '<div class="tw:relative tw:shrink-0">' +
            '<img class="' + (estrecho ? 'tw:h-9 tw:w-16' : 'tw:h-[45px] tw:w-20 tw:max-sm:h-9 tw:max-sm:w-16') + ' tw:block tw:rounded-md tw:object-cover tw:bg-black" src="https://img.youtube.com/vi/' + t.id + '/mqdefault.jpg" alt="" loading="lazy" />' +
            (sonando ? '<div class="tw:absolute tw:inset-0 tw:flex tw:items-center tw:justify-center tw:rounded-md tw:bg-black/60 tw:text-sm tw:text-white">▶</div>' : '') +
        '</div>' +
        '<div class="tw:min-w-0 tw:flex-1">' +
            '<div class="tw:truncate tw:text-[13px] tw:font-semibold ' + (sonando ? 'tw:text-[#3ea6ff]' : 'tw:text-white') + '" title="' + titulo + '">' + titulo + '</div>' +
            '<div class="tw:truncate tw:text-[11px] tw:text-[#aaaaaa]">' + escaparHtml(t.author) + ' · <span class="tw:font-mono">' + escaparHtml(t.duration) + '</span></div>' +
        '</div>' +
        '<div class="tw:flex tw:shrink-0 tw:items-center tw:gap-1">' +
            corazon(t.id, en(c, 'bibliotecaMeGusta(' + i + ')')) +
            (propia
                ? '<button type="button" class="' + BOTON_ICONO + '" onclick="' + en(c, 'bibliotecaQuitar(' + i + ')') + '" title="Quitar de esta lista">✕</button>'
                : '<button type="button" class="' + BOTON_ICONO + '" onclick="' + en(c, 'bibliotecaGuardarDe(' + i + ')') + '" title="Guardar en una lista">≡+</button>') +
            botonesAnadir(c, i) +
        '</div></li>';
}

function listaCanciones(c, pistas, propia) {
    return '<ul class="tw:m-0 tw:flex tw:list-none tw:flex-col tw:gap-0.5 tw:p-2">' +
        pistas.map(function (t, i) { return filaCancion(c, t, i, propia); }).join('') + '</ul>';
}

function botonReproducir(c) {
    return '<button type="button" class="' + BOTON + ' tw:border-white tw:bg-white tw:text-black tw:hover:bg-[#e5e5e5]" onclick="' + en(c, 'bibliotecaReproducir(0)') + '" title="La cola pasa a ser esta lista y empieza a sonar">▶ Reproducir</button>';
}

function barraAcciones(contenido) {
    return '<div class="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:border-b tw:border-white/10 tw:px-4 tw:py-3">' + contenido + '</div>';
}

function formNuevaLista(c, texto) {
    return '<form class="tw:flex tw:items-center tw:gap-2 tw:px-4 tw:py-3" onsubmit="' + en(c, 'bibliotecaCrearLista(event)') + '">' +
        '<input type="text" id="' + idNombreNueva(c) + '" maxlength="60" placeholder="Nombre de la nueva lista..." autocomplete="off" ' +
            'class="tw:h-9 tw:min-w-0 tw:flex-1 tw:rounded-full tw:border tw:border-white/15 tw:bg-white/10 tw:px-4 tw:font-sans tw:text-sm tw:text-white tw:outline-none tw:focus:border-white/40">' +
        '<button type="submit" class="tw:h-9 tw:shrink-0 tw:rounded-full tw:border-0 tw:bg-white tw:px-4 tw:font-sans tw:text-xs tw:font-bold tw:text-black tw:cursor-pointer tw:hover:bg-[#e5e5e5]">' + texto + '</button>' +
        '</form>';
}

function seccion(texto) {
    return '<div class="tw:px-4 tw:pt-4 tw:pb-1 tw:text-[11px] tw:font-bold tw:uppercase tw:tracking-wider tw:text-[#8a8a8a]">' + texto + '</div>';
}

// Título y ←: en la ventana van en su cabecera; en la columna de YT Music, arriba del contenido
function cabecera(c, texto) {
    if (c.nombre === 'modal') {
        var h = document.getElementById('panelBibliotecaTitulo');
        if (h) h.textContent = texto;
        var atras = document.getElementById('panelBibliotecaAtras');
        if (atras) atras.classList.toggle('tw:hidden', c.historial.length === 0);
        return '';
    }
    if (c.historial.length === 0) return '';
    return '<div class="tw:flex tw:items-center tw:gap-2 tw:border-b tw:border-white/10 tw:px-2 tw:py-2">' +
        '<button type="button" class="' + BOTON_ICONO + ' tw:text-lg" onclick="' + en(c, 'bibliotecaAtras()') + '" title="Volver" aria-label="Volver">←</button>' +
        '<div class="tw:min-w-0 tw:flex-1 tw:truncate tw:text-sm tw:font-bold tw:text-white">' + escaparHtml(texto) + '</div></div>';
}

function inicioDjflow(c) {
    var html = formNuevaLista(c, 'Crear lista');
    if (c.raiz === 'todo') html += seccion('DJFlow');
    html += '<ul class="tw:m-0 tw:list-none tw:p-1">';
    html += filaLista('♥', 'Música que me gusta', textoCanciones(store.listas.meGusta.length), en(c, "bibliotecaAbrirLista('" + ID_ME_GUSTA + "')"));
    store.listas.propias.forEach(function (l) {
        html += filaLista('🎵', l.nombre, textoCanciones(l.pistas.length), en(c, "bibliotecaAbrirLista('" + l.id + "')"));
    });
    html += filaLista('💾', 'Guardar la cola actual como lista', textoCanciones(store.ytmQueue.length), en(c, 'bibliotecaGuardarCola()'));
    html += '</ul>';
    return html;
}

function inicioYoutube(c) {
    var html = c.raiz === 'todo' ? seccion('YouTube') : '';
    html += '<ul class="tw:m-0 tw:list-none tw:p-1">';
    html += filaLista('👍', 'Mis Me gusta de YouTube', 'Los vídeos que marcaste con "Me gusta"', en(c, 'bibliotecaMeGustaYoutube()'));
    html += filaLista('📂', 'Mis playlists de YouTube', 'Las listas de tu cuenta', en(c, 'bibliotecaPlaylistsYoutube()'));
    html += '</ul>';
    return html;
}

function pintar(c) {
    var cuerpo = document.getElementById(c.cuerpoId);
    if (!cuerpo) return;
    var v = c.vista;
    var html = '';

    if (v.tipo === 'inicio') {
        html += cabecera(c, 'Mis listas');
        if (c.raiz !== 'youtube') html += inicioDjflow(c);
        if (c.raiz !== 'djflow') html += inicioYoutube(c);
        html += '<p class="tw:m-0 tw:px-4 tw:py-3 tw:text-[11px] tw:text-[#8a8a8a]">' +
            (c.raiz === 'youtube'
                ? 'Solo se leen tus listas: no se cambia nada en tu cuenta de YouTube. La primera vez pide iniciar sesión con Google.'
                : 'Tus listas de DJFlow se guardan en este navegador.' + (c.raiz === 'todo' ? ' De YouTube solo se leen tus listas (no se cambia nada en tu cuenta).' : '')) + '</p>';
    } else if (v.tipo === 'lista') {
        var l = listaPorId(v.id);
        if (!l) { c.vista = { tipo: 'inicio' }; c.historial = []; pintar(c); return; }
        html += cabecera(c, (l.id === ID_ME_GUSTA ? '♥ ' : '🎵 ') + l.nombre);
        var acciones = l.pistas.length > 0 ? botonReproducir(c) + botonesAnadir(c, -1) : '';
        if (l.id !== ID_ME_GUSTA) acciones += '<button type="button" class="' + BOTON_PELIGRO + ' tw:ml-auto" onclick="' + en(c, 'bibliotecaBorrarLista()') + '">Borrar lista</button>';
        if (acciones) html += barraAcciones(acciones);
        html += l.pistas.length === 0
            ? mensaje(l.id === ID_ME_GUSTA ? '♡' : '🎵', 'Esta lista está vacía', 'Pulsa ♡ o ≡+ en cualquier canción (colas, búsqueda o tus listas de YouTube) para añadirla.')
            : listaCanciones(c, l.pistas, true);
    } else if (v.tipo === 'ytMeGusta' || v.tipo === 'ytPlaylist') {
        html += cabecera(c, v.tipo === 'ytMeGusta' ? '👍 Mis Me gusta de YouTube' : '📂 ' + v.nombre);
        if (v.cargando) {
            html += mensaje('⏳', 'Leyendo tu lista de YouTube…', '');
        } else if (v.error) {
            html += v.error;
        } else if (c.pistas.length === 0) {
            html += mensaje('🎵', 'No hay canciones', 'Esta lista no tiene vídeos que se puedan reproducir aquí.');
        } else {
            html += barraAcciones(botonReproducir(c) + botonesAnadir(c, -1) +
                '<button type="button" class="' + BOTON_NEUTRO + ' tw:ml-auto" onclick="' + en(c, 'bibliotecaImportar()') + '" title="Copiar esta lista a tus listas de DJFlow">💾 Guardar en DJFlow</button>');
            html += listaCanciones(c, c.pistas, false);
        }
    } else if (v.tipo === 'ytPlaylists') {
        html += cabecera(c, '📂 Mis playlists de YouTube');
        if (v.cargando) {
            html += mensaje('⏳', 'Leyendo tus playlists…', '');
        } else if (v.error) {
            html += v.error;
        } else if (c.playlists.length === 0) {
            html += mensaje('📂', 'No tienes playlists', 'Las playlists que crees en YouTube aparecerán aquí.');
        } else {
            html += '<ul class="tw:m-0 tw:list-none tw:p-1">';
            c.playlists.forEach(function (pl, i) {
                html += filaLista('📂', pl.nombre, textoCanciones(pl.total), en(c, 'bibliotecaAbrirPlaylistYoutube(' + i + ')'));
            });
            html += '</ul>';
        }
    } else if (v.tipo === 'guardar') {
        var t = c.pistaAGuardar;
        html += cabecera(c, 'Guardar en lista');
        if (!t) { cerrarBiblioteca(); return; }
        html += '<div class="tw:flex tw:items-center tw:gap-3 tw:border-b tw:border-white/10 tw:px-4 tw:py-3">' +
            '<img class="tw:h-[45px] tw:w-20 tw:shrink-0 tw:rounded-md tw:object-cover tw:bg-black" src="https://img.youtube.com/vi/' + t.id + '/mqdefault.jpg" alt="" />' +
            '<div class="tw:min-w-0 tw:flex-1 tw:truncate tw:text-[13px] tw:font-semibold tw:text-white">' + escaparHtml(t.title) + '</div></div>';
        html += '<ul class="tw:m-0 tw:list-none tw:p-1">';
        [{ id: ID_ME_GUSTA, nombre: '♥ Música que me gusta' }].concat(store.listas.propias).forEach(function (l) {
            var dentro = estaEnLista(l.id, t.id);
            html += '<li><label class="tw:flex tw:items-center tw:gap-3 tw:rounded-lg tw:px-3 tw:py-2.5 tw:cursor-pointer tw:hover:bg-white/5">' +
                '<input type="checkbox" class="tw:h-4 tw:w-4 tw:accent-[#ff3355]" ' + (dentro ? 'checked ' : '') + 'onchange="' + en(c, 'bibliotecaAlternarEnLista(\'' + l.id + '\')') + '">' +
                '<span class="tw:min-w-0 tw:flex-1 tw:truncate tw:text-[13px] tw:text-white">' + escaparHtml(l.nombre) + '</span></label></li>';
        });
        html += '</ul>';
        html += formNuevaLista(c, 'Crear y guardar');
    }
    cuerpo.innerHTML = html;
}

/* --- Listas propias --- */

export function bibliotecaAbrirLista(id) {
    irA({ tipo: 'lista', id: id });
}

// En el inicio crea una lista vacía; en "Guardar en lista", la crea con la canción dentro
export function bibliotecaCrearLista(event) {
    if (event) event.preventDefault();
    var input = document.getElementById(idNombreNueva(ctx));
    var nombre = input ? input.value.trim() : '';
    if (!nombre) {
        notificar('Escribe un nombre para la lista', 'aviso');
        if (input) input.focus();
        return;
    }
    var conCancion = (ctx.vista.tipo === 'guardar' && ctx.pistaAGuardar);
    var lista = crearLista(nombre, conCancion ? [ctx.pistaAGuardar] : []);
    notificar(conCancion ? 'Guardada en la nueva lista "' + lista.nombre + '"' : 'Lista "' + lista.nombre + '" creada', 'exito');
    alCambiarListas();
    if (!conCancion) irA({ tipo: 'lista', id: lista.id });
}

export function bibliotecaBorrarLista() {
    var c = ctx;
    var l = listaPorId(c.vista.id);
    if (!l || l.id === ID_ME_GUSTA) return;
    confirmar('¿Borrar la lista "' + l.nombre + '"?', textoCanciones(l.pistas.length) + '. Las canciones no se quitan de la cola.', 'Sí, borrar').then(function (ok) {
        if (!ok) return;
        borrarLista(l.id);
        notificar('Lista borrada', 'info');
        c.vista = c.historial.pop() || { tipo: 'inicio' };
        alCambiarListas();
    });
}

export function bibliotecaQuitar(i) {
    if (ctx.vista.tipo !== 'lista') return;
    quitarDeLista(ctx.vista.id, i);
    alCambiarListas();
}

// La cola que suena ahora (la lista común) como lista nueva de DJFlow
export function bibliotecaGuardarCola() {
    if (store.ytmQueue.length === 0) {
        notificar('La cola está vacía: no hay nada que guardar', 'aviso');
        return;
    }
    var fecha = new Date();
    var nombre = 'Sesión ' + fecha.toLocaleDateString('es') + ' ' + fecha.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
    var lista = crearLista(nombre, store.ytmQueue);
    notificar('Cola guardada como "' + lista.nombre + '"', 'exito');
    alCambiarListas();
    abrirListaDjflow(lista.id);
}

/* --- Listas de YouTube (piden el token dentro del clic del usuario) --- */

function errorYoutube(c, err, reintentar) {
    var codigo = err && err.codigo;
    var boton = '<button type="button" class="' + BOTON_NEUTRO + ' tw:mt-2" onclick="' + en(c, reintentar) + '">Reintentar</button>';
    if (codigo === 'sesion_caducada') {
        invalidarTokenGoogle();
        return mensaje('🔑', 'Tu sesión de Google caducó', 'Vuelve a entrar para leer tus listas.', boton);
    }
    if (codigo === 'cuota_agotada') return mensaje('⛽', 'Se acabó la cuota de YouTube de hoy', 'Se renueva a medianoche (hora del Pacífico).');
    if (codigo === 'red') return mensaje('📡', 'Sin conexión', 'No se pudo contactar con YouTube.', boton);
    if (codigo === 'sin_permiso' || codigo === 'api') return mensaje('⚠️', 'YouTube no lo permitió', err.message, boton);
    return mensaje('🔑', 'Inicia sesión con Google', mensajeErrorSesion(err) || 'Para ver tus listas de YouTube hay que iniciar sesión con Google.', boton.replace('Reintentar', 'Iniciar sesión con Google'));
}

// Abre una vista de YouTube en el contexto actual y la rellena con leer(token) -> Promise
function cargarDeYoutube(nuevaVista, leer, guardar) {
    var c = ctx;
    var peticion = ++c.peticion;
    nuevaVista.cargando = true;
    if (c.vista.tipo === nuevaVista.tipo && c.vista.id === nuevaVista.id) {
        c.vista = nuevaVista; // reintentar
        pintar(c);
    } else {
        irA(nuevaVista);
    }
    obtenerTokenGoogle()
        .then(function (token) { return leer(token); })
        .then(function (datos) {
            if (peticion !== c.peticion) return;
            guardar(c, datos);
            c.vista.cargando = false;
            pintar(c);
        })
        .catch(function (err) {
            if (peticion !== c.peticion) return;
            c.vista.cargando = false;
            c.vista.error = errorYoutube(c, err, nuevaVista.reintentar);
            pintar(c);
        });
}

export function bibliotecaMeGustaYoutube() {
    ctx.pistas = [];
    cargarDeYoutube({ tipo: 'ytMeGusta', reintentar: 'bibliotecaMeGustaYoutube()' }, obtenerMeGustaYoutube,
        function (c, pistas) { c.pistas = pistas; });
}

export function bibliotecaPlaylistsYoutube() {
    cargarDeYoutube({ tipo: 'ytPlaylists', reintentar: 'bibliotecaPlaylistsYoutube()' }, obtenerPlaylistsYoutube,
        function (c, listas) { c.playlists = listas; });
}

export function bibliotecaAbrirPlaylistYoutube(i) {
    var pl = ctx.playlists[i];
    if (!pl) return;
    ctx.pistas = [];
    cargarDeYoutube({ tipo: 'ytPlaylist', id: pl.id, nombre: pl.nombre, reintentar: 'bibliotecaAbrirPlaylistYoutube(' + i + ')' },
        function (token) { return obtenerPistasPlaylistYoutube(pl.id, token); },
        function (c, pistas) { c.pistas = pistas; });
}

// Copia la lista de YouTube que se está viendo a una lista nueva de DJFlow
export function bibliotecaImportar() {
    if (ctx.pistas.length === 0) return;
    var nombre = ctx.vista.tipo === 'ytMeGusta' ? 'Me gusta de YouTube' : ctx.vista.nombre;
    var lista = crearLista(nombre, ctx.pistas);
    notificar('Guardada en DJFlow como "' + lista.nombre + '" (' + textoCanciones(lista.pistas.length) + ')', 'exito');
    alCambiarListas();
}

/* --- Acciones sobre canciones de la vista actual --- */

function pistasDeLaVista() {
    if (ctx.vista.tipo === 'lista') {
        var l = listaPorId(ctx.vista.id);
        return l ? l.pistas : [];
    }
    return ctx.pistas;
}

// i = -1: toda la lista. destino: 'cola' (YT Music), 'A' o 'B'
export function bibliotecaAgregar(i, destino, boton) {
    var todas = pistasDeLaVista();
    var pistas = (i === -1) ? todas.slice() : (todas[i] ? [todas[i]] : []);
    if (pistas.length === 0) return;
    if (destino === 'A' || destino === 'B') agregarPistasALista(pistas, destino);
    else ytmAgregarPistasACola(pistas);
    if (boton && i !== -1) {
        boton.textContent = '✓';
        boton.disabled = true;
        boton.classList.add('tw:opacity-60', 'tw:cursor-default');
    }
}

// Suena la lista que se ve desde la canción i.
// YT Music: la lista es la fuente (sigue una por una, con mezcla si ya sonaba algo); la cola no se toca.
// Clásica / Hardware: la cola pasa a ser la lista, repartida A, B, A...; suena el Deck A y el B queda
// preparado (ping-pong).
export function bibliotecaReproducir(i) {
    var pistas = pistasDeLaVista().slice();
    if (pistas.length === 0) return;
    i = Math.max(0, Math.min(i || 0, pistas.length - 1));
    var nombre = nombreDeLaVista();
    if (store.isCrossfading) {
        notificar('Espera a que termine la mezcla en curso', 'aviso');
        return;
    }
    if (enYtm()) {
        ytmReproducirLista(nombre, pistas, i);
    } else {
        vaciarCola();
        anadirACola(pistas); // sin elegir deck: se alternan A, B, A...
        reproducirEnDecks();
    }
    renderizarColas();
    notificar('▶ Reproduciendo "' + nombre + '" (' + textoCanciones(pistas.length) + ')', 'exito');
    if (ctx.nombre === 'modal') cerrarBiblioteca();
    else pintar(ctx);
}

// Clásica / Hardware: el Deck A suena con su primera canción y el B queda en espera con la suya
function reproducirEnDecks() {
    if (store.playlists.B.length > 0) {
        store.isCueLoading.B = true;
        crearOActualizarPlayer('B', store.playlists.B[0].id, true);
    } else {
        actualizarBadgeEstado('B', 'Sin Pista');
    }
    aplicarNivelesVolumen(100, 0);
    var fader = document.getElementById('masterCrossfader');
    if (fader) fader.value = 0;
    var cardA = document.getElementById('cardDeckA');
    var cardB = document.getElementById('cardDeckB');
    if (cardA) cardA.classList.add('is-active-speaker');
    if (cardB) cardB.classList.remove('is-active-speaker');
    setDirection('A_to_B');
    reproducirTrackDePlaylist('A', 0);
}

function nombreDeLaVista() {
    var v = ctx.vista;
    if (v.tipo === 'lista') {
        var l = listaPorId(v.id);
        return l ? l.nombre : 'Lista';
    }
    if (v.tipo === 'ytMeGusta') return 'Me gusta de YouTube';
    return v.nombre || 'Lista';
}

// Al cambiar la canción que suena: repintar la lista que se ve en la pestaña (para marcarla)
export function bibliotecaAlCambiarCancion() {
    if (pestanaYtm === 'cola') return;
    var tipo = contextos.lateral.vista.tipo;
    if (tipo === 'lista' || tipo === 'ytMeGusta' || tipo === 'ytPlaylist') pintar(contextos.lateral);
}

export function bibliotecaMeGusta(i) {
    var t = pistasDeLaVista()[i];
    if (!t) return;
    var dentro = alternarMeGusta(t);
    notificar(dentro ? '♥ Añadida a Música que me gusta' : 'Quitada de Música que me gusta', 'info');
    alCambiarListas();
}

export function bibliotecaGuardarDe(i) {
    var t = pistasDeLaVista()[i];
    if (!t) return;
    ctx.pistaAGuardar = t;
    irA({ tipo: 'guardar' });
}

export function bibliotecaAlternarEnLista(listaId) {
    if (!ctx.pistaAGuardar) return;
    var l = listaPorId(listaId);
    var dentro = alternarEnLista(listaId, ctx.pistaAGuardar);
    notificar((dentro ? 'Guardada en "' : 'Quitada de "') + l.nombre + '"', 'info');
    alCambiarListas(ctx);
}

/* --- Desde fuera del panel: colas, búsqueda y barra de YT Music --- */

// origen: 'A' | 'B' (cola de un deck), 'ytm' (cola de YT Music), 'busqueda' (resultado), 'actual' (lo que suena en YT Music)
export function pistaDeOrigen(origen, i) {
    if (origen === 'A' || origen === 'B') return store.playlists[origen][i] || null;
    if (origen === 'ytm') return store.ytmQueue[i] || null;
    if (origen === 'busqueda') return resultadoBusqueda(i);
    if (origen === 'actual') return ytmPistaActual();
    return null;
}

export function alternarMeGustaDe(origen, i, event) {
    if (event) { event.stopPropagation(); event.preventDefault(); }
    var t = pistaDeOrigen(origen, i);
    if (!t) {
        notificar('No hay ninguna canción sonando', 'aviso');
        return;
    }
    var dentro = alternarMeGusta(t);
    notificar(dentro ? '♥ Añadida a Música que me gusta' : 'Quitada de Música que me gusta', 'info');
    alCambiarListas();
}

// "Guardar en lista" siempre en la ventana (encima de la búsqueda si está abierta)
export function guardarPistaDe(origen, i, event) {
    if (event) { event.stopPropagation(); event.preventDefault(); }
    var t = pistaDeOrigen(origen, i);
    if (!t) return;
    var p = panel();
    if (!p) return;
    ctx = contextos.modal;
    ctx.pistaAGuardar = t;
    ctx.historial = []; // ← no lleva a ningún sitio: se cierra con ✕
    ctx.vista = { tipo: 'guardar' };
    p.classList.remove('tw:hidden');
    p.classList.add('tw:flex');
    pintar(ctx);
}

/* --- Refrescar todo lo que depende de las listas --- */

// sinRepintar: contexto que ya muestra el cambio (casilla de "guardar"): no se repinta
function alCambiarListas(sinRepintar) {
    if (bibliotecaAbierta() && contextos.modal !== sinRepintar) pintar(contextos.modal);
    if (pestanaYtm !== 'cola' && contextos.lateral !== sinRepintar) pintar(contextos.lateral);
    renderizarColas();                 // corazones de las colas
    pintarResultadosBusqueda();        // corazones de la búsqueda
    pintarListasLaterales();           // barra lateral izquierda de YT Music
    if (typeof ytmActualizarBotonMeGusta === 'function') ytmActualizarBotonMeGusta();
}

// Barra lateral izquierda de YT Music: Me gusta, las listas propias y Me gusta de YouTube
export function pintarListasLaterales() {
    var cont = document.getElementById('ytmListasLaterales');
    if (!cont) return;
    var fila = function (onclick, titulo, sub) {
        return '<div class="ytm-playlist-entry" onclick="' + onclick + '">' +
            '<div class="ytm-entry-title">' + escaparHtml(titulo) + '</div>' +
            '<div class="ytm-entry-sub">' + escaparHtml(sub) + '</div></div>';
    };
    var html = fila("abrirListaDjflow('" + ID_ME_GUSTA + "')", '♥ Música que me gusta', textoCanciones(store.listas.meGusta.length));
    store.listas.propias.forEach(function (l) {
        html += fila("abrirListaDjflow('" + l.id + "')", '🎵 ' + l.nombre, textoCanciones(l.pistas.length));
    });
    html += fila('abrirMeGustaYoutube()', '👍 Me gusta de YouTube', 'De tu cuenta de YouTube');
    cont.innerHTML = html;
}

export function iniciarBiblioteca() {
    cargarListas();
    pintarListasLaterales();
    renderizarColas();
    if (typeof ytmActualizarBotonMeGusta === 'function') ytmActualizarBotonMeGusta();
}

// Esc cierra este panel antes que el de búsqueda (que puede estar debajo)
window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && bibliotecaAbierta()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        cerrarBiblioteca();
    }
}, true);

document.addEventListener('DOMContentLoaded', iniciarBiblioteca);
