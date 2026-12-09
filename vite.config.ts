import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: 'node_modules/vscode-web/dist',
  build: { target: 'esnext' },
});
