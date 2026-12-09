import { cpSync, createReadStream, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin, ResolvedConfig } from 'vite';

export interface VSCodeWebVitePluginOptions {
  /**
   * URL prefix where VS Code Web static assets are mounted in dev and copied in build.
   * Defaults to `'/vscode-web'`. Pass `'/'` to mount directly at the site root.
   */
  base?: string;
  /**
   * Optional custom path to the built `vscode-web` assets directory.
   * Defaults to the `vscode-web/` directory bundled inside `@guocity/vscode-web`.
   */
  assetsDir?: string;
}

const MIME_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function getDefaultAssetsDir(): string {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../vscode-web');
}

function normalizePrefix(base: string): string {
  const trimmed = base.trim().replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}` : '';
}

function resolveAssetFile(assetsDir: string, relUrlPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(relUrlPath);
  } catch {
    return null;
  }

  const cleanRel = decoded.replace(/^\/+/, '');
  if (!cleanRel) {
    return null;
  }

  // Map `node_modules/...` to `vendor_modules/...` (used in the published npm package
  // because npm strips directories named `node_modules` during `npm pack`).
  const candidates = [cleanRel];
  if (cleanRel === 'node_modules' || cleanRel.startsWith('node_modules/')) {
    candidates.unshift(cleanRel.replace(/^node_modules/, 'vendor_modules'));
  }

  const resolvedRoot = path.resolve(assetsDir);
  for (const candidate of candidates) {
    const fullPath = path.resolve(resolvedRoot, candidate);
    if (!fullPath.startsWith(resolvedRoot + path.sep) && fullPath !== resolvedRoot) {
      continue;
    }
    if (existsSync(fullPath) && statSync(fullPath).isFile()) {
      return fullPath;
    }
  }
  return null;
}

function createStaticMiddleware(assetsDir: string, prefix: string) {
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD')) {
      return next();
    }

    const pathname = req.url.split('?')[0];
    let relPath: string | null = null;
    if (!prefix) {
      relPath = pathname;
    } else if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      relPath = pathname.slice(prefix.length);
    }

    if (!relPath) {
      return next();
    }

    const filePath = resolveAssetFile(assetsDir, relPath);
    if (!filePath) {
      return next();
    }

    const ext = path.extname(filePath).toLowerCase();
    res.setHeader('Content-Type', MIME_TYPES[ext] ?? 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-cache');

    if (req.method === 'HEAD') {
      res.statusCode = 200;
      res.end();
      return;
    }

    const stream = createReadStream(filePath);
    stream.on('error', () => next());
    stream.pipe(res);
  };
}

export function copyVSCodeWebAssets(assetsDir: string, targetDir: string): void {
  if (!existsSync(assetsDir)) {
    throw new Error(
      `[@guocity/vscode-web] Assets directory not found at ${assetsDir}. Run "pnpm build:vscode" first.`,
    );
  }
  mkdirSync(targetDir, { recursive: true });
  for (const entry of readdirSync(assetsDir)) {
    const srcPath = path.join(assetsDir, entry);
    const destName = entry === 'vendor_modules' ? 'node_modules' : entry;
    const destPath = path.join(targetDir, destName);
    cpSync(srcPath, destPath, { recursive: true, force: true });
  }
}

export function vscodeWebPlugin(options: VSCodeWebVitePluginOptions = {}): Plugin {
  const assetsDir = options.assetsDir ?? getDefaultAssetsDir();
  const prefix = normalizePrefix(options.base ?? '/vscode-web');
  let resolvedConfig: ResolvedConfig;

  return {
    name: '@guocity/vscode-web',
    configResolved(config) {
      resolvedConfig = config;
    },
    configureServer(server) {
      server.middlewares.use(createStaticMiddleware(assetsDir, prefix));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createStaticMiddleware(assetsDir, prefix));
    },
    closeBundle() {
      if (resolvedConfig.command !== 'build') {
        return;
      }
      const outDir = path.resolve(resolvedConfig.root, resolvedConfig.build.outDir);
      const targetDir = prefix ? path.join(outDir, prefix.slice(1)) : outDir;
      copyVSCodeWebAssets(assetsDir, targetDir);
    },
  };
}

export default vscodeWebPlugin;
