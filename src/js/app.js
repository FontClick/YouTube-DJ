// Si la página se abrió como file://, mostrar el aviso
if (window.location.protocol === "file:") {
    document.getElementById('avisoFile').style.display = "block";
}

/* =========================================================================
   VARIABLES GLOBALES DEL MOTOR DJ
   ========================================================================= */
var playerA = null;
var playerB = null;
var isApiReady = false;

// Configuración de la mezcla
var autoDJActive = true;
var currentDirection = 'A_to_B'; // 'A_to_B' o 'B_to_A'
var isCrossfading = false;
var crossfadeInterval = null;

var triggerSecondsBeforeEnd = 20; // Segundos antes del final para iniciar (Por defecto 20s)
var fadeDurationSeconds = 12;     // Duración de la transición en segundos (Por defecto Club 12s)

// Configuración de Efecto de Transición (FX)
var selectedTransitionFX = 'random'; // 'smooth', 'vinyl_brake', 'noise_riser', 'drop_slam', 'stutter_gate', 'random'
var currentActiveFX = 'smooth';

// Estado de volumen (0 a 100)
var volumeA = 100;
var volumeB = 0;

// Bucle de monitoreo
var monitorTimer = null;
// Bandera de protección para evitar autoplay al cargar pistas mientras otro deck suena
var isCueLoading = { 'A': false, 'B': false };

/* =========================================================================
   NOTIFICACIÓN TOAST FLOTANTE VISUAL (YOUTUBE MUSIC FEEDBACK)
   ========================================================================= */
function mostrarNotificacionFeedback(mensaje) {
    notificar(mensaje, 'info');
}
window.mostrarNotificacionFeedback = mostrarNotificacionFeedback;

/* =========================================================================
   SINTETIZADOR WEB AUDIO API (EFECTOS NATIVOS ZERO-DEPENDENCY)
   ========================================================================= */
var WebAudioFXEngine = (function() {
    var ctx = null;

    function getAudioContext() {
        if (!ctx) {
            var AudioContextClass = window.AudioContext || window.webkitAudioContext;
            if (AudioContextClass) {
                ctx = new AudioContextClass();
            }
        }
        if (ctx && ctx.state === 'suspended') {
            ctx.resume();
        }
        return ctx;
    }

    // 1. RUIDO BLANCO / RISER (Noise Sweep)
    function playNoiseRiser(durationSeconds) {
        var c = getAudioContext();
        if (!c) return;
        var dur = Math.max(1, durationSeconds || 4);
        var sampleRate = c.sampleRate;
        var bufferSize = sampleRate * dur;
        var buffer = c.createBuffer(1, bufferSize, sampleRate);
        var data = buffer.getChannelData(0);
        for (var i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        var noise = c.createBufferSource();
        noise.buffer = buffer;

        var filter = c.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.value = 3.2;
        filter.frequency.setValueAtTime(250, c.currentTime);
        filter.frequency.exponentialRampToValueAtTime(7500, c.currentTime + dur);

        var gain = c.createGain();
        gain.gain.setValueAtTime(0.01, c.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.65, c.currentTime + dur * 0.9);
        gain.gain.linearRampToValueAtTime(0.0, c.currentTime + dur);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(c.destination);

        noise.start(c.currentTime);
        noise.stop(c.currentTime + dur);
    }

    // 2. CORTE CON IMPACTO (Drop Slam / Sub-Bass Boom)
    function playDropImpact() {
        var c = getAudioContext();
        if (!c) return;
        var now = c.currentTime;

        // Sub-bajo descendente
        var osc = c.createOscillator();
        var oscGain = c.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(28, now + 0.85);

        oscGain.gain.setValueAtTime(0.85, now);
        oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

        osc.connect(oscGain);
        oscGain.connect(c.destination);

        osc.start(now);
        osc.stop(now + 0.9);

        // Punch acústico sordo
        var noiseBuf = c.createBuffer(1, c.sampleRate * 0.25, c.sampleRate);
        var nData = noiseBuf.getChannelData(0);
        for (var i = 0; i < nData.length; i++) nData[i] = Math.random() * 2 - 1;
        var noiseSrc = c.createBufferSource();
        noiseSrc.buffer = noiseBuf;

        var nFilter = c.createBiquadFilter();
        nFilter.type = 'lowpass';
        nFilter.frequency.value = 1100;

        var nGain = c.createGain();
        nGain.gain.setValueAtTime(0.45, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

        noiseSrc.connect(nFilter);
        nFilter.connect(nGain);
        nGain.connect(c.destination);

        noiseSrc.start(now);
        noiseSrc.stop(now + 0.25);
    }

    // 3. FRENAZO DE VINILO (Vinyl Brake Friction & Scratch Audio)
    function playVinylBrake(durationSeconds) {
        var c = getAudioContext();
        if (!c) return;
        var now = c.currentTime;
        var dur = Math.max(1, durationSeconds || 2);

        var osc = c.createOscillator();
        var gain = c.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(360, now);
        osc.frequency.exponentialRampToValueAtTime(35, now + dur);

        gain.gain.setValueAtTime(0.35, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now);
        osc.stop(now + dur);

        // Rozamiento de aguja
        var sampleRate = c.sampleRate;
        var bufferSize = sampleRate * dur;
        var buf = c.createBuffer(1, bufferSize, sampleRate);
        var d = buf.getChannelData(0);
        for (var j = 0; j < bufferSize; j++) {
            d[j] = (Math.random() * 2 - 1) * 0.18;
        }
        var noiseSrc = c.createBufferSource();
        noiseSrc.buffer = buf;
        var f = c.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(2200, now);
        f.frequency.exponentialRampToValueAtTime(250, now + dur);

        var nGain = c.createGain();
        nGain.gain.setValueAtTime(0.3, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        noiseSrc.connect(f);
        f.connect(nGain);
        nGain.connect(c.destination);

        noiseSrc.start(now);
        noiseSrc.stop(now + dur);
    }

    return {
        playNoiseRiser: playNoiseRiser,
        playDropImpact: playDropImpact,
        playVinylBrake: playVinylBrake,
        unlock: getAudioContext
    };
})();

/* =========================================================================
   INICIALIZACIÓN DE LA API DE YOUTUBE & GESTOR DE REPRODUCTORES
   ========================================================================= */
function onYouTubeIframeAPIReady() {
    if (isApiReady) return; // Nunca inicializar dos veces
    isApiReady = true;

    // Iniciar sin pistas por defecto
    actualizarBadgeEstado('A', 'Sin Pista');
    actualizarBadgeEstado('B', 'Sin Pista');

    // Arrancar el reloj de monitoreo en tiempo real
    if (monitorTimer) clearInterval(monitorTimer);
    monitorTimer = setInterval(monitorLoop, 300);

    // Crear los reproductores de las pistas actuales (restauradas o añadidas antes de que la API estuviera lista)
    if (typeof cargarPistasActualesEnDecks === 'function') cargarPistasActualesEnDecks();

    // Cargar modo de vista guardado
    var savedMode = localStorage.getItem('djflow_view_mode') || 'classic';
    cambiarModoVista(savedMode);
}

function crearOActualizarPlayer(deck, videoId, iniciarEnCue) {
    // Sin API de YouTube todavía: la pista queda en la cola y se carga en onYouTubeIframeAPIReady()
    if (!isApiReady || !window.YT || typeof YT.Player !== 'function') return;
    var containerId = 'playerContainer' + deck;
    var player = (deck === 'A') ? playerA : playerB;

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
                    var initVol = (deck === 'A') ? volumeA : volumeB;
                    e.target.setVolume(initVol);
                    if (iniciarEnCue) {
                        e.target.cueVideoById(videoId);
                        if (typeof e.target.pauseVideo === 'function') e.target.pauseVideo();
                        actualizarBadgeEstado(deck, 'En Espera (Cue) ⏸');
                    } else {
                        actualizarBadgeEstado(deck, 'Pista Lista ⏸');
                    }
                },
                'onStateChange': function(e) {
                    onPlayerStateChange(deck, e.data);
                }
            }
        });

        if (deck === 'A') playerA = newPlayer;
        else playerB = newPlayer;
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
function onPlayerStateChange(deck, state) {
    // Mostrar los hot cues del vídeo que acaba de cargar / sonar en este deck
    if (typeof pintarHotCues === 'function') pintarHotCues(deck);
    var iconElem = document.getElementById('playIcon' + deck);
    var textElem = document.getElementById('playText' + deck);

    var otherDeck = (deck === 'A') ? 'B' : 'A';
    var otherPlayer = (deck === 'A') ? playerB : playerA;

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
        if (!isCrossfading && isOtherPlaying && isCueLoading[deck]) {
            var player = (deck === 'A') ? playerA : playerB;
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

        isCueLoading[deck] = false;
        actualizarBadgeEstado(deck, 'En Vivo ▶', 'playing');
        if (iconElem) iconElem.innerText = '⏸';
        if (textElem) textElem.innerText = 'Pausar';
        if (hwIcon) hwIcon.innerText = '⏸';
        if (frame) {
            if (currentStudioViewMode === 'hardware') {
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
        if (!isCrossfading && isOtherPlaying && isCueLoading[deck]) {
            var playerBuffering = (deck === 'A') ? playerA : playerB;
            if (playerBuffering && typeof playerBuffering.pauseVideo === 'function') {
                playerBuffering.pauseVideo();
            }
        }
        actualizarBadgeEstado(deck, 'Cargando... ⏳');
        if (jogStatus) jogStatus.innerText = 'BUFFERING';
    } else if (state === YT.PlayerState.ENDED) {
        if (!isCrossfading && !isOtherPlaying) {
            avanzarSiguienteTrackEnCola(deck, false);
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

function actualizarBadgeEstado(deck, texto, claseAdicional) {
    var badge = document.getElementById('statusBadge' + deck);
    if (badge) {
        badge.innerText = texto;
        badge.className = 'player-status-tag' + (claseAdicional ? ' ' + claseAdicional : '');
    }
}

/* =========================================================================
   MONITOR EN TIEMPO REAL (RELOJ, CUENTA REGRESIVA Y DISPARADOR AUTOMÁTICO)
   ========================================================================= */
function monitorLoop() {
    if (!isApiReady) return;

    // Actualizar tiempos y barras de progreso de los Decks que estén cargados
    if (playerA) actualizarTiempoDeck('A', playerA);
    if (playerB) actualizarTiempoDeck('B', playerB);

    if (currentStudioViewMode === 'ytmusic') {
        ytmActualizarPlayState();
    }

    if (currentStudioViewMode === 'hardware') {
        actualizarLedVuMeters();
        var cdElem = document.getElementById('countdownTimer');
        var hwCdElem = document.getElementById('hwCountdownDigits');
        if (cdElem && hwCdElem) hwCdElem.innerText = cdElem.innerText;
    }

    if (currentStudioViewMode === 'ytmusic') ytmSincronizarBotonMezcla();

    // Si hay un crossfade actualmente ejecutándose, no interferir
    if (isCrossfading) return;

    // Determinar cuál es el deck emisor (fuente) según la dirección configurada
    var sourceDeck = (currentDirection === 'A_to_B') ? 'A' : 'B';
    var targetDeck = (currentDirection === 'A_to_B') ? 'B' : 'A';
    var sourcePlayer = (sourceDeck === 'A') ? playerA : playerB;
    var targetPlayer = (targetDeck === 'A') ? playerA : playerB;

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
            var secondsUntilFade = timeLeft - triggerSecondsBeforeEnd;

            if (autoDJActive) {
                if (!targetPlayer) {
                    headline.innerHTML = `Track activo: <strong>DECK ${sourceDeck}</strong> | <em>Carga una canción en DECK ${targetDeck} para preparar la mezcla</em>`;
                    countdownTimer.innerText = '--:--';
                    countdownTimer.style.color = 'var(--amber-accent)';
                    return;
                }

                var fxBadge = (selectedTransitionFX === 'random') ? '🎲 FX' : (selectedTransitionFX === 'vinyl_brake' ? '🛑 Vinilo' : (selectedTransitionFX === 'noise_riser' ? '🌪️ Riser' : (selectedTransitionFX === 'drop_slam' ? '💥 Drop' : (selectedTransitionFX === 'stutter_gate' ? '⚡ Stutter' : '🎧 Suave'))));
                headline.innerHTML = `Track activo: <strong>DECK ${sourceDeck}</strong> | Mezclando hacia <strong>DECK ${targetDeck}</strong> (${fxBadge})`;

                if (secondsUntilFade > 0) {
                    countdownTimer.innerText = formatearSegundos(Math.ceil(secondsUntilFade));
                    countdownTimer.style.color = 'var(--amber-accent)';
                } else {
                    countdownTimer.innerText = '¡MEZCLANDO YA!';
                    countdownTimer.style.color = 'var(--green-accent)';

                    // 🚀 DISPARO AUTOMÁTICO DE LA MEZCLA
                    if (currentStudioViewMode === 'ytmusic') {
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
        if (!autoDJActive) {
            headline.innerText = 'Auto-DJ Desactivado. Control Manual.';
            countdownTimer.innerText = 'OFF';
        } else {
            headline.innerText = `DECK ${sourceDeck} en espera. Dale PLAY para arrancar la sesión.`;
            countdownTimer.innerText = '--:--';
        }
    }

    // Sincronizar elementos de YouTube Music Mode
    if (currentStudioViewMode === 'ytmusic') {
        var ytmCd = document.getElementById('ytmCountdownBadge');
        ytmSincronizarBotonMezcla();
        if (ytmCd && countdownTimer) ytmCd.innerText = countdownTimer.innerText;

        var playBtnYtm = document.getElementById('ytmBottomPlayBtn');
        var waveOverlay = document.getElementById('ytmPlayingWaveOverlay');
        var activeDeckCur = (volumeB > volumeA) ? 'B' : 'A';
        var actPlayer = (activeDeckCur === 'A') ? playerA : playerB;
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

function actualizarTiempoDeck(deck, player) {
    try {
        if (!player || typeof player.getCurrentTime !== 'function') return;
        var curr = player.getCurrentTime() || 0;
        var dur = player.getDuration() || 0;

        var elemCurr = document.getElementById('timeCurrent' + deck);
        var elemTotal = document.getElementById('timeTotal' + deck);
        var elemProg = document.getElementById('progFillA');
        if (deck === 'B') elemProg = document.getElementById('progFillB');

        if (elemCurr) elemCurr.innerText = formatearSegundos(Math.floor(curr));
        if (elemTotal) elemTotal.innerText = '/ ' + formatearSegundos(Math.floor(dur));

        if (elemProg && dur > 0) {
            var pct = Math.min(100, Math.max(0, (curr / dur) * 100));
            elemProg.style.width = pct + '%';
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
        if (currentStudioViewMode === 'ytmusic') {
            var isAudible = (deck === 'A' && volumeA >= volumeB) || (deck === 'B' && volumeB > volumeA);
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

/* =========================================================================
   ADELANTAR, RETROCEDER Y SALTO TEMPORAL (TIMELINE SEEK)
   ========================================================================= */
function adelantarTrack(deck, deltaSeconds) {
    var player = (deck === 'A') ? playerA : playerB;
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

function clickTimelineSeek(event, deck) {
    var player = (deck === 'A') ? playerA : playerB;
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

function clickWaveformSeek(event) {
    var canvas = document.getElementById('hwWaveformCanvas');
    if (!canvas) return;
    var rect = canvas.getBoundingClientRect();
    var clickX = event.clientX - rect.left;
    var half = rect.width / 2;
    if (clickX < half) {
        // Deck A
        if (playerA && typeof playerA.getDuration === 'function') {
            var dur = playerA.getDuration() || 0;
            if (dur > 0) {
                var pct = Math.max(0, Math.min(1, clickX / half));
                var target = pct * dur;
                playerA.seekTo(target, true);
                actualizarTiempoDeck('A', playerA);
                mostrarNotificacionFeedback('DECK A saltó a ' + formatearSegundos(Math.floor(target)));
            }
        }
    } else {
        // Deck B
        if (playerB && typeof playerB.getDuration === 'function') {
            var dur = playerB.getDuration() || 0;
            if (dur > 0) {
                var pct = Math.max(0, Math.min(1, (clickX - half) / half));
                var target = pct * dur;
                playerB.seekTo(target, true);
                actualizarTiempoDeck('B', playerB);
                mostrarNotificacionFeedback('DECK B saltó a ' + formatearSegundos(Math.floor(target)));
            }
        }
    }
}

/* =========================================================================
   MOTOR DE CROSSFADE (AUDIO REAL DE YOUTUBE + FADE VISUAL)
   ========================================================================= */
function ejecutarCrossfade(desdeDeck, haciaDeck, origenTrigger) {
    if (isCrossfading) return;
    isCrossfading = true;
    if (typeof ytmSincronizarBotonMezcla === 'function') ytmSincronizarBotonMezcla();

    var playerDesde = (desdeDeck === 'A') ? playerA : playerB;
    var playerHacia = (haciaDeck === 'A') ? playerA : playerB;

    if (!playerDesde || !playerHacia) {
        if (origenTrigger === 'manual') {
            notificar('Debes cargar canciones en ambos Decks para poder realizar la mezcla.', 'aviso');
        }
        isCrossfading = false;
        if (typeof ytmSincronizarBotonMezcla === 'function') ytmSincronizarBotonMezcla();
        return;
    }

    // Desbloquear contexto de audio nativo
    WebAudioFXEngine.unlock();
    var cardDesde = document.getElementById('cardDeck' + desdeDeck);
    var cardHacia = document.getElementById('cardDeck' + haciaDeck);
    var studioBox = document.querySelector('.studio-container');

    var startVolDesde = (desdeDeck === 'A') ? volumeA : volumeB;
    var startVolHacia = (haciaDeck === 'A') ? volumeA : volumeB;

    // Determinar efecto a utilizar (específico o aleatorio)
    var fxPool = ['vinyl_brake', 'noise_riser', 'drop_slam', 'stutter_gate', 'smooth'];
    var fxToUse = selectedTransitionFX;
    if (fxToUse === 'random') {
        fxToUse = fxPool[Math.floor(Math.random() * fxPool.length)];
    }
    currentActiveFX = fxToUse;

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
        var randomTag = (selectedTransitionFX === 'random') ? ' [🎲 Aleatorio]' : '';
        headline.innerHTML = `Mezclando <strong>DECK ${desdeDeck} ➔ DECK ${haciaDeck}</strong> con <strong>${fxNames[fxToUse]}${randomTag}</strong>`;
    }

    isCueLoading[haciaDeck] = false; // Permitir reproducción del deck receptor
    var durationSec = Math.max(1, fadeDurationSeconds);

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
        if (crossfadeInterval) clearInterval(crossfadeInterval);

        crossfadeInterval = setInterval(function() {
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
                clearInterval(crossfadeInterval);
                crossfadeInterval = null;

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
        if (crossfadeInterval) clearInterval(crossfadeInterval);

        crossfadeInterval = setInterval(function() {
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
                clearInterval(crossfadeInterval);
                crossfadeInterval = null;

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
        if (crossfadeInterval) clearInterval(crossfadeInterval);

        crossfadeInterval = setTimeout(function() {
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

        if (crossfadeInterval) clearInterval(crossfadeInterval);

        crossfadeInterval = setInterval(function() {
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
                clearInterval(crossfadeInterval);
                crossfadeInterval = null;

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

        if (crossfadeInterval) clearInterval(crossfadeInterval);

        crossfadeInterval = setInterval(function() {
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
                clearInterval(crossfadeInterval);
                crossfadeInterval = null;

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

function finalizarCrossfade(desdeDeck, haciaDeck) {
    isCrossfading = false;
    crossfadeInterval = null;
    if (typeof ytmSincronizarBotonMezcla === 'function') ytmSincronizarBotonMezcla();

    var playerDesde = (desdeDeck === 'A') ? playerA : playerB;
    var playerHacia = (haciaDeck === 'A') ? playerA : playerB;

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
            isCueLoading[haciaDeck] = false;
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
    if (currentStudioViewMode !== 'ytmusic') {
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
    if (pingPong || currentStudioViewMode === 'ytmusic') {
        var proximaDireccion = (haciaDeck === 'A') ? 'A_to_B' : 'B_to_A';
        setDirection(proximaDireccion);
    }

    if (typeof ytmActualizarDeckVisible === 'function') ytmActualizarDeckVisible();
    if (typeof renderizarYtmQueue === 'function') renderizarYtmQueue();
    if (typeof ytmActualizarPlayState === 'function') ytmActualizarPlayState(true);
}

function aplicarNivelesVolumen(volA, volB) {
    volumeA = Math.max(0, Math.min(100, volA));
    volumeB = Math.max(0, Math.min(100, volB));

    // Aplicar volumen real en reproductores de YouTube
    if (playerA && typeof playerA.setVolume === 'function') {
        playerA.setVolume(volumeA);
    }
    if (playerB && typeof playerB.setVolume === 'function') {
        playerB.setVolume(volumeB);
    }

    // Actualizar etiquetas numéricas
    document.getElementById('channelVolA').innerText = volumeA + '% VOL';
    document.getElementById('channelVolB').innerText = volumeB + '% VOL';
    document.getElementById('vuValA').innerText = volumeA + '%';
    document.getElementById('vuValB').innerText = volumeB + '%';

    // Actualizar vúmetros visuales
    document.getElementById('vuFillA').style.width = volumeA + '%';
    document.getElementById('vuFillB').style.width = volumeB + '%';

    // Atenuación visual del iframe para acompañar la mezcla
    var iframeA = document.querySelector('#playerContainerA iframe') || document.getElementById('playerContainerA');
    var iframeB = document.querySelector('#playerContainerB iframe') || document.getElementById('playerContainerB');
    if (iframeA && iframeA.tagName === 'IFRAME') iframeA.style.opacity = Math.max(0.15, volumeA / 100);
    if (iframeB && iframeB.tagName === 'IFRAME') iframeB.style.opacity = Math.max(0.15, volumeB / 100);

    if (typeof sincronizarControlesHardware === 'function') {
        sincronizarControlesHardware();
    }
}

/* =========================================================================
   CONTROL MANUAL DEL CROSSFADER HORIZONTAL
   ========================================================================= */
function moverCrossfaderManual(posicion) {
    // posicion = 0 (100% Deck A, 0% Deck B) -> posicion = 100 (0% Deck A, 100% Deck B)
    if (isCrossfading && crossfadeInterval) {
        clearInterval(crossfadeInterval);
        isCrossfading = false;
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

function ejecutarCrossfadeManual() {
    if (isCrossfading) return; // Mezcla en curso: ignorar clics repetidos
    if (currentStudioViewMode === 'ytmusic') {
        ytmAvanzarSiguienteEnCola(true);
        return;
    }
    var desde = (currentDirection === 'A_to_B') ? 'A' : 'B';
    var hacia = (currentDirection === 'A_to_B') ? 'B' : 'A';
    ejecutarCrossfade(desde, hacia, 'manual');
}

/* =========================================================================
   CONFIGURACIÓN Y SELECTORES
   ========================================================================= */
function setDirection(dir) {
    currentDirection = dir;
    var btnAtoB = document.getElementById('btnDirAtoB');
    var btnBtoA = document.getElementById('btnDirBtoA');
    var lblDir = document.getElementById('currentDirectionLabel');
    var btnManualText = document.getElementById('btnManualCrossfadeText');

    if (dir === 'A_to_B') {
        if (btnAtoB) btnAtoB.className = 'btn-direction active-a-to-b';
        if (btnBtoA) btnBtoA.className = 'btn-direction';
        if (lblDir) lblDir.innerText = 'DECK A ➔ DECK B';
        if (btnManualText) btnManualText.innerText = 'MEZCLAR AHORA (A ➔ B)';
    } else {
        if (btnBtoA) btnBtoA.className = 'btn-direction active-b-to-a';
        if (btnAtoB) btnAtoB.className = 'btn-direction';
        if (lblDir) lblDir.innerText = 'DECK B ➔ DECK A';
        if (btnManualText) btnManualText.innerText = 'MEZCLAR AHORA (B ➔ A)';
    }

    // Exclusivo para vista YouTube Music: NUNCA mostrar (A ➔ B) ni (B ➔ A)
    var ytmBtnText = document.getElementById('ytmMixBtnText');
    if (ytmBtnText) {
        ytmBtnText.innerText = isCrossfading ? 'MEZCLANDO...' : 'MEZCLAR AHORA';
    }
}

// origen: el checkbox que cambió (Clásica: #chkAutoDJ, YT Music: #ytmChkAutoplay)
function toggleAutoDJ(origen) {
    var chk = (origen && origen.type === 'checkbox') ? origen : document.getElementById('chkAutoDJ');
    if (chk) autoDJActive = chk.checked;
    sincronizarChecksAutoDJ();
    if (typeof guardarEstado === 'function') guardarEstado();
}

function sincronizarChecksAutoDJ() {
    var chkClasico = document.getElementById('chkAutoDJ');
    var chkYtm = document.getElementById('ytmChkAutoplay');
    if (chkClasico) chkClasico.checked = autoDJActive;
    if (chkYtm) chkYtm.checked = autoDJActive;
}

function actualizarTriggerSeconds(val) {
    if (typeof guardarEstado === 'function') guardarEstado();
    triggerSecondsBeforeEnd = parseInt(val, 10);
    document.getElementById('rngTriggerSeconds').value = triggerSecondsBeforeEnd;
    document.getElementById('lblTriggerSeconds').innerText = triggerSecondsBeforeEnd + ' seg';

    // Actualizar clase activa en los botones de preajustes
    var chips = document.querySelectorAll('#chipsTrigger .chip-btn');
    chips.forEach(function(btn) {
        if (parseInt(btn.getAttribute('data-val'), 10) === triggerSecondsBeforeEnd) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
}

function actualizarFadeDuration(val) {
    if (typeof guardarEstado === 'function') guardarEstado();
    fadeDurationSeconds = parseInt(val, 10);
    document.getElementById('rngFadeDuration').value = fadeDurationSeconds;
    document.getElementById('lblFadeDuration').innerText = fadeDurationSeconds + ' seg';

    // Actualizar clase activa en los botones de velocidad
    var chips = document.querySelectorAll('#chipsFade .chip-btn');
    chips.forEach(function(btn) {
        if (parseInt(btn.getAttribute('data-val'), 10) === fadeDurationSeconds) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
}

function seleccionarFX(fx) {
    if (typeof guardarEstado === 'function') guardarEstado();
    selectedTransitionFX = fx;

    var names = {
        'smooth': '🎧 SUAVE',
        'vinyl_brake': '🛑 VINILO',
        'noise_riser': '🌪️ RISER',
        'drop_slam': '💥 DROP',
        'stutter_gate': '⚡ STUTTER',
        'random': '🎲 ALEATORIO'
    };

    var descs = {
        'smooth': '💡 <em>Fundido cruzado suave y progresivo de volumen.</em>',
        'vinyl_brake': '💡 <em>Frena y desacelera el video como tocadiscos con sonido de vinilo.</em>',
        'noise_riser': '💡 <em>Sintetiza una cortina de ruido blanco ascendente que cubre el cambio.</em>',
        'drop_slam': '💡 <em>Corte instantáneo en seco con impacto de bajo y flash estroboscópico.</em>',
        'stutter_gate': '💡 <em>Pulsos rítmicos de volumen descendente antes de cortar.</em>',
        'random': '💡 <em>Escoge un efecto al azar en cada transición automática.</em>'
    };

    var lbl = document.getElementById('lblSelectedFX');
    var desc = document.getElementById('descSelectedFX');
    if (lbl) lbl.innerText = names[fx] || fx.toUpperCase();
    if (desc) desc.innerHTML = descs[fx] || '';

    // Actualizar botones chips
    var chips = document.querySelectorAll('#chipsFX .chip-btn');
    chips.forEach(function(btn) {
        if (btn.getAttribute('data-fx') === fx) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });

    // Actualizar color temático del botón de mezcla
    var btnSlam = document.getElementById('btnManualCrossfade');
    if (btnSlam) {
        btnSlam.setAttribute('data-fx', fx);
    }

    // Desbloquear audio context si el usuario interactuó
    WebAudioFXEngine.unlock();
}

/* =========================================================================
   CONTROLES DE TRANSPORTE Y CARGA DE VIDEOS
   ========================================================================= */
function togglePlayDeck(deck) {
    var player = (deck === 'A') ? playerA : playerB;
    if (!player || typeof player.getPlayerState !== 'function') {
        mostrarNotificacionFeedback("Carga primero una pista en DECK " + deck);
        return;
    }

    isCueLoading[deck] = false; // Permitir reproducción manual intencional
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

function reiniciarDeck(deck) {
    var player = (deck === 'A') ? playerA : playerB;
    if (player && typeof player.seekTo === 'function') {
        player.seekTo(0, true);
    }
}

// Detener: pausa y vuelve a 00:00. No se usa stopVideo() porque descarga el vídeo
// y el deck dejaría de estar listo para la siguiente mezcla.
function stopDeck(deck) {
    var player = (deck === 'A') ? playerA : playerB;
    if (!player || typeof player.getPlayerState !== 'function') {
        mostrarNotificacionFeedback("Carga primero una pista en DECK " + deck);
        return;
    }
    isCueLoading[deck] = false;
    try {
        if (typeof player.pauseVideo === 'function') player.pauseVideo();
        if (typeof player.seekTo === 'function') player.seekTo(0, true);
    } catch (e) {}
    actualizarBadgeEstado(deck, 'Detenido ⏹');
}

/* MUTE POR DECK (independiente del volumen y del crossfader) */
var deckMuted = { 'A': false, 'B': false };

function toggleMuteDeck(deck) {
    var player = (deck === 'A') ? playerA : playerB;
    if (!player || typeof player.mute !== 'function') {
        mostrarNotificacionFeedback("Carga primero una pista en DECK " + deck);
        return;
    }
    aplicarMuteDeck(deck, !deckMuted[deck]);
    mostrarNotificacionFeedback(deckMuted[deck] ? 'DECK ' + deck + ' silenciado' : 'DECK ' + deck + ' con sonido');
}

function aplicarMuteDeck(deck, muted) {
    var player = (deck === 'A') ? playerA : playerB;
    deckMuted[deck] = muted;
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


/* =========================================================================
   SISTEMA DE PLAYLIST / COLA CONTINUA (DJFLOW QUEUE ENGINE)
   ========================================================================= */
var playlists = {
    'A': [],
    'B': []
};
var currentTrackIndex = {
    'A': -1,
    'B': -1
};

function extraerMultiplesIds(texto) {
    if (!texto) return [];
    var tokens = texto.split(/[\s,\n\r\t]+/);
    var ids = [];
    for (var i = 0; i < tokens.length; i++) {
        var token = tokens[i].trim();
        if (!token) continue;
        var id = extraerIdVideo(token);
        if (id && ids.indexOf(id) === -1) {
            ids.push(id);
        }
    }
    return ids;
}

function agregarTrackOLista(deck) {
    var input = document.getElementById('urlInput' + deck);
    var rawText = input.value.trim();
    if (!rawText) {
        notificar('Por favor ingresa uno o varios enlaces de YouTube para DECK ' + deck, 'aviso');
        return;
    }

    var ids = extraerMultiplesIds(rawText);
    if (ids.length === 0) {
        notificar('No se reconoció ningún ID válido de YouTube en el texto ingresado.', 'error');
        return;
    }

    var otherPlayer = (deck === 'A') ? playerB : playerA;
    var isOtherPlaying = false;
    try {
        if (otherPlayer && typeof otherPlayer.getPlayerState === 'function') {
            isOtherPlaying = (otherPlayer.getPlayerState() === YT.PlayerState.PLAYING);
        }
    } catch (e) {}

    var eraVacio = (playlists[deck].length === 0 || currentTrackIndex[deck] === -1);

    ids.forEach(function(id) {
        var trackObj = {
            id: id,
            url: "https://www.youtube.com/watch?v=" + id,
            title: "YouTube Video (" + id + ")"
        };
        playlists[deck].push(trackObj);
        fetchYouTubeTitle(id, trackObj, deck);
    });

    input.value = "";

    if (eraVacio) {
        currentTrackIndex[deck] = 0;
        var primerTrack = playlists[deck][0];
        isCueLoading[deck] = true;
        crearOActualizarPlayer(deck, primerTrack.id, isOtherPlaying);
    }

    renderizarPlaylistUI(deck);
    if (typeof animarPistasNuevasDeck === 'function') animarPistasNuevasDeck(deck, ids.length);
}

function cargarPistaIndividual(deck) {
    agregarTrackOLista(deck);
}

function reproducirTrackDePlaylist(deck, index) {
    if (!playlists[deck] || index < 0 || index >= playlists[deck].length) return;
    currentTrackIndex[deck] = index;
    var track = playlists[deck][index];
    isCueLoading[deck] = false;
    crearOActualizarPlayer(deck, track.id, false);
    var player = (deck === 'A') ? playerA : playerB;
    if (player && typeof player.playVideo === 'function') {
        player.playVideo();
    }
    renderizarPlaylistUI(deck);
}

function eliminarTrackDePlaylist(deck, index, event) {
    if (event) {
        event.stopPropagation();
        event.preventDefault();
    }
    if (!playlists[deck] || index < 0 || index >= playlists[deck].length) return;

    var track = playlists[deck][index];
    confirmar('¿Eliminar esta canción?', track.title, 'Sí, eliminar').then(function(ok) {
        if (!ok) return;
        // La cola pudo cambiar mientras el diálogo estaba abierto: re-localizar la pista
        var idx = playlists[deck].indexOf(track);
        if (idx === -1) return;
        quitarTrackDePlaylist(deck, idx);
    });
}

function quitarTrackDePlaylist(deck, index) {
    var esActual = (index === currentTrackIndex[deck]);
    playlists[deck].splice(index, 1);

    if (playlists[deck].length === 0) {
        currentTrackIndex[deck] = -1;
        actualizarBadgeEstado(deck, 'Sin Pista');
    } else if (esActual) {
        if (index < playlists[deck].length) {
            currentTrackIndex[deck] = index;
        } else {
            currentTrackIndex[deck] = playlists[deck].length - 1;
        }
        var siguienteTrack = playlists[deck][currentTrackIndex[deck]];
        crearOActualizarPlayer(deck, siguienteTrack.id, true);
    } else if (index < currentTrackIndex[deck]) {
        currentTrackIndex[deck]--;
    }

    renderizarPlaylistUI(deck);
    if (typeof renderizarYtmQueue === 'function') {
        renderizarYtmQueue();
    }
}

function limpiarPlaylist(deck) {
    if (playlists[deck].length === 0) return;
    confirmar('¿Vaciar la cola del DECK ' + deck + '?', 'Se quitarán todas sus canciones.', 'Sí, vaciar').then(function(ok) {
        if (!ok) return;
        playlists[deck] = [];
        currentTrackIndex[deck] = -1;
        renderizarPlaylistUI(deck);
        actualizarBadgeEstado(deck, 'Sin Pista');
        if (typeof renderizarYtmQueue === 'function') {
            renderizarYtmQueue();
        }
    });
}

function avanzarSiguienteTrackEnCola(deck, cargarEnCue) {
    if (!playlists[deck] || playlists[deck].length === 0) return;
    var nextIndex = currentTrackIndex[deck] + 1;
    if (nextIndex < playlists[deck].length) {
        currentTrackIndex[deck] = nextIndex;
        var nextTrack = playlists[deck][nextIndex];
        isCueLoading[deck] = cargarEnCue;
        crearOActualizarPlayer(deck, nextTrack.id, cargarEnCue);
        if (!cargarEnCue) {
            var player = (deck === 'A') ? playerA : playerB;
            if (player && typeof player.playVideo === 'function') {
                player.playVideo();
            }
        }
        renderizarPlaylistUI(deck);
    } else {
        actualizarBadgeEstado(deck, 'Fin de Lista ⏹');
    }
}

function fetchYouTubeTitle(id, trackObj, deck) {
    var url = 'https://noembed.com/embed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id);
    fetch(url)
        .then(function(res) { return res.json(); })
        .then(function(data) {
            if (data && data.title) {
                trackObj.title = data.title;
                renderizarPlaylistUI(deck);
            }
        })
        .catch(function(err) {});
}

function renderizarPlaylistUI(deck) {
    if (typeof guardarEstado === 'function') guardarEstado();
    var container = document.getElementById('playlistItems' + deck);
    var countPill = document.getElementById('queueCount' + deck);
    if (!container) return;

    var list = playlists[deck] || [];
    if (countPill) {
        countPill.innerText = list.length + (list.length === 1 ? ' tema' : ' temas');
    }

    if (list.length === 0) {
        container.innerHTML = '<div class="queue-empty-msg">Cola vacía. Pega enlaces arriba para tocar en cadena.</div>';
        return;
    }

    var html = '';
    for (var i = 0; i < list.length; i++) {
        var t = list[i];
        var esActual = (i === currentTrackIndex[deck]);
        var activeClass = esActual ? ' is-active' : '';
        var statusIcon = esActual ? '▶' : '⏳';
        var statusText = esActual ? 'Activo en Deck ' + deck : 'En espera (Pos. ' + (i + 1) + ')';
        var safeTitle = t.title.replace(/"/g, '&quot;');

        html += '<div class="queue-item' + activeClass + '" onclick="reproducirTrackDePlaylist(\'' + deck + '\', ' + i + ')">' +
            '<div class="queue-item-left">' +
                '<span class="queue-index-badge">' + (i + 1) + '</span>' +
                '<span class="queue-status-icon">' + statusIcon + '</span>' +
                '<div class="queue-item-meta">' +
                    '<div class="queue-item-title" title="' + safeTitle + '">' + safeTitle + '</div>' +
                    '<div class="queue-item-sub">' + statusText + '</div>' +
                '</div>' +
            '</div>' +
            '<button type="button" class="btn-remove-track" onclick="eliminarTrackDePlaylist(\'' + deck + '\', ' + i + ', event)" title="Quitar de la lista">✕</button>' +
        '</div>';
    }
    container.innerHTML = html;

    // Sincronizar con el drawer de la consola Hardware
    var hwItems = document.getElementById('hwPlaylistItems' + deck);
    if (hwItems) hwItems.innerHTML = html;
    var hwBadge = document.getElementById('hwQueueBadge' + deck);
    if (hwBadge) hwBadge.innerText = list.length;
    var currentTrack = (currentTrackIndex[deck] >= 0 && currentTrackIndex[deck] < list.length) ? list[currentTrackIndex[deck]] : null;
    var hwTitleElem = document.getElementById('hwTitle' + deck);
    if (hwTitleElem) {
        hwTitleElem.innerText = 'Deck ' + deck + ': ' + (currentTrack ? currentTrack.title : 'Sin Pista');
    }
}

function cargarAmbosDecksIniciales() {
    var textA = document.getElementById('initialUrlA').value.trim();
    var textB = document.getElementById('initialUrlB').value.trim();

    var idsA = extraerMultiplesIds(textA);
    var idsB = extraerMultiplesIds(textB);

    if (idsA.length === 0 && idsB.length === 0) {
        notificar('Por favor ingresa al menos una URL válida de YouTube.', 'aviso');
        return;
    }

    if (idsA.length > 0) {
        idsA.forEach(function(id) {
            var trackObj = { id: id, url: "https://www.youtube.com/watch?v=" + id, title: "YouTube Video (" + id + ")" };
            playlists['A'].push(trackObj);
            fetchYouTubeTitle(id, trackObj, 'A');
        });
        currentTrackIndex['A'] = 0;
        isCueLoading['A'] = true;
        crearOActualizarPlayer('A', idsA[0], false);
        renderizarPlaylistUI('A');
    }

    if (idsB.length > 0) {
        idsB.forEach(function(id) {
            var trackObj = { id: id, url: "https://www.youtube.com/watch?v=" + id, title: "YouTube Video (" + id + ")" };
            playlists['B'].push(trackObj);
            fetchYouTubeTitle(id, trackObj, 'B');
        });
        currentTrackIndex['B'] = 0;
        isCueLoading['B'] = true;
        crearOActualizarPlayer('B', idsB[0], idsA.length > 0);
        renderizarPlaylistUI('B');
    }

    aplicarNivelesVolumen(100, 0);
    document.getElementById('masterCrossfader').value = 0;
    document.getElementById('cardDeckA').classList.add('is-active-speaker');
    document.getElementById('cardDeckB').classList.remove('is-active-speaker');
    setDirection('A_to_B');
}

/* =========================================================================
   UTILIDADES (PARSER DE YOUTUBE & FORMATO DE TIEMPO)
   ========================================================================= */
function extraerIdVideo(urlStr) {
    if (!urlStr) return null;
    var idVideo = null;
    try {
        var url = new URL(urlStr);
        if (url.hostname.includes("youtu.be")) {
            idVideo = url.pathname.split("/")[1];
        } else if (url.hostname.includes("youtube.com")) {
            if (url.searchParams.get("v")) {
                idVideo = url.searchParams.get("v");
            } else {
                var partes = url.pathname.split("/").filter(Boolean);
                if (["shorts", "embed", "live"].includes(partes[0])) {
                    idVideo = partes[1];
                }
            }
        }
    } catch (e) {
        idVideo = urlStr;
    }

    if (!idVideo) return null;
    idVideo = idVideo.substring(0, 11);
    if (!/^[A-Za-z0-9_-]{11}$/.test(idVideo)) return null;
    return idVideo;
}

function formatearSegundos(segundosTotales) {
    if (isNaN(segundosTotales) || segundosTotales < 0) return "00:00";
    var minutos = Math.floor(segundosTotales / 60);
    var segundos = Math.floor(segundosTotales % 60);
    return (minutos < 10 ? "0" : "") + minutos + ":" + (segundos < 10 ? "0" : "") + segundos;
}

/* =========================================================================
   MOTOR DE VISTA DUAL: CLÁSICA vs CONSOLA HARDWARE DJ
   ========================================================================= */
var currentStudioViewMode = 'classic';
var platterModes = { 'A': 'video', 'B': 'video' };
var deckTempos = { 'A': 1.0, 'B': 1.0 };
var baseBPM = { 'A': 87.9, 'B': 87.9 };
var isRecSimActive = false;
var waveformAnimId = null;

function cambiarModoVista(modo) {
    currentStudioViewMode = modo;
    // La vista YT Music no tiene mute por deck: no dejar un deck silenciado sin forma de reactivarlo
    if (modo === 'ytmusic') {
        if (deckMuted['A']) aplicarMuteDeck('A', false);
        if (deckMuted['B']) aplicarMuteDeck('B', false);
    }
    var btnClassic = document.getElementById('btnModeClassic');
    var btnHw = document.getElementById('btnModeHardware');
    var btnYtm = document.getElementById('btnModeYtMusic');
    var btnClassicYtm = document.getElementById('btnModeClassicYtm');
    var btnHwYtm = document.getElementById('btnModeHwYtm');
    var btnYtmYtm = document.getElementById('btnModeYtMusicYtm');
    var frameA = document.getElementById('frameWrapperA');
    var frameB = document.getElementById('frameWrapperB');

    document.body.classList.remove('view-mode-classic', 'view-mode-hardware', 'view-mode-ytmusic');
    document.body.classList.add('view-mode-' + modo);
    localStorage.setItem('djflow_view_mode', modo);

    // Actualizar estados visuales de los botones de modo en ambos headers
    var btnsClassic = [btnClassic, btnClassicYtm];
    var btnsHw = [btnHw, btnHwYtm];
    var btnsYtm = [btnYtm, btnYtmYtm];

    btnsClassic.forEach(function(b) { if(b) b.classList.toggle('active', modo === 'classic'); });
    btnsHw.forEach(function(b) { if(b) b.classList.toggle('active', modo === 'hardware'); });
    btnsYtm.forEach(function(b) { if(b) b.classList.toggle('active', modo === 'ytmusic'); });

    if (modo === 'hardware') {
        iniciarWaveformAnimation();
        // Re-activar giro en Hardware solo si está reproduciendo
        try {
            if (playerA && typeof playerA.getPlayerState === 'function' && playerA.getPlayerState() === YT.PlayerState.PLAYING) {
                if (frameA) frameA.classList.add('is-spinning-platter');
            }
            if (playerB && typeof playerB.getPlayerState === 'function' && playerB.getPlayerState() === YT.PlayerState.PLAYING) {
                if (frameB) frameB.classList.add('is-spinning-platter');
            }
        } catch(e) {}
        sincronizarControlesHardware();
    } else if (modo === 'ytmusic') {
        if (waveformAnimId) {
            cancelAnimationFrame(waveformAnimId);
            waveformAnimId = null;
        }
        // En Vista YouTube Music NUNCA debe girar el video
        if (frameA) frameA.classList.remove('is-spinning-platter');
        if (frameB) frameB.classList.remove('is-spinning-platter');
        ytmActualizarDeckVisible();
        renderizarYtmQueue();
        ytmSincronizarControlesDJ();
        if (typeof ytmActualizarRepeatShuffleUI === 'function') ytmActualizarRepeatShuffleUI();
        ytmActualizarPlayState();
        ytmSetMediaDisplayMode(ytmMediaDisplayMode);
    } else { // 'classic'
        if (waveformAnimId) {
            cancelAnimationFrame(waveformAnimId);
            waveformAnimId = null;
        }
        // En Vista Clásica NUNCA debe girar el video rectangular
        if (frameA) frameA.classList.remove('is-spinning-platter');
        if (frameB) frameB.classList.remove('is-spinning-platter');
    }

    if (modo !== 'ytmusic') {
        var cardA = document.getElementById('cardDeckA');
        var cardB = document.getElementById('cardDeckB');
        var platterStage = document.getElementById('ytmAudioPlatterStage');
        if (cardA) { cardA.style.display = ''; cardA.style.opacity = ''; cardA.style.pointerEvents = ''; cardA.style.visibility = ''; }
        if (cardB) { cardB.style.display = ''; cardB.style.opacity = ''; cardB.style.pointerEvents = ''; cardB.style.visibility = ''; }
        if (platterStage) { platterStage.style.display = 'none'; }
    }

    if (typeof animarEntradaVista === 'function') animarEntradaVista(modo);
}

function setPlatterMode(deck, mode) {
    platterModes[deck] = mode;
    var card = document.getElementById('cardDeck' + deck);
    var btnVid = document.getElementById('btnPlatterVideo' + deck);
    var btnAud = document.getElementById('btnPlatterAudio' + deck);

    if (mode === 'audio') {
        if (card) card.classList.add('platter-mode-audio');
        if (btnAud) btnAud.classList.add('active');
        if (btnVid) btnVid.classList.remove('active');
    } else {
        if (card) card.classList.remove('platter-mode-audio');
        if (btnVid) btnVid.classList.add('active');
        if (btnAud) btnAud.classList.remove('active');
    }
}

function toggleHwQueueDrawer(deck) {
    var drawer = document.getElementById('hwQueueDrawer' + deck);
    if (!drawer) return;
    var isOpen = drawer.classList.contains('is-open');
    var otherDrawer = document.getElementById('hwQueueDrawer' + (deck === 'A' ? 'B' : 'A'));
    if (otherDrawer) otherDrawer.classList.remove('is-open');

    if (isOpen) {
        drawer.classList.remove('is-open');
    } else {
        drawer.classList.add('is-open');
        sincronizarDrawerQueue(deck);
        var input = document.getElementById('hwUrlInput' + deck);
        if (input) input.focus();
    }
}

function toggleHwSettingsDrawer() {
    var details = document.querySelector('.setup-collapsible');
    if (details) {
        details.open = !details.open;
        details.scrollIntoView({ behavior: 'smooth' });
    }
}

function agregarTrackOListaDesdeHw(deck) {
    var input = document.getElementById('hwUrlInput' + deck);
    if (!input || !input.value.trim()) return;
    var classicInput = document.getElementById('urlInput' + deck);
    if (classicInput) classicInput.value = input.value;
    agregarTrackOLista(deck);
    input.value = '';
    sincronizarDrawerQueue(deck);
}

function sincronizarDrawerQueue(deck) {
    var classicItems = document.getElementById('playlistItems' + deck);
    var hwItems = document.getElementById('hwPlaylistItems' + deck);
    if (classicItems && hwItems) {
        hwItems.innerHTML = classicItems.innerHTML;
    }
    var countPill = document.getElementById('queueCount' + deck);
    var hwBadge = document.getElementById('hwQueueBadge' + deck);
    if (countPill && hwBadge) {
        var match = countPill.innerText.match(/\d+/);
        hwBadge.innerText = match ? match[0] : '0';
    }
}

function moverCrossfaderDesdeHw(posicion) {
    var classicCf = document.getElementById('masterCrossfader');
    if (classicCf) classicCf.value = posicion;
    moverCrossfaderManual(posicion);
}

function cambiarVolumenVertical(deck, val) {
    var num = parseInt(val, 10);
    if (isNaN(num)) num = 0;
    if (deck === 'A') {
        volumeA = num;
        var pos = Math.round(100 - num);
        moverCrossfaderManual(pos);
    } else {
        volumeB = num;
        var pos = Math.round(num);
        moverCrossfaderManual(pos);
    }
}

function ajustarTempo(deck, delta) {
    var current = deckTempos[deck] || 1.0;
    var nuevo = Math.max(0.8, Math.min(1.2, current + delta));
    setTempoDeck(deck, nuevo);
}

function setTempoDeck(deck, val) {
    var rate = parseFloat(val);
    if (isNaN(rate)) rate = 1.0;
    deckTempos[deck] = rate;

    var slider = document.getElementById('hwTempoSlider' + deck);
    if (slider) slider.value = rate.toFixed(2);

    var player = (deck === 'A') ? playerA : playerB;
    if (player && typeof player.setPlaybackRate === 'function') {
        try {
            var ytRate = 1.0;
            if (rate < 0.9) ytRate = 0.75;
            else if (rate > 1.15) ytRate = 1.25;
            player.setPlaybackRate(ytRate);
        } catch(e) {}
    }

    var bpmElem = document.getElementById('jogBpm' + deck);
    if (bpmElem) {
        var calcBpm = (baseBPM[deck] * rate).toFixed(1);
        bpmElem.innerText = calcBpm;
    }
}

function resetTempoDeck(deck) {
    setTempoDeck(deck, 1.0);
}

function syncDeck(deck) {
    var otherDeck = (deck === 'A') ? 'B' : 'A';
    var targetRate = deckTempos[otherDeck] || 1.0;
    setTempoDeck(deck, targetRate);
    WebAudioFXEngine.playDropImpact();
}

function triggerCueSet(deck) {
    var player = (deck === 'A') ? playerA : playerB;
    if (player) {
        try {
            if (typeof player.seekTo === 'function') player.seekTo(0, true);
            if (typeof player.pauseVideo === 'function') player.pauseVideo();
        } catch(e) {}
    }
    actualizarBadgeEstado(deck, 'CUE 00:00 ⏸');
}

function rotarFX() {
    var fxs = ['random', 'smooth', 'vinyl_brake', 'noise_riser', 'drop_slam', 'stutter_gate'];
    var idx = fxs.indexOf(selectedTransitionFX);
    var nextIdx = (idx + 1) % fxs.length;
    seleccionarFX(fxs[nextIdx]);
    var hwFxName = document.getElementById('hwFxName');
    if (hwFxName) {
        var fxLabels = {
            'random': '🎲 ALEATORIO',
            'smooth': '🎧 SUAVE',
            'vinyl_brake': '🛑 VINILO',
            'noise_riser': '🌪️ RISER',
            'drop_slam': '💥 DROP',
            'stutter_gate': '⚡ STUTTER'
        };
        hwFxName.innerText = fxLabels[selectedTransitionFX] || selectedTransitionFX;
    }
}

function toggleRecSimulation() {
    isRecSimActive = !isRecSimActive;
    var btn = document.getElementById('hwRecBtn');
    if (btn) {
        if (isRecSimActive) btn.classList.add('recording');
        else btn.classList.remove('recording');
    }
}

function sincronizarControlesHardware() {
    var cfVal = document.getElementById('masterCrossfader') ? document.getElementById('masterCrossfader').value : 0;
    var hwCf = document.getElementById('hwMasterCrossfader');
    if (hwCf) hwCf.value = cfVal;

    var sliderA = document.getElementById('hwVolSliderA');
    var sliderB = document.getElementById('hwVolSliderB');
    if (sliderA) sliderA.value = volumeA;
    if (sliderB) sliderB.value = volumeB;

    sincronizarDrawerQueue('A');
    sincronizarDrawerQueue('B');

    actualizarLedVuMeters();
}

/* =========================================================================
   VÚMETRO DE LEDS ESTÉREO VERTICAL (12 SEGMENTOS)
   ========================================================================= */
function actualizarLedVuMeters() {
    var colA = document.getElementById('hwLedColA');
    var colB = document.getElementById('hwLedColB');
    if (!colA || !colB) return;

    var isAPlaying = false, isBPlaying = false;
    try { if (playerA && typeof playerA.getPlayerState === 'function') isAPlaying = (playerA.getPlayerState() === YT.PlayerState.PLAYING); } catch(e){}
    try { if (playerB && typeof playerB.getPlayerState === 'function') isBPlaying = (playerB.getPlayerState() === YT.PlayerState.PLAYING); } catch(e){}

    var lvlA = isAPlaying ? Math.round((volumeA / 100) * 11) : 0;
    var lvlB = isBPlaying ? Math.round((volumeB / 100) * 11) : 0;

    if (isAPlaying && lvlA > 0) {
        var bounceA = Math.random() > 0.4 ? 1 : 0;
        lvlA = Math.min(12, lvlA + bounceA);
    }
    if (isBPlaying && lvlB > 0) {
        var bounceB = Math.random() > 0.4 ? 1 : 0;
        lvlB = Math.min(12, lvlB + bounceB);
    }

    var dotsA = colA.querySelectorAll('.led-dot');
    dotsA.forEach(function(dot) {
        var lvl = parseInt(dot.getAttribute('data-lvl'), 10);
        if (lvl <= lvlA) dot.classList.add('lit');
        else dot.classList.remove('lit');
    });

    var dotsB = colB.querySelectorAll('.led-dot');
    dotsB.forEach(function(dot) {
        var lvl = parseInt(dot.getAttribute('data-lvl'), 10);
        if (lvl <= lvlB) dot.classList.add('lit');
        else dot.classList.remove('lit');
    });
}

/* =========================================================================
   ANIMACIÓN DEL CANVAS DE ONDA DUAL (BEATMATCHING DISPLAY)
   ========================================================================= */
var waveOffsetA = 0;
var waveOffsetB = 0;

function iniciarWaveformAnimation() {
    if (waveformAnimId) cancelAnimationFrame(waveformAnimId);

    var canvas = document.getElementById('hwWaveformCanvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');

    function renderWave() {
        if (currentStudioViewMode !== 'hardware') return;

        var w = canvas.width;
        var h = canvas.height;
        var midY = h / 2;
        var midX = w / 2;

        ctx.fillStyle = '#08090d';
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = '#1e222e';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, midY);
        ctx.lineTo(w, midY);
        ctx.stroke();

        var isAPlaying = false, isBPlaying = false;
        try { if (playerA && typeof playerA.getPlayerState === 'function') isAPlaying = (playerA.getPlayerState() === YT.PlayerState.PLAYING); } catch(e){}
        try { if (playerB && typeof playerB.getPlayerState === 'function') isBPlaying = (playerB.getPlayerState() === YT.PlayerState.PLAYING); } catch(e){}

        if (isAPlaying) waveOffsetA += 3 * (deckTempos['A'] || 1.0);
        if (isBPlaying) waveOffsetB += 3 * (deckTempos['B'] || 1.0);

        // Dibujar forma de onda Deck A (Superior - Verde Lima)
        ctx.fillStyle = '#00e676';
        var barWidth = 4;
        var gap = 2;
        for (var x = 0; x < midX; x += (barWidth + gap)) {
            var sampleIdx = (x + waveOffsetA) * 0.08;
            var amp = (Math.sin(sampleIdx) * 0.4 + Math.sin(sampleIdx * 2.3) * 0.3 + Math.cos(sampleIdx * 0.7) * 0.3);
            var barH = Math.max(3, Math.abs(amp) * (midY - 4) * (isAPlaying ? (volumeA / 100) : 0.25));
            ctx.fillRect(x, midY - barH, barWidth, barH);
        }

        // Dibujar forma de onda Deck B (Inferior/Derecha - Cyan)
        ctx.fillStyle = '#00d2ff';
        for (var x = midX; x < w; x += (barWidth + gap)) {
            var sampleIdx = (x + waveOffsetB) * 0.08;
            var amp = (Math.sin(sampleIdx) * 0.4 + Math.cos(sampleIdx * 2.1) * 0.3 + Math.sin(sampleIdx * 0.5) * 0.3);
            var barH = Math.max(3, Math.abs(amp) * (midY - 4) * (isBPlaying ? (volumeB / 100) : 0.25));
            ctx.fillRect(x, midY, barWidth, barH);
        }

        waveformAnimId = requestAnimationFrame(renderWave);
    }

    waveformAnimId = requestAnimationFrame(renderWave);
}

/* =========================================================================
   VISTA YOUTUBE MUSIC (MODO STREAMING / CONTROLLER JS)
   ========================================================================= */
var ytmVideoViewMode = 'auto'; // 'auto', 'A', 'B'

function ytmSetVideoView(mode) {
    ytmVideoViewMode = mode;
    var btnAuto = document.getElementById('ytmBtnShowAuto');
    var btnA = document.getElementById('ytmBtnShowA');
    var btnB = document.getElementById('ytmBtnShowB');
    if (btnAuto) btnAuto.classList.toggle('active', mode === 'auto');
    if (btnA) btnA.classList.toggle('active', mode === 'A');
    if (btnB) btnB.classList.toggle('active', mode === 'B');
    ytmActualizarDeckVisible();
}

var ytmMediaDisplayMode = localStorage.getItem('djflow_ytm_media_mode') || 'video';

function ytmSetMediaDisplayMode(mode) {
    ytmMediaDisplayMode = mode;
    localStorage.setItem('djflow_ytm_media_mode', mode);

    var btnVid = document.getElementById('ytmBtnVideoMode');
    var btnAud = document.getElementById('ytmBtnAudioMode');
    var platterStage = document.getElementById('ytmAudioPlatterStage');

    if (btnVid) btnVid.classList.toggle('active', mode === 'video');
    if (btnAud) btnAud.classList.toggle('active', mode === 'audio');

    document.body.classList.toggle('ytm-audio-active', mode === 'audio');

    if (platterStage) {
        if (mode === 'audio') {
            platterStage.style.setProperty('display', 'flex', 'important');
            platterStage.style.setProperty('visibility', 'visible', 'important');
            platterStage.style.setProperty('opacity', '1', 'important');
            platterStage.style.setProperty('pointer-events', 'auto', 'important');
        } else {
            platterStage.style.setProperty('display', 'none', 'important');
            platterStage.style.setProperty('visibility', 'hidden', 'important');
            platterStage.style.setProperty('opacity', '0', 'important');
            platterStage.style.setProperty('pointer-events', 'none', 'important');
        }
    }

    if (mode === 'audio') {
        var cardA = document.getElementById('cardDeckA');
        var cardB = document.getElementById('cardDeckB');
        if (cardA) cardA.style.setProperty('display', 'none', 'important');
        if (cardB) cardB.style.setProperty('display', 'none', 'important');
        ytmActualizarPortadaPlato();
        ytmActualizarGiroPlato();
    } else {
        ytmActualizarDeckVisible();
    }
}

function ytmActualizarPortadaPlato() {
    var activeDeck = (volumeB > volumeA) ? 'B' : 'A';
    var curIndex = currentTrackIndex[activeDeck];
    var curTrack = null;
    var ytmQueue = ytmGetUnifiedQueue();
    if (ytmCurrentLinearIndex >= 0 && ytmCurrentLinearIndex < ytmQueue.length) {
        curTrack = ytmQueue[ytmCurrentLinearIndex];
    } else if (curIndex >= 0 && playlists[activeDeck] && curIndex < playlists[activeDeck].length) {
        curTrack = playlists[activeDeck][curIndex];
    } else {
        var otherDeck = (activeDeck === 'A') ? 'B' : 'A';
        var otherIndex = currentTrackIndex[otherDeck];
        if (otherIndex >= 0 && playlists[otherDeck] && otherIndex < playlists[otherDeck].length) {
            curTrack = playlists[otherDeck][otherIndex];
        }
    }
    var vinylImg = document.getElementById('ytmVinylCoverImg');
    if (vinylImg) {
        if (curTrack) {
            vinylImg.src = 'https://img.youtube.com/vi/' + curTrack.id + '/hqdefault.jpg';
        } else {
            vinylImg.src = 'https://img.youtube.com/vi/k85mRPqvMbE/hqdefault.jpg';
        }
    }
}

function ytmActualizarGiroPlato(forcedPlaying) {
    var activeDeck = (volumeB > volumeA) ? 'B' : 'A';
    var isPlaying = false;

    if (typeof forcedPlaying === 'boolean') {
        isPlaying = forcedPlaying;
    } else {
        var stA = -1, stB = -1;
        try { if (playerA && typeof playerA.getPlayerState === 'function') stA = playerA.getPlayerState(); } catch(e){}
        try { if (playerB && typeof playerB.getPlayerState === 'function') stB = playerB.getPlayerState(); } catch(e){}
        var activeSt = (activeDeck === 'A') ? stA : stB;
        isPlaying = (activeSt === 1 || activeSt === 3 || stA === 1 || stB === 1);
    }

    var vinylDisc = document.getElementById('ytmVinylDisc');
    var rotator = document.getElementById('ytmJogRotator');
    var statusElem = document.getElementById('ytmJogStatus');
    var bpmElem = document.getElementById('ytmJogBpm');

    if (rotator) {
        rotator.classList.toggle('is-spinning', isPlaying);
        rotator.classList.toggle('is-paused', !isPlaying);
    }
    if (vinylDisc) {
        vinylDisc.classList.toggle('is-spinning', isPlaying);
        vinylDisc.classList.toggle('is-paused', !isPlaying);
    }

    if (statusElem) {
        if (isPlaying) {
            statusElem.innerText = 'PLAYING';
            statusElem.classList.add('is-playing');
        } else {
            statusElem.innerText = 'READY';
            statusElem.classList.remove('is-playing');
        }
    }

    if (bpmElem) {
        var rate = (deckTempos && deckTempos[activeDeck]) ? deckTempos[activeDeck] : 1.0;
        var base = (baseBPM && baseBPM[activeDeck]) ? baseBPM[activeDeck] : 87.9;
        bpmElem.innerText = (base * rate).toFixed(1);
    }
}

function ytmActualizarDeckVisible() {
    if (currentStudioViewMode !== 'ytmusic') return;

    var activeDeck = 'A';
    if (ytmVideoViewMode === 'A') {
        activeDeck = 'A';
    } else if (ytmVideoViewMode === 'B') {
        activeDeck = 'B';
    } else {
        // Modo Auto: sigue el canal con volumen dominante
        activeDeck = (volumeB > volumeA) ? 'B' : 'A';
    }

    var cardA = document.getElementById('cardDeckA');
    var cardB = document.getElementById('cardDeckB');
    var tag = document.getElementById('ytmActiveDeckTag');
    var bottomBadge = document.getElementById('ytmActiveDeckBadge');

    if (cardA && cardB) {
        if (ytmMediaDisplayMode === 'video') {
            if (activeDeck === 'A') {
                cardA.classList.add('ytm-deck-visible');
                cardA.classList.remove('ytm-deck-hidden');
                cardA.style.setProperty('display', 'flex', 'important');
                cardA.style.setProperty('opacity', '1', 'important');
                cardA.style.setProperty('pointer-events', 'auto', 'important');
                cardA.style.setProperty('visibility', 'visible', 'important');

                cardB.classList.add('ytm-deck-hidden');
                cardB.classList.remove('ytm-deck-visible');
                cardB.style.setProperty('display', 'none', 'important');
                cardB.style.setProperty('opacity', '0', 'important');
                cardB.style.setProperty('pointer-events', 'none', 'important');
                cardB.style.setProperty('visibility', 'hidden', 'important');
            } else {
                cardB.classList.add('ytm-deck-visible');
                cardB.classList.remove('ytm-deck-hidden');
                cardB.style.setProperty('display', 'flex', 'important');
                cardB.style.setProperty('opacity', '1', 'important');
                cardB.style.setProperty('pointer-events', 'auto', 'important');
                cardB.style.setProperty('visibility', 'visible', 'important');

                cardA.classList.add('ytm-deck-hidden');
                cardA.classList.remove('ytm-deck-visible');
                cardA.style.setProperty('display', 'none', 'important');
                cardA.style.setProperty('opacity', '0', 'important');
                cardA.style.setProperty('pointer-events', 'none', 'important');
                cardA.style.setProperty('visibility', 'hidden', 'important');
            }
        } else {
            cardA.style.setProperty('display', 'none', 'important');
            cardB.style.setProperty('display', 'none', 'important');
        }
    }

    if (tag) {
        tag.innerText = '● EN VIVO: DECK ' + activeDeck;
        tag.className = 'ytm-active-deck-tag tag-' + activeDeck.toLowerCase();
    }
    if (bottomBadge) {
        bottomBadge.innerText = 'DECK ' + activeDeck + ' (' + (activeDeck === 'A' ? volumeA : volumeB) + '%)';
        bottomBadge.className = 'ytm-strip-deck-tag deck-' + activeDeck.toLowerCase();
    }
    ytmActualizarPlayState();
}

function ytmActualizarPlayState(forcedPlaying) {
    var activeDeck = (volumeB > volumeA) ? 'B' : 'A';
    var isPlaying = false;

    if (typeof forcedPlaying === 'boolean') {
        isPlaying = forcedPlaying;
    } else {
        var stA = -1, stB = -1;
        try { if (playerA && typeof playerA.getPlayerState === 'function') stA = playerA.getPlayerState(); } catch(e){}
        try { if (playerB && typeof playerB.getPlayerState === 'function') stB = playerB.getPlayerState(); } catch(e){}
        var activeSt = (activeDeck === 'A') ? stA : stB;
        isPlaying = (activeSt === 1 || activeSt === 3 || stA === 1 || stB === 1);
    }

    var playSvg = document.getElementById('ytmPlaySvg');
    var pauseSvg = document.getElementById('ytmPauseSvg');
    var cardPlayIcon = document.getElementById('ytmCurrentPlayIcon');
    var bottomBtn = document.getElementById('ytmBottomPlayBtn');

    if (playSvg) {
        playSvg.style.setProperty('display', isPlaying ? 'none' : 'block', 'important');
    }
    if (pauseSvg) {
        pauseSvg.style.setProperty('display', isPlaying ? 'block' : 'none', 'important');
    }
    if (cardPlayIcon) {
        cardPlayIcon.innerText = isPlaying ? '❚❚' : '▶';
    }
    if (bottomBtn) {
        bottomBtn.title = isPlaying ? 'Pausar' : 'Reproducir';
    }

    ytmActualizarGiroPlato(isPlaying);
    ytmActualizarPortadaPlato();
}

function ytmSincronizarControlesDJ() {
    // Sincronizar botones FX en franja DJ
    var fxBtns = document.querySelectorAll('.ytm-strip-chips .ytm-strip-chip[id^="ytmFx_"]');
    fxBtns.forEach(function(btn) {
        var fxId = btn.id.replace('ytmFx_', '');
        btn.classList.toggle('active', fxId === selectedTransitionFX);
    });

    // Sincronizar botones inicio mezcla
    var inBtns = document.querySelectorAll('.ytm-strip-chips .ytm-strip-chip[id^="ytmChipIn_"]');
    inBtns.forEach(function(btn) {
        var val = parseInt(btn.id.replace('ytmChipIn_', ''), 10);
        btn.classList.toggle('active', val === triggerSecondsBeforeEnd);
    });

    // Sincronizar botones duración mezcla
    var fadeBtns = document.querySelectorAll('.ytm-strip-chips .ytm-strip-chip[id^="ytmChipFade_"]');
    fadeBtns.forEach(function(btn) {
        var val = parseInt(btn.id.replace('ytmChipFade_', ''), 10);
        btn.classList.toggle('active', val === fadeDurationSeconds);
    });

    // Sincronizar toggle Auto-DJ
    var chkAuto = document.getElementById('ytmChkAutoplay');
    if (chkAuto) chkAuto.checked = autoDJActive;
}

function setTriggerSeconds(sec) {
    actualizarTriggerSeconds(sec);
    ytmSincronizarControlesDJ();
}

function setFadeDuration(sec) {
    actualizarFadeDuration(sec);
    ytmSincronizarControlesDJ();
}

function setTransitionFX(fx) {
    seleccionarFX(fx);
    ytmSincronizarControlesDJ();
}

var ytmDjStripExpanded = true;
function ytmToggleDjStrip() {
    ytmDjStripExpanded = !ytmDjStripExpanded;
    var wrap = document.getElementById('ytmBottomWrapper');
    var chevron = document.getElementById('ytmChevronSvg');
    if (wrap) {
        wrap.classList.toggle('is-collapsed', !ytmDjStripExpanded);
    }
    if (chevron) {
        chevron.style.transform = ytmDjStripExpanded ? 'rotate(0deg)' : 'rotate(180deg)';
    }
    document.documentElement.style.setProperty('--ytm-bottom-total-height', ytmDjStripExpanded ? '108px' : '64px');
    mostrarNotificacionFeedback(ytmDjStripExpanded ? 'Controles DJ visibles debajo del reproductor' : 'Controles DJ plegados');
}

/* CONTROL DE VOLUMEN DESPLEGABLE HORIZONTAL (IMAGEN 3) */
var ytmCurrentVolume = 100;
var ytmLastVolume = 100;
var ytmIsMuted = false;

function ytmOnVolHover(isHovering) {
    var grp = document.getElementById('ytmVolGroup');
    if (grp) grp.classList.toggle('is-hovered', isHovering);
}

function ytmClickVolumeBar(event) {
    var track = event.currentTarget.querySelector('.ytm-vol-track') || event.currentTarget;
    var rect = track.getBoundingClientRect();
    var clickX = Math.max(0, Math.min(event.clientX - rect.left, rect.width));
    var pct = Math.round((clickX / rect.width) * 100);
    ytmAplicarVolumen(pct);
}

function ytmAplicarVolumen(pct) {
    ytmCurrentVolume = pct;
    ytmIsMuted = (pct === 0);

    var fill = document.getElementById('ytmVolFill');
    var knob = document.getElementById('ytmVolKnob');
    var spk = document.getElementById('ytmSpeakerIcon');
    var mut = document.getElementById('ytmMutedIcon');
    var tooltip = document.getElementById('ytmVolTooltip');

    if (fill) fill.style.width = pct + '%';
    if (knob) knob.style.left = pct + '%';

    if (pct === 0) {
        if (spk) spk.style.display = 'none';
        if (mut) mut.style.display = 'block';
        if (tooltip) tooltip.innerText = 'Desactivar silencio';
    } else {
        if (spk) spk.style.display = 'block';
        if (mut) mut.style.display = 'none';
        if (tooltip) tooltip.innerText = 'Silenciar';
    }

    ytmCambiarVolumenMaster(pct);
}

function ytmToggleMute() {
    if (!ytmIsMuted && ytmCurrentVolume > 0) {
        ytmLastVolume = ytmCurrentVolume;
        ytmAplicarVolumen(0);
        mostrarNotificacionFeedback('Silenciado');
    } else {
        var restore = ytmLastVolume > 0 ? ytmLastVolume : 100;
        ytmAplicarVolumen(restore);
        mostrarNotificacionFeedback('Sonido activado: ' + restore + '%');
    }
}

/* REACCIÓN ME GUSTA / NO ME GUSTA (IMAGEN 2) */
var ytmIsLiked = false;
var ytmIsDisliked = false;
function ytmToggleLike(isLike) {
    var btnLike = document.getElementById('ytmBtnLike');
    var btnDislike = document.getElementById('ytmBtnDislike');
    if (isLike) {
        ytmIsLiked = !ytmIsLiked;
        ytmIsDisliked = false;
        if (btnLike) btnLike.classList.toggle('is-active', ytmIsLiked);
        if (btnDislike) btnDislike.classList.remove('is-active');
        mostrarNotificacionFeedback(ytmIsLiked ? '👍 ¡Añadido a tus Me Gusta!' : 'Me gusta quitado');
    } else {
        ytmIsDisliked = !ytmIsDisliked;
        ytmIsLiked = false;
        if (btnDislike) btnDislike.classList.toggle('is-active', ytmIsDisliked);
        if (btnLike) btnLike.classList.remove('is-active');
        mostrarNotificacionFeedback(ytmIsDisliked ? '👎 No me gusta' : 'Valoración quitada');
    }
}

function isPlayerLoaded(deck) {
    var p = (deck === 'A') ? playerA : playerB;
    return (p && typeof p.getPlayerState === 'function');
}

function ytmAgregarTracks() {
    var input = document.getElementById('ytmTrackUrlInput');
    if (!input) return;
    var text = input.value.trim();
    if (!text) {
        notificar('Por favor pega al menos un enlace o ID de YouTube.', 'aviso');
        return;
    }

    var select = document.getElementById('ytmTargetDeckSelect');
    var targetMode = select ? select.value : 'auto';

    var ids = extraerMultiplesIds(text);
    if (ids.length === 0) {
        notificar('No se detectaron enlaces o IDs válidos de YouTube.', 'error');
        return;
    }

    var nextDeck = (targetMode === 'auto') ? ((playlists['A'].length <= playlists['B'].length) ? 'A' : 'B') : targetMode;

    ids.forEach(function(id) {
        var deckToAssign = targetMode;
        if (targetMode === 'auto') {
            deckToAssign = nextDeck;
            nextDeck = (nextDeck === 'A') ? 'B' : 'A';
        }

        var trackObj = {
            id: id,
            url: "https://www.youtube.com/watch?v=" + id,
            title: "YouTube Track (" + id + ")",
            author: "YouTube Music",
            thumbnail: "https://img.youtube.com/vi/" + id + "/mqdefault.jpg",
            duration: "04:00"
        };

        playlists[deckToAssign].push(trackObj);
        fetchYouTubeTitle(id, trackObj, deckToAssign);

        // Si el deck no tenía track activo, inicializarlo
        if (currentTrackIndex[deckToAssign] === -1 || (playlists[deckToAssign].length === 1 && !isPlayerLoaded(deckToAssign))) {
            currentTrackIndex[deckToAssign] = 0;
            var isOtherPlaying = false;
            var otherDeck = (deckToAssign === 'A') ? 'B' : 'A';
            var otherPlayer = (deckToAssign === 'A') ? playerB : playerA;
            try {
                if (otherPlayer && typeof otherPlayer.getPlayerState === 'function') {
                    isOtherPlaying = (otherPlayer.getPlayerState() === YT.PlayerState.PLAYING);
                }
            } catch(e) {}
            isCueLoading[deckToAssign] = isOtherPlaying;
            crearOActualizarPlayer(deckToAssign, id, isOtherPlaying);
        }

        renderizarPlaylistUI(deckToAssign);
    });

    input.value = '';
    renderizarYtmQueue();
    if (typeof animarPistasNuevasYtm === 'function') animarPistasNuevasYtm(ids);
    mostrarNotificacionFeedback('¡' + ids.length + (ids.length === 1 ? ' tema agregado' : ' temas agregados') + ' a la cola de YouTube Music!');
}

function ytmBuscarOAgregar() {
    var searchIn = document.getElementById('ytmGlobalSearchInput');
    if (!searchIn) return;
    var val = searchIn.value.trim();
    if (!val) return;

    var ids = extraerMultiplesIds(val);
    if (ids.length > 0) {
        document.getElementById('ytmTrackUrlInput').value = val;
        ytmAgregarTracks();
        searchIn.value = '';
    } else {
        mostrarNotificacionFeedback('Por favor ingresa una URL o ID de YouTube válida');
        searchIn.value = '';
    }
}

/* =========================================================================
   SISTEMA DE COLA UNIFICADA, REPEAT Y SHUFFLE PARA YOUTUBE MUSIC
   ========================================================================= */
var ytmRepeatMode = true; // Activo por defecto: avanza 1 -> 2 -> 3 ... -> última -> 1 (bucle)
var ytmShuffleMode = false; // Desactivado por defecto: si se activa, mezcla al azar
var ytmCurrentLinearIndex = 0; // Índice de la canción activa en la lista unificada

function ytmToggleRepeat() {
    // Activar Modo Lineal y desactivar Aleatorio
    ytmRepeatMode = true;
    ytmShuffleMode = false;
    ytmActualizarRepeatShuffleUI();
    mostrarNotificacionFeedback('🔁 Modo Lineal activo (1 ➔ 2 ➔ 3 ➔ Bucle)');
}

function ytmToggleShuffle() {
    if (!ytmShuffleMode) {
        // Activar Modo Aleatorio y desactivar Lineal
        ytmShuffleMode = true;
        ytmRepeatMode = false;
        ytmActualizarRepeatShuffleUI();
        mostrarNotificacionFeedback('🔀 Modo Aleatorio activado: Mezcla al azar');
    } else {
        // Si ya estaba en aleatorio, alternar de vuelta a Lineal
        ytmShuffleMode = false;
        ytmRepeatMode = true;
        ytmActualizarRepeatShuffleUI();
        mostrarNotificacionFeedback('🔁 Modo Lineal activo (1 ➔ 2 ➔ 3 ➔ Bucle)');
    }
}

function ytmActualizarRepeatShuffleUI() {
    if (typeof guardarEstado === 'function') guardarEstado();
    // Regla estricta: exactamente uno está activo en todo momento como guía visual
    if (ytmShuffleMode) {
        ytmRepeatMode = false;
    } else {
        ytmRepeatMode = true;
    }
    var repBtn = document.getElementById('ytmBtnRepeat');
    var shufBtn = document.getElementById('ytmBtnShuffle');
    if (repBtn) {
        repBtn.classList.toggle('is-active', ytmRepeatMode);
        repBtn.setAttribute('title', ytmRepeatMode ? 'Modo Lineal Activo (1 ➔ 2 ➔ 3 ➔ Bucle)' : 'Activar Modo Lineal');
        repBtn.setAttribute('aria-pressed', ytmRepeatMode ? 'true' : 'false');
    }
    if (shufBtn) {
        shufBtn.classList.toggle('is-active', ytmShuffleMode);
        shufBtn.setAttribute('title', ytmShuffleMode ? 'Modo Aleatorio Activo (Mezcla al azar)' : 'Activar Modo Aleatorio');
        shufBtn.setAttribute('aria-pressed', ytmShuffleMode ? 'true' : 'false');
    }
}

function ytmGetUnifiedQueue() {
    var allItems = [];
    var maxLen = Math.max((playlists['A'] || []).length, (playlists['B'] || []).length);
    for (var idx = 0; idx < maxLen; idx++) {
        if (playlists['A'] && idx < playlists['A'].length) {
            var tA = playlists['A'][idx];
            allItems.push({
                origDeck: 'A',
                origIndex: idx,
                id: tA.id,
                title: tA.title,
                author: tA.author || 'YouTube Music',
                thumbnail: tA.thumbnail || ('https://img.youtube.com/vi/' + tA.id + '/mqdefault.jpg'),
                duration: tA.duration || '04:00'
            });
        }
        if (playlists['B'] && idx < playlists['B'].length) {
            var tB = playlists['B'][idx];
            allItems.push({
                origDeck: 'B',
                origIndex: idx,
                id: tB.id,
                title: tB.title,
                author: tB.author || 'YouTube Music',
                thumbnail: tB.thumbnail || ('https://img.youtube.com/vi/' + tB.id + '/mqdefault.jpg'),
                duration: tB.duration || '04:00'
            });
        }
    }
    return allItems;
}

/* Apunta currentTrackIndex del deck a la pista si ya existe en su playlist (sin añadirla) */
function ytmSincronizarIndiceDeck(deck, trackId) {
    var list = playlists[deck] || [];
    for (var i = 0; i < list.length; i++) {
        if (list[i].id === trackId) {
            currentTrackIndex[deck] = i;
            return;
        }
    }
}

/* Índices candidatos para el modo aleatorio: cualquier canción menos la actual */
function ytmCandidatosAleatorios(queue) {
    var cur = queue[ytmCurrentLinearIndex];
    var candidates = [];
    for (var i = 0; i < queue.length; i++) {
        if (i === ytmCurrentLinearIndex) continue;
        if (cur && queue[i].id === cur.id) continue; // evitar repetir el mismo vídeo
        candidates.push(i);
    }
    return candidates;
}

/* Deshabilita los botones de Mezclar / Siguiente mientras una mezcla está en curso */
function ytmSincronizarBotonMezcla() {
    var bloqueado = !!isCrossfading;
    var ids = ['ytmBtnMixNow', 'ytmBtnNextTrack'];
    for (var i = 0; i < ids.length; i++) {
        var btn = document.getElementById(ids[i]);
        if (!btn) continue;
        if (btn.disabled !== bloqueado) {
            btn.disabled = bloqueado;
            btn.setAttribute('aria-busy', bloqueado ? 'true' : 'false');
        }
    }
    var txt = document.getElementById('ytmMixBtnText');
    if (txt) txt.innerText = bloqueado ? 'MEZCLANDO...' : 'MEZCLAR AHORA';
}

/* AVANCE LINEAL O ALEATORIO DE LA COLA EN YOUTUBE MUSIC */
function ytmAvanzarSiguienteEnCola(isManual) {
    if (isCrossfading) return;
    var queue = ytmGetUnifiedQueue();
    if (queue.length === 0) {
        mostrarNotificacionFeedback('La cola de reproducción está vacía');
        return;
    }
    if (queue.length === 1) {
        var activeDeck = (volumeB > volumeA) ? 'B' : 'A';
        var p = (activeDeck === 'A') ? playerA : playerB;
        if (p && typeof p.seekTo === 'function') {
            p.seekTo(0, true);
            p.playVideo();
        }
        mostrarNotificacionFeedback('Repitiendo única canción');
        return;
    }

    var nextIdx = ytmCurrentLinearIndex;

    // 1. Si está activo el modo Aleatorio (Shuffle 🔀):
    if (ytmShuffleMode) {
        var candidates = ytmCandidatosAleatorios(queue);
        if (candidates.length > 0) {
            nextIdx = candidates[Math.floor(Math.random() * candidates.length)];
        } else {
            nextIdx = (ytmCurrentLinearIndex + 1) % queue.length;
        }
    } else {
        // 2. Si está en modo secuencial lineal:
        if (ytmRepeatMode) {
            // Si estoy en la 1 va a la 2, de la 2 a la 3, y de la última vuelve a la primera
            nextIdx = (ytmCurrentLinearIndex + 1) % queue.length;
        } else {
            // Repetición desactivada
            if (ytmCurrentLinearIndex + 1 < queue.length) {
                nextIdx = ytmCurrentLinearIndex + 1;
            } else {
                mostrarNotificacionFeedback('Fin de la lista de reproducción');
                return;
            }
        }
    }

    ytmTransicionarAIndex(nextIdx, isManual ? 'manual' : 'auto');
}

function ytmTransicionarAIndex(targetIdx, trigger) {
    var queue = ytmGetUnifiedQueue();
    if (queue.length === 0) return;
    if (targetIdx < 0 || targetIdx >= queue.length) targetIdx = 0;

    // Bloqueo: nunca iniciar una transición mientras otra mezcla sigue en curso
    if (isCrossfading) return;

    var targetTrack = queue[targetIdx];
    ytmCurrentLinearIndex = targetIdx;

    var activeDeck = (volumeB > volumeA) ? 'B' : 'A';
    var targetDeck = (activeDeck === 'A') ? 'B' : 'A';

    // IMPORTANTE: la cola unificada se construye a partir de playlists A y B,
    // así que NO se debe añadir la pista al playlist del deck destino (eso la duplicaba
    // en la cola en cada mezcla). El deck solo carga el vídeo por ID.
    ytmSincronizarIndiceDeck(targetDeck, targetTrack.id);

    var playerTarget = (targetDeck === 'A') ? playerA : playerB;

    // CRÍTICO: targetDeck NO es cue pasivo; es el deck ENTRANTE que debe reproducir
    isCueLoading[targetDeck] = false;

    // Arrancar targetDeck en silencio (volumen 0) inmediatamente dentro del evento de usuario
    if (playerTarget) {
        try {
            playerTarget.setVolume(0);
            var curTargetVid = '';
            if (typeof playerTarget.getVideoData === 'function') {
                var vd = playerTarget.getVideoData();
                if (vd && vd.video_id) curTargetVid = vd.video_id;
            }
            if (curTargetVid === targetTrack.id) {
                playerTarget.seekTo(0, true);
                playerTarget.playVideo();
            } else {
                if (typeof playerTarget.loadVideoById === 'function') {
                    playerTarget.loadVideoById(targetTrack.id, 0);
                } else if (typeof playerTarget.cueVideoById === 'function') {
                    playerTarget.cueVideoById(targetTrack.id);
                }
                if (typeof playerTarget.playVideo === 'function') {
                    playerTarget.playVideo();
                }
            }
        } catch(e) {}
    } else {
        crearOActualizarPlayer(targetDeck, targetTrack.id, false);
    }

    // Ajustar dirección del crossfader hacia el targetDeck
    currentDirection = (activeDeck === 'A') ? 'A_to_B' : 'B_to_A';

    // Actualizar metadata visual inmediatamente
    ytmActualizarMetadataTrack(targetTrack);
    renderizarYtmQueue();
    ytmActualizarPlayState(true);

    // Disparar crossfade DJ con el efecto configurado
    ejecutarCrossfade(activeDeck, targetDeck, trigger || 'manual');
}

function ytmPreCueFollowingTrack(idleDeck) {
    var queue = ytmGetUnifiedQueue();
    if (queue.length <= 1) return;

    var followingIdx;
    if (ytmShuffleMode) {
        var cands = ytmCandidatosAleatorios(queue);
        followingIdx = cands.length > 0 ? cands[Math.floor(Math.random() * cands.length)] : 0;
    } else {
        followingIdx = (ytmCurrentLinearIndex + 1) % queue.length;
    }

    var followingTrack = queue[followingIdx];
    if (followingTrack) {
        // No modificar playlists: solo precargar el vídeo en el deck libre
        ytmSincronizarIndiceDeck(idleDeck, followingTrack.id);

        isCueLoading[idleDeck] = true;
        crearOActualizarPlayer(idleDeck, followingTrack.id, true);
    }
}

function ytmSelectQueueTrack(targetIndex) {
    var queue = ytmGetUnifiedQueue();
    if (targetIndex < 0 || targetIndex >= queue.length) return;

    var activeDeck = (volumeB > volumeA) ? 'B' : 'A';
    var targetDeck = (activeDeck === 'A') ? 'B' : 'A';
    var actPlayer = (activeDeck === 'A') ? playerA : playerB;
    var isPlaying = false;
    try {
        if (actPlayer && typeof actPlayer.getPlayerState === 'function') {
            isPlaying = (actPlayer.getPlayerState() === YT.PlayerState.PLAYING);
        }
    } catch(e) {}

    if (targetIndex === ytmCurrentLinearIndex && isPlaying) return;

    if (!isPlaying) {
        ytmCurrentLinearIndex = targetIndex;
        var track = queue[targetIndex];
        isCueLoading[activeDeck] = false;
        crearOActualizarPlayer(activeDeck, track.id, false);
        aplicarNivelesVolumen(activeDeck === 'A' ? 100 : 0, activeDeck === 'B' ? 100 : 0);
        renderizarYtmQueue();
        ytmActualizarPlayState(true);
        ytmPreCueFollowingTrack(targetDeck);
    } else {
        ytmTransicionarAIndex(targetIndex, 'manual');
    }
}

function ytmEliminarQueueItem(linearIndex, event) {
    if (event) {
        event.stopPropagation();
        event.preventDefault();
    }
    var queue = ytmGetUnifiedQueue();
    if (linearIndex < 0 || linearIndex >= queue.length) return;
    var trackOriginal = playlists[queue[linearIndex].origDeck][queue[linearIndex].origIndex];

    confirmar('¿Eliminar esta canción?', queue[linearIndex].title, 'Sí, eliminar').then(function(ok) {
        if (!ok) return;
        // La cola pudo cambiar mientras el diálogo estaba abierto: re-localizar la pista
        var cola = ytmGetUnifiedQueue();
        for (var i = 0; i < cola.length; i++) {
            if (playlists[cola[i].origDeck][cola[i].origIndex] === trackOriginal) {
                ytmQuitarQueueItem(i);
                return;
            }
        }
    });
}

function ytmQuitarQueueItem(linearIndex) {
    var queue = ytmGetUnifiedQueue();
    var it = queue[linearIndex];

    if (playlists[it.origDeck] && it.origIndex >= 0 && it.origIndex < playlists[it.origDeck].length) {
        playlists[it.origDeck].splice(it.origIndex, 1);
        if (currentTrackIndex[it.origDeck] >= playlists[it.origDeck].length) {
            currentTrackIndex[it.origDeck] = Math.max(-1, playlists[it.origDeck].length - 1);
        }
    }

    if (linearIndex < ytmCurrentLinearIndex) {
        ytmCurrentLinearIndex--;
    } else if (linearIndex === ytmCurrentLinearIndex) {
        var newQueue = ytmGetUnifiedQueue();
        if (newQueue.length === 0) {
            ytmCurrentLinearIndex = 0;
        } else if (ytmCurrentLinearIndex >= newQueue.length) {
            ytmCurrentLinearIndex = 0;
        }
    }

    renderizarPlaylistUI('A');
    renderizarPlaylistUI('B');
    renderizarYtmQueue();
}

function ytmActualizarMetadataTrack(curTrack) {
    var cardTitle = document.getElementById('ytmCurrentTitle');
    var cardArtist = document.getElementById('ytmCurrentArtist');
    var cardDur = document.getElementById('ytmCurrentDuration');
    var bTitle = document.getElementById('ytmBottomTitle');
    var bArtist = document.getElementById('ytmBottomArtist');
    var bThumb = document.getElementById('ytmBottomThumb');
    var vinylImg = document.getElementById('ytmVinylCoverImg');
    var sourceName = document.getElementById('ytmSourceName');

    if (curTrack) {
        var thumbUrl = curTrack.thumbnail || ('https://img.youtube.com/vi/' + curTrack.id + '/mqdefault.jpg');
        var safeTitle = curTrack.title;
        var safeAuthor = curTrack.author || 'YouTube Music';
        var durText = curTrack.duration || '04:00';

        if (cardTitle) cardTitle.innerText = safeTitle;
        if (cardArtist) cardArtist.innerText = safeAuthor;
        if (cardDur) cardDur.innerText = durText;
        if (bTitle) bTitle.innerText = safeTitle;
        if (bArtist) bArtist.innerText = safeAuthor;
        if (bThumb) bThumb.src = thumbUrl;
        if (vinylImg) vinylImg.src = thumbUrl;
        if (sourceName) sourceName.innerText = 'Reproduciendo: ' + safeTitle;
    } else {
        if (cardTitle) cardTitle.innerText = 'La cola está vacía';
        if (cardArtist) cardArtist.innerText = 'Añade música arriba';
        if (cardDur) cardDur.innerText = '--:--';
        if (bTitle) bTitle.innerText = 'DjFlow Studio';
        if (bArtist) bArtist.innerText = 'Sin Pista';
        if (bThumb) bThumb.src = 'https://img.youtube.com/vi/k85mRPqvMbE/mqdefault.jpg';
        if (vinylImg) vinylImg.src = 'https://img.youtube.com/vi/k85mRPqvMbE/mqdefault.jpg';
        if (sourceName) sourceName.innerText = 'Cola vacía';
    }
}

/* RENDERIZADO DE LA COLA ESTILO YOUTUBE MUSIC (IMAGEN 1) */
function renderizarYtmQueue() {
    if (typeof guardarEstado === 'function') guardarEstado();
    var container = document.getElementById('ytmQueueList');
    if (!container) return;

    var queue = ytmGetUnifiedQueue();
    if (queue.length === 0) {
        container.innerHTML = `
            <div style="padding: 40px 16px; text-align: center; color: #717171; font-size: 13px;">
                <div style="font-size: 36px; margin-bottom: 8px; opacity: 0.5;">🎵</div>
                <strong style="color: #ffffff; display: block; margin-bottom: 4px; font-size: 14px;">La lista está vacía</strong>
                Añade enlaces o IDs de YouTube en el campo superior para comenzar tu sesión.
            </div>`;
        ytmActualizarMetadataTrack(null);
        ytmActualizarPlayState();
        return;
    }

    if (ytmCurrentLinearIndex < 0 || ytmCurrentLinearIndex >= queue.length) {
        ytmCurrentLinearIndex = 0;
    }

    var curTrack = queue[ytmCurrentLinearIndex];
    ytmActualizarMetadataTrack(curTrack);

    var html = '';
    for (var k = 0; k < queue.length; k++) {
        var it = queue[k];
        var safeItTitle = it.title.replace(/"/g, '&quot;');
        var isCurrent = (k === ytmCurrentLinearIndex);
        html += `
            <div class="ytm-queue-item ${isCurrent ? 'is-active' : ''}" data-id="${it.id}" onclick="ytmSelectQueueTrack(${k})">
                <div class="ytm-item-thumb-box">
                    <img class="ytm-item-thumb" src="${it.thumbnail}" alt="Thumb" loading="lazy" onerror="this.src='https://img.youtube.com/vi/${it.id}/hqdefault.jpg'" />
                    ${isCurrent ? '<div class="ytm-item-playing-overlay">▶</div>' : ''}
                </div>
                <div class="ytm-item-info">
                    <div class="ytm-item-title ${isCurrent ? 'is-active-title' : ''}" title="${safeItTitle}">${safeItTitle}</div>
                    <div class="ytm-item-meta-sub">${it.author}</div>
                </div>
                <div class="ytm-item-dur">${it.duration}</div>
                <button type="button" class="ytm-btn-item-del" onclick="ytmEliminarQueueItem(${k}, event)" title="Quitar de la lista">✕</button>
            </div>`;
    }
    container.innerHTML = html;
    ytmActualizarPlayState();
    ytmActualizarRepeatShuffleUI();
}

function ytmTogglePlayActiveDeck() {
    var activeDeck = (volumeB > volumeA) ? 'B' : 'A';
    var player = (activeDeck === 'A') ? playerA : playerB;
    var isCurrentlyPlaying = false;

    try {
        if (player && typeof player.getPlayerState === 'function') {
            var st = player.getPlayerState();
            if (st === 1 || st === 3) isCurrentlyPlaying = true;
        }
    } catch(e) {}

    var pauseSvg = document.getElementById('ytmPauseSvg');
    if (pauseSvg && (pauseSvg.style.display === 'block' || window.getComputedStyle(pauseSvg).display === 'block')) {
        isCurrentlyPlaying = true;
    }

    var willPlay = !isCurrentlyPlaying;

    // 1. Cambio visual optimista INMEDIATO (0ms de retraso)
    ytmActualizarPlayState(willPlay);

    // 2. Orden real al player de YouTube
    togglePlayDeck(activeDeck);

    // 3. Verificaciones de sincronización
    setTimeout(function() { ytmActualizarPlayState(); }, 120);
    setTimeout(function() { ytmActualizarPlayState(); }, 350);
    setTimeout(function() { ytmActualizarPlayState(); }, 700);
}

function ytmPreviousTrack() {
    var activeDeck = (volumeB > volumeA) ? 'B' : 'A';
    var player = (activeDeck === 'A') ? playerA : playerB;
    var currentTime = 0;
    try {
        if (player && typeof player.getCurrentTime === 'function') {
            currentTime = player.getCurrentTime() || 0;
        }
    } catch(e) {}

    // Si lleva más de 3 segundos, reiniciar la pista actual
    if (currentTime > 3) {
        if (player && typeof player.seekTo === 'function') {
            player.seekTo(0, true);
            mostrarNotificacionFeedback('Reiniciando canción actual');
        }
        return;
    }

    // Si está al principio, retroceder a la canción anterior (bucle cíclico)
    var queue = ytmGetUnifiedQueue();
    if (queue.length > 1) {
        var prevIdx = (ytmCurrentLinearIndex - 1 + queue.length) % queue.length;
        ytmTransicionarAIndex(prevIdx, 'manual');
    } else if (player && typeof player.seekTo === 'function') {
        player.seekTo(0, true);
    }
}

function ytmScrubSeek(event) {
    var scrubber = event.currentTarget;
    if (!scrubber) return;
    var rect = scrubber.getBoundingClientRect();
    var clickX = Math.max(0, event.clientX - rect.left);
    var pct = Math.min(1, Math.max(0, clickX / rect.width));

    var activeDeck = (volumeB > volumeA) ? 'B' : 'A';
    var player = (activeDeck === 'A') ? playerA : playerB;
    if (player && typeof player.getDuration === 'function' && typeof player.seekTo === 'function') {
        var dur = player.getDuration() || 0;
        if (dur > 0) {
            player.seekTo(dur * pct, true);
            mostrarNotificacionFeedback('DECK ' + activeDeck + ': ' + formatearSegundos(Math.floor(dur * pct)));
        }
    }
}

function ytmCambiarVolumenMaster(val) {
    var v = parseInt(val, 10);
    if (playerA && typeof playerA.setVolume === 'function') playerA.setVolume(Math.round((volumeA / 100) * v));
    if (playerB && typeof playerB.setVolume === 'function') playerB.setVolume(Math.round((volumeB / 100) * v));
}

function ytmToggleFullscreen() {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(function(){});
    } else {
        if (document.exitFullscreen) document.exitFullscreen();
    }
}

/* CARGA DEL MIX DE EJEMPLO DE LAS IMÁGENES 1 Y 2 DE YOUTUBE MUSIC */
function ytmCargarMixEjemplo() {
    var ejemploTracks = [
        { id: "1b132r2bWd8", title: "SALSA, BACHATA, TIPICO, EN VIVO DESDE CABRERA FIESTA PRIVADA EN VIVO DJ JOE CATADOR", author: "Dj_JoeCatador Music Live", duration: "1:25:33" },
        { id: "7W7h0N8E0sM", title: "Mi Todo", author: "Yiyo Sarante", duration: "4:04" },
        { id: "pWkH5E27M_s", title: "Perdóname (Live)", author: "Chiquito Team Band y El Blachy", duration: "3:27" },
        { id: "p4gU3D7M4oQ", title: "Deseo", author: "Raulín Rosendo", duration: "4:43" },
        { id: "r-r73m-Hw5I", title: "Conteo Regresivo (Salsa Version)", author: "Gilberto Santa Rosa", duration: "4:28" },
        { id: "6cZbWb3d1p8", title: "FANTASIA HERIDA SALSA CHIPEO", author: "Starling goldmusic", duration: "5:49" },
        { id: "xNn023v9F0k", title: "Ella Es", author: "Tony Vega", duration: "4:57" },
        { id: "8j42_gQ70Xw", title: "Amor Perfecto", author: "Alex Matos", duration: "4:43" },
        { id: "2yW5P37k7_c", title: "La Cita", author: "Galy Galiano", duration: "4:40" }
    ];

    playlists['A'] = [];
    playlists['B'] = [];

    ejemploTracks.forEach(function(item, idx) {
        var deck = (idx % 2 === 0) ? 'A' : 'B';
        var trackObj = {
            id: item.id,
            url: "https://www.youtube.com/watch?v=" + item.id,
            title: item.title,
            author: item.author,
            duration: item.duration,
            thumbnail: "https://img.youtube.com/vi/" + item.id + "/mqdefault.jpg"
        };
        playlists[deck].push(trackObj);
        fetchYouTubeTitle(item.id, trackObj, deck);
    });

    currentTrackIndex['A'] = 0;
    currentTrackIndex['B'] = 0;
    ytmCurrentLinearIndex = 0;

    crearOActualizarPlayer('A', playlists['A'][0].id, false);
    crearOActualizarPlayer('B', playlists['B'][0].id, true);

    aplicarNivelesVolumen(100, 0);
    setDirection('A_to_B');

    renderizarPlaylistUI('A');
    renderizarPlaylistUI('B');
    renderizarYtmQueue();
    ytmActualizarDeckVisible();
    ytmActualizarRepeatShuffleUI();
    mostrarNotificacionFeedback('¡Mix Salsa & Bachata de YouTube Music cargado exitosamente!');
}
