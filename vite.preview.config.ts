import { defineConfig } from 'vite';
import express from 'express';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const root = import.meta.dirname;
const api = process.env.PORT || 45570;
const realtime = process.env.REALTIME_PORT || 45571;
const assetRoots = [resolve(root, 'public'), resolve(root, '../../christmas-carnival/public')];

// Vite normally gzips on every request. Prepare the small set of fingerprinted
// bundles once before clients connect, including a Brotli variant for HTTPS.
function addBundles(assets: express.Express, directory: string) {
  for (const file of readdirSync(directory, { withFileTypes: true })) {
    if (!file.isFile() || !/^[\w.-]+-[\w-]{8,}\.(js|css)$/.test(file.name)) continue;
    const path = resolve(directory, file.name);
    const identity = readFileSync(path);
    const gzip = gzipSync(identity, { level: 7 });
    const br = brotliCompressSync(identity, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } });
    assets.get('/' + file.name, (req, res) => {
      res.vary('Accept-Encoding');
      const accept = req.get('Accept-Encoding') || '';
      // Browsers normally list gzip before br with equal priority.
      const preferBr = !accept.includes(';') && accept.split(',').some(s => s.trim().toLowerCase() === 'br');
      const encoding = preferBr ? 'br' : req.acceptsEncodings('br', 'gzip', 'identity');
      if (!encoding) {
        res.status(406).end();
        return;
      }
      res.set('Cache-Control', 'public, max-age=31536000, immutable');
      if (req.headers.range && req.acceptsEncodings('identity')) {
        res.sendFile(path);
        return;
      }
      res.set('ETag', `W/"${file.name}-${encoding}"`);
      if (encoding !== 'identity') res.set('Content-Encoding', encoding);
      res.type(file.name.endsWith('.js') ? 'js' : 'css');
      res.send(encoding === 'br' ? br : encoding === 'gzip' ? gzip : identity);
    });
  }
}

export default defineConfig({
  publicDir: false,
  build: { outDir: 'dist/web' },
  plugins: [{
    name: 'carnival-assets',
    configurePreviewServer(server) {
      const output = resolve(server.config.root, server.config.environments.client.build.outDir);
      for (const folder of ['assets', 'audio', 'fonts']) {
        const assets = express().disable('x-powered-by').enable('case sensitive routing');
        if (folder === 'assets') addBundles(assets, resolve(output, folder));
        for (const directory of [...assetRoots, output]) {
          assets.use(express.static(resolve(directory, folder), { maxAge: '1h' }));
        }
        // A missing texture must trigger the loader's retry, not an HTML page.
        assets.use((_req, res) => res.set('Cache-Control', 'no-store').status(404).end());
        server.middlewares.use('/' + folder, assets);
      }
    },
  }],
  preview: {
    host: process.env.WEB_HOST || '127.0.0.1',
    port: Number(process.env.WEB_PORT || 8092),
    strictPort: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:' + api },
      '/realtime': {
        target: 'http://127.0.0.1:' + realtime,
        ws: true,
        rewrite: path => path.replace(/^\/realtime/, ''),
      },
    },
  },
});
