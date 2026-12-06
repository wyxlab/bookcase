import { readFileSync } from 'node:fs';
import path from 'node:path';

/** The app's version, from package.json (the single source; see CHANGELOG.md). */
export const APP_VERSION: string = JSON.parse(
  readFileSync(path.resolve(__dirname, '../package.json'), 'utf8'),
).version;
