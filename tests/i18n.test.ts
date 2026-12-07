import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- plain JavaScript module of the web page
import { DEFAULT_LOCALE, LOCALES, MESSAGES, t } from '../public/js/i18n.js';

const messages = MESSAGES as Record<string, Record<string, unknown>>;

describe('page translations', () => {
  it('defaults to English', () => {
    expect(DEFAULT_LOCALE).toBe('en');
    expect(t('nav.books')).toBe('Books');
    expect(t('all.count', { n: 1 })).toBe('1 book in the library');
    expect(t('filter.count', { n: 2, total: 5 })).toBe('2 of 5 books');
    expect(t('lookup.foundOn', { sources: 'Open Library' })).toBe('Found on Open Library.');
  });

  it('has every key in every language', () => {
    const english = Object.keys(messages.en).sort();
    for (const { code } of LOCALES as { code: string }[]) {
      expect(Object.keys(messages[code]).sort(), code).toEqual(english);
    }
  });

  it('keeps the same {placeholders} in every language', () => {
    const names = (text: unknown) => (typeof text === 'string' ? [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort() : []);
    for (const [key, english] of Object.entries(messages.en)) {
      for (const { code } of LOCALES as { code: string }[]) {
        expect(names(messages[code][key]), `${code} ${key}`).toEqual(names(english));
      }
    }
  });

  it('translates every key used in index.html and app.js', () => {
    const html = readFileSync(path.resolve(__dirname, '../public/index.html'), 'utf8');
    const js = readFileSync(path.resolve(__dirname, '../public/js/app.js'), 'utf8');
    const used = [
      ...[...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]),
      ...[...html.matchAll(/data-i18n-attr="([^"]+)"/g)].flatMap((m) => m[1].split(',').map((p) => p.split(':')[1].trim())),
      ...[...js.matchAll(/\bt\('([\w.]+)'/g)].map((m) => m[1]),
    ];
    expect(used.length).toBeGreaterThan(50);
    expect(used.filter((key) => !(key in messages.en))).toEqual([]);
  });
});
