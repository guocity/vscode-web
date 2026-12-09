import { createVSCodeWeb } from './index';

const baseUrl = new URL('.', window.location.href).href;

await createVSCodeWeb(document.body, {
  baseUrl,
});
