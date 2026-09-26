/* =========================================================================
   COLAS DE LOS DECKS (vistas Clásica y Hardware)
   ========================================================================= */
import { store } from '../core/store.js';
import { aplicarNivelesVolumen } from '../dj/crossfader.js';
import { setDirection } from '../dj/mixer.js';
import { animarPistasNuevasDeck } from './animations.js';
import { buscarEnYoutube } from './busqueda.js';
import { confirmar, notificar } from './notifications.js';
import { renderizarYtmQueue } from './ytmusic.js';
import { escaparHtml, extraerMultiplesIds } from '../utils/helpers.js';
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
        // Texto que no es un enlace: buscarlo en YouTube (pide iniciar sesión con Google si hace falta)
        buscarEnYoutube(rawText);
        return;
    }

    input.value = "";
    agregarPistasADeck(deck, ids.map(function(id) { return { id: id }; }));
}

// pistas: [{ id, title? }]. Sin título, se consulta a noembed.
export function agregarPistasADeck(deck, pistas) {
    if (!pistas || pistas.length === 0) return;

    var otherPlayer = (deck === 'A') ? store.playerB : store.playerA;
    var isOtherPlaying = false;
    try {
        if (otherPlayer && typeof otherPlayer.getPlayerState === 'function') {
            isOtherPlaying = (otherPlayer.getPlayerState() === YT.PlayerState.PLAYING);
        }
    } catch (e) {}

    var eraVacio = (store.playlists[deck].length === 0 || store.currentTrackIndex[deck] === -1);

    pistas.forEach(function(p) {
        var id = p.id;
        var trackObj = {
            id: id,
            url: "https://www.youtube.com/watch?v=" + id,
            title: p.title || ("YouTube Video (" + id + ")")
        };
        store.playlists[deck].push(trackObj);
        if (!p.title) fetchYouTubeTitle(id, trackObj, deck);
    });

    if (eraVacio) {
        store.currentTrackIndex[deck] = 0;
        var primerTrack = store.playlists[deck][0];
        store.isCueLoading[deck] = true;
        crearOActualizarPlayer(deck, primerTrack.id, isOtherPlaying);
    }

    renderizarPlaylistUI(deck);
    if (typeof animarPistasNuevasDeck === 'function') animarPistasNuevasDeck(deck, pistas.length);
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

// deck: 'A' | 'B' para las colas de los decks; null para la cola de YT Music
export function fetchYouTubeTitle(id, trackObj, deck) {
    var url = 'https://noembed.com/embed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id);
    fetch(url)
        .then(function(res) { return res.json(); })
        .then(function(data) {
            if (!data || !data.title) return;
            trackObj.title = data.title;
            if (data.author_name && (!trackObj.author || trackObj.author === 'YouTube Music')) trackObj.author = data.author_name;
            if (deck) renderizarPlaylistUI(deck);
            else renderizarYtmQueue();
            // Refrescar el título de los decks que tengan este vídeo cargado
            ['A', 'B'].forEach(function(d) {
                if (d !== deck && store.deckVideoId[d] === id) renderizarPlaylistUI(d);
            });
        })
        .catch(function(err) {});
}

// Título del vídeo cargado de verdad en el deck (lo busca en las colas de los decks y en la de YT Music)
export function tituloCargadoEnDeck(deck) {
    var vid = store.deckVideoId[deck];
    if (!vid) {
        var lista = store.playlists[deck] || [];
        var i = store.currentTrackIndex[deck];
        return (i >= 0 && i < lista.length) ? lista[i].title : 'Sin Pista';
    }
    var todas = [].concat(store.playlists.A || [], store.playlists.B || [], store.ytmQueue || []);
    for (var k = 0; k < todas.length; k++) {
        if (todas[k].id === vid) return todas[k].title;
    }
    return 'YouTube (' + vid + ')';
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

    var html = '';
    if (list.length === 0) {
        html = '<div class="queue-empty-msg">Cola vacía. Pega enlaces arriba para tocar en cadena.</div>';
    }
    for (var i = 0; i < list.length; i++) {
        var t = list[i];
        // Solo es "actual" si además es el vídeo cargado en el deck (YT Music puede haber cargado otro)
        var esActual = (i === store.currentTrackIndex[deck]) && (!store.deckVideoId[deck] || store.deckVideoId[deck] === t.id);
        var activeClass = esActual ? ' is-active' : '';
        var statusIcon = esActual ? '▶' : '⏳';
        var statusText = esActual ? 'Activo en Deck ' + deck : 'En espera (Pos. ' + (i + 1) + ')';
        var safeTitle = escaparHtml(t.title);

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
    var hwTitleElem = document.getElementById('hwTitle' + deck);
    if (hwTitleElem) {
        hwTitleElem.innerText = 'Deck ' + deck + ': ' + tituloCargadoEnDeck(deck);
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
