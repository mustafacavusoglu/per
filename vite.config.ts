import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// base './' : Capacitor paketin içinden dosya yolu ile açar.
export default defineConfig({ base: './', build: { target: 'es2022' }, define: { __VERSION__: JSON.stringify(version) } });
