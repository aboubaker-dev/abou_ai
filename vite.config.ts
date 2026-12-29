import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `--mode preview` produces one self-contained HTML file for sandboxed hosting.
export default defineConfig(({ mode }) => ({
  // The dev server must never hand out the server folder: it holds keys and accounts.
  server: { proxy: { '/api': 'http://localhost:5000' }, fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/server/**'] } },
  plugins: [react(), ...(mode === 'preview' ? [viteSingleFile()] : [])],
  build: { outDir: mode === 'preview' ? 'dist-single' : 'dist' },
}));
