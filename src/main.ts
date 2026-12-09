declare global {
  interface Window {
    webPackagePaths: Record<string, string>;
    require: { config: (cfg: Record<string, unknown>) => void };
    product: Record<string, unknown>;
  }
}

const baseUrl = new URL('.', window.location.href).href.replace(/\/$/, '');

const loadScript = (src: string) =>
  new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${baseUrl}/${src}`;
    script.onload = () => resolve();
    script.onerror = reject;
    document.body.appendChild(script);
  });

window.product = {
  productConfiguration: {
    nameShort: 'VS Code Web',
    nameLong: 'Visual Studio Code Web',
    applicationName: 'code-web',
    dataFolderName: '.vscode-web',
    version: '1.91.1',
    extensionsGallery: {
      serviceUrl: 'https://open-vsx.org/vscode/gallery',
      itemUrl: 'https://open-vsx.org/vscode/item',
      resourceUrlTemplate: 'https://open-vsx.org/vscode/unpkg/{publisher}/{name}/{version}/{path}',
    },
  },
  configurationDefaults: {
    'workbench.colorTheme': 'Default Dark Modern',
  },
};

await loadScript('out/vs/loader.js');
await loadScript('out/vs/webPackagePaths.js');

for (const [pkg, path] of Object.entries(window.webPackagePaths)) {
  window.webPackagePaths[pkg] = `${baseUrl}/node_modules/${pkg}/${path}`;
}

window.require.config({
  baseUrl: `${baseUrl}/out`,
  paths: window.webPackagePaths,
});

await loadScript('out/vs/workbench/workbench.web.main.nls.js');
await loadScript('out/vs/workbench/workbench.web.main.js');
await loadScript('out/vs/code/browser/workbench/workbench.js');

export {};
