/* =========================================================================
   VISTAS: Clásica / Hardware, plato, tempo y onda
   ========================================================================= */
import { sincronizarActualesConDecks } from '../core/cola.js';
import { store } from '../core/store.js';
import { moverCrossfaderManual } from '../dj/crossfader.js';
import { aplicarMuteDeck } from '../dj/deck.js';
import { WebAudioFXEngine } from '../dj/effects.js';
import { actualizarLedVuMeters, seleccionarFX } from '../dj/mixer.js';
import { animarEntradaVista } from './animations.js';
import { mostrarNotificacionFeedback } from './notifications.js';
import { agregarTrackOLista, renderizarColas } from './playlist.js';
import {
    renderizarYtmQueue,
    ytmActualizarDeckVisible,
    ytmActualizarPlayState,
    ytmActualizarRepeatShuffleUI,
    ytmSetMediaDisplayMode,
    ytmSincronizarControlesDJ
} from './ytmusic.js';
import { actualizarBadgeEstado, crearOActualizarPlayer } from '../youtube/youtubeApi.js';

/* =========================================================================
   MOTOR DE VISTA DUAL: CLÁSICA vs CONSOLA HARDWARE DJ
   ========================================================================= */
var platterModes = { 'A': 'video', 'B': 'video' };
var isRecSimActive = false;
var waveformAnimId = null;

export function cambiarModoVista(modo) {
    store.currentStudioViewMode = modo;
    // La vista YT Music no tiene mute por deck: no dejar un deck silenciado sin forma de reactivarlo
    if (modo === 'ytmusic') {
        if (store.deckMuted['A']) aplicarMuteDeck('A', false);
        if (store.deckMuted['B']) aplicarMuteDeck('B', false);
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

    // La lista es común a las tres vistas: marcar como actual lo que suena de verdad en cada deck
    sincronizarActualesConDecks();
    renderizarColas();
    if (modo !== 'ytmusic') prepararDecksConSuCola();

    if (modo === 'hardware') {
        iniciarWaveformAnimation();
        // Re-activar giro en Hardware solo si está reproduciendo
        try {
            if (store.playerA && typeof store.playerA.getPlayerState === 'function' && store.playerA.getPlayerState() === YT.PlayerState.PLAYING) {
                if (frameA) frameA.classList.add('is-spinning-platter');
            }
            if (store.playerB && typeof store.playerB.getPlayerState === 'function' && store.playerB.getPlayerState() === YT.PlayerState.PLAYING) {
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
        ytmSetMediaDisplayMode(store.ytmMediaDisplayMode);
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

// Clásica / Hardware: cada deck parado queda preparado con la canción actual de su cola
// (en YT Music pudo quedarse con otra, o con una que ya se quitó de la lista)
function prepararDecksConSuCola() {
    if (!store.isApiReady) return; // al arrancar ya lo hace cargarPistasActualesEnDecks()
    ['A', 'B'].forEach(function(d) {
        var t = store.playlists[d][store.currentTrackIndex[d]];
        if (!t || store.deckVideoId[d] === t.id) return;
        var p = (d === 'A') ? store.playerA : store.playerB;
        try {
            if (p && typeof p.getPlayerState === 'function' && p.getPlayerState() === YT.PlayerState.PLAYING) return;
        } catch (e) {}
        store.isCueLoading[d] = true;
        crearOActualizarPlayer(d, t.id, true);
    });
}

export function setPlatterMode(deck, mode) {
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

export function toggleHwQueueDrawer(deck) {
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

export function toggleHwSettingsDrawer() {
    var details = document.querySelector('.setup-collapsible');
    if (details) {
        details.open = !details.open;
        details.scrollIntoView({ behavior: 'smooth' });
    }
}

export function agregarTrackOListaDesdeHw(deck) {
    var input = document.getElementById('hwUrlInput' + deck);
    if (!input || !input.value.trim()) return;
    var classicInput = document.getElementById('urlInput' + deck);
    if (classicInput) classicInput.value = input.value;
    agregarTrackOLista(deck);
    input.value = '';
    sincronizarDrawerQueue(deck);
}

export function sincronizarDrawerQueue(deck) {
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

export function moverCrossfaderDesdeHw(posicion) {
    var classicCf = document.getElementById('masterCrossfader');
    if (classicCf) classicCf.value = posicion;
    moverCrossfaderManual(posicion);
}

export function cambiarVolumenVertical(deck, val) {
    var num = parseInt(val, 10);
    if (isNaN(num)) num = 0;
    if (deck === 'A') {
        store.volumeA = num;
        var pos = Math.round(100 - num);
        moverCrossfaderManual(pos);
    } else {
        store.volumeB = num;
        var pos = Math.round(num);
        moverCrossfaderManual(pos);
    }
}

export function ajustarTempo(deck, delta) {
    var current = store.deckTempos[deck] || 1.0;
    var nuevo = Math.max(0.8, Math.min(1.2, current + delta));
    setTempoDeck(deck, nuevo);
}

export function setTempoDeck(deck, val) {
    var rate = parseFloat(val);
    if (isNaN(rate)) rate = 1.0;
    store.deckTempos[deck] = rate;

    var slider = document.getElementById('hwTempoSlider' + deck);
    if (slider) slider.value = rate.toFixed(2);

    var player = (deck === 'A') ? store.playerA : store.playerB;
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
        var calcBpm = (store.baseBPM[deck] * rate).toFixed(1);
        bpmElem.innerText = calcBpm;
    }
}

export function resetTempoDeck(deck) {
    setTempoDeck(deck, 1.0);
}

export function syncDeck(deck) {
    var otherDeck = (deck === 'A') ? 'B' : 'A';
    var targetRate = store.deckTempos[otherDeck] || 1.0;
    setTempoDeck(deck, targetRate);
    WebAudioFXEngine.playDropImpact();
}

export function triggerCueSet(deck) {
    var player = (deck === 'A') ? store.playerA : store.playerB;
    if (player) {
        try {
            if (typeof player.seekTo === 'function') player.seekTo(0, true);
            if (typeof player.pauseVideo === 'function') player.pauseVideo();
        } catch(e) {}
    }
    actualizarBadgeEstado(deck, 'CUE 00:00 ⏸');
}

export function rotarFX() {
    var fxs = ['random', 'smooth', 'vinyl_brake', 'noise_riser', 'drop_slam', 'stutter_gate'];
    var idx = fxs.indexOf(store.selectedTransitionFX);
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
        hwFxName.innerText = fxLabels[store.selectedTransitionFX] || store.selectedTransitionFX;
    }
    var nombres = { 'random': '🎲 Aleatorio', 'smooth': '🎧 Suave', 'vinyl_brake': '🛑 Vinilo', 'noise_riser': '🌪️ Riser', 'drop_slam': '💥 Drop', 'stutter_gate': '⚡ Stutter' };
    mostrarNotificacionFeedback('Efecto de transición: ' + (nombres[store.selectedTransitionFX] || store.selectedTransitionFX));
}

export function toggleRecSimulation() {
    isRecSimActive = !isRecSimActive;
    var btn = document.getElementById('hwRecBtn');
    if (btn) {
        if (isRecSimActive) btn.classList.add('recording');
        else btn.classList.remove('recording');
    }
}

export function sincronizarControlesHardware() {
    var cfVal = document.getElementById('masterCrossfader') ? document.getElementById('masterCrossfader').value : 0;
    var hwCf = document.getElementById('hwMasterCrossfader');
    if (hwCf) hwCf.value = cfVal;

    var sliderA = document.getElementById('hwVolSliderA');
    var sliderB = document.getElementById('hwVolSliderB');
    if (sliderA) sliderA.value = store.volumeA;
    if (sliderB) sliderB.value = store.volumeB;

    sincronizarDrawerQueue('A');
    sincronizarDrawerQueue('B');

    actualizarLedVuMeters();
}

/* =========================================================================
   ANIMACIÓN DEL CANVAS DE ONDA DUAL (BEATMATCHING DISPLAY)
   ========================================================================= */
var waveOffsetA = 0;
var waveOffsetB = 0;

export function iniciarWaveformAnimation() {
    if (waveformAnimId) cancelAnimationFrame(waveformAnimId);

    var canvas = document.getElementById('hwWaveformCanvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');

    function renderWave() {
        if (store.currentStudioViewMode !== 'hardware') return;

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
        try { if (store.playerA && typeof store.playerA.getPlayerState === 'function') isAPlaying = (store.playerA.getPlayerState() === YT.PlayerState.PLAYING); } catch(e){}
        try { if (store.playerB && typeof store.playerB.getPlayerState === 'function') isBPlaying = (store.playerB.getPlayerState() === YT.PlayerState.PLAYING); } catch(e){}

        if (isAPlaying) waveOffsetA += 3 * (store.deckTempos['A'] || 1.0);
        if (isBPlaying) waveOffsetB += 3 * (store.deckTempos['B'] || 1.0);

        // Dibujar forma de onda Deck A (Superior - Verde Lima)
        ctx.fillStyle = '#00e676';
        var barWidth = 4;
        var gap = 2;
        for (var x = 0; x < midX; x += (barWidth + gap)) {
            var sampleIdx = (x + waveOffsetA) * 0.08;
            var amp = (Math.sin(sampleIdx) * 0.4 + Math.sin(sampleIdx * 2.3) * 0.3 + Math.cos(sampleIdx * 0.7) * 0.3);
            var barH = Math.max(3, Math.abs(amp) * (midY - 4) * (isAPlaying ? (store.volumeA / 100) : 0.25));
            ctx.fillRect(x, midY - barH, barWidth, barH);
        }

        // Dibujar forma de onda Deck B (Inferior/Derecha - Cyan)
        ctx.fillStyle = '#00d2ff';
        for (var x = midX; x < w; x += (barWidth + gap)) {
            var sampleIdx = (x + waveOffsetB) * 0.08;
            var amp = (Math.sin(sampleIdx) * 0.4 + Math.cos(sampleIdx * 2.1) * 0.3 + Math.sin(sampleIdx * 0.5) * 0.3);
            var barH = Math.max(3, Math.abs(amp) * (midY - 4) * (isBPlaying ? (store.volumeB / 100) : 0.25));
            ctx.fillRect(x, midY, barWidth, barH);
        }

        waveformAnimId = requestAnimationFrame(renderWave);
    }

    waveformAnimId = requestAnimationFrame(renderWave);
}
