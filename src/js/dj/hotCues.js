import { store } from '../core/store.js';
import { actualizarTiempoDeck } from './monitor.js';
import { mostrarNotificacionFeedback } from '../ui/notifications.js';
import { formatearSegundos } from '../utils/helpers.js';
import { guardarEstado } from '../utils/storage.js';

/* =========================================================================
   HOT CUES Y LOOPS (solo getCurrentTime() y seekTo() de la API oficial)
   Los hot cues se guardan por vídeo, no por deck: en YT Music la misma canción
   alterna entre A y B en cada mezcla y debe conservar sus cues.
   ========================================================================= */
var MAX_HOT_CUES = 4;
var loops = { A: null, B: null };      // loops[deck] = { videoId, start, end|null }
var loopTimer = null;                  // Solo corre mientras hay algún loop activo

export function playerDeDeck(deck) {
    return (deck === 'A') ? store.playerA : store.playerB;
}

export function videoIdDeDeck(deck) {
    var p = playerDeDeck(deck);
    try {
        var vd = (p && typeof p.getVideoData === 'function') ? p.getVideoData() : null;
        return (vd && vd.video_id) ? vd.video_id : null;
    } catch (e) {
        return null;
    }
}

export function tiempoActualDeck(deck) {
    var p = playerDeDeck(deck);
    try {
        return (p && typeof p.getCurrentTime === 'function') ? (p.getCurrentTime() || 0) : null;
    } catch (e) {
        return null;
    }
}

// Descarta datos guardados con formato inválido (por ejemplo, de versiones anteriores)
export function normalizarHotCues(obj) {
    var limpio = {};
    if (!obj || typeof obj !== 'object') return limpio;
    Object.keys(obj).forEach(function (vid) {
        if (!/^[a-zA-Z0-9_-]{11}$/.test(vid) || !obj[vid] || typeof obj[vid] !== 'object') return;
        var cues = {};
        for (var n = 1; n <= MAX_HOT_CUES; n++) {
            var t = obj[vid][n];
            if (typeof t === 'number' && isFinite(t) && t >= 0) cues[n] = t;
        }
        if (Object.keys(cues).length > 0) limpio[vid] = cues;
    });
    return limpio;
}

/* -------------------------------------------------------------------------
   HOT CUES
   Clic: si el cue está vacío lo guarda en la posición actual; si existe, salta a él.
   Shift + clic: lo borra.
   ------------------------------------------------------------------------- */
export function dispararHotCue(deck, n, borrar) {
    var vid = videoIdDeDeck(deck);
    var t = tiempoActualDeck(deck);
    if (!vid || t === null) {
        mostrarNotificacionFeedback('Carga primero una canción en DECK ' + deck);
        return;
    }
    var cues = store.hotCues[vid] || {};

    if (borrar) {
        if (cues[n] === undefined) return;
        delete cues[n];
        mostrarNotificacionFeedback('Hot cue ' + n + ' borrado');
    } else if (cues[n] === undefined) {
        cues[n] = Math.round(t * 100) / 100;
        mostrarNotificacionFeedback('📍 Hot cue ' + n + ' guardado en ' + formatearSegundos(Math.floor(cues[n])));
    } else {
        try { playerDeDeck(deck).seekTo(cues[n], true); } catch (e) {}
        actualizarTiempoDeck(deck, playerDeDeck(deck));
    }

    if (Object.keys(cues).length > 0) store.hotCues[vid] = cues;
    else delete store.hotCues[vid];

    pintarHotCues('A');
    pintarHotCues('B');
    if (typeof guardarEstado === 'function') guardarEstado();
}

export function clickHotCue(event, deck, n) {
    dispararHotCue(deck, n, !!(event && event.shiftKey));
}

export function pintarHotCues(deck) {
    var cues = store.hotCues[videoIdDeDeck(deck)] || {};
    for (var n = 1; n <= MAX_HOT_CUES; n++) {
        var btn = document.getElementById('hotCue' + deck + n);
        if (!btn) continue;
        var existe = (cues[n] !== undefined);
        btn.classList.toggle('is-set', existe);
        btn.textContent = existe ? (n + ' · ' + formatearSegundos(Math.floor(cues[n]))) : String(n);
        btn.setAttribute('title', existe
            ? 'Saltar al hot cue ' + n + ' (Shift + clic para borrarlo)'
            : 'Guardar hot cue ' + n + ' en la posición actual');
    }
}

/* -------------------------------------------------------------------------
   LOOPS POR POSICIÓN (IN / OUT / EXIT), sin BPM
   ------------------------------------------------------------------------- */
export function marcarLoop(deck, extremo) {
    var vid = videoIdDeDeck(deck);
    var t = tiempoActualDeck(deck);
    if (!vid || t === null) {
        mostrarNotificacionFeedback('Carga primero una canción en DECK ' + deck);
        return;
    }

    if (extremo === 'in') {
        loops[deck] = { videoId: vid, start: t, end: null };
        mostrarNotificacionFeedback('🔁 Loop IN en ' + formatearSegundos(Math.floor(t)) + ' — marca OUT para cerrarlo');
    } else {
        var l = loops[deck];
        if (!l || l.videoId !== vid) {
            mostrarNotificacionFeedback('Marca primero el inicio del loop (IN)');
            return;
        }
        if (t - l.start < 0.5) {
            mostrarNotificacionFeedback('El final del loop debe estar después del inicio');
            return;
        }
        l.end = t;
        try { playerDeDeck(deck).seekTo(l.start, true); } catch (e) {}
        mostrarNotificacionFeedback('🔁 Loop activo: ' + formatearSegundos(Math.floor(l.start)) + ' – ' + formatearSegundos(Math.floor(l.end)));
    }
    pintarLoop(deck);
    actualizarLoopTimer();
}

export function salirLoop(deck, silencioso) {
    if (!loops[deck]) return;
    loops[deck] = null;
    pintarLoop(deck);
    actualizarLoopTimer();
    if (!silencioso) mostrarNotificacionFeedback('Loop desactivado en DECK ' + deck);
}

export function pintarLoop(deck) {
    var l = loops[deck];
    var btnIn = document.getElementById('loopIn' + deck);
    var btnOut = document.getElementById('loopOut' + deck);
    var btnExit = document.getElementById('loopExit' + deck);
    if (btnIn) btnIn.classList.toggle('is-set', !!l);
    if (btnOut) btnOut.classList.toggle('is-set', !!(l && l.end !== null));
    if (btnExit) {
        var activo = !!(l && l.end !== null);
        btnExit.classList.toggle('is-active', activo);
        btnExit.disabled = !l;
        btnExit.textContent = activo ? 'EXIT 🔁' : 'EXIT';
    }
}

// Comprueba los loops cada 50 ms, pero solo mientras exista alguno (no carga el monitor general de 300 ms)
export function actualizarLoopTimer() {
    var hayLoop = !!(loops.A || loops.B);
    if (hayLoop && !loopTimer) {
        loopTimer = setInterval(comprobarLoops, 50);
    } else if (!hayLoop && loopTimer) {
        clearInterval(loopTimer);
        loopTimer = null;
    }
}

export function comprobarLoops() {
    ['A', 'B'].forEach(function (d) {
        var l = loops[d];
        if (!l) return;
        // Si el deck cargó otro vídeo (p. ej. tras una mezcla), el loop ya no aplica
        if (videoIdDeDeck(d) !== l.videoId) {
            salirLoop(d, true);
            return;
        }
        if (l.end === null) return;
        var t = tiempoActualDeck(d);
        if (t !== null && t >= l.end) {
            try { playerDeDeck(d).seekTo(l.start, true); } catch (e) {}
        }
    });
}
