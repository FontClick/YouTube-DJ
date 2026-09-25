import { vi } from 'vitest';

// Reproductor de YouTube simulado: guarda vídeo, tiempo, estado y volumen en ._estado
export function crearReproductorFalso(videoId, duracion) {
    var e = { videoId: videoId || null, tiempo: 0, estado: 5, volumen: 100, silenciado: false, duracion: duracion || 240 };
    return {
        _estado: e,
        getVideoData: function () { return { video_id: e.videoId }; },
        getPlayerState: function () { return e.estado; },
        getCurrentTime: function () { return e.tiempo; },
        getDuration: function () { return e.duracion; },
        seekTo: vi.fn(function (t) { e.tiempo = t; }),
        playVideo: vi.fn(function () { e.estado = 1; }),
        pauseVideo: vi.fn(function () { e.estado = 2; }),
        loadVideoById: vi.fn(function (id) { e.videoId = id; e.tiempo = 0; e.estado = 1; }),
        cueVideoById: vi.fn(function (id) { e.videoId = id; e.tiempo = 0; e.estado = 5; }),
        setVolume: vi.fn(function (v) { e.volumen = v; }),
        mute: vi.fn(function () { e.silenciado = true; }),
        unMute: vi.fn(function () { e.silenciado = false; }),
        setPlaybackRate: vi.fn(),
    };
}
