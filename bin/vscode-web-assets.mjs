#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assetsDir = path.join(pkgRoot, 'vscode-web');

const args = process.argv.slice(2);
const destArg = args[0] === 'copy' ? args[1] : args[0];

if (!destArg || destArg === '-h' || destArg === '--help') {
  console.log(`Usage: vscode-web-assets <destination-dir>

Copies @guocity/vscode-web static assets (out/, extensions/, node_modules/, etc.)
into <destination-dir> so any web server or framework (Next.js, Webpack, Nginx, etc.)
can serve them.

Example:
  npx vscode-web-assets public/vscode-web`);
  process.exit(destArg ? 0 : 1);
}

if (!existsSync(assetsDir)) {
  console.error(`Error: Bundled assets not found at ${assetsDir}`);
  process.exit(1);
}

const targetDir = path.resolve(process.cwd(), destArg);
mkdirSync(targetDir, { recursive: true });

for (const entry of readdirSync(assetsDir)) {
  const srcPath = path.join(assetsDir, entry);
  const destName = entry === 'vendor_modules' ? 'node_modules' : entry;
  cpSync(srcPath, path.join(targetDir, destName), { recursive: true, force: true });
}

console.log(`Copied VS Code Web assets to ${targetDir}`);
