export interface UriComponents {
  scheme: string;
  authority?: string;
  path?: string;
  query?: string;
  fragment?: string;
}

export interface ExtensionsGalleryConfiguration {
  serviceUrl: string;
  itemUrl?: string;
  resourceUrlTemplate?: string;
  controlUrl?: string;
  nlsBaseUrl?: string;
  publisherUrl?: string;
}

export interface ProductConfiguration {
  nameShort?: string;
  nameLong?: string;
  applicationName?: string;
  dataFolderName?: string;
  extensionsGallery?: ExtensionsGalleryConfiguration;
  extensionEnabledApiProposals?: Record<string, string[]>;
  linkProtectionTrustedDomains?: string[];
  [key: string]: unknown;
}

export interface WelcomeBannerAction {
  href: string;
  label: string;
}

export interface WelcomeBanner {
  message: string;
  icon?: UriComponents;
  actions?: WelcomeBannerAction[];
}

export interface DefaultLayoutView {
  id: string;
}

export interface DefaultLayoutEditor {
  uri: UriComponents;
  viewColumn?: number;
  openOnlyIfExists?: boolean;
}

export interface DefaultLayout {
  views?: DefaultLayoutView[];
  editors?: DefaultLayoutEditor[];
  layout?: {
    editors?: {
      orientation?: 0 | 1;
      groups?: Array<{ size?: number; groups?: unknown[] }>;
    };
  };
  force?: boolean;
}

export interface HomeIndicator {
  href: string;
  icon: string;
  title: string;
}

export interface WindowIndicator {
  onDidChange?: unknown;
  label: string;
  tooltip: string;
  command?: string;
}

export interface WorkspaceProvider {
  readonly workspace: { folderUri: UriComponents } | { workspaceUri: UriComponents } | undefined;
  readonly trusted?: boolean;
  open(
    workspace: { folderUri: UriComponents } | { workspaceUri: UriComponents } | undefined,
    options?: { reuse?: boolean; payload?: object },
  ): Promise<boolean>;
}

export interface WorkbenchCommand {
  id: string;
  handler: (...args: unknown[]) => unknown;
}

export type BuiltinExtensionReference =
  | UriComponents
  | { id: string; preRelease?: boolean };

export interface WorkbenchConstructionOptions {
  productConfiguration?: ProductConfiguration;
  configurationDefaults?: Record<string, unknown>;
  additionalBuiltinExtensions?: BuiltinExtensionReference[];
  commands?: WorkbenchCommand[];
  defaultLayout?: DefaultLayout;
  welcomeBanner?: WelcomeBanner;
  homeIndicator?: HomeIndicator;
  windowIndicator?: WindowIndicator;
  workspaceProvider?: WorkspaceProvider;
  developmentOptions?: {
    extensions?: UriComponents[];
    enableSmokeTestDriver?: boolean;
    logLevel?: number;
  };
  [key: string]: unknown;
}

export interface VSCodeWebOptions extends WorkbenchConstructionOptions {
  /**
   * Base URL where the static VS Code Web assets (`out/`, `extensions/`, `node_modules/`) are served.
   * Defaults to `${origin}/vscode-web`.
   */
  baseUrl?: string;
  /**
   * Automatically inject `out/vs/workbench/workbench.web.main.internal.css` into `document.head`.
   * Defaults to `true`.
   */
  loadStyles?: boolean;
}

export interface VSCodeWorkbenchModule {
  create: (domElement: HTMLElement, options: WorkbenchConstructionOptions) => { dispose?: () => void } | void;
  URI: {
    parse(value: string, strict?: boolean): UriComponents;
    from(components: UriComponents): UriComponents;
  };
  commands: {
    executeCommand<T = unknown>(command: string, ...args: unknown[]): Promise<T>;
  };
  env: Record<string, unknown>;
  window: Record<string, unknown>;
  workspace: Record<string, unknown>;
  Disposable: unknown;
  Emitter: unknown;
  Event: unknown;
  LogLevel: Record<string, number>;
  Menu: Record<string, unknown>;
  [key: string]: unknown;
}

export interface VSCodeWebInstance {
  workbench: VSCodeWorkbenchModule;
  dispose: () => void;
}

export const DEFAULT_PRODUCT_CONFIGURATION: ProductConfiguration = {
  nameShort: 'VS Code Web',
  nameLong: 'Visual Studio Code Web',
  applicationName: 'code-web',
  dataFolderName: '.vscode-web',
  extensionsGallery: {
    serviceUrl: 'https://open-vsx.org/vscode/gallery',
    itemUrl: 'https://open-vsx.org/vscode/item',
    resourceUrlTemplate: 'https://open-vsx.org/vscode/unpkg/{publisher}/{name}/{version}/{path}',
  },
};

export const DEFAULT_CONFIGURATION_DEFAULTS: Record<string, unknown> = {
  'workbench.colorTheme': 'Default Dark Modern',
};

const loadedScripts = new Map<string, Promise<void>>();

function normalizeBaseUrl(baseUrl?: string): string {
  const raw = baseUrl ?? new URL('./vscode-web', window.location.href).href;
  return new URL(raw, window.location.href).href.replace(/\/+$/, '');
}

function ensureStylesheet(href: string): void {
  const existing = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).some(
    (link) => link.href === href || link.getAttribute('href')?.endsWith('workbench.web.main.internal.css'),
  );
  if (existing) {
    return;
  }
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
}

function loadScriptOnce(src: string): Promise<void> {
  const existing = loadedScripts.get(src);
  if (existing) {
    return existing;
  }
  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => resolve();
    script.onerror = (err) => {
      loadedScripts.delete(src);
      reject(err);
    };
    document.head.appendChild(script);
  });
  loadedScripts.set(src, promise);
  return promise;
}

/**
 * Loads VS Code Web's stylesheet, NLS messages, and ESM workbench module from `baseUrl`.
 * Useful if you need `workbench.URI`, `workbench.commands`, etc. before calling `workbench.create(...)`.
 */
export async function loadVSCodeWorkbench(
  baseUrl?: string,
  options: { loadStyles?: boolean } = {},
): Promise<VSCodeWorkbenchModule> {
  const normalizedBase = normalizeBaseUrl(baseUrl);
  const { loadStyles = true } = options;

  (globalThis as typeof globalThis & { _VSCODE_FILE_ROOT?: string })._VSCODE_FILE_ROOT = `${normalizedBase}/out/`;

  if (loadStyles) {
    ensureStylesheet(`${normalizedBase}/out/vs/workbench/workbench.web.main.internal.css`);
  }

  await loadScriptOnce(`${normalizedBase}/out/nls.messages.js`);

  const workbenchModuleUrl = `${normalizedBase}/out/vs/workbench/workbench.web.main.internal.js`;
  const workbench = (await import(/* @vite-ignore */ workbenchModuleUrl)) as VSCodeWorkbenchModule;
  return workbench;
}

/**
 * Mounts a full VS Code Web workbench into `domElement`.
 */
export async function createVSCodeWeb(
  domElement: HTMLElement,
  options: VSCodeWebOptions = {},
): Promise<VSCodeWebInstance> {
  const {
    baseUrl,
    loadStyles = true,
    productConfiguration,
    configurationDefaults,
    ...rest
  } = options;

  const workbench = await loadVSCodeWorkbench(baseUrl, { loadStyles });

  const mergedProductConfiguration: ProductConfiguration = {
    ...DEFAULT_PRODUCT_CONFIGURATION,
    ...productConfiguration,
    extensionsGallery:
      productConfiguration?.extensionsGallery === undefined
        ? DEFAULT_PRODUCT_CONFIGURATION.extensionsGallery
        : productConfiguration.extensionsGallery,
  };

  const mergedConfigurationDefaults: Record<string, unknown> = {
    ...DEFAULT_CONFIGURATION_DEFAULTS,
    ...configurationDefaults,
  };

  const handle = workbench.create(domElement, {
    ...rest,
    productConfiguration: mergedProductConfiguration,
    configurationDefaults: mergedConfigurationDefaults,
  });

  return {
    workbench,
    dispose: () => {
      handle?.dispose?.();
    },
  };
}
