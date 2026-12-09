import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(rootDir, '.vscode-src');
const outDir = path.join(rootDir, 'vscode-web');

function run(cmd, args, cwd, extraEnv = {}) {
  console.log(`\n$ ${cmd} ${args.join(' ')} (cwd: ${path.relative(rootDir, cwd) || '.'})`);
  execFileSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    env: {
      ...process.env,
      ELECTRON_SKIP_BINARY_DOWNLOAD: '1',
      PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1',
      ...extraEnv,
    },
  });
}

async function resolveLatestTag() {
  const requested = process.env.VSCODE_VERSION?.trim();
  if (requested && requested !== 'latest') {
    return requested;
  }

  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'vscode-web-builder',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  const res = await fetch('https://api.github.com/repos/microsoft/vscode/releases/latest', { headers });
  if (!res.ok) {
    throw new Error(`Failed to fetch latest microsoft/vscode release: ${res.status} ${res.statusText}`);
  }
  const data = await res.json();
  if (!data.tag_name) {
    throw new Error('GitHub release response did not include tag_name');
  }
  return data.tag_name;
}

const tag = await resolveLatestTag();
console.log(`Target microsoft/vscode release: ${tag}`);

const currentPkgPath = path.join(srcDir, 'package.json');
const currentVersion = existsSync(currentPkgPath)
  ? JSON.parse(readFileSync(currentPkgPath, 'utf8')).version
  : null;

if (currentVersion !== tag) {
  if (existsSync(srcDir)) {
    console.log(`Removing existing .vscode-src (version ${currentVersion ?? 'unknown'})...`);
    rmSync(srcDir, { recursive: true, force: true });
  }
  run('git', ['clone', '--depth', '1', '--branch', tag, 'https://github.com/microsoft/vscode.git', srcDir], rootDir);
} else {
  console.log(`.vscode-src is already at ${tag}, reusing clone.`);
}

// Install dependencies for the three pnpm roots required by `gulp vscode-web-min`
// while skipping native desktop build scripts.
run('pnpm', ['install', '--frozen-lockfile', '--ignore-scripts'], srcDir);
run('pnpm', ['-C', 'build', 'install', '--frozen-lockfile', '--ignore-scripts'], srcDir);
run('pnpm', ['-C', 'remote', 'install', '--frozen-lockfile', '--ignore-scripts'], srcDir);

// Build the minified standalone web bundle into `<rootDir>/vscode-web`.
run('pnpm', ['run', 'gulp', 'vscode-web-min'], srcDir);

// Prune files not needed by the static VS Code Web workbench.
const unnecessaryPaths = [
  'out/vs/sessions',
  'out/vs/code',
  'out/nls.metadata.json',
  'out/nls.messages.json',
  'out/nls.keys.json',
  'package.json',
];
for (const relPath of unnecessaryPaths) {
  rmSync(path.join(outDir, relPath), { recursive: true, force: true });
}

// Rename `vscode-web/node_modules` -> `vscode-web/vendor_modules` so `npm pack`
// does not strip runtime dependencies (`vscode-oniguruma`, `vscode-textmate`, etc.).
const runtimeNodeModules = path.join(outDir, 'node_modules');
const runtimeVendorModules = path.join(outDir, 'vendor_modules');
if (existsSync(runtimeNodeModules)) {
  rmSync(runtimeVendorModules, { recursive: true, force: true });
  renameSync(runtimeNodeModules, runtimeVendorModules);
}

// Record the built VS Code version and sync `package.json` version with it.
writeFileSync(path.join(outDir, 'version.json'), JSON.stringify({ vscodeVersion: tag }, null, 2) + '\n');
const rootPkgPath = path.join(rootDir, 'package.json');
const rootPkg = JSON.parse(readFileSync(rootPkgPath, 'utf8'));
if (rootPkg.version !== tag) {
  rootPkg.version = tag;
  writeFileSync(rootPkgPath, JSON.stringify(rootPkg, null, 2) + '\n');
  console.log(`Synced package.json version to ${tag}`);
}

// Prevent GitHub Pages / Jekyll from ignoring dotfiles or directories.
writeFileSync(path.join(outDir, '.nojekyll'), '');

// Remove the cloned source tree to reclaim disk space unless KEEP_VSCODE_SRC=1.
if (process.env.KEEP_VSCODE_SRC !== '1') {
  console.log('Cleaning up .vscode-src...');
  rmSync(srcDir, { recursive: true, force: true });
}

console.log(`\nSuccessfully built VS Code Web ${tag} into ${outDir}`);
