import { defineConfig } from 'vitest/config';

// Tests unitarios de la lógica de la app (sin YouTube real): npm test
export default defineConfig({
    test: {
        environment: 'jsdom',
        environmentOptions: { jsdom: { url: 'http://localhost:3000/' } },
        setupFiles: ['./tests/apoyo/setup.js'],
        include: ['tests/**/*.test.js'],
    },
});
