// Raises the version by one step, skipping every number that ends in 4 (rule in
// CLAUDE.md): 0.13.3 -> 0.13.5 with patch, 0.13.1 -> 0.15.0 with minor, and
// 3.x.y -> 5.0.0 with major. Then runs `npm version <new version>` with any
// further arguments, e.g.
//   npm run bump -- minor
//   npm run bump -- patch --no-git-tag-version
// --dry-run only prints the new version; --from <x.y.z> starts from that
// version instead of the one in package.json.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const LEVELS = ['major', 'minor', 'patch'];

/** True when a part of the version (major, minor or patch) ends in 4. */
const endsInFour = (n) => n % 10 === 4;

function nextVersion(current, level) {
  const at = LEVELS.indexOf(level);
  if (at < 0) throw new Error(`Use major, minor or patch, not "${level}".`);
  const parts = current.split('-')[0].split('.').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n) || n < 0)) throw new Error(`Not a version: "${current}".`);
  parts[at] += 1;
  while (endsInFour(parts[at])) parts[at] += 1;
  for (let i = at + 1; i < 3; i++) parts[i] = 0;
  return parts.join('.');
}

const args = process.argv.slice(2);
const level = args.shift();
const take = (flag) => {
  const i = args.indexOf(flag);
  if (i < 0) return undefined;
  const [, value] = args.splice(i, 2);
  return value;
};
const dryRun = args.includes('--dry-run') && args.splice(args.indexOf('--dry-run'), 1);
const from = take('--from') ?? JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

try {
  const version = nextVersion(from, level);
  if (dryRun) {
    console.log(version);
  } else {
    console.log(`${from} -> ${version}`);
    execFileSync('npm', ['version', version, ...args], { stdio: 'inherit', shell: process.platform === 'win32' });
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
