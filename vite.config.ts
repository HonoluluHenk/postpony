import { cloudflare } from '@cloudflare/vite-plugin';
import { existsSync } from 'node:fs';
import { defineConfig } from 'vite';

// Per-worktree ports (scripts/setup-worktree.sh) live in .env; already-set env
// vars win. Loaded here so cloudflare.config.ts sees WORKER_DEV_DB_PORT too.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}
const port = Number(process.env['WORKER_DEV_PORT'] ?? '8787');

// Cloudflare Worker build (`cf build` / `cf deploy`); output in .cloudflare/output.
// The Node server build lives in vite.node.config.ts.
export default defineConfig({
  plugins: [cloudflare()],
  // Workers Assets serves this directory; src/public/.assetsignore keeps specs out.
  publicDir: 'src/public',
  server: { host: '127.0.0.1', port, strictPort: true },
  preview: { host: '127.0.0.1', port, strictPort: true },
  build: {
    rolldownOptions: {
      // Rolldown resolves even non-literal import() specifiers. pino is Node-only
      // (logger.ts catches the failed import on Workers), so keep it out.
      external: ['pino'],
    },
  },
});
