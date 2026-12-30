// Publishes a GitHub release when package.json has a version that is not fully released yet.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const { version } = require('../package.json');

// latest.yml goes last: installed apps only see the update once it is there.
const FILES = ['Hydrogen-Video-Maker-Setup.exe', 'Hydrogen-Video-Maker-Setup.exe.blockmap', 'latest.yml'];
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

function release() {
  if (version === '0.0.0') return 'Version 0.0.0 is for testing. Nothing to publish.';
  if (process.env.GITHUB_REF !== 'refs/heads/main') return 'Releases are only made from main.';

  const tag = `v${version}`;
  let assets = null;
  try {
    assets = JSON.parse(gh('release', 'view', tag, '--json', 'assets')).assets.map((a) => a.name);
  } catch (error) {
    if (!String(error.stderr).includes('release not found')) throw error;
  }
  if (assets && FILES.every((name) => assets.includes(name))) return `Version ${version} is already released.`;

  // "npm run dist" has already built these.
  const paths = FILES.map((name) => `dist/${name}`);
  const missing = paths.filter((file) => !fs.existsSync(file));
  if (missing.length) throw new Error(`The build did not create: ${missing.join(', ')}`);

  if (!assets) gh('release', 'create', tag, '--title', version, '--notes-file', 'CHANGELOG.md', '--target', process.env.GITHUB_SHA);
  for (const file of paths) gh('release', 'upload', tag, file, '--clobber');
  return `Released version ${version}.`;
}

try {
  console.log(release());
} catch (error) {
  // "::error::" makes the reason visible on the run page.
  console.log(`::error::${String(error.stderr || error.message).replace(/\s+/g, ' ')}`);
  process.exit(1);
}
