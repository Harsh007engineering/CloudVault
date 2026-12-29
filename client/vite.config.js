import { defineConfig, loadEnv } from 'vite';
import { createHash } from 'node:crypto';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
const server = fileURLToPath(new URL('../server', import.meta.url));
// Vercel serves index.html without Express. Apply the same source restrictions to the SPA.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, server, ['R2_ENDPOINT', 'VITE_TURNSTILE_SITE_KEY']);
  const endpoint = env.R2_ENDPOINT || '';
  if (
    endpoint &&
    !/^https:\/\/[a-f\d]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com$/i.test(endpoint)
  )
    throw Error('Invalid R2_ENDPOINT');
  const siteKey =
    env.VITE_TURNSTILE_SITE_KEY || loadEnv(mode, process.cwd()).VITE_TURNSTILE_SITE_KEY || '';
  const challenge = siteKey ? 'https://challenges.cloudflare.com' : '';
  const policy = [
    "default-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "script-src 'self' " + challenge,
    "style-src 'self' 'unsafe-inline'",
    "connect-src 'self' " + endpoint + ' ' + challenge,
    "frame-src 'self' blob: " + endpoint + ' ' + challenge,
    "img-src 'self' blob: data: " + endpoint,
    "media-src 'self' blob: " + endpoint,
  ].join('; ');
  return {
    plugins: [
      react(),
      {
        name: 'vault-policy',
        transformIndexHtml: {
          order: 'post',
          handler: (html, ctx) => {
            // React Fast Refresh injects its own inline preamble during development.
            const hashes = ctx.server
              ? [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
                  .map((m) => m[1])
                  .filter(Boolean)
                  .map(
                    (source) =>
                      "'sha256-" +
                      createHash('sha256').update(source.replace(/\r\n/g, '\n')).digest('base64') +
                      "'"
                  )
              : [];
            const content = policy.replace('script-src ', 'script-src ' + hashes.join(' ') + ' ');
            return [
              {
                tag: 'meta',
                attrs: { 'http-equiv': 'Content-Security-Policy', content },
                injectTo: 'head-prepend',
              },
            ];
          },
        },
      },
    ],
    define: { 'import.meta.env.VITE_TURNSTILE_SITE_KEY': JSON.stringify(siteKey) },
    server: {
      host: 'localhost',
      strictPort: true,
      port: 5173,
      proxy: { '/api': { target: 'http://127.0.0.1:5000', changeOrigin: true } },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: { vendor: ['react', 'react-dom', 'react-router-dom'], icons: ['lucide-react'] },
        },
      },
    },
  };
});
