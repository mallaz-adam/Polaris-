import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { devHost, devPort } from './src/main/dev-endpoint.mts';

export default defineConfig(({ command }) => {
  const nonce = randomUUID();

  return {
    plugins: [
      react(),
      {
        name: 'polaris-font-licenses',
        apply: 'build',
        generateBundle() {
          for (const face of [
            'cormorant-garamond', 'eb-garamond', 'libre-baskerville',
            'literata', 'crimson-pro', 'courier-prime', 'noto-naskh-arabic',
          ]) {
            const license = new URL(`./src/renderer/identity/type/${face}/OFL.txt`, import.meta.url);
            this.emitFile({
              type: 'asset',
              fileName: `assets/${face}-OFL.txt`,
              source: readFileSync(license, 'utf8'),
            });
          }
        },
      },
    ],
    base: './',
    publicDir: false,
    build: { outDir: 'dist/renderer', assetsInlineLimit: 0 },
    html: command === 'serve' ? { cspNonce: nonce } : {},
    server: {
      host: devHost,
      port: devPort,
      strictPort: true,
      headers: {
        'Content-Security-Policy': [
          "default-src 'none'",
          `script-src 'self' 'nonce-${nonce}'`,
          `style-src 'self' 'nonce-${nonce}'`,
          "img-src 'self'",
          "font-src 'self'",
          `connect-src 'self' ws://${devHost}:${devPort}`,
          "base-uri 'none'",
          "frame-ancestors 'none'",
          "form-action 'none'",
        ].join('; '),
      },
    },
  };
});
