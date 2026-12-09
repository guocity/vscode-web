declare global {
  interface GlobalThis {
    _VSCODE_FILE_ROOT?: string;
  }
}

const baseUrl = new URL('.', window.location.href).href.replace(/\/$/, '');

// Tell VS Code's ESM workbench where its static `out/` root lives.
(globalThis as typeof globalThis & { _VSCODE_FILE_ROOT?: string })._VSCODE_FILE_ROOT = `${baseUrl}/out/`;

const loadScript = (src: string) =>
  new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${baseUrl}/${src}`;
    script.onload = () => resolve();
    script.onerror = reject;
    document.head.appendChild(script);
  });

// Load built-in English NLS messages before bootstrapping the workbench.
await loadScript('out/nls.messages.js');

const workbenchModuleUrl = `${baseUrl}/out/vs/workbench/workbench.web.main.internal.js`;
const { create } = (await import(/* @vite-ignore */ workbenchModuleUrl)) as {
  create: (domElement: HTMLElement, options: Record<string, unknown>) => unknown;
};

create(document.body, {
  productConfiguration: {
    nameShort: 'VS Code Web',
    nameLong: 'Visual Studio Code Web',
    applicationName: 'code-web',
    dataFolderName: '.vscode-web',
    extensionsGallery: {
      serviceUrl: 'https://open-vsx.org/vscode/gallery',
      itemUrl: 'https://open-vsx.org/vscode/item',
      resourceUrlTemplate: 'https://open-vsx.org/vscode/unpkg/{publisher}/{name}/{version}/{path}',
    },
  },
  configurationDefaults: {
    'workbench.colorTheme': 'Default Dark Modern',
  },
});

export {};
