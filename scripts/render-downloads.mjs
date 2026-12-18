import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const release = JSON.parse(fs.readFileSync(path.join(root, 'release.json'), 'utf8'));
const template = fs.readFileSync(path.join(root, 'scripts/downloads.template.html'), 'utf8');

const required = [
  'version',
  'tag',
  'build',
  'apk',
  'web',
  'apkSize',
  'webSize',
  'desktopVersion',
  'desktopWin64',
  'desktopWin32',
  'desktopWin64Size',
  'desktopWin32Size',
];
const missing = required.filter((key) => typeof release[key] !== 'string' || !release[key].trim());
if (missing.length) throw new Error(`release.json is missing: ${missing.join(', ')}`);

const html = template.replace(/\{\{([a-zA-Z0-9]+)\}\}/g, (_, key) => release[key] ?? '');
const leftover = html.match(/\{\{[a-zA-Z0-9]+\}\}/);
if (leftover) throw new Error(`downloads template has an unknown placeholder: ${leftover[0]}`);

fs.writeFileSync(path.join(root, 'public/downloads/index.html'), html);
fs.writeFileSync(path.join(root, 'public/release.json'), `${JSON.stringify(release, null, 2)}\n`);
console.log(`Rendered downloads page for v${release.version} (${release.build}).`);
