import { cp, stat } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const destination = resolve(root, 'dist/web');
const local = resolve(root, 'public');
const shared = resolve(root, '../../christmas-carnival/public');

await stat(resolve(destination, 'index.html'));
const merged = await stat(resolve(local, 'fonts/carnival-sans-v2-regular.woff2'))
  .catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });

if (!merged) {
  await cp(shared, destination, { recursive: true });
}
await cp(local, destination, { recursive: true });
console.log('Static assets copied to dist/web');
