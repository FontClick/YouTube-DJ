/* =========================================================================
   ESTADO GLOBAL COMPARTIDO (store)
   Todas las variables que usan varios módulos viven aquí: store.volumeA, store.playlists...
   ========================================================================= */
export const store = {
    playerA: null,
    playerB: null,
    isApiReady: false,
    // Configuración de la mezcla
    autoDJActive: true,
    currentDirection: 'A_to_B', // 'A_to_B' o 'B_to_A'
    isCrossfading: false,
    crossfadeInterval: null,
    triggerSecondsBeforeEnd: 20, // Segundos antes del final para iniciar (Por defecto 20s)
    fadeDurationSeconds: 12, // Duración de la transición en segundos (Por defecto Club 12s)
    // Configuración de Efecto de Transición (FX)
    selectedTransitionFX: 'random', // 'smooth', 'vinyl_brake', 'noise_riser', 'drop_slam', 'stutter_gate', 'random'
    currentActiveFX: 'smooth',
    // Estado de volumen (0 a 100)
    volumeA: 100,
    volumeB: 0,
    // Bucle de monitoreo
    monitorTimer: null,
    // Bandera de protección para evitar autoplay al cargar pistas mientras otro deck suena
    isCueLoading: { 'A': false, 'B': false },
    // Vídeo cargado de verdad en cada deck (puede no ser el de su playlist, p. ej. tras usar YT Music)
    deckVideoId: { 'A': null, 'B': null },

    /* --- dj/deck.js --- */
    /* MUTE POR DECK (independiente del volumen y del crossfader) */
    deckMuted: { 'A': false, 'B': false },

    /* --- ui/playlist.js --- */
    playlists: {
        'A': [],
        'B': []
    },
    currentTrackIndex: {
        'A': -1,
        'B': -1
    },

    /* --- ui/views.js --- */
    currentStudioViewMode: 'classic',
    deckTempos: { 'A': 1.0, 'B': 1.0 },
    baseBPM: { 'A': 87.9, 'B': 87.9 },

    /* --- ui/ytmusic.js --- */
    ytmMediaDisplayMode: localStorage.getItem('djflow_ytm_media_mode') || 'video',
    ytmRepeatMode: true, // Activo por defecto: avanza 1 -> 2 -> 3 ... -> última -> 1 (bucle)
    ytmShuffleMode: false, // Desactivado por defecto: si se activa, mezcla al azar
    ytmCurrentLinearIndex: 0, // Índice de la canción activa en ytmQueue
    ytmQueue: [], // Cola propia de YT Music (independiente de las colas de los decks): [{ id, title, author, thumbnail, duration }]

    /* --- dj/hotCues.js --- */
    hotCues: {} // hotCues[videoId] = { 1: 12.4, 3: 48.7 }
};
