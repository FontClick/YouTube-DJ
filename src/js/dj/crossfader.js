/* =========================================================================
   CROSSFADER: motor de mezcla y control manual
   ========================================================================= */
import { store } from '../core/store.js';
import { WebAudioFXEngine } from './effects.js';
import { setDirection } from './mixer.js';
import { notificar } from '../ui/notifications.js';
import { avanzarSiguienteTrackEnCola } from '../ui/playlist.js';
import { sincronizarControlesHardware } from '../ui/views.js';
import {
    renderizarYtmQueue,
    ytmActualizarDeckVisible,
    ytmActualizarPlayState,
    ytmAvanzarSiguienteEnCola,
    ytmPreCueFollowingTrack,
    ytmSincronizarBotonMezcla
} from '../ui/ytmusic.js';
import { actualizarBadgeEstado } from '../youtube/youtubeApi.js';

/* =========================================================================
   MOTOR DE CROSSFADE (AUDIO REAL DE YOUTUBE + FADE VISUAL)
   ========================================================================= */
export function ejecutarCrossfade(desdeDeck, haciaDeck, origenTrigger) {
    if (store.isCrossfading) return;
    store.isCrossfading = true;
    if (typeof ytmSincronizarBotonMezcla === 'function') ytmSincronizarBotonMezcla();

    var playerDesde = (desdeDeck === 'A') ? store.playerA : store.playerB;
    var playerHacia = (haciaDeck === 'A') ? store.playerA : store.playerB;

    if (!playerDesde || !playerHacia) {
        if (origenTrigger === 'manual') {
            notificar('Debes cargar canciones en ambos Decks para poder realizar la mezcla.', 'aviso');
        }
        store.isCrossfading = false;
        if (typeof ytmSincronizarBotonMezcla === 'function') ytmSincronizarBotonMezcla();
        return;
    }

    // Desbloquear contexto de audio nativo
    WebAudioFXEngine.unlock();
    var cardDesde = document.getElementById('cardDeck' + desdeDeck);
    var cardHacia = document.getElementById('cardDeck' + haciaDeck);
    var studioBox = document.querySelector('.studio-container');

    var startVolDesde = (desdeDeck === 'A') ? store.volumeA : store.volumeB;
    var startVolHacia = (haciaDeck === 'A') ? store.volumeA : store.volumeB;

    // Determinar efecto a utilizar (específico o aleatorio)
    var fxPool = ['vinyl_brake', 'noise_riser', 'drop_slam', 'stutter_gate', 'smooth'];
    var fxToUse = store.selectedTransitionFX;
    if (fxToUse === 'random') {
        fxToUse = fxPool[Math.floor(Math.random() * fxPool.length)];
    }
    store.currentActiveFX = fxToUse;

    var fxNames = {
        'smooth': '🎧 Suave',
        'vinyl_brake': '🛑 Frenazo',
        'noise_riser': '🌪️ Ruido Blanco',
        'drop_slam': '💥 Drop Mix',
        'stutter_gate': '⚡ Stutter Gate'
    };

    actualizarBadgeEstado(desdeDeck, fxNames[fxToUse] + ' 🔀', 'fading');
    actualizarBadgeEstado(haciaDeck, 'Entrando... 🔀', 'fading');

    var headline = document.getElementById('liveStatusHeadline');
    if (headline) {
        var randomTag = (store.selectedTransitionFX === 'random') ? ' [🎲 Aleatorio]' : '';
        headline.innerHTML = `Mezclando <strong>DECK ${desdeDeck} ➔ DECK ${haciaDeck}</strong> con <strong>${fxNames[fxToUse]}${randomTag}</strong>`;
    }

    store.isCueLoading[haciaDeck] = false; // Permitir reproducción del deck receptor
    var durationSec = Math.max(1, store.fadeDurationSeconds);

    // Iniciar inmediatamente playerHacia en silencio (volumen 0) dentro del gesto de usuario
    // para que el navegador desbloquee el autoplay y esté listo para el fade
    try {
        if (playerHacia) {
            playerHacia.setVolume(0);
            if (typeof playerHacia.playVideo === 'function') {
                playerHacia.playVideo();
            }
        }
    } catch(e) {}

    // =================================================================
    // DISPARO DE COMPORTAMIENTOS SEGÚN EL EFECTO SELECCIONADO
    // =================================================================

    if (fxToUse === 'vinyl_brake') {
        // EFECTO 1: FRENAZO DE VINILO
        var brakeDur = Math.min(3, durationSec);
        if (cardDesde) cardDesde.classList.add('fx-vinyl-brake');
        WebAudioFXEngine.playVinylBrake(brakeDur);

        try {
            if (playerDesde && typeof playerDesde.setPlaybackRate === 'function') {
                playerDesde.setPlaybackRate(0.5);
            }
        } catch(e) {}

        var brakeStart = Date.now();
        if (store.crossfadeInterval) clearInterval(store.crossfadeInterval);

        store.crossfadeInterval = setInterval(function() {
            var elapsed = (Date.now() - brakeStart) / 1000;
            var p = Math.min(1, elapsed / brakeDur);

            if (p > 0.5 && playerDesde) {
                try { playerDesde.setPlaybackRate(0.25); } catch(e) {}
            }

            var currentVolDesde = Math.round(startVolDesde * Math.pow(1 - p, 2));
            var newVolA = (desdeDeck === 'A') ? currentVolDesde : 0;
            var newVolB = (desdeDeck === 'A') ? 0 : currentVolDesde;
            aplicarNivelesVolumen(newVolA, newVolB);

            var faderPos = (desdeDeck === 'A') ? Math.round(p * 50) : Math.round(100 - p * 50);
            document.getElementById('masterCrossfader').value = faderPos;

            if (p >= 1) {
                clearInterval(store.crossfadeInterval);
                store.crossfadeInterval = null;

                try {
                    playerDesde.setPlaybackRate(1.0);
                    playerDesde.setVolume(0);
                    playerDesde.pauseVideo();
                    playerHacia.setPlaybackRate(1.0);
                    playerHacia.setVolume(100);
                    playerHacia.playVideo();
                } catch(e) {}

                aplicarNivelesVolumen((desdeDeck === 'A' ? 0 : 100), (desdeDeck === 'A' ? 100 : 0));
                document.getElementById('masterCrossfader').value = (desdeDeck === 'A' ? 100 : 0);
                if (cardHacia) cardHacia.classList.add('fx-strobe-flash');

                finalizarCrossfade(desdeDeck, haciaDeck);
            }
        }, 50);

    } else if (fxToUse === 'noise_riser') {
        // EFECTO 2: RUIDO BLANCO / RISER SWEEP
        if (cardDesde) cardDesde.classList.add('fx-noise-riser');
        if (cardHacia) cardHacia.classList.add('fx-noise-riser');
        WebAudioFXEngine.playNoiseRiser(durationSec);

        try {
            playerHacia.setVolume(0);
            playerHacia.playVideo();
        } catch(e) {}

        var riserStart = Date.now();
        var durationMs = durationSec * 1000;
        if (store.crossfadeInterval) clearInterval(store.crossfadeInterval);

        store.crossfadeInterval = setInterval(function() {
            var elapsed = Date.now() - riserStart;
            var p = Math.min(1, elapsed / durationMs);

            var currentVolDesde = (p < 0.7) ? Math.round(startVolDesde * (1 - p * 0.5)) : Math.round(startVolDesde * (1 - p) * 1.5);
            var currentVolHacia = (p < 0.4) ? Math.round(100 * p * 0.4) : Math.round(100 * p);

            currentVolDesde = Math.max(0, Math.min(100, currentVolDesde));
            currentVolHacia = Math.max(0, Math.min(100, currentVolHacia));

            var newVolA = (desdeDeck === 'A') ? currentVolDesde : currentVolHacia;
            var newVolB = (desdeDeck === 'A') ? currentVolHacia : currentVolDesde;
            aplicarNivelesVolumen(newVolA, newVolB);

            var faderPos = (desdeDeck === 'A') ? Math.round(p * 100) : Math.round((1 - p) * 100);
            document.getElementById('masterCrossfader').value = faderPos;

            if (p >= 1) {
                clearInterval(store.crossfadeInterval);
                store.crossfadeInterval = null;

                try {
                    playerDesde.setVolume(0);
                    playerDesde.pauseVideo();
                    playerHacia.setVolume(100);
                } catch(e) {}

                if (studioBox) studioBox.classList.add('fx-screen-shake');
                if (cardHacia) cardHacia.classList.add('fx-strobe-flash');
                finalizarCrossfade(desdeDeck, haciaDeck);
            }
        }, 50);

    } else if (fxToUse === 'drop_slam') {
        // EFECTO 3: CORTE CON IMPACTO (DROP MIX / SLAM)
        var waitTime = Math.max(400, (durationSec - 0.5) * 1000);
        if (store.crossfadeInterval) clearInterval(store.crossfadeInterval);

        store.crossfadeInterval = setTimeout(function() {
            try {
                playerDesde.setVolume(0);
                playerDesde.pauseVideo();
                playerHacia.setVolume(100);
                playerHacia.playVideo();
            } catch(e) {}

            aplicarNivelesVolumen((desdeDeck === 'A' ? 0 : 100), (desdeDeck === 'A' ? 100 : 0));
            document.getElementById('masterCrossfader').value = (desdeDeck === 'A' ? 100 : 0);

            WebAudioFXEngine.playDropImpact();
            if (studioBox) studioBox.classList.add('fx-screen-shake');
            if (cardHacia) cardHacia.classList.add('fx-strobe-flash');

            finalizarCrossfade(desdeDeck, haciaDeck);
        }, waitTime);

    } else if (fxToUse === 'stutter_gate') {
        // EFECTO 4: STUTTER GATE (CORTES RÍTMICOS)
        if (cardDesde) cardDesde.classList.add('fx-stutter-gate');
        var stutterStart = Date.now();
        var stutterMs = durationSec * 1000;
        var pulseInterval = stutterMs / 8;

        try {
            playerHacia.setVolume(0);
            playerHacia.playVideo();
        } catch(e) {}

        if (store.crossfadeInterval) clearInterval(store.crossfadeInterval);

        store.crossfadeInterval = setInterval(function() {
            var elapsed = Date.now() - stutterStart;
            var p = Math.min(1, elapsed / stutterMs);

            var pulsePhase = (elapsed % pulseInterval) / pulseInterval;
            var gateOn = pulsePhase < 0.65;
            var currentVolDesde = gateOn ? Math.round(startVolDesde * (1 - p)) : 0;
            var currentVolHacia = Math.round(100 * p);

            var newVolA = (desdeDeck === 'A') ? currentVolDesde : currentVolHacia;
            var newVolB = (desdeDeck === 'A') ? currentVolHacia : currentVolDesde;
            aplicarNivelesVolumen(newVolA, newVolB);

            var faderPos = (desdeDeck === 'A') ? Math.round(p * 100) : Math.round((1 - p) * 100);
            document.getElementById('masterCrossfader').value = faderPos;

            if (p >= 1) {
                clearInterval(store.crossfadeInterval);
                store.crossfadeInterval = null;

                try {
                    playerDesde.setVolume(0);
                    playerDesde.pauseVideo();
                    playerHacia.setVolume(100);
                } catch(e) {}

                if (cardHacia) cardHacia.classList.add('fx-strobe-flash');
                finalizarCrossfade(desdeDeck, haciaDeck);
            }
        }, 40);

    } else {
        // EFECTO 5: CROSSFADE SUAVE ESTÁNDAR
        try {
            playerHacia.setVolume(0);
            playerHacia.playVideo();
        } catch (e) {}

        var startTime = Date.now();
        var durationMs = durationSec * 1000;

        if (store.crossfadeInterval) clearInterval(store.crossfadeInterval);

        store.crossfadeInterval = setInterval(function() {
            var elapsed = Date.now() - startTime;
            var progress = Math.min(1, elapsed / durationMs);

            var currentVolDesde = Math.round(startVolDesde * (1 - progress));
            var currentVolHacia = Math.round(100 * progress);

            var newVolA = (desdeDeck === 'A') ? currentVolDesde : currentVolHacia;
            var newVolB = (desdeDeck === 'A') ? currentVolHacia : currentVolDesde;

            aplicarNivelesVolumen(newVolA, newVolB);

            var faderPos = (desdeDeck === 'A') ? Math.round(progress * 100) : Math.round((1 - progress) * 100);
            document.getElementById('masterCrossfader').value = faderPos;

            if (progress >= 1) {
                clearInterval(store.crossfadeInterval);
                store.crossfadeInterval = null;

                try {
                    playerDesde.setVolume(0);
                    playerDesde.pauseVideo();
                    playerHacia.setVolume(100);
                } catch (e) {}

                finalizarCrossfade(desdeDeck, haciaDeck);
            }
        }, 50);
    }
}

export function finalizarCrossfade(desdeDeck, haciaDeck) {
    store.isCrossfading = false;
    store.crossfadeInterval = null;
    if (typeof ytmSincronizarBotonMezcla === 'function') ytmSincronizarBotonMezcla();

    var playerDesde = (desdeDeck === 'A') ? store.playerA : store.playerB;
    var playerHacia = (haciaDeck === 'A') ? store.playerA : store.playerB;

    // Restablecer velocidad normal 1.0x en ambos
    try {
        if (playerDesde && typeof playerDesde.setPlaybackRate === 'function') playerDesde.setPlaybackRate(1.0);
        if (playerHacia && typeof playerHacia.setPlaybackRate === 'function') playerHacia.setPlaybackRate(1.0);
    } catch(e) {}

    // Silenciar y pausar deck saliente
    try {
        if (playerDesde) {
            playerDesde.setVolume(0);
            playerDesde.pauseVideo();
        }
    } catch(e) {}

    // Asegurar al 100% que el deck receptor esté activo, a volumen 100 y REPRODUCIENDO
    try {
        if (playerHacia) {
            playerHacia.setVolume(100);
            store.isCueLoading[haciaDeck] = false;
            if (typeof playerHacia.playVideo === 'function') {
                playerHacia.playVideo();
            }
        }
    } catch(e) {}

    // Limpiar clases de animación visual
    var cardA = document.getElementById('cardDeckA');
    var cardB = document.getElementById('cardDeckB');
    var studioBox = document.querySelector('.studio-container');

    if (cardA) cardA.classList.remove('fx-vinyl-brake', 'fx-noise-riser', 'fx-stutter-gate', 'fx-strobe-flash');
    if (cardB) cardB.classList.remove('fx-vinyl-brake', 'fx-noise-riser', 'fx-stutter-gate', 'fx-strobe-flash');
    if (studioBox) studioBox.classList.remove('fx-screen-shake');

    actualizarBadgeEstado(desdeDeck, 'Pausado ⏸');
    actualizarBadgeEstado(haciaDeck, 'En Vivo ▶', 'playing');

    // Alternar speaker activo en UI
    document.getElementById('cardDeck' + desdeDeck).classList.remove('is-active-speaker');
    document.getElementById('cardDeck' + haciaDeck).classList.add('is-active-speaker');

    // Avanzar automáticamente a la siguiente pista en la cola del deck emisor que acaba de salir
    // y prepararla en CUE silenciosa a 00:00 para la siguiente mezcla
    if (store.currentStudioViewMode !== 'ytmusic') {
        avanzarSiguienteTrackEnCola(desdeDeck, true);
    } else {
        // En modo YouTube Music, precargar la siguiente canción de la lista lineal en el deck emisor (ahora idle)
        if (typeof ytmPreCueFollowingTrack === 'function') {
            ytmPreCueFollowingTrack(desdeDeck);
        }
    }

    // Si el modo Ping-Pong está activo o estamos en modo YouTube Music, alternar la dirección automáticamente
    var pingPongElem = document.getElementById('chkPingPong');
    var pingPong = pingPongElem ? pingPongElem.checked : true;
    if (pingPong || store.currentStudioViewMode === 'ytmusic') {
        var proximaDireccion = (haciaDeck === 'A') ? 'A_to_B' : 'B_to_A';
        setDirection(proximaDireccion);
    }

    if (typeof ytmActualizarDeckVisible === 'function') ytmActualizarDeckVisible();
    if (typeof renderizarYtmQueue === 'function') renderizarYtmQueue();
    if (typeof ytmActualizarPlayState === 'function') ytmActualizarPlayState(true);
}

export function aplicarNivelesVolumen(volA, volB) {
    store.volumeA = Math.max(0, Math.min(100, volA));
    store.volumeB = Math.max(0, Math.min(100, volB));

    // Aplicar volumen real en reproductores de YouTube
    if (store.playerA && typeof store.playerA.setVolume === 'function') {
        store.playerA.setVolume(store.volumeA);
    }
    if (store.playerB && typeof store.playerB.setVolume === 'function') {
        store.playerB.setVolume(store.volumeB);
    }

    // Actualizar etiquetas numéricas
    document.getElementById('channelVolA').innerText = store.volumeA + '% VOL';
    document.getElementById('channelVolB').innerText = store.volumeB + '% VOL';
    document.getElementById('vuValA').innerText = store.volumeA + '%';
    document.getElementById('vuValB').innerText = store.volumeB + '%';

    // Actualizar vúmetros visuales
    document.getElementById('vuFillA').style.width = store.volumeA + '%';
    document.getElementById('vuFillB').style.width = store.volumeB + '%';

    // Atenuación visual del iframe para acompañar la mezcla
    var iframeA = document.querySelector('#playerContainerA iframe') || document.getElementById('playerContainerA');
    var iframeB = document.querySelector('#playerContainerB iframe') || document.getElementById('playerContainerB');
    if (iframeA && iframeA.tagName === 'IFRAME') iframeA.style.opacity = Math.max(0.15, store.volumeA / 100);
    if (iframeB && iframeB.tagName === 'IFRAME') iframeB.style.opacity = Math.max(0.15, store.volumeB / 100);

    if (typeof sincronizarControlesHardware === 'function') {
        sincronizarControlesHardware();
    }
}

/* =========================================================================
   CONTROL MANUAL DEL CROSSFADER HORIZONTAL
   ========================================================================= */
export function moverCrossfaderManual(posicion) {
    // posicion = 0 (100% Deck A, 0% Deck B) -> posicion = 100 (0% Deck A, 100% Deck B)
    if (store.isCrossfading && store.crossfadeInterval) {
        clearInterval(store.crossfadeInterval);
        store.isCrossfading = false;
        if (typeof ytmSincronizarBotonMezcla === 'function') ytmSincronizarBotonMezcla();
    }

    var volA = Math.round(100 - posicion);
    var volB = Math.round(posicion);

    aplicarNivelesVolumen(volA, volB);

    if (volA > 50) {
        document.getElementById('cardDeckA').classList.add('is-active-speaker');
        document.getElementById('cardDeckB').classList.remove('is-active-speaker');
    } else {
        document.getElementById('cardDeckB').classList.add('is-active-speaker');
        document.getElementById('cardDeckA').classList.remove('is-active-speaker');
    }
}

export function ejecutarCrossfadeManual() {
    if (store.isCrossfading) return; // Mezcla en curso: ignorar clics repetidos
    if (store.currentStudioViewMode === 'ytmusic') {
        ytmAvanzarSiguienteEnCola(true);
        return;
    }
    var desde = (store.currentDirection === 'A_to_B') ? 'A' : 'B';
    var hacia = (store.currentDirection === 'A_to_B') ? 'B' : 'A';
    ejecutarCrossfade(desde, hacia, 'manual');
}
