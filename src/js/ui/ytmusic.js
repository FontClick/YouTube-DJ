/* =========================================================================
   VISTA YOUTUBE MUSIC: reproductor, cola unificada, lineal/aleatorio
   ========================================================================= */
import { store } from '../core/store.js';
import { aplicarNivelesVolumen, ejecutarCrossfade } from '../dj/crossfader.js';
import { togglePlayDeck } from '../dj/deck.js';
import {
    actualizarFadeDuration,
    actualizarTriggerSeconds,
    seleccionarFX,
    setDirection
} from '../dj/mixer.js';
import { animarPistasNuevasYtm } from './animations.js';
import { buscarEnYoutube } from './busqueda.js';
import { confirmar, mostrarNotificacionFeedback, notificar } from './notifications.js';
import { fetchYouTubeTitle } from './playlist.js';
import { escaparHtml, extraerMultiplesIds, formatearSegundos } from '../utils/helpers.js';
import { guardarEstado } from '../utils/storage.js';
import { crearOActualizarPlayer, registrarVideoEnDeck } from '../youtube/youtubeApi.js';

/* =========================================================================
   VISTA YOUTUBE MUSIC (MODO STREAMING / CONTROLLER JS)
   ========================================================================= */
var ytmVideoViewMode = 'auto'; // 'auto', 'A', 'B'

export function ytmSetVideoView(mode) {
    ytmVideoViewMode = mode;
    var btnAuto = document.getElementById('ytmBtnShowAuto');
    var btnA = document.getElementById('ytmBtnShowA');
    var btnB = document.getElementById('ytmBtnShowB');
    if (btnAuto) btnAuto.classList.toggle('active', mode === 'auto');
    if (btnA) btnA.classList.toggle('active', mode === 'A');
    if (btnB) btnB.classList.toggle('active', mode === 'B');
    ytmActualizarDeckVisible();
}

export function ytmSetMediaDisplayMode(mode) {
    store.ytmMediaDisplayMode = mode;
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

export function ytmActualizarPortadaPlato() {
    var activeDeck = (store.volumeB > store.volumeA) ? 'B' : 'A';
    var curIndex = store.currentTrackIndex[activeDeck];
    var curTrack = null;
    var ytmQueue = ytmGetUnifiedQueue();
    if (store.ytmCurrentLinearIndex >= 0 && store.ytmCurrentLinearIndex < ytmQueue.length) {
        curTrack = ytmQueue[store.ytmCurrentLinearIndex];
    } else if (curIndex >= 0 && store.playlists[activeDeck] && curIndex < store.playlists[activeDeck].length) {
        curTrack = store.playlists[activeDeck][curIndex];
    } else {
        var otherDeck = (activeDeck === 'A') ? 'B' : 'A';
        var otherIndex = store.currentTrackIndex[otherDeck];
        if (otherIndex >= 0 && store.playlists[otherDeck] && otherIndex < store.playlists[otherDeck].length) {
            curTrack = store.playlists[otherDeck][otherIndex];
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

export function ytmActualizarGiroPlato(forcedPlaying) {
    var activeDeck = (store.volumeB > store.volumeA) ? 'B' : 'A';
    var isPlaying = false;

    if (typeof forcedPlaying === 'boolean') {
        isPlaying = forcedPlaying;
    } else {
        var stA = -1, stB = -1;
        try { if (store.playerA && typeof store.playerA.getPlayerState === 'function') stA = store.playerA.getPlayerState(); } catch(e){}
        try { if (store.playerB && typeof store.playerB.getPlayerState === 'function') stB = store.playerB.getPlayerState(); } catch(e){}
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
        var rate = (store.deckTempos && store.deckTempos[activeDeck]) ? store.deckTempos[activeDeck] : 1.0;
        var base = (store.baseBPM && store.baseBPM[activeDeck]) ? store.baseBPM[activeDeck] : 87.9;
        bpmElem.innerText = (base * rate).toFixed(1);
    }
}

export function ytmActualizarDeckVisible() {
    if (store.currentStudioViewMode !== 'ytmusic') return;

    var activeDeck = 'A';
    if (ytmVideoViewMode === 'A') {
        activeDeck = 'A';
    } else if (ytmVideoViewMode === 'B') {
        activeDeck = 'B';
    } else {
        // Modo Auto: sigue el canal con volumen dominante
        activeDeck = (store.volumeB > store.volumeA) ? 'B' : 'A';
    }

    var cardA = document.getElementById('cardDeckA');
    var cardB = document.getElementById('cardDeckB');
    var tag = document.getElementById('ytmActiveDeckTag');
    var bottomBadge = document.getElementById('ytmActiveDeckBadge');

    if (cardA && cardB) {
        if (store.ytmMediaDisplayMode === 'video') {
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
        bottomBadge.innerText = 'DECK ' + activeDeck + ' (' + (activeDeck === 'A' ? store.volumeA : store.volumeB) + '%)';
        bottomBadge.className = 'ytm-strip-deck-tag deck-' + activeDeck.toLowerCase();
    }
    ytmActualizarPlayState();
}

export function ytmActualizarPlayState(forcedPlaying) {
    var activeDeck = (store.volumeB > store.volumeA) ? 'B' : 'A';
    var isPlaying = false;

    if (typeof forcedPlaying === 'boolean') {
        isPlaying = forcedPlaying;
    } else {
        var stA = -1, stB = -1;
        try { if (store.playerA && typeof store.playerA.getPlayerState === 'function') stA = store.playerA.getPlayerState(); } catch(e){}
        try { if (store.playerB && typeof store.playerB.getPlayerState === 'function') stB = store.playerB.getPlayerState(); } catch(e){}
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

export function ytmSincronizarControlesDJ() {
    // Sincronizar botones FX en franja DJ
    var fxBtns = document.querySelectorAll('.ytm-strip-chips .ytm-strip-chip[id^="ytmFx_"]');
    fxBtns.forEach(function(btn) {
        var fxId = btn.id.replace('ytmFx_', '');
        btn.classList.toggle('active', fxId === store.selectedTransitionFX);
    });

    // Sincronizar botones inicio mezcla
    var inBtns = document.querySelectorAll('.ytm-strip-chips .ytm-strip-chip[id^="ytmChipIn_"]');
    inBtns.forEach(function(btn) {
        var val = parseInt(btn.id.replace('ytmChipIn_', ''), 10);
        btn.classList.toggle('active', val === store.triggerSecondsBeforeEnd);
    });

    // Sincronizar botones duración mezcla
    var fadeBtns = document.querySelectorAll('.ytm-strip-chips .ytm-strip-chip[id^="ytmChipFade_"]');
    fadeBtns.forEach(function(btn) {
        var val = parseInt(btn.id.replace('ytmChipFade_', ''), 10);
        btn.classList.toggle('active', val === store.fadeDurationSeconds);
    });

    // Sincronizar toggle Auto-DJ
    var chkAuto = document.getElementById('ytmChkAutoplay');
    if (chkAuto) chkAuto.checked = store.autoDJActive;
}

export function setTriggerSeconds(sec) {
    actualizarTriggerSeconds(sec);
    ytmSincronizarControlesDJ();
}

export function setFadeDuration(sec) {
    actualizarFadeDuration(sec);
    ytmSincronizarControlesDJ();
}

export function setTransitionFX(fx) {
    seleccionarFX(fx);
    ytmSincronizarControlesDJ();
}

var ytmDjStripExpanded = true;
export function ytmToggleDjStrip() {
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

export function ytmOnVolHover(isHovering) {
    var grp = document.getElementById('ytmVolGroup');
    if (grp) grp.classList.toggle('is-hovered', isHovering);
}

export function ytmClickVolumeBar(event) {
    var track = event.currentTarget.querySelector('.ytm-vol-track') || event.currentTarget;
    var rect = track.getBoundingClientRect();
    var clickX = Math.max(0, Math.min(event.clientX - rect.left, rect.width));
    var pct = Math.round((clickX / rect.width) * 100);
    ytmAplicarVolumen(pct);
}

export function ytmAplicarVolumen(pct) {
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

export function ytmToggleMute() {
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
export function ytmToggleLike(isLike) {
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


export function ytmAgregarTracks() {
    var input = document.getElementById('ytmTrackUrlInput');
    if (!input) return;
    var text = input.value.trim();
    if (!text) {
        notificar('Por favor pega al menos un enlace o ID de YouTube.', 'aviso');
        return;
    }

    var ids = extraerMultiplesIds(text);
    if (ids.length === 0) {
        // Texto que no es un enlace: buscarlo en YouTube (pide iniciar sesión con Google si hace falta)
        buscarEnYoutube(text);
        return;
    }

    input.value = '';
    ytmAgregarPistasACola(ids.map(function(id) { return { id: id }; }));
}

// pistas: [{ id, title?, author?, thumbnail?, duration? }]. Sin título, se consulta a noembed.
export function ytmAgregarPistasACola(pistas) {
    if (!pistas || pistas.length === 0) return;
    var ids = pistas.map(function(p) { return p.id; });

    // Las canciones van a la cola propia de YT Music, en el orden en que se añaden
    var eraVacia = (store.ytmQueue.length === 0);
    pistas.forEach(function(p) {
        var id = p.id;
        var trackObj = {
            id: id,
            url: "https://www.youtube.com/watch?v=" + id,
            title: p.title || ("YouTube Track (" + id + ")"),
            author: p.author || "YouTube Music",
            thumbnail: p.thumbnail || ("https://img.youtube.com/vi/" + id + "/mqdefault.jpg"),
            duration: (p.duration && p.duration !== '--:--') ? p.duration : "04:00"
        };
        store.ytmQueue.push(trackObj);
        if (!p.title) fetchYouTubeTitle(id, trackObj, null);
    });

    var activo = ytmDeckActivo();
    var libre = (activo === 'A') ? 'B' : 'A';
    if (eraVacia) {
        store.ytmCurrentLinearIndex = 0;
        if (ytmDeckSonando(activo)) {
            // No interrumpir lo que suena: la primera canción queda preparada en el otro deck
            store.isCueLoading[libre] = true;
            crearOActualizarPlayer(libre, store.ytmQueue[0].id, true);
        } else {
            ytmCargarEnDeckSinSonar(activo, store.ytmQueue[0].id);
        }
    }
    // Precargar la siguiente en el deck libre si el activo ya tiene la canción actual
    var actual = store.ytmQueue[store.ytmCurrentLinearIndex];
    if (!store.isCrossfading && store.ytmQueue.length > 1 && actual && store.deckVideoId[activo] === actual.id && !ytmDeckSonando(libre)) {
        ytmPreCueFollowingTrack(libre);
    }

    renderizarYtmQueue();
    if (typeof animarPistasNuevasYtm === 'function') animarPistasNuevasYtm(ids);
    mostrarNotificacionFeedback('¡' + ids.length + (ids.length === 1 ? ' tema agregado' : ' temas agregados') + ' a la cola de YouTube Music!');
}

// Deck que suena en YT Music: el de volumen dominante
export function ytmDeckActivo() {
    return (store.volumeB > store.volumeA) ? 'B' : 'A';
}

export function ytmDeckSonando(deck) {
    var p = (deck === 'A') ? store.playerA : store.playerB;
    try {
        return !!(p && typeof p.getPlayerState === 'function' && p.getPlayerState() === YT.PlayerState.PLAYING);
    } catch (e) {
        return false;
    }
}

// Deja el vídeo cargado en el deck, en pausa y con el volumen real del mixer
export function ytmCargarEnDeckSinSonar(deck, videoId) {
    var player = (deck === 'A') ? store.playerA : store.playerB;
    if (!player) {
        // Reproductor nuevo: se crea sin autoplay
        store.isCueLoading[deck] = false;
        crearOActualizarPlayer(deck, videoId, false);
    } else {
        store.isCueLoading[deck] = true;
        crearOActualizarPlayer(deck, videoId, true);
        aplicarNivelesVolumen(store.volumeA, store.volumeB); // el modo CUE deja el reproductor a volumen 0
    }
}

export function ytmBuscarOAgregar() {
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
        // Texto libre: buscar en YouTube (el texto se queda en el campo para poder afinarlo)
        buscarEnYoutube(val);
    }
}

/* =========================================================================
   SISTEMA DE COLA UNIFICADA, REPEAT Y SHUFFLE PARA YOUTUBE MUSIC
   ========================================================================= */

export function ytmToggleRepeat() {
    // Activar Modo Lineal y desactivar Aleatorio
    store.ytmRepeatMode = true;
    store.ytmShuffleMode = false;
    ytmActualizarRepeatShuffleUI();
    mostrarNotificacionFeedback('🔁 Modo Lineal activo (1 ➔ 2 ➔ 3 ➔ Bucle)');
}

export function ytmToggleShuffle() {
    if (!store.ytmShuffleMode) {
        // Activar Modo Aleatorio y desactivar Lineal
        store.ytmShuffleMode = true;
        store.ytmRepeatMode = false;
        ytmActualizarRepeatShuffleUI();
        mostrarNotificacionFeedback('🔀 Modo Aleatorio activado: Mezcla al azar');
    } else {
        // Si ya estaba en aleatorio, alternar de vuelta a Lineal
        store.ytmShuffleMode = false;
        store.ytmRepeatMode = true;
        ytmActualizarRepeatShuffleUI();
        mostrarNotificacionFeedback('🔁 Modo Lineal activo (1 ➔ 2 ➔ 3 ➔ Bucle)');
    }
}

export function ytmActualizarRepeatShuffleUI() {
    if (typeof guardarEstado === 'function') guardarEstado();
    // Regla estricta: exactamente uno está activo en todo momento como guía visual
    if (store.ytmShuffleMode) {
        store.ytmRepeatMode = false;
    } else {
        store.ytmRepeatMode = true;
    }
    var repBtn = document.getElementById('ytmBtnRepeat');
    var shufBtn = document.getElementById('ytmBtnShuffle');
    if (repBtn) {
        repBtn.classList.toggle('is-active', store.ytmRepeatMode);
        repBtn.setAttribute('title', store.ytmRepeatMode ? 'Modo Lineal Activo (1 ➔ 2 ➔ 3 ➔ Bucle)' : 'Activar Modo Lineal');
        repBtn.setAttribute('aria-pressed', store.ytmRepeatMode ? 'true' : 'false');
    }
    if (shufBtn) {
        shufBtn.classList.toggle('is-active', store.ytmShuffleMode);
        shufBtn.setAttribute('title', store.ytmShuffleMode ? 'Modo Aleatorio Activo (Mezcla al azar)' : 'Activar Modo Aleatorio');
        shufBtn.setAttribute('aria-pressed', store.ytmShuffleMode ? 'true' : 'false');
    }
}

// La cola de YT Music es independiente de las colas de los decks (se mantiene el nombre por compatibilidad)
export function ytmGetUnifiedQueue() {
    return store.ytmQueue;
}


/* Índices candidatos para el modo aleatorio: cualquier canción menos la actual */
export function ytmCandidatosAleatorios(queue) {
    var cur = queue[store.ytmCurrentLinearIndex];
    var candidates = [];
    for (var i = 0; i < queue.length; i++) {
        if (i === store.ytmCurrentLinearIndex) continue;
        if (cur && queue[i].id === cur.id) continue; // evitar repetir el mismo vídeo
        candidates.push(i);
    }
    return candidates;
}

/* Deshabilita los botones de Mezclar / Siguiente mientras una mezcla está en curso */
export function ytmSincronizarBotonMezcla() {
    var bloqueado = !!store.isCrossfading;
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
export function ytmAvanzarSiguienteEnCola(isManual) {
    if (store.isCrossfading) return;
    var queue = ytmGetUnifiedQueue();
    if (queue.length === 0) {
        mostrarNotificacionFeedback('La cola de reproducción está vacía');
        return;
    }
    // Si lo que suena no es la canción actual de la cola (se añadió con otra cosa sonando,
    // o se borró la que sonaba), "siguiente" significa ir a esa canción actual
    var actual = queue[store.ytmCurrentLinearIndex];
    if (actual && store.deckVideoId[ytmDeckActivo()] !== actual.id) {
        ytmTransicionarAIndex(store.ytmCurrentLinearIndex, isManual ? 'manual' : 'auto');
        return;
    }

    if (queue.length === 1) {
        var activeDeck = (store.volumeB > store.volumeA) ? 'B' : 'A';
        var p = (activeDeck === 'A') ? store.playerA : store.playerB;
        if (p && typeof p.seekTo === 'function') {
            p.seekTo(0, true);
            p.playVideo();
        }
        mostrarNotificacionFeedback('Repitiendo única canción');
        return;
    }

    var nextIdx = store.ytmCurrentLinearIndex;

    // 1. Si está activo el modo Aleatorio (Shuffle 🔀):
    if (store.ytmShuffleMode) {
        var candidates = ytmCandidatosAleatorios(queue);
        if (candidates.length > 0) {
            nextIdx = candidates[Math.floor(Math.random() * candidates.length)];
        } else {
            nextIdx = (store.ytmCurrentLinearIndex + 1) % queue.length;
        }
    } else {
        // 2. Si está en modo secuencial lineal:
        if (store.ytmRepeatMode) {
            // Si estoy en la 1 va a la 2, de la 2 a la 3, y de la última vuelve a la primera
            nextIdx = (store.ytmCurrentLinearIndex + 1) % queue.length;
        } else {
            // Repetición desactivada
            if (store.ytmCurrentLinearIndex + 1 < queue.length) {
                nextIdx = store.ytmCurrentLinearIndex + 1;
            } else {
                mostrarNotificacionFeedback('Fin de la lista de reproducción');
                return;
            }
        }
    }

    ytmTransicionarAIndex(nextIdx, isManual ? 'manual' : 'auto');
}

export function ytmTransicionarAIndex(targetIdx, trigger) {
    var queue = ytmGetUnifiedQueue();
    if (queue.length === 0) return;
    if (targetIdx < 0 || targetIdx >= queue.length) targetIdx = 0;

    // Bloqueo: nunca iniciar una transición mientras otra mezcla sigue en curso
    if (store.isCrossfading) return;

    var targetTrack = queue[targetIdx];
    store.ytmCurrentLinearIndex = targetIdx;

    var activeDeck = (store.volumeB > store.volumeA) ? 'B' : 'A';
    var targetDeck = (activeDeck === 'A') ? 'B' : 'A';

    // El deck destino solo carga el vídeo por ID: la cola de YT Music no se toca
    registrarVideoEnDeck(targetDeck, targetTrack.id);

    var playerTarget = (targetDeck === 'A') ? store.playerA : store.playerB;

    // CRÍTICO: targetDeck NO es cue pasivo; es el deck ENTRANTE que debe reproducir
    store.isCueLoading[targetDeck] = false;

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
    store.currentDirection = (activeDeck === 'A') ? 'A_to_B' : 'B_to_A';

    // Actualizar metadata visual inmediatamente
    ytmActualizarMetadataTrack(targetTrack);
    renderizarYtmQueue();
    ytmActualizarPlayState(true);

    // Disparar crossfade DJ con el efecto configurado
    ejecutarCrossfade(activeDeck, targetDeck, trigger || 'manual');
}

export function ytmPreCueFollowingTrack(idleDeck) {
    var queue = ytmGetUnifiedQueue();
    if (queue.length <= 1) return;

    var followingIdx;
    if (store.ytmShuffleMode) {
        var cands = ytmCandidatosAleatorios(queue);
        followingIdx = cands.length > 0 ? cands[Math.floor(Math.random() * cands.length)] : 0;
    } else {
        followingIdx = (store.ytmCurrentLinearIndex + 1) % queue.length;
    }

    var followingTrack = queue[followingIdx];
    if (followingTrack) {
        // Solo precargar el vídeo en el deck libre (en pausa y en silencio)
        store.isCueLoading[idleDeck] = true;
        crearOActualizarPlayer(idleDeck, followingTrack.id, true);
    }
}

export function ytmSelectQueueTrack(targetIndex) {
    var queue = ytmGetUnifiedQueue();
    if (targetIndex < 0 || targetIndex >= queue.length) return;

    var activeDeck = (store.volumeB > store.volumeA) ? 'B' : 'A';
    var targetDeck = (activeDeck === 'A') ? 'B' : 'A';
    var actPlayer = (activeDeck === 'A') ? store.playerA : store.playerB;
    var isPlaying = false;
    try {
        if (actPlayer && typeof actPlayer.getPlayerState === 'function') {
            isPlaying = (actPlayer.getPlayerState() === YT.PlayerState.PLAYING);
        }
    } catch(e) {}

    if (targetIndex === store.ytmCurrentLinearIndex && isPlaying) return;

    if (!isPlaying) {
        store.ytmCurrentLinearIndex = targetIndex;
        var track = queue[targetIndex];
        store.isCueLoading[activeDeck] = false;
        crearOActualizarPlayer(activeDeck, track.id, false);
        aplicarNivelesVolumen(activeDeck === 'A' ? 100 : 0, activeDeck === 'B' ? 100 : 0);
        renderizarYtmQueue();
        ytmActualizarPlayState(true);
        ytmPreCueFollowingTrack(targetDeck);
    } else {
        ytmTransicionarAIndex(targetIndex, 'manual');
    }
}

export function ytmEliminarQueueItem(linearIndex, event) {
    if (event) {
        event.stopPropagation();
        event.preventDefault();
    }
    if (linearIndex < 0 || linearIndex >= store.ytmQueue.length) return;
    var track = store.ytmQueue[linearIndex];

    confirmar('¿Eliminar esta canción?', track.title, 'Sí, eliminar').then(function(ok) {
        if (!ok) return;
        // La cola pudo cambiar mientras el diálogo estaba abierto: re-localizar la pista
        var idx = store.ytmQueue.indexOf(track);
        if (idx !== -1) ytmQuitarQueueItem(idx);
    });
}

// Vacía la cola de YT Music (con confirmación). Lo que esté sonando sigue sonando.
export function ytmLimpiarCola() {
    if (store.ytmQueue.length === 0) {
        mostrarNotificacionFeedback('La cola ya está vacía');
        return;
    }
    var total = store.ytmQueue.length;
    confirmar('¿Vaciar la cola de YT Music?', 'Se quitarán ' + total + (total === 1 ? ' canción.' : ' canciones.'), 'Sí, vaciar').then(function(ok) {
        if (!ok) return;
        store.ytmQueue = [];
        store.ytmCurrentLinearIndex = 0;
        renderizarYtmQueue();
        notificar('Cola vaciada', 'info');
    });
}

export function ytmQuitarQueueItem(linearIndex) {
    store.ytmQueue.splice(linearIndex, 1);
    if (linearIndex < store.ytmCurrentLinearIndex) {
        store.ytmCurrentLinearIndex--;
    } else if (linearIndex === store.ytmCurrentLinearIndex && store.ytmCurrentLinearIndex >= store.ytmQueue.length) {
        store.ytmCurrentLinearIndex = 0;
    }
    renderizarYtmQueue();
}

export function ytmActualizarMetadataTrack(curTrack) {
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
export function renderizarYtmQueue() {
    if (typeof guardarEstado === 'function') guardarEstado();
    var container = document.getElementById('ytmQueueList');
    if (!container) return;

    var queue = ytmGetUnifiedQueue();
    if (queue.length === 0) {
        container.innerHTML = `
            <div style="padding: 40px 16px; text-align: center; color: #717171; font-size: 13px;">
                <div style="font-size: 36px; margin-bottom: 8px; opacity: 0.5;">🎵</div>
                <strong style="color: #ffffff; display: block; margin-bottom: 4px; font-size: 14px;">La lista está vacía</strong>
                Busca en YouTube o pega enlaces en el campo superior para comenzar tu sesión.
            </div>`;
        ytmActualizarMetadataTrack(null);
        ytmActualizarPlayState();
        return;
    }

    if (store.ytmCurrentLinearIndex < 0 || store.ytmCurrentLinearIndex >= queue.length) {
        store.ytmCurrentLinearIndex = 0;
    }

    var curTrack = queue[store.ytmCurrentLinearIndex];
    ytmActualizarMetadataTrack(curTrack);

    var html = '';
    for (var k = 0; k < queue.length; k++) {
        var it = queue[k];
        var safeItTitle = escaparHtml(it.title);
        var isCurrent = (k === store.ytmCurrentLinearIndex);
        html += `
            <div class="ytm-queue-item ${isCurrent ? 'is-active' : ''}" data-id="${it.id}" onclick="ytmSelectQueueTrack(${k})">
                <div class="ytm-item-thumb-box">
                    <img class="ytm-item-thumb" src="${it.thumbnail}" alt="Thumb" loading="lazy" onerror="this.onerror=null; this.src='https://img.youtube.com/vi/${it.id}/hqdefault.jpg'" />
                    ${isCurrent ? '<div class="ytm-item-playing-overlay">▶</div>' : ''}
                </div>
                <div class="ytm-item-info">
                    <div class="ytm-item-title ${isCurrent ? 'is-active-title' : ''}" title="${safeItTitle}">${safeItTitle}</div>
                    <div class="ytm-item-meta-sub">${escaparHtml(it.author)}</div>
                </div>
                <div class="ytm-item-dur">${escaparHtml(it.duration)}</div>
                <button type="button" class="ytm-btn-item-del" onclick="ytmEliminarQueueItem(${k}, event)" title="Quitar de la lista">✕</button>
            </div>`;
    }
    container.innerHTML = html;
    ytmActualizarPlayState();
    ytmActualizarRepeatShuffleUI();
    habilitarScrollColaYTM();
}

export function ytmTogglePlayActiveDeck() {
    var activeDeck = (store.volumeB > store.volumeA) ? 'B' : 'A';
    var player = (activeDeck === 'A') ? store.playerA : store.playerB;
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

    // Si el deck tiene cargado otro vídeo (p. ej. de la vista Clásica), reproducir la canción actual de la cola
    var actual = store.ytmQueue[store.ytmCurrentLinearIndex];
    if (willPlay && actual && store.deckVideoId[activeDeck] !== actual.id) {
        store.isCueLoading[activeDeck] = false;
        crearOActualizarPlayer(activeDeck, actual.id, false);
        aplicarNivelesVolumen(store.volumeA, store.volumeB);
        ytmActualizarPlayState(true);
        return;
    }

    // 1. Cambio visual optimista INMEDIATO (0ms de retraso)
    ytmActualizarPlayState(willPlay);

    // 2. Orden real al player de YouTube
    togglePlayDeck(activeDeck);

    // 3. Verificaciones de sincronización
    setTimeout(function() { ytmActualizarPlayState(); }, 120);
    setTimeout(function() { ytmActualizarPlayState(); }, 350);
    setTimeout(function() { ytmActualizarPlayState(); }, 700);
}

export function ytmPreviousTrack() {
    var activeDeck = (store.volumeB > store.volumeA) ? 'B' : 'A';
    var player = (activeDeck === 'A') ? store.playerA : store.playerB;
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
        var prevIdx = (store.ytmCurrentLinearIndex - 1 + queue.length) % queue.length;
        ytmTransicionarAIndex(prevIdx, 'manual');
    } else if (player && typeof player.seekTo === 'function') {
        player.seekTo(0, true);
    }
}

export function ytmScrubSeek(event) {
    var scrubber = event.currentTarget;
    if (!scrubber) return;
    var rect = scrubber.getBoundingClientRect();
    var clickX = Math.max(0, event.clientX - rect.left);
    var pct = Math.min(1, Math.max(0, clickX / rect.width));

    var activeDeck = (store.volumeB > store.volumeA) ? 'B' : 'A';
    var player = (activeDeck === 'A') ? store.playerA : store.playerB;
    if (player && typeof player.getDuration === 'function' && typeof player.seekTo === 'function') {
        var dur = player.getDuration() || 0;
        if (dur > 0) {
            player.seekTo(dur * pct, true);
            mostrarNotificacionFeedback('DECK ' + activeDeck + ': ' + formatearSegundos(Math.floor(dur * pct)));
        }
    }
}

export function ytmCambiarVolumenMaster(val) {
    var v = parseInt(val, 10);
    if (store.playerA && typeof store.playerA.setVolume === 'function') store.playerA.setVolume(Math.round((store.volumeA / 100) * v));
    if (store.playerB && typeof store.playerB.setVolume === 'function') store.playerB.setVolume(Math.round((store.volumeB / 100) * v));
}

export function ytmToggleFullscreen() {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(function(){});
    } else {
        if (document.exitFullscreen) document.exitFullscreen();
    }
}

export function ytmCargarMixEjemplo() {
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

    store.ytmQueue = ejemploTracks.map(function(item) {
        return {
            id: item.id,
            url: "https://www.youtube.com/watch?v=" + item.id,
            title: item.title,
            author: item.author,
            duration: item.duration,
            thumbnail: "https://img.youtube.com/vi/" + item.id + "/mqdefault.jpg"
        };
    });
    store.ytmCurrentLinearIndex = 0;

    aplicarNivelesVolumen(100, 0);
    setDirection('A_to_B');
    ytmCargarEnDeckSinSonar('A', store.ytmQueue[0].id);
    ytmPreCueFollowingTrack('B');

    renderizarYtmQueue();
    ytmActualizarDeckVisible();
    ytmActualizarRepeatShuffleUI();
    mostrarNotificacionFeedback('¡Mix Salsa & Bachata de YouTube Music cargado exitosamente!');
}

/* MENÚ LATERAL DESLIZANTE (pantallas < 1280px en el diseño Tailwind): el botón ☰ lo abre y cierra */
export function ytmToggleMenuLateral(event, abrir) {
    if (event) event.stopPropagation();
    var abierto = (typeof abrir === 'boolean') ? abrir : !document.body.classList.contains('ytm-menu-abierto');
    document.body.classList.toggle('ytm-menu-abierto', abierto);
    var btn = document.getElementById('ytmBtnMenu');
    if (btn) btn.setAttribute('aria-expanded', abierto ? 'true' : 'false');
}

// Cerrar al tocar fuera del menú, al elegir una opción o con Escape
document.addEventListener('click', function (e) {
    if (!document.body.classList.contains('ytm-menu-abierto')) return;
    var menu = document.getElementById('ytmLeftSidebar');
    var dentro = menu && menu.contains(e.target);
    if (!dentro || e.target.closest('.ytm-nav-item, .ytm-playlist-entry, .ytm-btn-new-playlist')) ytmToggleMenuLateral(null, false);
});
document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && document.body.classList.contains('ytm-menu-abierto')) ytmToggleMenuLateral(null, false);
});

/* GARANTIZAR DESPLAZAMIENTO / SCROLL EN LA COLA DE YOUTUBE MUSIC */
export function habilitarScrollColaYTM() {
    var qList = document.getElementById('ytmQueueList');
    if (qList && !qList.dataset.wheelListenerAttached) {
        qList.dataset.wheelListenerAttached = 'true';
        qList.addEventListener('wheel', function (e) {
            if (e.deltaY !== 0) {
                qList.scrollTop += e.deltaY;
            }
        }, { passive: true });
    }
}

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', habilitarScrollColaYTM);
    } else {
        habilitarScrollColaYTM();
    }
}

