import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode, command }) => {
  const demo = mode === 'demo';
  return {
    base: process.env.VITE_BASE ?? (demo ? '/crm-app/demo/' : '/crm-app/'),
    server: {
      proxy: {
        '/crm-app/api': {
          target: 'http://127.0.0.1:3000',
          rewrite: (path) => path.replace(/^\/crm-app/, ''),
        },
      },
    },
    build: demo ? { outDir: 'dist-demo' } : undefined,
    publicDir: demo ? false : undefined,
    resolve: demo
      ? { alias: { './productionSupabase': fileURLToPath(new URL('./src/demo/client.ts', import.meta.url)) } }
      : undefined,
    plugins: [
      react(),
      demo && {
        name: 'crm-demo-html',
        transformIndexHtml: {
          order: 'pre',
          handler: (html: string) =>
            html
              .replace('<title>Leads CRM</title>', '<title>Leads CRM · Demo</title>')
              .replace(/<link\b[^>]*(?:fonts\.googleapis\.com|rel="manifest"|rel="apple-touch-icon")[^>]*\/?>\s*/g, '')
              .replace(
                '</head>',
                `
              <meta name="robots" content="noindex, nofollow" />
              ${command === 'build' ? "<meta http-equiv=\"Content-Security-Policy\" content=\"connect-src 'none'; form-action 'none'; base-uri 'none'\" />" : ''}
            </head>`,
              ),
        },
      },
    ],
    test: { environment: 'node', include: ['src/**/*.test.ts'] },
  };
});
