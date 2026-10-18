/* =========================================================================
   COLAS DE LOS DECKS (vistas Clásica y Hardware)
   Son la lista común filtrada por deck (ver core/cola.js): cualquier cambio
   se hace en la lista común y se ve igual en YT Music.
   ========================================================================= */
import { anadirACola, quitarDeCola, vaciarCola } from '../core/cola.js';
import { esMeGusta } from '../core/listas.js';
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
    agregarPistasALista(ids.map(function(id) { return { id: id }; }), deck);
}

// Vistas Clásica / Hardware. pistas: [{ id, title? }]. Sin título, se consulta a noembed.
// deck: 'A' | 'B' (campo del deck, + A / + B de la búsqueda); sin él, al deck que tenga menos.
// Van al final de la lista común.
export function agregarPistasALista(pistas, deck) {
    if (!pistas || pistas.length === 0) return;

    // Decks que no tenían nada cargado: se les carga su primera canción
    var sinCargar = ['A', 'B'].filter(function(d) { return !store.deckVideoId[d]; });

    var nuevas = anadirACola(pistas, deck);
    nuevas.forEach(function(t, i) {
        if (!pistas[i].title) fetchYouTubeTitle(t.id, t);
    });

    sinCargar.forEach(function(d) {
        var t = store.playlists[d][store.currentTrackIndex[d]];
        if (!t) return;
        // En CUE (volumen 0) solo si el otro deck está sonando; si no, queda lista con su volumen
        store.isCueLoading[d] = true;
        crearOActualizarPlayer(d, t.id, deckSonando(d === 'A' ? 'B' : 'A'));
    });

    renderizarColas();
    if (typeof animarPistasNuevasDeck === 'function') {
        ['A', 'B'].forEach(function(d) {
            var n = nuevas.filter(function(t) { return store.playlists[d].indexOf(t) !== -1; }).length;
            if (n > 0) animarPistasNuevasDeck(d, n);
        });
    }
    var enA = nuevas.filter(function(t) { return t.deck === 'A'; }).length;
    var enB = nuevas.length - enA;
    var texto;
    if (enA && enB) texto = nuevas.length + ' canciones repartidas: ' + enA + ' al Deck A y ' + enB + ' al Deck B';
    else texto = (nuevas.length === 1 ? 'Añadida al Deck ' : nuevas.length + ' canciones añadidas al Deck ') + (enA ? 'A' : 'B');
    if (nuevas.length === 1) texto += ': ' + nuevas[0].title;
    notificar(texto, 'exito');
}

function deckSonando(deck) {
    var p = (deck === 'A') ? store.playerA : store.playerB;
    try {
        return !!(p && typeof p.getPlayerState === 'function' && p.getPlayerState() === YT.PlayerState.PLAYING);
    } catch (e) {
        return false;
    }
}

// ♡ (Me gusta de DJFlow) y ≡+ (guardar en una lista) de una canción de una cola.
// origen: 'A' | 'B' | 'ytm'. Las acciones están en ui/biblioteca.js
export function botonesListasCola(origen, i, videoId) {
    var dentro = esMeGusta(videoId);
    var base = 'tw:border-0 tw:bg-transparent tw:px-1.5 tw:py-0.5 tw:rounded tw:text-[13px] tw:leading-none tw:cursor-pointer tw:transition-colors tw:hover:bg-white/10 ';
    return '<button type="button" class="' + base + (dentro ? 'tw:text-[#ff3355]' : 'tw:text-dim tw:hover:text-[#ff3355]') + '" onclick="alternarMeGustaDe(\'' + origen + '\', ' + i + ', event)" title="' + (dentro ? 'Quitar de Me gusta' : 'Me gusta') + '" aria-pressed="' + dentro + '">' + (dentro ? '♥' : '♡') + '</button>' +
        '<button type="button" class="' + base + 'tw:text-dim tw:hover:text-white" onclick="guardarPistaDe(\'' + origen + '\', ' + i + ', event)" title="Guardar en una lista">≡+</button>';
}

// Clásica / Hardware: sin canciones en su cola y parado, el deck muestra la portada de DJFlow Music
// en vez de lo que tuviera cargado (clase deck-sin-pista, ver css/tailwind.css)
export function actualizarPortadaDeck(deck) {
    var card = document.getElementById('cardDeck' + deck);
    if (!card) return;
    card.classList.toggle('deck-sin-pista', store.playlists[deck].length === 0 && !deckSonando(deck));
}

// Pinta las colas de los dos decks y la de YT Music (son la misma lista)
export function renderizarColas() {
    renderizarPlaylistUI('A');
    renderizarPlaylistUI('B');
    if (typeof renderizarYtmQueue === 'function') renderizarYtmQueue();
}

export function cargarPistaIndividual(deck) {
    agregarTrackOLista(deck);
}

export function reproducirTrackDePlaylist(deck, index) {
    if (!store.playlists[deck] || index < 0 || index >= store.playlists[deck].length) return;
    store.currentTrackIndex[deck] = index;
    var track = store.playlists[deck][index];
    store.isCueLoading[deck] = false;
    // Sin reproductor todavía: se crea ahora y suena en cuanto esté listo
    if (!((deck === 'A') ? store.playerA : store.playerB)) store.reproducirAlEstarListo[deck] = true;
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
    var track = store.playlists[deck][index];
    if (!track) return;
    var esActual = (index === store.currentTrackIndex[deck]);
    quitarDeCola(track);

    if (store.playlists[deck].length === 0) {
        actualizarBadgeEstado(deck, 'Sin Pista');
    } else if (esActual) {
        // Se quitó la canción del deck: queda preparada la que ocupa ahora su lugar
        var siguienteTrack = store.playlists[deck][store.currentTrackIndex[deck]];
        crearOActualizarPlayer(deck, siguienteTrack.id, true);
    }

    renderizarColas();
}

// Quita las canciones de este deck (también desaparecen de la lista de YT Music)
export function limpiarPlaylist(deck) {
    var total = store.playlists[deck].length;
    if (total === 0) return;
    confirmar('¿Vaciar la cola del DECK ' + deck + '?', 'Se quitarán sus ' + total + (total === 1 ? ' canción' : ' canciones') + ' (también de la lista de YT Music).', 'Sí, vaciar').then(function(ok) {
        if (!ok) return;
        vaciarCola(deck);
        actualizarBadgeEstado(deck, 'Sin Pista');
        renderizarColas();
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

export function fetchYouTubeTitle(id, trackObj) {
    var url = 'https://noembed.com/embed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id);
    fetch(url)
        .then(function(res) { return res.json(); })
        .then(function(data) {
            if (!data || !data.title) return;
            trackObj.title = data.title;
            if (data.author_name && (!trackObj.author || trackObj.author === 'YouTube Music')) trackObj.author = data.author_name;
            // La pista es la misma en todas las colas: repintarlas todas (y los títulos de los decks)
            renderizarColas();
        })
        .catch(function(err) {});
}

// Título del vídeo cargado de verdad en el deck (lo busca en la lista común)
export function tituloCargadoEnDeck(deck) {
    var vid = store.deckVideoId[deck];
    if (!vid) {
        var lista = store.playlists[deck] || [];
        var i = store.currentTrackIndex[deck];
        return (i >= 0 && i < lista.length) ? lista[i].title : 'Sin Pista';
    }
    var todas = store.ytmQueue || [];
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
    actualizarPortadaDeck(deck);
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
            '<div class="tw:flex tw:shrink-0 tw:items-center">' +
                botonesListasCola(deck, i, t.id) +
                '<button type="button" class="btn-remove-track" onclick="eliminarTrackDePlaylist(\'' + deck + '\', ' + i + ', event)" title="Quitar de la cola">✕</button>' +
            '</div>' +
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

    // Cada enlace a su deck, intercalados en la lista común (A1, B1, A2, B2...)
    var intercaladas = [];
    for (var i = 0; i < Math.max(idsA.length, idsB.length); i++) {
        if (i < idsA.length) intercaladas.push({ id: idsA[i], deck: 'A' });
        if (i < idsB.length) intercaladas.push({ id: idsB[i], deck: 'B' });
    }
    var nuevas = anadirACola(intercaladas);
    nuevas.forEach(function(t) { fetchYouTubeTitle(t.id, t); });

    // Cada deck arranca en su primera canción nueva (el B en espera)
    ['A', 'B'].forEach(function(d) {
        var lista = store.playlists[d];
        for (var k = 0; k < lista.length; k++) {
            if (nuevas.indexOf(lista[k]) === -1) continue;
            store.currentTrackIndex[d] = k;
            store.isCueLoading[d] = true;
            crearOActualizarPlayer(d, lista[k].id, d === 'B');
            break;
        }
    });
    renderizarColas();

    aplicarNivelesVolumen(100, 0);
    document.getElementById('masterCrossfader').value = 0;
    document.getElementById('cardDeckA').classList.add('is-active-speaker');
    document.getElementById('cardDeckB').classList.remove('is-active-speaker');
    setDirection('A_to_B');
}
