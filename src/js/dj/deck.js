/* =========================================================================
   DECK: transporte (play, stop, mute), avance y salto temporal
   ========================================================================= */
import { store } from '../core/store.js';
import { actualizarTiempoDeck } from './monitor.js';
import { mostrarNotificacionFeedback } from '../ui/notifications.js';
import { formatearSegundos } from '../utils/helpers.js';
import { actualizarBadgeEstado } from '../youtube/youtubeApi.js';

/* =========================================================================
   ADELANTAR, RETROCEDER Y SALTO TEMPORAL (TIMELINE SEEK)
   ========================================================================= */
export function adelantarTrack(deck, deltaSeconds) {
    var player = (deck === 'A') ? store.playerA : store.playerB;
    if (!player || typeof player.getCurrentTime !== 'function' || typeof player.seekTo !== 'function') {
        mostrarNotificacionFeedback('Carga primero una canción en DECK ' + deck);
        return;
    }
    try {
        var cur = player.getCurrentTime() || 0;
        var dur = player.getDuration() || 0;
        var target = Math.max(0, cur + deltaSeconds);
        if (dur > 0) target = Math.min(target, Math.max(0, dur - 1));
        player.seekTo(target, true);
        actualizarTiempoDeck(deck, player);
        var sign = deltaSeconds >= 0 ? '+' : '';
        mostrarNotificacionFeedback('DECK ' + deck + ': ' + sign + deltaSeconds + 's (' + formatearSegundos(Math.floor(target)) + ')');
    } catch (e) {
        console.warn('Error en adelantarTrack:', e);
    }
}

export function clickTimelineSeek(event, deck) {
    var player = (deck === 'A') ? store.playerA : store.playerB;
    if (!player || typeof player.getDuration !== 'function' || typeof player.seekTo !== 'function') return;
    try {
        var dur = player.getDuration();
        if (!dur || dur <= 0) return;
        var rect = event.currentTarget.getBoundingClientRect();
        var clickX = event.clientX - rect.left;
        var pct = Math.max(0, Math.min(1, clickX / rect.width));
        var target = pct * dur;
        player.seekTo(target, true);
        actualizarTiempoDeck(deck, player);
        mostrarNotificacionFeedback('DECK ' + deck + ' saltó a ' + formatearSegundos(Math.floor(target)));
    } catch(e) {
        console.warn('Error en clickTimelineSeek:', e);
    }
}

export function clickWaveformSeek(event) {
    var canvas = document.getElementById('hwWaveformCanvas');
    if (!canvas) return;
    var rect = canvas.getBoundingClientRect();
    var clickX = event.clientX - rect.left;
    var half = rect.width / 2;
    if (clickX < half) {
        // Deck A
        if (store.playerA && typeof store.playerA.getDuration === 'function') {
            var dur = store.playerA.getDuration() || 0;
            if (dur > 0) {
                var pct = Math.max(0, Math.min(1, clickX / half));
                var target = pct * dur;
                store.playerA.seekTo(target, true);
                actualizarTiempoDeck('A', store.playerA);
                mostrarNotificacionFeedback('DECK A saltó a ' + formatearSegundos(Math.floor(target)));
            }
        }
    } else {
        // Deck B
        if (store.playerB && typeof store.playerB.getDuration === 'function') {
            var dur = store.playerB.getDuration() || 0;
            if (dur > 0) {
                var pct = Math.max(0, Math.min(1, (clickX - half) / half));
                var target = pct * dur;
                store.playerB.seekTo(target, true);
                actualizarTiempoDeck('B', store.playerB);
                mostrarNotificacionFeedback('DECK B saltó a ' + formatearSegundos(Math.floor(target)));
            }
        }
    }
}

/* =========================================================================
   CONTROLES DE TRANSPORTE Y CARGA DE VIDEOS
   ========================================================================= */
export function togglePlayDeck(deck) {
    var player = (deck === 'A') ? store.playerA : store.playerB;
    if (!player || typeof player.getPlayerState !== 'function') {
        mostrarNotificacionFeedback("Carga primero una pista en DECK " + deck);
        return;
    }

    store.isCueLoading[deck] = false; // Permitir reproducción manual intencional
    var state = -1;
    try {
        state = player.getPlayerState();
    } catch (e) {}

    var isCurrentlyPlaying = (state === 1 || state === 3 || (window.YT && state === YT.PlayerState.PLAYING));
    if (isCurrentlyPlaying) {
        if (typeof player.pauseVideo === 'function') player.pauseVideo();
    } else {
        if (typeof player.playVideo === 'function') player.playVideo();
    }
}

export function reiniciarDeck(deck) {
    var player = (deck === 'A') ? store.playerA : store.playerB;
    if (player && typeof player.seekTo === 'function') {
        player.seekTo(0, true);
    }
}

// Detener: pausa y vuelve a 00:00. No se usa stopVideo() porque descarga el vídeo
// y el deck dejaría de estar listo para la siguiente mezcla.
export function stopDeck(deck) {
    var player = (deck === 'A') ? store.playerA : store.playerB;
    if (!player || typeof player.getPlayerState !== 'function') {
        mostrarNotificacionFeedback("Carga primero una pista en DECK " + deck);
        return;
    }
    store.isCueLoading[deck] = false;
    try {
        if (typeof player.pauseVideo === 'function') player.pauseVideo();
        if (typeof player.seekTo === 'function') player.seekTo(0, true);
    } catch (e) {}
    actualizarBadgeEstado(deck, 'Detenido ⏹');
}

export function toggleMuteDeck(deck) {
    var player = (deck === 'A') ? store.playerA : store.playerB;
    if (!player || typeof player.mute !== 'function') {
        mostrarNotificacionFeedback("Carga primero una pista en DECK " + deck);
        return;
    }
    aplicarMuteDeck(deck, !store.deckMuted[deck]);
    mostrarNotificacionFeedback(store.deckMuted[deck] ? 'DECK ' + deck + ' silenciado' : 'DECK ' + deck + ' con sonido');
}

export function aplicarMuteDeck(deck, muted) {
    var player = (deck === 'A') ? store.playerA : store.playerB;
    store.deckMuted[deck] = muted;
    try {
        if (player && typeof player.mute === 'function') {
            if (muted) player.mute(); else player.unMute();
        }
    } catch (e) {}

    // Sincronizar todos los botones de mute de este deck (vista Clásica y Hardware)
    var botones = document.querySelectorAll('.js-mute-deck-' + deck);
    for (var i = 0; i < botones.length; i++) {
        var btn = botones[i];
        btn.classList.toggle('is-muted', muted);
        btn.setAttribute('aria-pressed', muted ? 'true' : 'false');
        btn.setAttribute('title', muted ? 'Quitar silencio DECK ' + deck : 'Silenciar DECK ' + deck);
        var icono = btn.querySelector('.js-mute-icon');
        var texto = btn.querySelector('.js-mute-text');
        if (icono) icono.innerText = muted ? '🔇' : '🔊';
        if (texto) texto.innerText = muted ? 'Muted' : 'Mute';
    }
}
