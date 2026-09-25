/* =========================================================================
   COLAS DE LOS DECKS (vistas Clásica y Hardware)
   ========================================================================= */
import { store } from '../core/store.js';
import { aplicarNivelesVolumen } from '../dj/crossfader.js';
import { setDirection } from '../dj/mixer.js';
import { animarPistasNuevasDeck } from './animations.js';
import { confirmar, notificar } from './notifications.js';
import { renderizarYtmQueue } from './ytmusic.js';
import { extraerMultiplesIds } from '../utils/helpers.js';
import { guardarEstado } from '../utils/storage.js';
import { actualizarBadgeEstado, crearOActualizarPlayer } from '../youtube/youtubeApi.js';

/* =========================================================================
   SISTEMA DE PLAYLIST / COLA CONTINUA (DJFLOW QUEUE ENGINE)
   ========================================================================= */

export function agregarTrackOLista(deck) {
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

    var otherPlayer = (deck === 'A') ? store.playerB : store.playerA;
    var isOtherPlaying = false;
    try {
        if (otherPlayer && typeof otherPlayer.getPlayerState === 'function') {
            isOtherPlaying = (otherPlayer.getPlayerState() === YT.PlayerState.PLAYING);
        }
    } catch (e) {}

    var eraVacio = (store.playlists[deck].length === 0 || store.currentTrackIndex[deck] === -1);

    ids.forEach(function(id) {
        var trackObj = {
            id: id,
            url: "https://www.youtube.com/watch?v=" + id,
            title: "YouTube Video (" + id + ")"
        };
        store.playlists[deck].push(trackObj);
        fetchYouTubeTitle(id, trackObj, deck);
    });

    input.value = "";

    if (eraVacio) {
        store.currentTrackIndex[deck] = 0;
        var primerTrack = store.playlists[deck][0];
        store.isCueLoading[deck] = true;
        crearOActualizarPlayer(deck, primerTrack.id, isOtherPlaying);
    }

    renderizarPlaylistUI(deck);
    if (typeof animarPistasNuevasDeck === 'function') animarPistasNuevasDeck(deck, ids.length);
}

export function cargarPistaIndividual(deck) {
    agregarTrackOLista(deck);
}

export function reproducirTrackDePlaylist(deck, index) {
    if (!store.playlists[deck] || index < 0 || index >= store.playlists[deck].length) return;
    store.currentTrackIndex[deck] = index;
    var track = store.playlists[deck][index];
    store.isCueLoading[deck] = false;
    crearOActualizarPlayer(deck, track.id, false);
    var player = (deck === 'A') ? store.playerA : store.playerB;
    if (player && typeof player.playVideo === 'function') {
        player.playVideo();
    }
    renderizarPlaylistUI(deck);
}

export function eliminarTrackDePlaylist(deck, index, event) {
    if (event) {
        event.stopPropagation();
        event.preventDefault();
    }
    if (!store.playlists[deck] || index < 0 || index >= store.playlists[deck].length) return;

    var track = store.playlists[deck][index];
    confirmar('¿Eliminar esta canción?', track.title, 'Sí, eliminar').then(function(ok) {
        if (!ok) return;
        // La cola pudo cambiar mientras el diálogo estaba abierto: re-localizar la pista
        var idx = store.playlists[deck].indexOf(track);
        if (idx === -1) return;
        quitarTrackDePlaylist(deck, idx);
    });
}

export function quitarTrackDePlaylist(deck, index) {
    var esActual = (index === store.currentTrackIndex[deck]);
    store.playlists[deck].splice(index, 1);

    if (store.playlists[deck].length === 0) {
        store.currentTrackIndex[deck] = -1;
        actualizarBadgeEstado(deck, 'Sin Pista');
    } else if (esActual) {
        if (index < store.playlists[deck].length) {
            store.currentTrackIndex[deck] = index;
        } else {
            store.currentTrackIndex[deck] = store.playlists[deck].length - 1;
        }
        var siguienteTrack = store.playlists[deck][store.currentTrackIndex[deck]];
        crearOActualizarPlayer(deck, siguienteTrack.id, true);
    } else if (index < store.currentTrackIndex[deck]) {
        store.currentTrackIndex[deck]--;
    }

    renderizarPlaylistUI(deck);
    if (typeof renderizarYtmQueue === 'function') {
        renderizarYtmQueue();
    }
}

export function limpiarPlaylist(deck) {
    if (store.playlists[deck].length === 0) return;
    confirmar('¿Vaciar la cola del DECK ' + deck + '?', 'Se quitarán todas sus canciones.', 'Sí, vaciar').then(function(ok) {
        if (!ok) return;
        store.playlists[deck] = [];
        store.currentTrackIndex[deck] = -1;
        renderizarPlaylistUI(deck);
        actualizarBadgeEstado(deck, 'Sin Pista');
        if (typeof renderizarYtmQueue === 'function') {
            renderizarYtmQueue();
        }
    });
}

export function avanzarSiguienteTrackEnCola(deck, cargarEnCue) {
    if (!store.playlists[deck] || store.playlists[deck].length === 0) return;
    var nextIndex = store.currentTrackIndex[deck] + 1;
    if (nextIndex < store.playlists[deck].length) {
        store.currentTrackIndex[deck] = nextIndex;
        var nextTrack = store.playlists[deck][nextIndex];
        store.isCueLoading[deck] = cargarEnCue;
        crearOActualizarPlayer(deck, nextTrack.id, cargarEnCue);
        if (!cargarEnCue) {
            var player = (deck === 'A') ? store.playerA : store.playerB;
            if (player && typeof player.playVideo === 'function') {
                player.playVideo();
            }
        }
        renderizarPlaylistUI(deck);
    } else {
        actualizarBadgeEstado(deck, 'Fin de Lista ⏹');
    }
}

export function fetchYouTubeTitle(id, trackObj, deck) {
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

export function renderizarPlaylistUI(deck) {
    if (typeof guardarEstado === 'function') guardarEstado();
    var container = document.getElementById('playlistItems' + deck);
    var countPill = document.getElementById('queueCount' + deck);
    if (!container) return;

    var list = store.playlists[deck] || [];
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
        var esActual = (i === store.currentTrackIndex[deck]);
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
    var currentTrack = (store.currentTrackIndex[deck] >= 0 && store.currentTrackIndex[deck] < list.length) ? list[store.currentTrackIndex[deck]] : null;
    var hwTitleElem = document.getElementById('hwTitle' + deck);
    if (hwTitleElem) {
        hwTitleElem.innerText = 'Deck ' + deck + ': ' + (currentTrack ? currentTrack.title : 'Sin Pista');
    }
}

export function cargarAmbosDecksIniciales() {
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
            store.playlists['A'].push(trackObj);
            fetchYouTubeTitle(id, trackObj, 'A');
        });
        store.currentTrackIndex['A'] = 0;
        store.isCueLoading['A'] = true;
        crearOActualizarPlayer('A', idsA[0], false);
        renderizarPlaylistUI('A');
    }

    if (idsB.length > 0) {
        idsB.forEach(function(id) {
            var trackObj = { id: id, url: "https://www.youtube.com/watch?v=" + id, title: "YouTube Video (" + id + ")" };
            store.playlists['B'].push(trackObj);
            fetchYouTubeTitle(id, trackObj, 'B');
        });
        store.currentTrackIndex['B'] = 0;
        store.isCueLoading['B'] = true;
        crearOActualizarPlayer('B', idsB[0], idsA.length > 0);
        renderizarPlaylistUI('B');
    }

    aplicarNivelesVolumen(100, 0);
    document.getElementById('masterCrossfader').value = 0;
    document.getElementById('cardDeckA').classList.add('is-active-speaker');
    document.getElementById('cardDeckB').classList.remove('is-active-speaker');
    setDirection('A_to_B');
}
