import { rmSync, lstatSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const serverOutput = resolve(root, 'dist/node');
if (serverOutput !== join(resolve(root), 'dist', 'node')) {
  throw new Error('Invalid build output.');
}
if (existsSync(join(root, 'dist')) && lstatSync(join(root, 'dist')).isSymbolicLink()) {
  throw new Error('Build output must stay inside the checkout.');
}
// Remove only generated backend output, so deleted source modules cannot remain in a build.
rmSync(serverOutput, { recursive: true, force: true });
const commands = [
  ['node_modules/vite/bin/vite.js', 'build'],
  ['node_modules/typescript/bin/tsc', '-p', 'App/backend/tsconfig.json'],
];
for (const args of commands) {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
  if (result.error || result.status !== 0) {
    process.exit(result.status || 1);
  }
}
