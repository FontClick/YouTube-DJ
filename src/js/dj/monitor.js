/* =========================================================================
   MONITOR EN TIEMPO REAL: reloj, cuenta regresiva y disparo del Auto-DJ
   ========================================================================= */
import { store } from '../core/store.js';
import { ejecutarCrossfade } from './crossfader.js';
import { actualizarLedVuMeters } from './mixer.js';
import {
    ytmActualizarPlayState,
    ytmAvanzarSiguienteEnCola,
    ytmSincronizarBotonMezcla
} from '../ui/ytmusic.js';
import { formatearSegundos } from '../utils/helpers.js';

/* =========================================================================
   MONITOR EN TIEMPO REAL (RELOJ, CUENTA REGRESIVA Y DISPARADOR AUTOMÁTICO)
   ========================================================================= */
export function monitorLoop() {
    if (!store.isApiReady) return;

    // Actualizar tiempos y barras de progreso de los Decks que estén cargados
    if (store.playerA) actualizarTiempoDeck('A', store.playerA);
    if (store.playerB) actualizarTiempoDeck('B', store.playerB);

    if (store.currentStudioViewMode === 'ytmusic') {
        ytmActualizarPlayState();
    }

    if (store.currentStudioViewMode === 'hardware') {
        actualizarLedVuMeters();
        var cdElem = document.getElementById('countdownTimer');
        var hwCdElem = document.getElementById('hwCountdownDigits');
        if (cdElem && hwCdElem) hwCdElem.innerText = cdElem.innerText;
    }

    if (store.currentStudioViewMode === 'ytmusic') ytmSincronizarBotonMezcla();

    // Si hay un crossfade actualmente ejecutándose, no interferir
    if (store.isCrossfading) return;

    // Determinar cuál es el deck emisor (fuente) según la dirección configurada
    var sourceDeck = (store.currentDirection === 'A_to_B') ? 'A' : 'B';
    var targetDeck = (store.currentDirection === 'A_to_B') ? 'B' : 'A';
    var sourcePlayer = (sourceDeck === 'A') ? store.playerA : store.playerB;
    var targetPlayer = (targetDeck === 'A') ? store.playerA : store.playerB;

    var headline = document.getElementById('liveStatusHeadline');
    var countdownTimer = document.getElementById('countdownTimer');
    var pulse = document.getElementById('livePulse');

    // Verificar si el reproductor emisor está disponible
    if (!sourcePlayer || typeof sourcePlayer.getPlayerState !== 'function') {
        if (pulse) {
            pulse.style.background = 'var(--text-dim)';
            pulse.style.boxShadow = 'none';
        }
        if (headline) headline.innerText = 'Carga canciones en DECK A y DECK B para comenzar.';
        if (countdownTimer) {
            countdownTimer.innerText = '--:--';
            countdownTimer.style.color = 'var(--text-dim)';
        }
        return;
    }

    var state = sourcePlayer.getPlayerState();

    if (state === YT.PlayerState.PLAYING) {
        pulse.style.background = 'var(--green-accent)';
        pulse.style.boxShadow = '0 0 10px var(--green-accent)';

        var currentTime = sourcePlayer.getCurrentTime() || 0;
        var duration = sourcePlayer.getDuration() || 0;

        if (duration > 0) {
            var timeLeft = Math.max(0, duration - currentTime);
            var secondsUntilFade = timeLeft - store.triggerSecondsBeforeEnd;

            if (store.autoDJActive) {
                if (!targetPlayer) {
                    headline.innerHTML = `Track activo: <strong>DECK ${sourceDeck}</strong> | <em>Carga una canción en DECK ${targetDeck} para preparar la mezcla</em>`;
                    countdownTimer.innerText = '--:--';
                    countdownTimer.style.color = 'var(--amber-accent)';
                    return;
                }

                var fxBadge = (store.selectedTransitionFX === 'random') ? '🎲 FX' : (store.selectedTransitionFX === 'vinyl_brake' ? '🛑 Vinilo' : (store.selectedTransitionFX === 'noise_riser' ? '🌪️ Riser' : (store.selectedTransitionFX === 'drop_slam' ? '💥 Drop' : (store.selectedTransitionFX === 'stutter_gate' ? '⚡ Stutter' : '🎧 Suave'))));
                headline.innerHTML = `Track activo: <strong>DECK ${sourceDeck}</strong> | Mezclando hacia <strong>DECK ${targetDeck}</strong> (${fxBadge})`;

                if (secondsUntilFade > 0) {
                    countdownTimer.innerText = formatearSegundos(Math.ceil(secondsUntilFade));
                    countdownTimer.style.color = 'var(--amber-accent)';
                } else {
                    countdownTimer.innerText = '¡MEZCLANDO YA!';
                    countdownTimer.style.color = 'var(--green-accent)';

                    // 🚀 DISPARO AUTOMÁTICO DE LA MEZCLA
                    if (store.currentStudioViewMode === 'ytmusic') {
                        ytmAvanzarSiguienteEnCola(false);
                    } else {
                        ejecutarCrossfade(sourceDeck, targetDeck, 'auto');
                    }
                }
            } else {
                headline.innerText = `Track activo: DECK ${sourceDeck} (Auto-DJ Pausado)`;
                countdownTimer.innerText = 'OFF';
                countdownTimer.style.color = 'var(--text-dim)';
            }
        }
    } else {
        pulse.style.background = 'var(--text-dim)';
        pulse.style.boxShadow = 'none';
        if (!store.autoDJActive) {
            headline.innerText = 'Auto-DJ Desactivado. Control Manual.';
            countdownTimer.innerText = 'OFF';
        } else {
            headline.innerText = `DECK ${sourceDeck} en espera. Dale PLAY para arrancar la sesión.`;
            countdownTimer.innerText = '--:--';
        }
    }

    // Sincronizar elementos de YouTube Music Mode
    if (store.currentStudioViewMode === 'ytmusic') {
        var ytmCd = document.getElementById('ytmCountdownBadge');
        ytmSincronizarBotonMezcla();
        if (ytmCd && countdownTimer) ytmCd.innerText = countdownTimer.innerText;

        var playBtnYtm = document.getElementById('ytmBottomPlayBtn');
        var waveOverlay = document.getElementById('ytmPlayingWaveOverlay');
        var activeDeckCur = (store.volumeB > store.volumeA) ? 'B' : 'A';
        var actPlayer = (activeDeckCur === 'A') ? store.playerA : store.playerB;
        var isActPlaying = false;
        try {
            if (actPlayer && typeof actPlayer.getPlayerState === 'function') {
                isActPlaying = (actPlayer.getPlayerState() === YT.PlayerState.PLAYING);
            }
        } catch(e) {}

        if (playBtnYtm) playBtnYtm.innerText = isActPlaying ? '⏸' : '▶';
        if (waveOverlay) waveOverlay.style.display = isActPlaying ? 'flex' : 'none';
    }
}

export function actualizarTiempoDeck(deck, player) {
    try {
        if (!player || typeof player.getCurrentTime !== 'function') return;
        var curr = player.getCurrentTime() || 0;
        var dur = player.getDuration() || 0;
        // Deck mostrando la portada de DJFlow Music (sin canciones): el reloj a cero, no el del vídeo tapado
        var card = document.getElementById('cardDeck' + deck);
        if (card && card.classList.contains('deck-sin-pista')) {
            curr = 0;
            dur = 0;
        }

        var elemCurr = document.getElementById('timeCurrent' + deck);
        var elemTotal = document.getElementById('timeTotal' + deck);
        var elemProg = document.getElementById('progFillA');
        if (deck === 'B') elemProg = document.getElementById('progFillB');

        if (elemCurr) elemCurr.innerText = formatearSegundos(Math.floor(curr));
        if (elemTotal) elemTotal.innerText = '/ ' + formatearSegundos(Math.floor(dur));

        if (elemProg) {
            elemProg.style.width = (dur > 0 ? Math.min(100, Math.max(0, (curr / dur) * 100)) : 0) + '%';
        }

        // Sincronizar reloj de cabecera hardware
        var hwTimeElem = document.getElementById('hwTime' + deck);
        if (hwTimeElem) {
            hwTimeElem.innerText = formatearSegundos(Math.floor(curr)) + ' / ' + formatearSegundos(Math.floor(dur));
        }

        // Sincronizar timeline & scrubber bar en Hardware mode
        var hwSeekCurrent = document.getElementById('hwCurrentTime' + deck);
        var hwSeekEnd = document.getElementById('hwTotalTime' + deck);
        var hwSeekProg = document.getElementById('timelineProgress' + deck);
        var hwSeekHead = document.getElementById('timelineHead' + deck);

        if (hwSeekCurrent) hwSeekCurrent.innerText = formatearSegundos(Math.floor(curr));
        if (hwSeekEnd) hwSeekEnd.innerText = formatearSegundos(Math.floor(dur));
        if (dur > 0) {
            var seekPct = Math.min(100, Math.max(0, (curr / dur) * 100));
            if (hwSeekProg) hwSeekProg.style.width = seekPct + '%';
            if (hwSeekHead) hwSeekHead.style.left = seekPct + '%';
        } else {
            if (hwSeekProg) hwSeekProg.style.width = '0%';
            if (hwSeekHead) hwSeekHead.style.left = '0%';
        }

        // Sincronizar barra y tiempos en YouTube Music Mode
        // (con la cola vacía y nada sonando se queda en 0: ver ytmMostrarSinPista)
        if (store.currentStudioViewMode === 'ytmusic' && !document.body.classList.contains('ytm-sin-pista')) {
            var isAudible = (deck === 'A' && store.volumeA >= store.volumeB) || (deck === 'B' && store.volumeB > store.volumeA);
            if (isAudible) {
                var ytmCur = document.getElementById('ytmTimeCurrent');
                var ytmDur = document.getElementById('ytmTimeDuration');
                var ytmFill = document.getElementById('ytmBottomProgressFill');
                var ytmCardDur = document.getElementById('ytmCurrentDuration');
                if (ytmCur) ytmCur.innerText = formatearSegundos(Math.floor(curr));
                if (ytmDur) ytmDur.innerText = formatearSegundos(Math.floor(dur));
                if (ytmCardDur) ytmCardDur.innerText = formatearSegundos(Math.floor(dur));
                if (ytmFill && dur > 0) ytmFill.style.width = Math.min(100, (curr / dur) * 100) + '%';
            }
        }
    } catch (e) {
        // Silencioso mientras el reproductor no esté inicializado
    }
}
