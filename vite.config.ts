import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `--mode preview` produces one self-contained HTML file for sandboxed hosting.
// The stylesheet goes after the splash, so the logo is on screen while the rest is still loading.
const splashFirst = {
  name: 'splash-first',
  transformIndexHtml: {
    order: 'post' as const,
    handler(html: string) {
      const links = html.match(/\s*<link rel="stylesheet"[^>]*>/g) ?? [];
      return links.reduce((out, l) => out.replace(l, '').replace('</body>', `${l.trim()}\n</body>`), html);
    },
  },
};

export default defineConfig(({ mode }) => ({
  // The dev server must never hand out the server folder: it holds keys and accounts.
  server: { proxy: { '/api': 'http://localhost:5000' }, fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/server/**'] } },
  plugins: [splashFirst, react(), ...(mode === 'preview' ? [viteSingleFile()] : [])],
  build: { outDir: mode === 'preview' ? 'dist-single' : 'dist' },
}));
