import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: 'vscode-web',
  build: { target: 'esnext' },
});
