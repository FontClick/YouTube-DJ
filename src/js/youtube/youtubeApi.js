/* =========================================================================
   API DE YOUTUBE: inicialización, reproductores y eventos de estado
   ========================================================================= */
import { store } from '../core/store.js';
import { pintarHotCues } from '../dj/hotCues.js';
import { monitorLoop } from '../dj/monitor.js';
import { actualizarPortadaDeck, avanzarSiguienteTrackEnCola, renderizarPlaylistUI } from '../ui/playlist.js';
import { cambiarModoVista } from '../ui/views.js';
import { ytmActualizarPlayState, ytmAvanzarSiguienteEnCola } from '../ui/ytmusic.js';
import { cargarPistasActualesEnDecks } from '../utils/storage.js';

/* =========================================================================
   INICIALIZACIÓN DE LA API DE YOUTUBE & GESTOR DE REPRODUCTORES
   ========================================================================= */
export function onYouTubeIframeAPIReady() {
    if (store.isApiReady) return; // Nunca inicializar dos veces
    store.isApiReady = true;

    // Iniciar sin pistas por defecto
    actualizarBadgeEstado('A', 'Sin Pista');
    actualizarBadgeEstado('B', 'Sin Pista');

    // Arrancar el reloj de monitoreo en tiempo real
    if (store.monitorTimer) clearInterval(store.monitorTimer);
    store.monitorTimer = setInterval(monitorLoop, 300);

    // Crear los reproductores de las pistas actuales (restauradas o añadidas antes de que la API estuviera lista)
    if (typeof cargarPistasActualesEnDecks === 'function') cargarPistasActualesEnDecks();

    // Cargar modo de vista guardado
    var savedMode = localStorage.getItem('djflow_view_mode') || 'classic';
    cambiarModoVista(savedMode);
}

// Registra qué vídeo tiene cargado el deck y refresca su título / marcador en la cola
export function registrarVideoEnDeck(deck, videoId) {
    if (store.deckVideoId[deck] === videoId) return;
    store.deckVideoId[deck] = videoId;
    renderizarPlaylistUI(deck);
}

export function crearOActualizarPlayer(deck, videoId, iniciarEnCue) {
    registrarVideoEnDeck(deck, videoId);
    // Sin API de YouTube todavía: la pista queda en la cola y se carga en onYouTubeIframeAPIReady()
    if (!store.isApiReady || !window.YT || typeof YT.Player !== 'function') return;
    var containerId = 'playerContainer' + deck;
    var player = (deck === 'A') ? store.playerA : store.playerB;

    if (!player) {
        var container = document.getElementById(containerId);
        if (container) container.innerHTML = '';

        var newPlayer = new YT.Player(containerId, {
            height: '100%',
            width: '100%',
            videoId: videoId,
            playerVars: {
                autoplay: 0,
                controls: 1,
                enablejsapi: 1,
                playsinline: 1,
                rel: 0,
                origin: window.location.origin && window.location.origin !== "null" ? window.location.origin : undefined
            },
            events: {
                'onReady': function(e) {
                    var initVol = (deck === 'A') ? store.volumeA : store.volumeB;
                    e.target.setVolume(initVol);
                    var sonar = store.reproducirAlEstarListo[deck];
                    store.reproducirAlEstarListo[deck] = false; // se usa una sola vez
                    if (iniciarEnCue) {
                        e.target.cueVideoById(videoId);
                        if (typeof e.target.pauseVideo === 'function') e.target.pauseVideo();
                        actualizarBadgeEstado(deck, 'En Espera (Cue) ⏸');
                    } else if (sonar) {
                        e.target.playVideo();
                    } else {
                        actualizarBadgeEstado(deck, 'Pista Lista ⏸');
                    }
                },
                'onStateChange': function(e) {
                    onPlayerStateChange(deck, e.data);
                }
            }
        });

        if (deck === 'A') store.playerA = newPlayer;
        else store.playerB = newPlayer;
    } else {
        if (iniciarEnCue) {
            if (typeof player.cueVideoById === 'function') {
                player.cueVideoById(videoId);
            }
            if (typeof player.pauseVideo === 'function') {
                player.pauseVideo();
            }
            if (typeof player.setVolume === 'function') player.setVolume(0);
            actualizarBadgeEstado(deck, 'En Espera (Cue) ⏸');
        } else {
            if (typeof player.loadVideoById === 'function') {
                player.loadVideoById(videoId, 0);
            } else if (typeof player.cueVideoById === 'function') {
                player.cueVideoById(videoId);
            }
            if (typeof player.playVideo === 'function') {
                player.playVideo();
            }
            actualizarBadgeEstado(deck, 'En Vivo ▶', 'playing');
        }
    }
}

/* =========================================================================
   MANEJO DE ESTADOS DE REPRODUCCIÓN (PLAY, PAUSE, BUFFERING, FIN)
   ========================================================================= */
export function onPlayerStateChange(deck, state) {
    // Mostrar los hot cues del vídeo que acaba de cargar / sonar en este deck
    if (typeof pintarHotCues === 'function') pintarHotCues(deck);
    actualizarPortadaDeck(deck);
    var iconElem = document.getElementById('playIcon' + deck);
    var textElem = document.getElementById('playText' + deck);

    var otherDeck = (deck === 'A') ? 'B' : 'A';
    var otherPlayer = (deck === 'A') ? store.playerB : store.playerA;

    var isOtherPlaying = false;
    try {
        if (otherPlayer && typeof otherPlayer.getPlayerState === 'function') {
            isOtherPlaying = (otherPlayer.getPlayerState() === YT.PlayerState.PLAYING);
        }
    } catch (e) {}

    var hwIcon = document.getElementById('hwPlayIcon' + deck);
    var frame = document.getElementById('frameWrapper' + deck);
    var jogStatus = document.getElementById('jogStatus' + deck);

    if (state === YT.PlayerState.PLAYING) {
        // Si el otro deck está sonando activamente y este deck acaba de cargarse sin estar en crossfade:
        if (!store.isCrossfading && isOtherPlaying && store.isCueLoading[deck]) {
            var player = (deck === 'A') ? store.playerA : store.playerB;
            if (player && typeof player.pauseVideo === 'function') {
                player.pauseVideo();
                if (typeof player.seekTo === 'function') player.seekTo(0, true);
            }
            actualizarBadgeEstado(deck, 'En Espera ⏸');
            if (iconElem) iconElem.innerText = '▶';
            if (textElem) textElem.innerText = 'Play';
            if (hwIcon) hwIcon.innerText = '▶';
            if (frame) frame.classList.remove('is-spinning-platter');
            if (jogStatus) jogStatus.innerText = 'CUE';
            return;
        }

        store.isCueLoading[deck] = false;
        actualizarBadgeEstado(deck, 'En Vivo ▶', 'playing');
        if (iconElem) iconElem.innerText = '⏸';
        if (textElem) textElem.innerText = 'Pausar';
        if (hwIcon) hwIcon.innerText = '⏸';
        if (frame) {
            if (store.currentStudioViewMode === 'hardware') {
                frame.classList.add('is-spinning-platter');
            } else {
                frame.classList.remove('is-spinning-platter');
            }
        }
        if (jogStatus) jogStatus.innerText = 'PLAYING';
    } else if (state === YT.PlayerState.PAUSED) {
        actualizarBadgeEstado(deck, 'Pausado ⏸');
        if (iconElem) iconElem.innerText = '▶';
        if (textElem) textElem.innerText = 'Play';
        if (hwIcon) hwIcon.innerText = '▶';
        if (frame) frame.classList.remove('is-spinning-platter');
        if (jogStatus) jogStatus.innerText = 'PAUSED';
    } else if (state === YT.PlayerState.CUED || state === 5) {
        actualizarBadgeEstado(deck, 'En Espera ⏸');
        if (iconElem) iconElem.innerText = '▶';
        if (textElem) textElem.innerText = 'Play';
        if (hwIcon) hwIcon.innerText = '▶';
        if (frame) frame.classList.remove('is-spinning-platter');
        if (jogStatus) jogStatus.innerText = 'CUE';
    } else if (state === YT.PlayerState.BUFFERING) {
        if (!store.isCrossfading && isOtherPlaying && store.isCueLoading[deck]) {
            var playerBuffering = (deck === 'A') ? store.playerA : store.playerB;
            if (playerBuffering && typeof playerBuffering.pauseVideo === 'function') {
                playerBuffering.pauseVideo();
            }
        }
        actualizarBadgeEstado(deck, 'Cargando... ⏳');
        if (jogStatus) jogStatus.innerText = 'BUFFERING';
    } else if (state === YT.PlayerState.ENDED) {
        if (!store.isCrossfading && !isOtherPlaying) {
            // Fin de la canción sin mezcla automática (p. ej. Auto-DJ apagado): pasar a la siguiente
            if (store.currentStudioViewMode === 'ytmusic') ytmAvanzarSiguienteEnCola(false);
            else avanzarSiguienteTrackEnCola(deck, false);
        } else {
            actualizarBadgeEstado(deck, 'Finalizado ⏹');
        }
        if (iconElem) iconElem.innerText = '▶';
        if (textElem) textElem.innerText = 'Play';
        if (hwIcon) hwIcon.innerText = '▶';
        if (frame) frame.classList.remove('is-spinning-platter');
        if (jogStatus) jogStatus.innerText = 'ENDED';
    }

    if (typeof ytmActualizarPlayState === 'function') {
        ytmActualizarPlayState(state === 1);
    }
}

export function actualizarBadgeEstado(deck, texto, claseAdicional) {
    var badge = document.getElementById('statusBadge' + deck);
    if (badge) {
        badge.innerText = texto;
        badge.className = 'player-status-tag' + (claseAdicional ? ' ' + claseAdicional : '');
    }
}
