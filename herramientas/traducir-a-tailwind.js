// Traduce src/css/style.css a src/css/diseno-tailwind.css: mismos selectores y orden, cada declaración -> @apply.
// Uso: npm run diseno:generar   (o: node herramientas/traducir-a-tailwind.js <style.css> <salida.css>)
const fs = require('fs');
const postcss = require('postcss');

const [, , ENTRADA, SALIDA] = process.argv;
const css = fs.readFileSync(ENTRADA, 'utf8');
const root = postcss.parse(css);
const P = 'tw:';
const stats = { escala: 0, valorArbitrario: 0, propiedadArbitraria: 0, cruda: 0 };

// ---------- utilidades de valores ----------
const arb = v => v.trim().replace(/_/g, '\\_').replace(/\s*,\s*/g, ',').replace(/\s+/g, '_');
const esPx = v => /^-?\d+(\.\d+)?px$/.test(v);
const TOKENS_COLOR = {
    'var(--bg-base)': 'base', 'var(--bg-surface)': 'surface', 'var(--bg-elevated)': 'elevated', 'var(--bg-input)': 'input',
    'var(--border-subtle)': 'subtle', 'var(--border-highlight)': 'highlight',
    'var(--cyan-primary)': 'cyan-primary', 'var(--magenta-primary)': 'magenta-primary',
    'var(--green-accent)': 'green-accent', 'var(--amber-accent)': 'amber-accent',
    'var(--text-main)': 'main', 'var(--text-muted)': 'muted', 'var(--text-dim)': 'dim',
};
const esColorSimple = v => /^(#[0-9a-fA-F]{3,8}|rgba?\([^()]*\)|hsla?\([^()]*\)|transparent|white|black|currentColor|inherit)$/i.test(v) || TOKENS_COLOR[v];
function color(pref, v) {
    if (TOKENS_COLOR[v]) return { u: `${pref}-${TOKENS_COLOR[v]}`, t: 'escala' };
    if (/^transparent$/i.test(v)) return { u: `${pref}-transparent`, t: 'escala' };
    if (/^currentColor$/i.test(v)) return { u: `${pref}-current`, t: 'escala' };
    if (/^inherit$/i.test(v)) return { u: `${pref}-inherit`, t: 'escala' };
    if (/^white$/i.test(v)) return { u: `${pref}-[#ffffff]`, t: 'valorArbitrario' };
    if (/^black$/i.test(v)) return { u: `${pref}-[#000000]`, t: 'valorArbitrario' };
    if (/^(#|rgba?\(|hsla?\()/i.test(v)) return { u: `${pref}-[${arb(v)}]`, t: 'valorArbitrario' };
    return { u: `${pref}-[color:${arb(v)}]`, t: 'valorArbitrario' };
}
// Espaciado: múltiplos de 2px -> escala de Tailwind (1 = 4px); 1px -> px; resto -> arbitrario
function esp(pref, v, permiteNeg = true) {
    v = v.trim();
    const neg = permiteNeg && v.startsWith('-') ? '-' : '';
    const abs = neg ? v.slice(1) : v;
    if (abs === '0' || abs === '0px') return { u: `${pref}-0`, t: 'escala' };
    if (abs === 'auto') return { u: `${pref}-auto`, t: 'escala' };
    if (abs === '1px') return { u: `${neg}${pref}-px`, t: 'escala' };
    if (esPx(abs)) {
        const px = parseFloat(abs);
        if (Number.isInteger(px) && px % 2 === 0) return { u: `${neg}${pref}-${px / 4}`, t: 'escala' };
    }
    if (abs === '100%') return { u: `${neg}${pref}-full`, t: 'escala' };
    if (abs === '50%') return { u: `${neg}${pref}-1/2`, t: 'escala' };
    return { u: `${neg}${pref}-[${arb(abs)}]`, t: 'valorArbitrario' };
}
function tamano(pref, v) { // width/height y afines
    v = v.trim();
    if (v === 'auto') return { u: `${pref}-auto`, t: 'escala' };
    if (v === '100%') return { u: `${pref}-full`, t: 'escala' };
    if (v === 'fit-content') return { u: `${pref}-fit`, t: 'escala' };
    if (v === 'max-content') return { u: `${pref}-max`, t: 'escala' };
    if (v === 'min-content') return { u: `${pref}-min`, t: 'escala' };
    if (v === '100vh' && pref.endsWith('h')) return { u: `${pref}-screen`, t: 'escala' };
    if (v === '100vw' && pref.endsWith('w')) return { u: `${pref}-screen`, t: 'escala' };
    if (v === 'none' && pref.startsWith('max')) return { u: `${pref}-none`, t: 'escala' };
    if (v === '0' || v === '0px') return { u: `${pref}-0`, t: 'escala' };
    if (esPx(v)) { const px = parseFloat(v); if (Number.isInteger(px) && px % 2 === 0) return { u: `${pref}-${px / 4}`, t: 'escala' }; }
    return { u: `${pref}-[${arb(v)}]`, t: 'valorArbitrario' };
}
function cuatroLados(pref, v) { // padding/margin con 1-4 valores
    const p = v.trim().split(/\s+(?![^(]*\))/);
    const lados = p.length === 1 ? [p[0]] : null;
    if (lados) return [esp(pref, p[0])];
    if (p.length === 2) return [esp(pref + 'y', p[0]), esp(pref + 'x', p[1])];
    if (p.length === 3) return [esp(pref + 't', p[0]), esp(pref + 'x', p[1]), esp(pref + 'b', p[2])];
    return [esp(pref + 't', p[0]), esp(pref + 'r', p[1]), esp(pref + 'b', p[2]), esp(pref + 'l', p[3])];
}
const mapa = (tabla, prefix = '') => v => tabla[v] !== undefined ? { u: prefix + tabla[v], t: 'escala' } : null;

// ---------- propiedad -> utilidad(es) ----------
const T = {
    display: mapa({ block: 'block', inline: 'inline', 'inline-block': 'inline-block', flex: 'flex', 'inline-flex': 'inline-flex', grid: 'grid', 'inline-grid': 'inline-grid', none: 'hidden', contents: 'contents', table: 'table' }),
    position: mapa({ static: 'static', fixed: 'fixed', absolute: 'absolute', relative: 'relative', sticky: 'sticky' }),
    'flex-direction': mapa({ row: 'flex-row', column: 'flex-col', 'row-reverse': 'flex-row-reverse', 'column-reverse': 'flex-col-reverse' }),
    'flex-wrap': mapa({ wrap: 'flex-wrap', nowrap: 'flex-nowrap', 'wrap-reverse': 'flex-wrap-reverse' }),
    'flex-shrink': mapa({ 0: 'shrink-0', 1: 'shrink' }),
    'flex-grow': mapa({ 0: 'grow-0', 1: 'grow' }),
    flex: v => v === '1' ? { u: 'flex-1', t: 'escala' } : v === 'none' ? { u: 'flex-none', t: 'escala' } : { u: `flex-[${arb(v)}]`, t: 'valorArbitrario' },
    'align-items': mapa({ center: 'items-center', 'flex-start': 'items-start', 'flex-end': 'items-end', stretch: 'items-stretch', baseline: 'items-baseline', start: 'items-start', end: 'items-end' }),
    'align-self': mapa({ center: 'self-center', 'flex-start': 'self-start', 'flex-end': 'self-end', stretch: 'self-stretch', auto: 'self-auto' }),
    'align-content': mapa({ center: 'content-center', 'flex-start': 'content-start', 'space-between': 'content-between' }),
    'justify-content': mapa({ center: 'justify-center', 'space-between': 'justify-between', 'space-around': 'justify-around', 'space-evenly': 'justify-evenly', 'flex-start': 'justify-start', 'flex-end': 'justify-end', start: 'justify-start', end: 'justify-end' }),
    'justify-self': mapa({ center: 'justify-self-center', end: 'justify-self-end', start: 'justify-self-start' }),
    'justify-items': mapa({ center: 'justify-items-center' }),
    'place-items': mapa({ center: 'place-items-center' }),
    gap: v => v.trim().split(/\s+/).length === 1 ? esp('gap', v, false) : null,
    'row-gap': v => esp('gap-y', v, false),
    'column-gap': v => esp('gap-x', v, false),
    padding: v => cuatroLados('p', v),
    'padding-top': v => esp('pt', v), 'padding-right': v => esp('pr', v), 'padding-bottom': v => esp('pb', v), 'padding-left': v => esp('pl', v),
    margin: v => cuatroLados('m', v),
    'margin-top': v => esp('mt', v), 'margin-right': v => esp('mr', v), 'margin-bottom': v => esp('mb', v), 'margin-left': v => esp('ml', v),
    top: v => esp('top', v), right: v => esp('right', v), bottom: v => esp('bottom', v), left: v => esp('left', v),
    inset: v => v.trim().split(/\s+/).length === 1 ? esp('inset', v) : null,
    width: v => tamano('w', v), height: v => tamano('h', v),
    'min-width': v => tamano('min-w', v), 'min-height': v => tamano('min-h', v),
    'max-width': v => tamano('max-w', v), 'max-height': v => tamano('max-h', v),
    'z-index': v => /^\d+$/.test(v) ? ([0, 10, 20, 30, 40, 50].includes(+v) ? { u: `z-${v}`, t: 'escala' } : { u: `z-[${v}]`, t: 'valorArbitrario' }) : (v === 'auto' ? { u: 'z-auto', t: 'escala' } : null),
    overflow: mapa({ hidden: 'overflow-hidden', auto: 'overflow-auto', visible: 'overflow-visible', scroll: 'overflow-scroll', clip: 'overflow-clip' }),
    'overflow-x': mapa({ hidden: 'overflow-x-hidden', auto: 'overflow-x-auto', visible: 'overflow-x-visible', scroll: 'overflow-x-scroll' }),
    'overflow-y': mapa({ hidden: 'overflow-y-hidden', auto: 'overflow-y-auto', visible: 'overflow-y-visible', scroll: 'overflow-y-scroll' }),
    'box-sizing': mapa({ 'border-box': 'box-border', 'content-box': 'box-content' }),
    'text-align': mapa({ left: 'text-left', center: 'text-center', right: 'text-right', justify: 'text-justify' }),
    'text-transform': mapa({ uppercase: 'uppercase', lowercase: 'lowercase', capitalize: 'capitalize', none: 'normal-case' }),
    'white-space': mapa({ nowrap: 'whitespace-nowrap', normal: 'whitespace-normal', pre: 'whitespace-pre', 'pre-wrap': 'whitespace-pre-wrap' }),
    'text-overflow': mapa({ ellipsis: 'text-ellipsis', clip: 'text-clip' }),
    'pointer-events': mapa({ none: 'pointer-events-none', auto: 'pointer-events-auto' }),
    'user-select': mapa({ none: 'select-none', text: 'select-text', all: 'select-all', auto: 'select-auto' }),
    visibility: mapa({ visible: 'visible', hidden: 'invisible', collapse: 'collapse' }),
    'object-fit': mapa({ cover: 'object-cover', contain: 'object-contain', fill: 'object-fill', none: 'object-none' }),
    'font-style': mapa({ italic: 'italic', normal: 'not-italic' }),
    'list-style': mapa({ none: 'list-none' }),
    'text-decoration': mapa({ none: 'no-underline', underline: 'underline' }),
    appearance: mapa({ none: 'appearance-none' }),
    cursor: v => /^[a-z-]+$/.test(v) ? { u: `cursor-${v}`, t: 'escala' } : null,
    'aspect-ratio': v => v.replace(/\s/g, '') === '16/9' ? { u: 'aspect-video', t: 'escala' } : { u: `aspect-[${arb(v.replace(/\s/g, ''))}]`, t: 'valorArbitrario' },
    'font-weight': v => { const m = { 100: 'thin', 200: 'extralight', 300: 'light', 400: 'normal', 500: 'medium', 600: 'semibold', 700: 'bold', 800: 'extrabold', 900: 'black', normal: 'normal', bold: 'bold' }[v]; return m ? { u: `font-${m}`, t: 'escala' } : null; },
    'font-size': v => esPx(v) || /^[\d.]+(em|rem|%)$/.test(v) ? { u: `text-[${v}]`, t: 'valorArbitrario' } : null,
    'font-family': v => { const n = v.replace(/["']/g, "'").replace(/\s*,\s*/g, ', ');
        if (n === "'JetBrains Mono', monospace") return { u: 'font-mono', t: 'escala' };
        if (n === "'Outfit', sans-serif") return { u: 'font-sans', t: 'escala' };
        return null; },
    'letter-spacing': v => ({ u: `tracking-[${arb(v)}]`, t: 'valorArbitrario' }),
    'line-height': v => ({ u: `leading-[${arb(v)}]`, t: 'valorArbitrario' }),
    opacity: v => { const n = parseFloat(v); const pct = Math.round(n * 100 * 1000) / 1000;
        return (!isNaN(n) && Number.isInteger(pct)) ? { u: `opacity-${pct}`, t: 'escala' } : { u: `opacity-[${arb(v)}]`, t: 'valorArbitrario' }; },
    color: v => esColorSimple(v) ? color('text', v) : null,
    'background-color': v => esColorSimple(v) ? color('bg', v) : null,
    'border-color': v => v.trim().split(/\s+(?![^(]*\))/).length === 1 && esColorSimple(v) ? color('border', v) : null,
    'border-radius': v => ({ 'var(--radius-sm)': 'app-sm', 'var(--radius-md)': 'app-md', 'var(--radius-lg)': 'app-lg' }[v] ? { u: 'rounded-' + { 'var(--radius-sm)': 'app-sm', 'var(--radius-md)': 'app-md', 'var(--radius-lg)': 'app-lg' }[v], t: 'escala' } : null) || (v === '50%' ? { u: 'rounded-[50%]', t: 'valorArbitrario' } : { u: `rounded-[${arb(v)}]`, t: 'valorArbitrario' }),
    'border-width': v => v === '1px' ? { u: 'border', t: 'escala' } : v === '0' ? { u: 'border-0', t: 'escala' } : (esPx(v) ? { u: `border-[${v}]`, t: 'valorArbitrario' } : null),
    background: v => {
        if (esColorSimple(v)) return [color('bg', v), { u: 'bg-none', t: 'escala' }];
        if (/^(linear|radial|conic|repeating-linear|repeating-radial)-gradient\(.*\)$/.test(v) && !/\)\s+[^,]/.test(v.replace(/\([^()]*\)/g, '()').replace(/\([^()]*\)/g, '()')))
            return [{ u: 'bg-transparent', t: 'escala' }, { u: `bg-[${arb(v)}]`, t: 'valorArbitrario' }];
        return null;
    },
    'border-style': mapa({ solid: 'border-solid', dashed: 'border-dashed', dotted: 'border-dotted', none: 'border-none' }),
};
// border "ancho estilo color" -> tw:border tw:border-solid tw:border-[color].
// Los bordes de un solo lado, border: none/0 y border-width van como propiedad arbitraria: en Tailwind
// border-solid afecta a los cuatro lados y los anchos dependen de --tw-border-style (se contagia entre reglas).
T.border = v => {
    const p = v.trim().split(/\s+(?![^(]*\))/);
    if (p.length !== 3 || !esPx(p[0]) || !/^(solid|dashed|dotted)$/.test(p[1]) || !esColorSimple(p[2])) return null;
    const ancho = p[0] === '1px' ? { u: 'border', t: 'escala' } : { u: `border-[${p[0]}]`, t: 'valorArbitrario' };
    return [ancho, { u: `border-${p[1]}`, t: 'escala' }, color('border', p[2])];
};
delete T['border-width'];

// Propiedades que se dejan como propiedad arbitraria para que el valor calculado sea idéntico
const SIEMPRE_ARBITRARIA = new Set(['background-image', 'box-shadow', 'transition', 'transform', 'animation', 'filter',
    'backdrop-filter', 'outline', 'grid-template-columns', 'grid-template-rows', 'content', 'transform-origin', 'will-change', 'mask', 'clip-path']);

function traducir(prop, valor) {
    if (prop.startsWith('--')) return null;
    const v = valor.trim();
    if (!SIEMPRE_ARBITRARIA.has(prop) && T[prop]) {
        const r = T[prop](v);
        if (r) return Array.isArray(r) ? r : [r];
    }
    // Propiedad arbitraria: tw:[prop:valor]. Se evita si el valor rompería el nombre de la clase
    if (/[;{}"]|\\/.test(v) || /\[|\]/.test(v)) return null;
    return [{ u: `[${prop}:${arb(v)}]`, t: 'propiedadArbitraria' }];
}

// Abreviadas y las propiedades largas que pisan: el orden solo importa si aparecen juntas en una regla
const ABREVIADAS = {
    border: /^border-(width|style|color|top|right|bottom|left)/,
    'border-top': /^border-top-/, 'border-right': /^border-right-/, 'border-bottom': /^border-bottom-/, 'border-left': /^border-left-/,
    'border-width': /^border-(top|right|bottom|left)-width$/, 'border-style': /^border-(top|right|bottom|left)-style$/,
    'border-color': /^border-(top|right|bottom|left)-color$/, 'border-radius': /^border-.*-radius$/,
    background: /^background-/, margin: /^margin-/, padding: /^padding-/, font: /^(font-|line-height$)/,
    transition: /^transition-/, animation: /^animation-/, flex: /^flex-(grow|shrink|basis)$/, 'flex-flow': /^flex-(direction|wrap)$/,
    inset: /^(top|right|bottom|left)$/, overflow: /^overflow-/, outline: /^outline-/, gap: /^(row|column)-gap$/,
    'text-decoration': /^text-decoration-/, 'list-style': /^list-style-/, 'grid-template': /^grid-template-/,
};
function ordenImportaEn(decls) {
    const props = decls.map(d => d.prop);
    if (new Set(props).size !== props.length) return true; // misma propiedad dos veces
    return props.some(a => ABREVIADAS[a] && props.some(b => b !== a && ABREVIADAS[a].test(b)));
}

// ---------- recorrer reglas ----------
root.walkRules(regla => {
    if (regla.parent.type === 'atrule' && /keyframes$/.test(regla.parent.name)) return; // keyframes tal cual
    // -webkit-X junto a X en la misma regla: se omite el prefijo (Lightning CSS, que usa Tailwind, se quedaría solo
    // con la versión con prefijo y descartaría la estándar; los prefijos necesarios ya los añade él)
    regla.nodes.filter(n => n.type === 'decl' && n.prop.startsWith('-webkit-')).forEach(d => {
        if (regla.nodes.some(o => o.type === 'decl' && o.prop === d.prop.slice(8))) d.remove();
    });
    const decls = regla.nodes.filter(n => n.type === 'decl');
    const ordenImporta = ordenImportaEn(decls);
    const grupos = []; // [{ utilidades: [...] } | { cruda: decl }]
    decls.forEach(d => {
        const r = traducir(d.prop, d.value);
        if (!r) { stats.cruda++; grupos.push({ cruda: d.clone() }); return; }
        r.forEach(x => stats[x.t]++);
        const us = r.map(x => P + x.u + (d.important ? '!' : ''));
        if (ordenImporta || !grupos.length || grupos[grupos.length - 1].cruda) grupos.push({ utilidades: us });
        else grupos[grupos.length - 1].utilidades.push(...us);
    });
    // Sustituir las declaraciones por @apply (conservando comentarios dentro de la regla)
    decls.forEach(d => d.remove());
    grupos.forEach(g => {
        if (g.cruda) regla.append(g.cruda);
        else regla.append(postcss.atRule({ name: 'apply', params: g.utilidades.join(' ') }));
    });
});

const cabecera = `/* =========================================================================
   DISEÑO RECREADO CON TAILWIND (@apply) — alternativa a css/style.css
   Generado a partir de style.css: mismos selectores y mismo orden, cada declaración
   convertida a su utilidad de Tailwind. Se compila con: npm run css:build
   El botón temporal "Estilos" alterna entre esta hoja y style.css.
   ========================================================================= */
@layer theme, base, components, utilities;
@import "tailwindcss/theme.css" layer(theme) prefix(tw);
@import "tailwindcss/utilities.css" layer(utilities) source(none);

@theme inline {
    --color-base: var(--bg-base);
    --color-surface: var(--bg-surface);
    --color-elevated: var(--bg-elevated);
    --color-input: var(--bg-input);
    --color-subtle: var(--border-subtle);
    --color-highlight: var(--border-highlight);
    --color-cyan-primary: var(--cyan-primary);
    --color-magenta-primary: var(--magenta-primary);
    --color-green-accent: var(--green-accent);
    --color-amber-accent: var(--amber-accent);
    --color-main: var(--text-main);
    --color-muted: var(--text-muted);
    --color-dim: var(--text-dim);
    --radius-app-sm: var(--radius-sm);
    --radius-app-md: var(--radius-md);
    --radius-app-lg: var(--radius-lg);
}
@theme {
    --font-sans: 'Outfit', sans-serif;
    --font-mono: 'JetBrains Mono', monospace;
}

`;
fs.writeFileSync(SALIDA, cabecera + root.toString().replace(/^\s+/, ''));
const total = Object.values(stats).reduce((a, b) => a + b, 0);
console.log('Utilidades generadas:', total, JSON.stringify(stats));
console.log('  de la escala de Tailwind / tokens:', (100 * stats.escala / total).toFixed(1) + '%',
    '| valor arbitrario (text-[13px]):', (100 * stats.valorArbitrario / total).toFixed(1) + '%',
    '| propiedad arbitraria ([prop:valor]):', (100 * stats.propiedadArbitraria / total).toFixed(1) + '%',
    '| CSS sin traducir:', stats.cruda);
