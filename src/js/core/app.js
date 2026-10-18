/* =========================================================================
   PUNTO DE ENTRADA (módulos ES)
   Importa todos los módulos, publica en window lo que usa el HTML y carga la API de YouTube.
   ========================================================================= */
import { store } from './store.js';
import * as efectos from '../dj/effects.js';
import * as youtubeApi from '../youtube/youtubeApi.js';
import * as monitor from '../dj/monitor.js';
import * as deck from '../dj/deck.js';
import * as crossfader from '../dj/crossfader.js';
import * as mixer from '../dj/mixer.js';
import * as playlist from '../ui/playlist.js';
import * as helpers from '../utils/helpers.js';
import * as vistas from '../ui/views.js';
import * as ytmusic from '../ui/ytmusic.js';
import * as notificaciones from '../ui/notifications.js';
import * as hotCues from '../dj/hotCues.js';
import * as animaciones from '../ui/animations.js';
import * as storage from '../utils/storage.js';
import * as teclado from './keyboardController.js';
import * as reordenar from '../ui/reordenar.js';
import * as pwa from './pwa.js';
import * as googleAuth from '../youtube/googleAuth.js';
import * as busqueda from '../ui/busqueda.js';
import * as biblioteca from '../ui/biblioteca.js';

// Puente temporal (fase A del plan): el HTML usa onclick="funcion()" y la API de YouTube
// llama a window.onYouTubeIframeAPIReady(), así que todas las exportaciones se publican en window.
Object.assign(window, efectos, youtubeApi, monitor, deck, crossfader, mixer, playlist, helpers, vistas, ytmusic, notificaciones, hotCues, animaciones, storage, teclado, reordenar, pwa, googleAuth, busqueda, biblioteca);
window.store = store; // Para depurar desde la consola: store.volumeA, store.playlists...

// La API de YouTube se carga ahora, cuando onYouTubeIframeAPIReady() ya existe en window
var scriptYouTube = document.createElement('script');
scriptYouTube.src = 'https://www.youtube.com/iframe_api';
document.head.appendChild(scriptYouTube);

// Librería de Google para "Iniciar sesión" (buscar en YouTube). Se carga ya para que, al pulsar el botón,
// la ventana de Google se abra en el mismo clic (si se cargara entonces, el navegador la bloquearía).
googleAuth.cargarGoogleIdentity().catch(function () {});
