import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

// Cloudflare Worker build (`cf build` / `cf deploy`); output in .cloudflare/output.
// The Node server build lives in vite.node.config.ts.
export default defineConfig({
  plugins: [cloudflare()],
  // Workers Assets serves this directory; src/public/.assetsignore keeps specs out.
  publicDir: 'src/public',
  build: {
    rolldownOptions: {
      // Rolldown resolves even non-literal import() specifiers. pino is Node-only
      // (logger.ts catches the failed import on Workers), so keep it out.
      external: ['pino'],
    },
  },
});
