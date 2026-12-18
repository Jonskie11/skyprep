import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'deploy/skychat-live/web');
const dist = path.join(root, 'dist');
const webDist = path.join(web, 'dist');

const env = {
  ...process.env,
  VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '',
  VITE_SUPABASE_PUBLISHABLE_KEY:
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || '',
  // Packaged Android and desktop builds need an absolute auth origin baked in.
  VITE_SKYCHAT_AUTH_URL:
    process.env.VITE_SKYCHAT_AUTH_URL || 'https://sky-prep.github.io/skyprep/skychat',
};

if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_PUBLISHABLE_KEY) {
  console.error('Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (or SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY).');
  process.exit(1);
}

execSync('npm run build', { cwd: root, env, stdio: 'inherit' });
execSync('npm run build', { cwd: web, env, stdio: 'inherit' });

const target = path.join(dist, 'skychat');
rmSync(target, { recursive: true, force: true });
mkdirSync(path.dirname(target), { recursive: true });
cpSync(webDist, target, { recursive: true });

console.log(`\nStatic build ready: ${dist}`);
console.log(`SkyChat is at: ${path.join(dist, 'skychat')}`);
console.log('Upload the whole dist folder to GitHub Pages, Cloudflare Pages, or Netlify.');
