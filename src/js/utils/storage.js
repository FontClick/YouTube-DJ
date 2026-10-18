import { repartirCola, unirListasAntiguas } from '../core/cola.js';
import { store } from '../core/store.js';
import { normalizarHotCues } from '../dj/hotCues.js';
import { sincronizarChecksAutoDJ } from '../dj/mixer.js';
import { mostrarNotificacionFeedback } from '../ui/notifications.js';
import { renderizarColas } from '../ui/playlist.js';
import {
    setFadeDuration,
    setTransitionFX,
    setTriggerSeconds,
    ytmActualizarRepeatShuffleUI,
    ytmGetUnifiedQueue,
    ytmPreCueFollowingTrack
} from '../ui/ytmusic.js';
import { crearOActualizarPlayer } from '../youtube/youtubeApi.js';

/* =========================================================================
   PERSISTENCIA EN localStorage (lista común de canciones y ajustes)
   Se guarda solo el identificador y los datos visibles de cada pista, nunca contenido de YouTube.
   ========================================================================= */
var STORAGE_KEY = 'djflow_state_v1';
var guardarTimer = null;
var estadoRestaurado = false; // No guardar nada hasta haber restaurado (evita pisar lo guardado con un estado vacío)

export function leerEstadoGuardado() {
    try {
        var s = JSON.parse(localStorage.getItem(STORAGE_KEY));
        return (s && typeof s === 'object') ? s : null;
    } catch (e) {
        return null;
    }
}

export function limpiarListaPistas(lista) {
    if (!Array.isArray(lista)) return [];
    return lista.filter(function (t) {
        return t && typeof t.id === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(t.id);
    }).map(function (t) {
        return {
            id: t.id,
            url: 'https://www.youtube.com/watch?v=' + t.id,
            title: String(t.title || ('YouTube Track (' + t.id + ')')),
            author: String(t.author || 'YouTube Music'),
            thumbnail: 'https://img.youtube.com/vi/' + t.id + '/mqdefault.jpg',
            duration: String(t.duration || '04:00'),
            deck: (t.deck === 'A' || t.deck === 'B') ? t.deck : null // sin deck: repartirCola() lo asigna
        };
    });
}

// Llamar tras cualquier cambio. Agrupa los guardados en 400 ms para no escribir en cada clic.
export function guardarEstado() {
    if (!estadoRestaurado) return;
    clearTimeout(guardarTimer);
    guardarTimer = setTimeout(guardarEstadoAhora, 400);
}

export function guardarEstadoAhora() {
    if (!estadoRestaurado) return;
    clearTimeout(guardarTimer);
    var estado = {
        // Una sola lista (cada canción con su deck): las colas de los decks salen de ella (core/cola.js)
        colaComun: true,
        currentTrackIndex: { A: store.currentTrackIndex.A, B: store.currentTrackIndex.B },
        ytmQueue: limpiarListaPistas(store.ytmQueue),
        ytmCurrentLinearIndex: store.ytmCurrentLinearIndex,
        ytmShuffleMode: store.ytmShuffleMode,
        autoDJActive: store.autoDJActive,
        triggerSecondsBeforeEnd: store.triggerSecondsBeforeEnd,
        fadeDurationSeconds: store.fadeDurationSeconds,
        selectedTransitionFX: store.selectedTransitionFX,
        hotCues: (typeof store.hotCues !== 'undefined') ? store.hotCues : {}
    };
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(estado));
    } catch (e) {}
}

export function indiceValido(i, lista) {
    return (typeof i === 'number' && i >= 0 && i < lista.length) ? i : (lista.length > 0 ? 0 : -1);
}

// Restaura datos y ajustes al cargar la página (no necesita la API de YouTube).
// Los reproductores se crean después, en cargarPistasActualesEnDecks().
export function restaurarEstado() {
    var s = leerEstadoGuardado();
    if (!s) {
        estadoRestaurado = true;
        return;
    }

    try {
        // 1. Ajustes
        if (typeof s.triggerSecondsBeforeEnd === 'number') setTriggerSeconds(s.triggerSecondsBeforeEnd);
        if (typeof s.fadeDurationSeconds === 'number') setFadeDuration(s.fadeDurationSeconds);
        if (typeof s.selectedTransitionFX === 'string') setTransitionFX(s.selectedTransitionFX);
        if (s.autoDJActive === false) {
            store.autoDJActive = false;
            sincronizarChecksAutoDJ();
        }
        store.ytmShuffleMode = (s.ytmShuffleMode === true);
        store.ytmRepeatMode = !store.ytmShuffleMode;
        if (typeof normalizarHotCues === 'function') store.hotCues = normalizarHotCues(s.hotCues);

        // 2. Lista común e índices
        var cti = s.currentTrackIndex || {};
        if (s.colaComun) {
            store.ytmQueue = limpiarListaPistas(s.ytmQueue);
            repartirCola(null);
            store.currentTrackIndex.A = indiceValido(cti.A, store.playlists.A);
            store.currentTrackIndex.B = indiceValido(cti.B, store.playlists.B);
        } else {
            // Sesión de cuando cada vista tenía su lista: se juntan en una sin repetir.
            // Las guardadas antes de la etapa 9 no tienen cola de YT Music (era A0, B0, A1...)
            var viejas = s.playlists || {};
            var a = limpiarListaPistas(viejas.A), b = limpiarListaPistas(viejas.B);
            store.ytmQueue = unirListasAntiguas({ A: a, B: b }, Array.isArray(s.ytmQueue) ? limpiarListaPistas(s.ytmQueue) : []);
            // La canción actual de cada deck sigue siendo la misma (se busca por su vídeo)
            var porId = function (t) {
                if (!t) return null;
                for (var k = 0; k < store.ytmQueue.length; k++) if (store.ytmQueue[k].id === t.id) return store.ytmQueue[k];
                return null;
            };
            repartirCola({ A: porId(a[indiceValido(cti.A, a)]), B: porId(b[indiceValido(cti.B, b)]) });
        }
        store.ytmCurrentLinearIndex = Math.max(0, indiceValido(s.ytmCurrentLinearIndex, store.ytmQueue));

        renderizarColas();
        ytmActualizarRepeatShuffleUI();

        var total = store.ytmQueue.length;
        if (total > 0) {
            mostrarNotificacionFeedback('🎵 Sesión restaurada: ' + total + (total === 1 ? ' canción' : ' canciones'));
        }
    } catch (e) {
        console.warn('No se pudo restaurar la sesión guardada:', e);
    }
    estadoRestaurado = true;
}

// Se llama desde onYouTubeIframeAPIReady(): carga en CUE (en pausa, sin sonar) la pista actual de cada deck
export function cargarPistasActualesEnDecks() {
    var cola = ytmGetUnifiedQueue();
    var vista = localStorage.getItem('djflow_view_mode') || 'classic';
    if (vista === 'ytmusic' && cola.length > 0) {
        // En YT Music suena el deck dominante (A al arrancar): cargar ahí la canción actual de la cola
        store.isCueLoading['A'] = true;
        crearOActualizarPlayer('A', cola[store.ytmCurrentLinearIndex].id, true);
        if (cola.length > 1) ytmPreCueFollowingTrack('B');
        return;
    }
    ['A', 'B'].forEach(function (d) {
        var i = store.currentTrackIndex[d];
        var yaTienePlayer = (d === 'A') ? !!store.playerA : !!store.playerB;
        if (i >= 0 && i < store.playlists[d].length && !yaTienePlayer) {
            store.isCueLoading[d] = true;
            crearOActualizarPlayer(d, store.playlists[d][i].id, true);
        }
    });
}

// Guardar de inmediato al cerrar o recargar la pestaña (por si hay un guardado pendiente)
window.addEventListener('pagehide', guardarEstadoAhora);

// Restaurar la sesión en cuanto el HTML está listo, sin esperar a YouTube
document.addEventListener('DOMContentLoaded', restaurarEstado);
