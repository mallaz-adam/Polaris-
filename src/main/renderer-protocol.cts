import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { net, protocol } from 'electron';

export const rendererUrl = 'polaris://app/index.html';

const contentSecurityPolicy = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "font-src 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'none'",
].join('; ');

export function registerRendererProtocol(root: string): void {
  protocol.handle('polaris', async (request) => {
    const url = new URL(request.url);
    const { pathname } = url;

    // Vite emits only index.html and flat asset filenames for this renderer.
    const isRendererAsset = pathname === '/index.html' || /^\/assets\/[\w-]+\.[\w]+$/.test(pathname);
    if (request.method !== 'GET' || url.host !== 'app' || !isRendererAsset) {
      return new Response(null, { status: 404 });
    }

    const file = pathToFileURL(join(root, pathname.slice(1)));
    try {
      const response = await net.fetch(file.href);
      const headers = new Headers(response.headers);
      headers.set('Content-Security-Policy', contentSecurityPolicy);
      return new Response(response.body, { status: response.status, headers });
    } catch {
      return new Response(null, { status: 404 });
    }
  });
}
