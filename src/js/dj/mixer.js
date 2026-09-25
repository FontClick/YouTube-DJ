/* =========================================================================
   MIXER: dirección, Auto-DJ, tiempos, efecto elegido y vúmetros
   ========================================================================= */
import { store } from '../core/store.js';
import { WebAudioFXEngine } from './effects.js';
import { guardarEstado } from '../utils/storage.js';

/* =========================================================================
   CONFIGURACIÓN Y SELECTORES
   ========================================================================= */
export function setDirection(dir) {
    store.currentDirection = dir;
    var btnAtoB = document.getElementById('btnDirAtoB');
    var btnBtoA = document.getElementById('btnDirBtoA');
    var lblDir = document.getElementById('currentDirectionLabel');
    var btnManualText = document.getElementById('btnManualCrossfadeText');

    if (dir === 'A_to_B') {
        if (btnAtoB) btnAtoB.className = 'btn-direction active-a-to-b';
        if (btnBtoA) btnBtoA.className = 'btn-direction';
        if (lblDir) lblDir.innerText = 'DECK A ➔ DECK B';
        if (btnManualText) btnManualText.innerText = 'MEZCLAR AHORA (A ➔ B)';
    } else {
        if (btnBtoA) btnBtoA.className = 'btn-direction active-b-to-a';
        if (btnAtoB) btnAtoB.className = 'btn-direction';
        if (lblDir) lblDir.innerText = 'DECK B ➔ DECK A';
        if (btnManualText) btnManualText.innerText = 'MEZCLAR AHORA (B ➔ A)';
    }

    // Exclusivo para vista YouTube Music: NUNCA mostrar (A ➔ B) ni (B ➔ A)
    var ytmBtnText = document.getElementById('ytmMixBtnText');
    if (ytmBtnText) {
        ytmBtnText.innerText = store.isCrossfading ? 'MEZCLANDO...' : 'MEZCLAR AHORA';
    }
}

// origen: el checkbox que cambió (Clásica: #chkAutoDJ, YT Music: #ytmChkAutoplay)
export function toggleAutoDJ(origen) {
    var chk = (origen && origen.type === 'checkbox') ? origen : document.getElementById('chkAutoDJ');
    if (chk) store.autoDJActive = chk.checked;
    sincronizarChecksAutoDJ();
    if (typeof guardarEstado === 'function') guardarEstado();
}

export function sincronizarChecksAutoDJ() {
    var chkClasico = document.getElementById('chkAutoDJ');
    var chkYtm = document.getElementById('ytmChkAutoplay');
    if (chkClasico) chkClasico.checked = store.autoDJActive;
    if (chkYtm) chkYtm.checked = store.autoDJActive;
}

export function actualizarTriggerSeconds(val) {
    if (typeof guardarEstado === 'function') guardarEstado();
    store.triggerSecondsBeforeEnd = parseInt(val, 10);
    document.getElementById('rngTriggerSeconds').value = store.triggerSecondsBeforeEnd;
    document.getElementById('lblTriggerSeconds').innerText = store.triggerSecondsBeforeEnd + ' seg';

    // Actualizar clase activa en los botones de preajustes
    var chips = document.querySelectorAll('#chipsTrigger .chip-btn');
    chips.forEach(function(btn) {
        if (parseInt(btn.getAttribute('data-val'), 10) === store.triggerSecondsBeforeEnd) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
}

export function actualizarFadeDuration(val) {
    if (typeof guardarEstado === 'function') guardarEstado();
    store.fadeDurationSeconds = parseInt(val, 10);
    document.getElementById('rngFadeDuration').value = store.fadeDurationSeconds;
    document.getElementById('lblFadeDuration').innerText = store.fadeDurationSeconds + ' seg';

    // Actualizar clase activa en los botones de velocidad
    var chips = document.querySelectorAll('#chipsFade .chip-btn');
    chips.forEach(function(btn) {
        if (parseInt(btn.getAttribute('data-val'), 10) === store.fadeDurationSeconds) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
}

export function seleccionarFX(fx) {
    if (typeof guardarEstado === 'function') guardarEstado();
    store.selectedTransitionFX = fx;

    var names = {
        'smooth': '🎧 SUAVE',
        'vinyl_brake': '🛑 VINILO',
        'noise_riser': '🌪️ RISER',
        'drop_slam': '💥 DROP',
        'stutter_gate': '⚡ STUTTER',
        'random': '🎲 ALEATORIO'
    };

    var descs = {
        'smooth': '💡 <em>Fundido cruzado suave y progresivo de volumen.</em>',
        'vinyl_brake': '💡 <em>Frena y desacelera el video como tocadiscos con sonido de vinilo.</em>',
        'noise_riser': '💡 <em>Sintetiza una cortina de ruido blanco ascendente que cubre el cambio.</em>',
        'drop_slam': '💡 <em>Corte instantáneo en seco con impacto de bajo y flash estroboscópico.</em>',
        'stutter_gate': '💡 <em>Pulsos rítmicos de volumen descendente antes de cortar.</em>',
        'random': '💡 <em>Escoge un efecto al azar en cada transición automática.</em>'
    };

    var lbl = document.getElementById('lblSelectedFX');
    var desc = document.getElementById('descSelectedFX');
    if (lbl) lbl.innerText = names[fx] || fx.toUpperCase();
    if (desc) desc.innerHTML = descs[fx] || '';

    // Actualizar botones chips
    var chips = document.querySelectorAll('#chipsFX .chip-btn');
    chips.forEach(function(btn) {
        if (btn.getAttribute('data-fx') === fx) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });

    // Actualizar color temático del botón de mezcla
    var btnSlam = document.getElementById('btnManualCrossfade');
    if (btnSlam) {
        btnSlam.setAttribute('data-fx', fx);
    }

    // Desbloquear audio context si el usuario interactuó
    WebAudioFXEngine.unlock();
}

/* =========================================================================
   VÚMETRO DE LEDS ESTÉREO VERTICAL (12 SEGMENTOS)
   ========================================================================= */
export function actualizarLedVuMeters() {
    var colA = document.getElementById('hwLedColA');
    var colB = document.getElementById('hwLedColB');
    if (!colA || !colB) return;

    var isAPlaying = false, isBPlaying = false;
    try { if (store.playerA && typeof store.playerA.getPlayerState === 'function') isAPlaying = (store.playerA.getPlayerState() === YT.PlayerState.PLAYING); } catch(e){}
    try { if (store.playerB && typeof store.playerB.getPlayerState === 'function') isBPlaying = (store.playerB.getPlayerState() === YT.PlayerState.PLAYING); } catch(e){}

    var lvlA = isAPlaying ? Math.round((store.volumeA / 100) * 11) : 0;
    var lvlB = isBPlaying ? Math.round((store.volumeB / 100) * 11) : 0;

    if (isAPlaying && lvlA > 0) {
        var bounceA = Math.random() > 0.4 ? 1 : 0;
        lvlA = Math.min(12, lvlA + bounceA);
    }
    if (isBPlaying && lvlB > 0) {
        var bounceB = Math.random() > 0.4 ? 1 : 0;
        lvlB = Math.min(12, lvlB + bounceB);
    }

    var dotsA = colA.querySelectorAll('.led-dot');
    dotsA.forEach(function(dot) {
        var lvl = parseInt(dot.getAttribute('data-lvl'), 10);
        if (lvl <= lvlA) dot.classList.add('lit');
        else dot.classList.remove('lit');
    });

    var dotsB = colB.querySelectorAll('.led-dot');
    dotsB.forEach(function(dot) {
        var lvl = parseInt(dot.getAttribute('data-lvl'), 10);
        if (lvl <= lvlB) dot.classList.add('lit');
        else dot.classList.remove('lit');
    });
}
