import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const publicDir = path.join(root, 'server', 'public');

const env = {
  ...process.env,
  // Root hosting (Cursor publish-app / bundled server). GitHub Pages still uses EXPO_WEB_BASEURL=1.
  EXPO_WEB_BASEURL: process.env.EXPO_WEB_BASEURL || '0',
};

const result = spawnSync('npx', ['expo', 'export', '-p', 'web'], {
  cwd: root,
  env,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (result.status) {
  process.exit(result.status);
}

fs.rmSync(publicDir, { recursive: true, force: true });
fs.mkdirSync(path.dirname(publicDir), { recursive: true });
fs.cpSync(dist, publicDir, { recursive: true });
console.log(`Copied web export to ${publicDir}`);
