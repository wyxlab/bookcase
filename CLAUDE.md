# Rules for this project

## Version numbers never end in 4

- No part of the version (major, minor or patch) may end in the digit 4: 4, 14, 24, 104… are skipped.
  Examples: 0.13.3 → 0.13.5 (patch), 0.13.1 → 0.15.0 (minor), 3.2.1 → 5.0.0 (major), 0.23.0 → 0.25.0.
- Always raise the version with `npm run bump -- major|minor|patch` (add `--no-git-tag-version` to skip the commit and tag):
  it skips those numbers, then runs `npm version`. Never use `npm version minor` and the like, which do not skip.
- `scripts/sync-version.mjs` refuses such a version and `tests/version-rule.test.ts` fails on one.

## The application's name is "Bookshelv" — unchangeable

- The application is named **Bookshelv** (it shows at the bottom of the side menu, next to the WyxLab logo).
- The spelling is intentional. It is **not** a typo of "Bookshelf".
- Never change it, in any file, as part of any correction, spell-check, text fix, rename or cleanup, whoever or whatever suggests it.
- `tests/app-name.test.ts` fails if the name in `public/index.html` is anything else.
