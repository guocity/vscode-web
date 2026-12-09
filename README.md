# @guocity/vscode-web

Standalone **Visual Studio Code Web** bundle, TypeScript loader, and Vite plugin — version-synced with upstream [`microsoft/vscode`](https://github.com/microsoft/vscode) releases.

Embed a full VS Code workbench in any web application in a few lines of code, with built-in support for Open VSX extensions, custom web extensions, welcome pages, walkthroughs, theming, and virtual workspaces.

---

## Installation

```bash
pnpm add @guocity/vscode-web
# or
npm install @guocity/vscode-web
```

> Package versions track upstream `microsoft/vscode` tags directly (for example, `@guocity/vscode-web@1.150.0` bundles VS Code `1.150.0`).

---

## Quick Start

### Option 1: With Vite (Recommended)

Add `vscodeWebPlugin` in `vite.config.ts`. It serves the bundled VS Code Web static assets (including `out/`, `extensions/`, and runtime WASM/TextMate modules) in dev mode and copies them into your production `dist/` automatically.

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import { vscodeWebPlugin } from '@guocity/vscode-web/vite';

export default defineConfig({
  plugins: [
    vscodeWebPlugin({
      base: '/vscode-web', // URL prefix where assets are served (default: '/vscode-web')
    }),
  ],
});
```

Mount VS Code Web in your app:

```ts
// src/main.ts
import { createVSCodeWeb } from '@guocity/vscode-web';

await createVSCodeWeb(document.body, {
  baseUrl: '/vscode-web',
  configurationDefaults: {
    'workbench.colorTheme': 'Default Dark Modern',
  },
});
```

### Option 2: Non-Vite Projects (Next.js, Webpack, Static Hosting)

Copy the bundled static assets into your framework's public/static directory using the included CLI:

```bash
npx vscode-web-assets public/vscode-web
```

Then mount the workbench in your browser code:

```ts
import { createVSCodeWeb } from '@guocity/vscode-web';

await createVSCodeWeb(document.getElementById('editor')!, {
  baseUrl: '/vscode-web',
});
```

---

## How to Add Extensions

VS Code Web supports **Web Extensions** (extensions that declare a `"browser"` entry point or are declarative themes/grammars/snippets).

### 1. Browse & Install from Open VSX (Enabled by Default)

`@guocity/vscode-web` configures the [Open VSX Registry](https://open-vsx.org) out of the box, so users can search and install web-compatible extensions directly from the Extensions sidebar.

You can override or disable the gallery via `productConfiguration.extensionsGallery`:

```ts
await createVSCodeWeb(document.body, {
  baseUrl: '/vscode-web',
  productConfiguration: {
    extensionsGallery: {
      serviceUrl: 'https://open-vsx.org/vscode/gallery',
      itemUrl: 'https://open-vsx.org/vscode/item',
      resourceUrlTemplate: 'https://open-vsx.org/vscode/unpkg/{publisher}/{name}/{version}/{path}',
    },
  },
});
```

### 2. Pre-install Extensions Automatically by Marketplace ID

Use `additionalBuiltinExtensions` with `{ id: 'publisher.extensionName' }` to automatically install web extensions from the configured gallery on startup:

```ts
await createVSCodeWeb(document.body, {
  baseUrl: '/vscode-web',
  additionalBuiltinExtensions: [
    { id: 'esbenp.prettier-vscode' },
    { id: 'dbaeumer.vscode-eslint' },
  ],
});
```

### 3. Add Your Own Custom Local Web Extension

To ship custom commands, views, languages, walkthroughs, or a custom welcome page, create a **VS Code Web Extension** and serve its directory as static files (for example in `public/extensions/my-ext/`).

#### Step A: Create `public/extensions/my-ext/package.json`

```json
{
  "name": "my-ext",
  "displayName": "My Custom Extension",
  "publisher": "myorg",
  "version": "1.0.0",
  "engines": {
    "vscode": "^1.90.0"
  },
  "browser": "./dist/extension.js",
  "activationEvents": ["onStartupFinished"],
  "contributes": {
    "commands": [
      {
        "command": "myExt.hello",
        "title": "My Extension: Say Hello"
      }
    ]
  }
}
```

#### Step B: Write & Bundle the Extension (`src/extension.ts` -> `dist/extension.js`)

Web extensions run inside a Web Worker and must be bundled as **CommonJS** with `vscode` marked as external:

```ts
// extension.ts
import * as vscode from 'vscode';

export function activate(context: vscode.ExtensionContext) {
  context.subscriptions.push(
    vscode.commands.registerCommand('myExt.hello', () => {
      vscode.window.showInformationMessage('Hello from my custom web extension!');
    }),
  );
}

export function deactivate() {}
```

Bundle it with `esbuild`:

```bash
npx esbuild extension.ts --bundle --format=cjs --platform=browser --external:vscode --outfile=public/extensions/my-ext/dist/extension.js
```

#### Step C: Register the Extension in `createVSCodeWeb`

Use `loadVSCodeWorkbench` (or pass a `UriComponents` object) to point `additionalBuiltinExtensions` at the served extension folder:

```ts
import { createVSCodeWeb, loadVSCodeWorkbench } from '@guocity/vscode-web';

const baseUrl = '/vscode-web';
const { URI } = await loadVSCodeWorkbench(baseUrl);

await createVSCodeWeb(document.body, {
  baseUrl,
  additionalBuiltinExtensions: [
    URI.parse(`${window.location.origin}/extensions/my-ext`),
  ],
});
```

> **Note:** Your web server must serve `package.json` and `dist/extension.js` at those URLs with CORS headers if hosted on a different origin.

---

## How to Customize the Welcome Page & Startup UI

There are several ways to customize what users see when VS Code Web opens:

### 1. Control the Built-in Startup Editor

Set `workbench.startupEditor` in `configurationDefaults`:

```ts
await createVSCodeWeb(document.body, {
  baseUrl: '/vscode-web',
  configurationDefaults: {
    // Options: 'welcomePage' | 'readme' | 'newUntitledFile' | 'welcomePageInEmptyWorkbench' | 'none'
    'workbench.startupEditor': 'welcomePage',
    'workbench.colorTheme': 'Default Dark Modern',
  },
});
```

### 2. Add a Welcome Banner

Display a persistent banner at the top of the workbench with custom actions or links:

```ts
await createVSCodeWeb(document.body, {
  baseUrl: '/vscode-web',
  welcomeBanner: {
    message: 'Welcome to My Cloud IDE — try the interactive tutorial!',
    actions: [
      {
        label: 'Open Docs',
        href: 'https://example.com/docs',
      },
      {
        label: 'Run Quickstart',
        href: 'command:myExt.openWelcome',
      },
    ],
  },
});
```

### 3. Add Native Walkthroughs to the Welcome Page (via Extension)

Contribute `walkthroughs` in your custom web extension's `package.json` to add rich getting-started cards directly inside VS Code's native Welcome page:

```json
{
  "contributes": {
    "walkthroughs": [
      {
        "id": "myApp.gettingStarted",
        "title": "Get Started with My App",
        "description": "Learn the basics in 2 minutes.",
        "steps": [
          {
            "id": "myApp.step1",
            "title": "Create your first file",
            "description": "Click below to create a starter file.\n[Create File](command:myExt.createStarter)",
            "media": {
              "markdown": "media/step1.md"
            }
          }
        ]
      }
    ]
  }
}
```

### 4. Build a Custom Welcome Page (Webview Panel on Startup)

If you want a completely custom React/HTML Welcome Page tab when the IDE opens:

1. Set `'workbench.startupEditor': 'none'` in `configurationDefaults`.
2. In your custom web extension (`activationEvents: ["onStartupFinished"]`), open a Webview panel:

```ts
import * as vscode from 'vscode';

export function activate(context: vscode.ExtensionContext) {
  const openWelcome = () => {
    const panel = vscode.window.createWebviewPanel(
      'myApp.welcome',
      'Welcome',
      vscode.ViewColumn.One,
      { enableScripts: true },
    );

    panel.webview.html = `<!doctype html>
      <html>
        <body style="font-family: var(--vscode-font-family); padding: 2rem;">
          <h1>Welcome to My IDE</h1>
          <p>Start coding right in the browser.</p>
          <button id="btn">New File</button>
          <script>
            const vscode = acquireVsCodeApi();
            document.getElementById('btn').onclick = () => vscode.postMessage({ type: 'newFile' });
          </script>
        </body>
      </html>`;

    panel.webview.onDidReceiveMessage((msg) => {
      if (msg.type === 'newFile') {
        vscode.commands.executeCommand('workbench.action.files.newUntitledFile');
      }
    });
  };

  context.subscriptions.push(
    vscode.commands.registerCommand('myExt.openWelcome', openWelcome),
  );

  openWelcome();
}
```

### 5. Set Default Layout (`defaultLayout`), Branding, and Indicators

Customize the initial sidebar views, open editors, app title, home icon, and status bar window indicator:

```ts
import { createVSCodeWeb, loadVSCodeWorkbench } from '@guocity/vscode-web';

const baseUrl = '/vscode-web';
const { URI } = await loadVSCodeWorkbench(baseUrl);

await createVSCodeWeb(document.body, {
  baseUrl,
  productConfiguration: {
    nameShort: 'My IDE',
    nameLong: 'My Web IDE',
    applicationName: 'my-web-ide',
  },
  homeIndicator: {
    href: 'https://example.com',
    icon: 'code',
    title: 'Back to Dashboard',
  },
  windowIndicator: {
    label: '$(remote) My Workspace',
    tooltip: 'Connected to My Workspace',
    command: 'myApp.showWorkspaceInfo',
  },
  defaultLayout: {
    views: [{ id: 'workbench.view.explorer' }],
    editors: [
      {
        uri: URI.parse('memfs:/README.md'),
        openOnlyIfExists: true,
      },
    ],
    force: false,
  },
  commands: [
    {
      id: 'myApp.showWorkspaceInfo',
      handler: () => {
        alert('Workspace connected!');
      },
    },
  ],
});
```

---

## Executing VS Code Commands from the Host App

`createVSCodeWeb` returns `{ workbench, dispose }` so your host application can invoke VS Code commands directly:

```ts
const { workbench, dispose } = await createVSCodeWeb(document.body, {
  baseUrl: '/vscode-web',
});

// Trigger any built-in or extension command
await workbench.commands.executeCommand('workbench.action.showCommands');

// Clean up when unmounting (e.g. React useEffect cleanup)
// dispose();
```

---

## Development, Version Sync & Deployment

### Build VS Code Web from Upstream & Sync Version

```bash
# Fetches the latest microsoft/vscode release, builds vscode-web/, and syncs package.json version
pnpm build:vscode

# Or pin a specific microsoft/vscode release tag
VSCODE_VERSION=1.150.0 pnpm build:vscode
```

### Run Standalone App Locally

```bash
pnpm dev
```

### Deploy to npmjs

The deployment script compiles the TypeScript library, ensures the package version matches the built VS Code version, checks whether that version is already published, and publishes `@guocity/vscode-web` publicly using `NPM_TOKEN` (from the environment or `~/.zshrc`):

```bash
# Publish the currently built version
pnpm deploy:npm

# Dry run (verify package contents without publishing)
pnpm deploy:npm --dry-run

# Rebuild latest VS Code Web from microsoft/vscode, sync version, and publish
pnpm deploy:npm --rebuild
```

---

## License

MIT
