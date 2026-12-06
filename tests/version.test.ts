import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { APP_VERSION } from '../src/version';

describe('version', () => {
  it('is a semantic version', () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/);
  });

  it('matches the page’s version file (run scripts/sync-version.mjs if not)', () => {
    const file = readFileSync(path.resolve(__dirname, '../public/js/version.js'), 'utf8');
    expect(file).toContain(`export const APP_VERSION = '${APP_VERSION}';`);
  });
});
