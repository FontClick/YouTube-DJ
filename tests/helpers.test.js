import { describe, it, expect } from 'vitest';
import { extraerIdVideo, extraerMultiplesIds, formatearSegundos, escaparHtml } from '../src/js/utils/helpers.js';

describe('extraerIdVideo', () => {
    it.each([
        ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
        ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s&list=PL123', 'dQw4w9WgXcQ'],
        ['https://youtu.be/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
        ['https://youtu.be/dQw4w9WgXcQ?si=abc', 'dQw4w9WgXcQ'],
        ['https://www.youtube.com/shorts/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
        ['https://www.youtube.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
        ['https://www.youtube.com/live/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
        ['https://music.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
        ['dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ])('%s -> %s', (entrada, esperado) => {
        expect(extraerIdVideo(entrada)).toBe(esperado);
    });

    it.each([
        ['', 'vacío'],
        ['hola', 'texto corto'],
        ['https://vimeo.com/123456789', 'otro dominio'],
        ['https://www.youtube.com/', 'YouTube sin vídeo'],
        ['abc$%&/()=?', 'caracteres no válidos'],
    ])('devuelve null con %s (%s)', (entrada) => {
        expect(extraerIdVideo(entrada)).toBeNull();
    });
});

describe('extraerMultiplesIds', () => {
    it('acepta varios enlaces separados por comas, espacios o saltos de línea', () => {
        const texto = 'https://youtu.be/dQw4w9WgXcQ, M7lc1UVf-VE\nhttps://www.youtube.com/watch?v=jNQXAC9IVRw';
        expect(extraerMultiplesIds(texto)).toEqual(['dQw4w9WgXcQ', 'M7lc1UVf-VE', 'jNQXAC9IVRw']);
    });

    it('descarta lo que no es válido y no repite IDs', () => {
        expect(extraerMultiplesIds('basura dQw4w9WgXcQ https://youtu.be/dQw4w9WgXcQ')).toEqual(['dQw4w9WgXcQ']);
    });

    it('devuelve una lista vacía sin texto', () => {
        expect(extraerMultiplesIds('')).toEqual([]);
        expect(extraerMultiplesIds(null)).toEqual([]);
    });
});

describe('formatearSegundos', () => {
    it.each([[0, '00:00'], [5, '00:05'], [65, '01:05'], [599.9, '09:59'], [3600, '60:00'], [-3, '00:00'], [NaN, '00:00']])(
        '%s s -> %s', (s, esperado) => expect(formatearSegundos(s)).toBe(esperado));
});

describe('escaparHtml', () => {
    it('neutraliza HTML de títulos que vienen de fuera', () => {
        expect(escaparHtml('<img src=x onerror="alert(1)">')).toBe('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
        expect(escaparHtml("Rock & Roll 'live'")).toBe('Rock &amp; Roll &#39;live&#39;');
    });

    it('convierte null/undefined en texto vacío', () => {
        expect(escaparHtml(null)).toBe('');
        expect(escaparHtml(undefined)).toBe('');
    });
});
