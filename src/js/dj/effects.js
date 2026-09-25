/* =========================================================================
   EFECTOS DE TRANSICIÓN SINTETIZADOS (Web Audio API)
   ========================================================================= */
/* =========================================================================
   SINTETIZADOR WEB AUDIO API (EFECTOS NATIVOS ZERO-DEPENDENCY)
   ========================================================================= */
export const WebAudioFXEngine = (function() {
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
