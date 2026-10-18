import { store } from './store.js';
import { adelantarTrack, toggleMuteDeck, togglePlayDeck } from '../dj/deck.js';
import { dispararHotCue } from '../dj/hotCues.js';
import { bibliotecaAbierta } from '../ui/biblioteca.js';
import { busquedaAbierta } from '../ui/busqueda.js';
import { mostrarNotificacionFeedback } from '../ui/notifications.js';
import { moverCrossfaderDesdeHw } from '../ui/views.js';
import { ytmToggleMute, ytmTogglePlayActiveDeck } from '../ui/ytmusic.js';

/* =========================================================================
   ATAJOS DE TECLADO
   Espacio: Play/Pausa | A / B: seleccionar deck | ← / →: -5s / +5s
   Q / W: crossfader hacia A / B | M: mute | 1-4: hot cues | ?: ayuda
   ========================================================================= */
var deckSeleccionado = 'A'; // Deck al que apuntan Espacio, ←/→, M y los hot cues (vistas Clásica y Hardware)

// En YT Music los atajos actúan sobre el deck que suena; en las otras vistas, sobre el seleccionado
export function deckObjetivoTeclado() {
    if (store.currentStudioViewMode === 'ytmusic') return (store.volumeB > store.volumeA) ? 'B' : 'A';
    return deckSeleccionado;
}

export function seleccionarDeckTeclado(deck) {
    deckSeleccionado = deck;
    ['A', 'B'].forEach(function (d) {
        var card = document.getElementById('cardDeck' + d);
        if (card) card.classList.toggle('is-keyboard-selected', d === deck);
    });
    mostrarNotificacionFeedback('⌨️ DECK ' + deck + ' seleccionado');
}

export function moverCrossfaderPorTeclado(delta) {
    var slider = document.getElementById('masterCrossfader');
    if (!slider) return;
    var pos = Math.max(0, Math.min(100, parseInt(slider.value, 10) + delta));
    moverCrossfaderDesdeHw(pos); // actualiza el slider y aplica los volúmenes
}

export function esCampoDeTexto(el) {
    if (!el) return false;
    if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
    if (el.tagName !== 'INPUT') return false;
    var tipo = (el.getAttribute('type') || 'text').toLowerCase();
    return ['text', 'search', 'url', 'email', 'number', 'password', 'tel'].indexOf(tipo) !== -1;
}

// Elegir el diseño (antes era un botón flotante): Tailwind (adaptado a móvil) o el CSS original
function filaDiseno() {
    var modo = (typeof window.modoEstilosActual === 'function') ? window.modoEstilosActual() : 'tailwind';
    var boton = function (valor, texto, titulo) {
        return '<button type="button" class="js-modo-estilos boton-diseno" data-modo="' + valor + '" aria-pressed="' + (modo === valor) + '" ' +
            'onclick="elegirModoEstilos(\'' + valor + '\')" title="' + titulo + '">' + texto + '</button>';
    };
    return '<div class="fila-diseno"><span>🎨 Diseño</span>' +
        boton('tailwind', 'Tailwind', 'Diseño recreado con Tailwind, adaptado a móvil y tablet (el predeterminado)') +
        boton('css', 'CSS original', 'Diseño original (css/style.css), aún sin adaptar a móvil') +
        '</div>';
}

export function mostrarAyudaAtajos() {
    // Excepción a la regla de SweetAlert2 (solo confirmaciones): una tabla no cabe en un toast
    Swal.fire({
        title: '⌨️ Atajos de teclado',
        background: '#1c1c1c',
        color: '#ffffff',
        confirmButtonText: 'Entendido',
        confirmButtonColor: '#00b35f',
        html:
            '<table class="tabla-atajos">' +
            '<tr><td><kbd>Espacio</kbd></td><td>Play / Pausa</td></tr>' +
            '<tr><td><kbd>A</kbd> / <kbd>B</kbd></td><td>Seleccionar DECK A / B</td></tr>' +
            '<tr><td><kbd>←</kbd> / <kbd>→</kbd></td><td>Retroceder / adelantar 5 s</td></tr>' +
            '<tr><td><kbd>Q</kbd> / <kbd>W</kbd></td><td>Crossfader hacia A / B</td></tr>' +
            '<tr><td><kbd>M</kbd></td><td>Mute</td></tr>' +
            '<tr><td><kbd>1</kbd> – <kbd>4</kbd></td><td>Hot cues</td></tr>' +
            '<tr><td><kbd>?</kbd></td><td>Mostrar esta ayuda</td></tr>' +
            '</table>' +
            filaDiseno() +
            '<p class="nota-atajos">En YT Music los atajos actúan sobre la canción que suena; ' +
            'el crossfader (Q / W) solo está en las vistas Clásica y Hardware.</p>'
    });
}

document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (esCampoDeTexto(e.target)) return;
    if (typeof Swal !== 'undefined' && Swal.isVisible()) return; // hay un diálogo abierto
    if (busquedaAbierta()) return; // el panel de búsqueda de YouTube está abierto
    if (bibliotecaAbierta()) return; // el panel de Mis listas está abierto

    var ytm = (store.currentStudioViewMode === 'ytmusic');
    var tecla = e.key;
    var manejada = true;

    // Teclas que no deben repetirse al mantenerlas pulsadas
    var sinRepeticion = [' ', 'a', 'A', 'b', 'B', 'm', 'M', '1', '2', '3', '4', '?'];
    if (e.repeat && sinRepeticion.indexOf(tecla) !== -1) {
        e.preventDefault();
        return;
    }

    switch (tecla) {
        case ' ':
            if (ytm) ytmTogglePlayActiveDeck();
            else togglePlayDeck(deckObjetivoTeclado());
            break;
        case 'a': case 'A':
            if (!ytm) seleccionarDeckTeclado('A'); else manejada = false;
            break;
        case 'b': case 'B':
            if (!ytm) seleccionarDeckTeclado('B'); else manejada = false;
            break;
        case 'ArrowLeft':
            adelantarTrack(deckObjetivoTeclado(), -5);
            break;
        case 'ArrowRight':
            adelantarTrack(deckObjetivoTeclado(), 5);
            break;
        case 'q': case 'Q':
            if (ytm) mostrarNotificacionFeedback('El crossfader está en las vistas Clásica y Hardware');
            else moverCrossfaderPorTeclado(-10);
            break;
        case 'w': case 'W':
            if (ytm) mostrarNotificacionFeedback('El crossfader está en las vistas Clásica y Hardware');
            else moverCrossfaderPorTeclado(10);
            break;
        case 'm': case 'M':
            if (ytm) ytmToggleMute();
            else toggleMuteDeck(deckObjetivoTeclado());
            break;
        case '1': case '2': case '3': case '4':
            if (typeof dispararHotCue === 'function') dispararHotCue(deckObjetivoTeclado(), parseInt(tecla, 10), false);
            else manejada = false;
            break;
        case '?':
            mostrarAyudaAtajos();
            break;
        default:
            manejada = false;
    }

    if (!manejada) return;
    e.preventDefault(); // evita scroll con Espacio/flechas y que un slider enfocado también se mueva
    // Si un botón o slider tenía el foco, soltarlo: así Espacio no lo vuelve a activar al soltar la tecla
    if (e.target && e.target !== document.body && typeof e.target.blur === 'function') e.target.blur();
});

// Marcar el deck seleccionado por defecto al cargar
document.addEventListener('DOMContentLoaded', function () {
    var card = document.getElementById('cardDeck' + deckSeleccionado);
    if (card) card.classList.add('is-keyboard-selected');
});
