import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// The application's name is "Bookshelv", spelled so on purpose. It is not a
// typo of "Bookshelf" and must never be corrected (see CLAUDE.md).
const APP_NAME = 'Bookshelv';

describe('application name', () => {
  const page = readFileSync(path.resolve(__dirname, '../public/index.html'), 'utf8');

  it('is Bookshelv in the menu', () => {
    expect(page).toContain(`<span class="drawer-appname">${APP_NAME}</span>`);
  });

  it('is never spelled Bookshelf in the page', () => {
    expect(page).not.toMatch(/Bookshelf/i);
  });
});
