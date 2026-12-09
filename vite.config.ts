import { defineConfig } from 'vite';
import { vscodeWebPlugin } from './src/vite';

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [vscodeWebPlugin({ base: '/' })],
  build: { target: 'esnext' },
});
