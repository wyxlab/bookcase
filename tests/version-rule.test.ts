import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// No part of the version (major, minor or patch) ever ends in 4 (see CLAUDE.md).
const root = path.resolve(__dirname, '..');
const endsInFour = (version: string) => version.split('.').some((part) => Number(part) % 10 === 4);
const bump = (from: string, level: string) =>
  execFileSync(process.execPath, [path.join(root, 'scripts/bump.mjs'), level, '--from', from, '--dry-run'], { encoding: 'utf8' }).trim();

describe('version numbers', () => {
  it('the current version has no part ending in 4', () => {
    const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as { version: string };
    expect(endsInFour(version)).toBe(false);
  });

  it.each([
    ['0.13.1', 'patch', '0.13.2'],
    ['0.13.3', 'patch', '0.13.5'],
    ['0.13.13', 'patch', '0.13.15'],
    ['0.13.1', 'minor', '0.15.0'],
    ['0.23.9', 'minor', '0.25.0'],
    ['0.15.2', 'minor', '0.16.0'],
    ['3.2.1', 'major', '5.0.0'],
    ['13.0.0', 'major', '15.0.0'],
  ])('bump from %s (%s) gives %s', (from, level, expected) => {
    expect(bump(from, level)).toBe(expected);
  });
});
