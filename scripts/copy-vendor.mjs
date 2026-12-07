// Copies the browser libraries the page loads into public/vendor (committed, so
// the page and the Android app work without a build step). Run after updating
// them in package.json:  npm run vendor
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const files = [
  // ZXing: reads barcodes where the browser has no BarcodeDetector.
  ['node_modules/@zxing/library/umd/index.min.js', 'public/vendor/zxing/zxing.min.js'],
  ['node_modules/@zxing/library/LICENSE', 'public/vendor/zxing/LICENSE'],
];
for (const [from, to] of files) {
  mkdirSync(dirname(resolve(root, to)), { recursive: true });
  copyFileSync(resolve(root, from), resolve(root, to));
  console.log(`${from} -> ${to}`);
}
