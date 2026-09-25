/* =========================================================================
   PERSISTENCIA EN localStorage (playlists, cola de YT Music y ajustes)
   Se guarda solo el identificador y los datos visibles de cada pista, nunca contenido de YouTube.
   ========================================================================= */
var STORAGE_KEY = 'djflow_state_v1';
var guardarTimer = null;
var estadoRestaurado = false; // No guardar nada hasta haber restaurado (evita pisar lo guardado con un estado vacío)

function leerEstadoGuardado() {
    try {
        var s = JSON.parse(localStorage.getItem(STORAGE_KEY));
        return (s && typeof s === 'object') ? s : null;
    } catch (e) {
        return null;
    }
}

function limpiarListaPistas(lista) {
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
            duration: String(t.duration || '04:00')
        };
    });
}

// Llamar tras cualquier cambio. Agrupa los guardados en 400 ms para no escribir en cada clic.
function guardarEstado() {
    if (!estadoRestaurado) return;
    clearTimeout(guardarTimer);
    guardarTimer = setTimeout(guardarEstadoAhora, 400);
}

function guardarEstadoAhora() {
    if (!estadoRestaurado) return;
    clearTimeout(guardarTimer);
    var estado = {
        playlists: { A: limpiarListaPistas(playlists.A), B: limpiarListaPistas(playlists.B) },
        currentTrackIndex: { A: currentTrackIndex.A, B: currentTrackIndex.B },
        ytmCurrentLinearIndex: ytmCurrentLinearIndex,
        ytmShuffleMode: ytmShuffleMode,
        autoDJActive: autoDJActive,
        triggerSecondsBeforeEnd: triggerSecondsBeforeEnd,
        fadeDurationSeconds: fadeDurationSeconds,
        selectedTransitionFX: selectedTransitionFX,
        hotCues: (typeof hotCues !== 'undefined') ? hotCues : {}
    };
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(estado));
    } catch (e) {}
}

function indiceValido(i, lista) {
    return (typeof i === 'number' && i >= 0 && i < lista.length) ? i : (lista.length > 0 ? 0 : -1);
}

// Restaura datos y ajustes al cargar la página (no necesita la API de YouTube).
// Los reproductores se crean después, en cargarPistasActualesEnDecks().
function restaurarEstado() {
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
            autoDJActive = false;
            sincronizarChecksAutoDJ();
        }
        ytmShuffleMode = (s.ytmShuffleMode === true);
        ytmRepeatMode = !ytmShuffleMode;
        if (typeof normalizarHotCues === 'function') hotCues = normalizarHotCues(s.hotCues);

        // 2. Playlists e índices
        if (s.playlists) {
            playlists.A = limpiarListaPistas(s.playlists.A);
            playlists.B = limpiarListaPistas(s.playlists.B);
        }
        var cti = s.currentTrackIndex || {};
        currentTrackIndex.A = indiceValido(cti.A, playlists.A);
        currentTrackIndex.B = indiceValido(cti.B, playlists.B);
        ytmCurrentLinearIndex = Math.max(0, indiceValido(s.ytmCurrentLinearIndex, ytmGetUnifiedQueue()));

        renderizarPlaylistUI('A');
        renderizarPlaylistUI('B');
        renderizarYtmQueue();
        ytmActualizarRepeatShuffleUI();

        var total = playlists.A.length + playlists.B.length;
        if (total > 0) {
            mostrarNotificacionFeedback('🎵 Sesión restaurada: ' + total + (total === 1 ? ' canción' : ' canciones'));
        }
    } catch (e) {
        console.warn('No se pudo restaurar la sesión guardada:', e);
    }
    estadoRestaurado = true;
}

// Se llama desde onYouTubeIframeAPIReady(): carga en CUE (en pausa, sin sonar) la pista actual de cada deck
function cargarPistasActualesEnDecks() {
    var cola = ytmGetUnifiedQueue();
    var vista = localStorage.getItem('djflow_view_mode') || 'classic';
    if (vista === 'ytmusic' && cola.length > 0) {
        // En YT Music suena el deck dominante (A al arrancar): cargar ahí la canción actual de la cola
        isCueLoading['A'] = true;
        crearOActualizarPlayer('A', cola[ytmCurrentLinearIndex].id, true);
        if (cola.length > 1) ytmPreCueFollowingTrack('B');
        return;
    }
    ['A', 'B'].forEach(function (d) {
        var i = currentTrackIndex[d];
        var yaTienePlayer = (d === 'A') ? !!playerA : !!playerB;
        if (i >= 0 && i < playlists[d].length && !yaTienePlayer) {
            isCueLoading[d] = true;
            crearOActualizarPlayer(d, playlists[d][i].id, true);
        }
    });
}

// Guardar de inmediato al cerrar o recargar la pestaña (por si hay un guardado pendiente)
window.addEventListener('pagehide', guardarEstadoAhora);

// Restaurar la sesión en cuanto el HTML está listo, sin esperar a YouTube
document.addEventListener('DOMContentLoaded', restaurarEstado);
