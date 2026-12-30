// Publishes a GitHub release when package.json has a version that is not released yet.
const { execSync } = require('node:child_process');
const { version } = require('../package.json');

async function main() {
  const { GITHUB_REF, GITHUB_REPOSITORY, GH_TOKEN } = process.env;
  if (version === '0.0.0') return console.log('Version 0.0.0 is for testing. Nothing to publish.');
  if (GITHUB_REF !== 'refs/heads/main') return console.log('Releases are only made from main.');

  const res = await fetch(`https://api.github.com/repos/${GITHUB_REPOSITORY}/releases/tags/v${version}`, {
    headers: { authorization: `Bearer ${GH_TOKEN}` }
  });
  if (res.ok) return console.log(`Version ${version} is already released.`);
  if (res.status !== 404) throw new Error(`Could not check releases: GitHub returned ${res.status}.`);

  execSync('npx electron-builder --win nsis --publish always', { stdio: 'inherit' });
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
