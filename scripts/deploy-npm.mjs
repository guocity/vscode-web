import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const rebuild = args.has('--rebuild');
const skipVersionCheck = args.has('--skip-version-check');

function run(cmd, cmdArgs, extraEnv = {}) {
  console.log(`\n$ ${cmd} ${cmdArgs.join(' ')}`);
  execFileSync(cmd, cmdArgs, {
    cwd: rootDir,
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  });
}

function resolveNpmToken() {
  if (process.env.NPM_TOKEN?.trim()) {
    return process.env.NPM_TOKEN.trim();
  }

  // Fallback for local runs: read NPM_TOKEN from ~/.zshrc without echoing it.
  const zshrcPath = path.join(os.homedir(), '.zshrc');
  if (existsSync(zshrcPath)) {
    try {
      const token = execFileSync(
        'zsh',
        ['-c', 'source ~/.zshrc >/dev/null 2>&1 && printf "%s" "$NPM_TOKEN"'],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
      ).trim();
      if (token) {
        return token;
      }
    } catch {
      // Ignore zshrc errors and fall through.
    }
  }

  return '';
}

const outDir = path.join(rootDir, 'vscode-web');
if (rebuild || !existsSync(outDir)) {
  console.log('Building VS Code Web bundle and syncing version...');
  run('node', ['scripts/build-vscode.mjs']);
}

// Ensure runtime `node_modules` is named `vendor_modules` so `npm pack` includes it.
const runtimeNodeModules = path.join(outDir, 'node_modules');
const runtimeVendorModules = path.join(outDir, 'vendor_modules');
if (existsSync(runtimeNodeModules)) {
  rmSync(runtimeVendorModules, { recursive: true, force: true });
  renameSync(runtimeNodeModules, runtimeVendorModules);
}

// Sync package.json version from vscode-web/version.json if present.
const versionJsonPath = path.join(outDir, 'version.json');
const pkgPath = path.join(rootDir, 'package.json');
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));

if (existsSync(versionJsonPath)) {
  const { vscodeVersion } = JSON.parse(readFileSync(versionJsonPath, 'utf8'));
  if (vscodeVersion && pkg.version !== vscodeVersion) {
    pkg.version = vscodeVersion;
    writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
    console.log(`Synced package.json version to VS Code ${vscodeVersion}`);
  }
}

// Compile TypeScript library and verify types.
run('pnpm', ['exec', 'tsc', '--noEmit']);
run('pnpm', ['run', 'build:lib']);

// Check if this version is already published on npmjs.
if (!skipVersionCheck) {
  try {
    const existing = execFileSync('npm', ['view', `${pkg.name}@${pkg.version}`, 'version'], {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (existing === pkg.version) {
      console.log(`\n${pkg.name}@${pkg.version} is already published on npmjs. Skipping publish.`);
      process.exit(0);
    }
  } catch {
    // 404 means this version has not been published yet.
  }
}

const npmToken = resolveNpmToken();
if (!npmToken && !dryRun) {
  console.error('Error: NPM_TOKEN is not set in environment or ~/.zshrc.');
  process.exit(1);
}

const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'vscode-web-npm-'));
const userConfigPath = path.join(tmpDir, '.npmrc');

try {
  if (npmToken) {
    writeFileSync(userConfigPath, `//registry.npmjs.org/:_authToken=${npmToken}\n`, { mode: 0o600 });
  }

  const publishArgs = ['publish', '--access', 'public'];
  if (dryRun) {
    publishArgs.push('--dry-run');
  }
  if (npmToken) {
    publishArgs.push('--userconfig', userConfigPath);
  }

  console.log(`\nPublishing ${pkg.name}@${pkg.version}${dryRun ? ' (dry run)' : ''}...`);
  run('npm', publishArgs);
  console.log(`\nDone: ${pkg.name}@${pkg.version}`);
} finally {
  rmSync(tmpDir, { recursive: true, force: true });
}
