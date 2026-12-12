# bookcase

Qualcosa per tracciare i miei libri: a small web app to catalogue the books on
my shelves. Its name on the page and as an installed app is **闲人书屋**
(the same in every language).

- **Backend**: Node.js + Express 5 + PostgreSQL, a JSON API under `/api`.
- **Frontend**: a plain HTML/CSS/JS page in `public/` (no build step), served by
  the backend, and wrappable as an Android app with Capacitor.

## Requirements

- Node.js 20 or later
- PostgreSQL (tested against 19)

## Setup

1. Create a database user and database (in `psql` as the `postgres` user):

   ```sql
   CREATE ROLE bookcase LOGIN PASSWORD 'choose-a-password';
   CREATE DATABASE bookcase OWNER bookcase;
   ```

2. Copy `.env.example` to `.env` and fill in the database settings (either
   `DATABASE_URL`, or `DATABASE_HOST`/`PORT`/`NAME`/`USER`/`PASSWORD`), plus
   `GOOGLE_CLIENT_ID` and `ALLOWED_EMAILS` (see [Sign-in](#sign-in-and-permissions)).
   `PORT` (default 3000) and `HOST` (default: every network interface; set
   `127.0.0.1` behind a reverse proxy) choose where the server listens.
3. Install dependencies, create the tables, and start:

   ```sh
   npm install
   npm run migrate
   npm run dev        # development, restarts on change
   # or: npm run build && npm start
   ```

4. Open http://localhost:3000.

| Script | What it does |
| --- | --- |
| `npm run dev` | Runs the server from TypeScript, reloading on changes |
| `npm run build` / `npm start` | Compiles to `dist/` / runs the compiled server |
| `npm run migrate` | Applies new `migrations/*.sql` files |
| `npm test` | Runs the tests (see below) |
| `npm run typecheck` | Type-checks the server code and the tests |
| `npm run lint` | ESLint |

## Sign-in and permissions

- **Reading is public**: anyone can list, search and open books, without signing in.
- **Changes need a Google sign-in** from an account listed in `ALLOWED_EMAILS`:
  adding (the **+** button in the top bar), editing and deleting. Those
  controls appear only while one of those accounts is signed in, and disappear
  by themselves the moment the sign-in expires (at midnight). The server
  checks every change itself, so hiding them is not the protection.
- **One sign-in a day**: the sign-in lasts until midnight on your device,
  even if you close the browser or the app; the first time you open it the
  next day, sign in again.

How it works: the page signs in with Google Identity Services and gets a Google
ID token. The server verifies it with Google's library (signature, expiry, that
it was issued for our client ID, verified email), checks the email against
`ALLOWED_EMAILS` and answers with its own session token (`POST /api/session`),
valid until the next midnight on the device and never more than 24 hours. The
page keeps it on the device and sends it as `Authorization: Bearer <token>` on
changes. The session is signed with `SESSION_SECRET` (`openssl rand -hex 32`;
`deploy/update.sh` adds one to the server's settings); without it every
restart signs you out. The allowlist is checked on every change, so removing an
email from `ALLOWED_EMAILS` (and restarting) takes effect at once. *Sign out*
forgets the session on that device.

To turn it on, create the OAuth client once:

1. In [Google Cloud Console](https://console.cloud.google.com/) create (or pick) a
   project, then **APIs & Services → OAuth consent screen**: user type
   *External*; while it is in *Testing*, add the allowed accounts as test users.
2. **APIs & Services → Credentials → Create credentials → OAuth client ID**, type
   *Web application*. Under **Authorized JavaScript origins** add every address
   the page is opened from, e.g. `http://localhost:3000` (no path, no trailing slash).
3. Put the client ID in `.env` as `GOOGLE_CLIENT_ID` and restart the server.

Without `GOOGLE_CLIENT_ID` the server still runs: everyone can read, and every
change is refused with `503 auth_not_configured`.

## API

All bodies are JSON. Errors look like
`{ "error": { "code": "validation_error", "message": "...", "details": [{ "path": "isbn", "message": "..." }] } }`.

| Method | Path | Who | Description |
| --- | --- | --- | --- |
| `GET` | `/api/books` | anyone | Search and filter books (query parameters below) |
| `GET` | `/api/books/choices` | anyone | Publishers, editions and languages in use, one spelling each (case ignored); `?except=<id>` leaves one book out |
| `GET` | `/api/books/:id` | anyone | One book, or `404` |
| `POST` | `/api/books` | editor | Insert a book. `201` with the book; `409` if the ISBN already exists |
| `PATCH` | `/api/books/:id` | editor | Change any subset of fields; `null` clears a field |
| `DELETE` | `/api/books/:id` | editor | Remove a book. `204`, or `404` if it does not exist |
| `GET` | `/api/me` | signed in | `{ email, name, picture, canEdit }` for the token sent |
| `POST` | `/api/session` | Google sign-in of an editor | Trades a Google ID token for a session token: `{ endsAt }` (ISO date, normally the next midnight on the device; at most 24 hours ahead) → `201 { token, expiresAt, user }`. A session token is not accepted here: a new day needs a new Google sign-in |
| `GET` | `/api/config` | anyone | `{ googleClientId, version }`: the page's sign-in button and the server's version |
| `GET` | `/api/books/:id/cover` | anyone | The cover picture (JPEG, PNG or WebP), or `404` |
| `PUT` | `/api/books/:id/cover` | editor | Set the cover: send the image itself (`Content-Type: image/jpeg`, `image/png` or `image/webp`, max 2 MB) or JSON `{ "url": ... }` with a cover link from the ISBN lookup. Answers with the book |
| `DELETE` | `/api/books/:id/cover` | editor | Remove the cover. `204` |
| `GET` | `/api/isbn/:isbn` | editor | Book details found online for an ISBN (below); `404` if unknown. `?lang=en` (default), `it` or `zh-CN` names the book's language in that language |
| `GET` | `/api/health` | anyone | `200` if the database is reachable, `503` if not |

"Editor" means `Authorization: Bearer <session token>` (or a Google ID token) of
an account in `ALLOWED_EMAILS`. Without a token: `401 sign_in_required`; expired or invalid
token: `401 invalid_token`; another account: `403 not_allowed`.

### ISBN lookup and covers

`GET /api/isbn/:isbn` asks two free public services at the same time and merges
their answers (Open Library first, Google Books fills the gaps):

- [Open Library](https://openlibrary.org/developers/api) (Internet Archive):
  no key needed; good for covers, page counts and publishers.
- [Google Books](https://developers.google.com/books): adds language and
  subtitle. **Without an API key, Google Books usually refuses** (all keyless
  callers share one small daily quota), and then only Open Library answers. To
  fix that, create a free key in the same Google Cloud project (**APIs &
  Services → Library → Books API → Enable**, then **Credentials → Create
  credentials → API key**, restricted to the Books API) and set
  `GOOGLE_BOOKS_API_KEY` in `.env`.

The answer looks like
`{ "isbn", "title", "subtitle", "authors", "publisher", "publicationYear", "pageCount", "language", "coverUrl", "sources" }`.
Only editors can call it, so the server is not an open relay to those services.

Covers are stored in PostgreSQL (table `book_covers`, apart from `books` so
lists never load images) and served with long cache times; `coverUrl` changes
whenever the picture does. The server checks the image bytes itself (only
JPEG, PNG and WebP, at most 2 MB), and downloads covers by URL only from the
lookup services' image hosts (`covers.openlibrary.org`, `archive.org`,
`books.google.com`, `books.googleusercontent.com`), so it cannot be used to
fetch other addresses.

### Book fields

| Field | Type | Notes |
| --- | --- | --- |
| `title` | string | Required |
| `subtitle`, `publisher`, `edition`, `language`, `genre`, `location`, `notes` | string or null | `location` is where the book sits, e.g. "Soggiorno, scaffale 3" |
| `authors` | string[] | Defaults to `[]` |
| `isbn` | string or null | ISBN-10 or ISBN-13, hyphens allowed; checked and stored as ISBN-13, unique |
| `publicationYear`, `pageCount` | integer or null | |
| `volumes` | integer | How many volumes (books) it comes in, 1–1000; defaults to 1 and can't be cleared |
| `id`, `createdAt`, `updatedAt` | | Set by the server |
| `coverUrl` | string or null | Set by the server: path of the cover picture, e.g. `/api/books/7/cover?v=1765...` (relative to the API server) |

### Filters for `GET /api/books`

| Parameter | Matches |
| --- | --- |
| `q` | Free text in title, subtitle, authors, publisher and notes |
| `title`, `author`, `publisher`, `genre`, `language`, `location` | Case-insensitive "contains" |
| `isbn` | A full ISBN (either form) exactly, or a prefix |
| `yearFrom`, `yearTo` | Publication year range, inclusive |
| `sort` | `title` (default), `author`, `year`, `createdAt` |
| `order` | `asc` (default) or `desc` |
| `limit`, `offset` | Paging; `limit` 1–100, default 20 |

The response is `{ "items": [...], "total": 42, "limit": 20, "offset": 0 }`.
Unknown parameters are rejected with `400`, so typos don't silently return everything.

Example:

```sh
curl "http://localhost:3000/api/books?author=calvino&sort=year"
curl -X POST http://localhost:3000/api/books -H "Content-Type: application/json" \
  -H "Authorization: Bearer <Google ID token>" \
  -d '{"title":"Il barone rampante","authors":["Italo Calvino"],"isbn":"88-04-36754-7","publicationYear":1957}'
```

## Frontend

`public/` holds the whole web app, in a minimal white style (light surfaces,
one blue accent, serif titles; light and dark mode follow the system). The
colours are CSS variables at the top of `public/css/app.css`. It works as a
normal web page at http://localhost:3000 and is laid out for phone screens too.

**Languages**: English (default), Italian and Simplified Chinese, picked with
the 🌐 button in the top bar (next to the signed-in editor's initial) and
remembered on the device. See
[Translations](#translations).

- **☰ menu** (top left, slides in like in phone apps): the **Books** section,
  **Sign in** / **Sign out**, the **Server** address (editors only in the
  browser; always in the Android app), and the version. Top right: **+**
  (*Add a book*, editors only), the language (🌐) and a signed-in editor's
  initial.
- **Books** (everyone), titled 闲人书屋 in the top bar:
  - The page opens on the catalogue with a **tab per language** at the top
    (capitals don't matter; the language with the most books first, books with
    no language last, then **All**), each with its number of books, on one
    row that scrolls sideways when they don't fit. The list
    shows the chosen tab, A–Z by title, as a list or a grid of covers; books
    without a cover get a coloured placeholder. The chosen tab is remembered.
  - One row above it holds three controls, all 36 px tall:
    - the **filter box**, which narrows the list as you type (title, subtitle,
      authors, publisher, genre, location, notes, ISBN in either form, with
      or without hyphens; accents and case
      don't matter, and every word typed must match), with the count as a
      badge at its end ("120", or "2/120" while filtering);
    - the **sliders** button: a card with more filters (author, genre,
      language, location, publisher, ISBN, years) and the order (title,
      author, year, date added). It floats over the list and closes on a tap
      outside it or Esc; a dot on the button shows when any of them is set;
    - the **list/covers** button, showing the view it switches to (the choice
      is remembered on the device).

    Filtering happens on the device, so it's instant.
  - Tapping a book shows all its details.
- **Sign in**: Google sign-in. For an allowed account, the **+** button
  (*Add a book*) appears in the top bar, and the book details get **Edit** and **Delete**
  (with a confirmation in the page).
- **Add / Edit**:
  - **Look up online** next to ISBN fills the empty fields from Open Library
    and Google Books (fields you already typed are left alone) and offers
    the cover it found. The book's language comes back named in the page's
    language ("Italian", "italiano", "意大利语").
  - **📷** next to ISBN scans the barcode on the back of the book with the
    camera, fills in the ISBN and looks it up. It reads book barcodes only
    (EAN-13 starting with 978 or 979) and needs HTTPS (or localhost); the
    button is hidden where the page can't use a camera. It uses the
    browser's own barcode reader where there is one (Chrome on Android) and
    otherwise [ZXing](https://github.com/zxing-js/library), served from
    `public/vendor/zxing/` (copied there by `npm run vendor` after updating
    `@zxing/library`).
  - **Cover**: *Choose photo* picks a picture (on a phone, the camera too);
    it is shrunk to at most 1200 px as JPEG before upload. *Use the cover
    found* takes the cover from the lookup; *Remove photo* removes it. The
    picture is saved together with the book.
- Covers show as thumbnails in the lists and large in the details.

The page calls the API on the server it came from. To point it at another
server, sign in and use **Server** in the menu (saved in the browser), or change the default in
`public/js/config.js`.

### Translations

All the page's texts are in [`public/js/i18n.js`](public/js/i18n.js), one
block per language (`en`, `it`, `zh-CN`) with the same keys. `index.html` holds
the English text and marks what to translate with `data-i18n="key"` (text) and
`data-i18n-attr="placeholder:key, aria-label:key"` (attributes); the script
uses `t('key', { name: value })`. A missing translation falls back to English.
`npm test` checks that every language has every key, with the same
`{placeholders}`, and that every key the page uses exists.

To add a language: add a block to `MESSAGES` and an entry to `LOCALES` in
`i18n.js`, and its code to `DISPLAY_LANGUAGES` in `src/books/isbn-lookup.ts`.

Not translated: the server's own error messages (the page shows its own text
for each error code, but form-validation details such as "Too big" come from
the server in English) and book data itself (titles, genres, the language
field as you typed it).

## On your Android phone (installed from Chrome)

The simplest way to have the catalogue as an app on your own phone: install the
web page from Chrome. Nothing goes through the Play Store, so only the phones
you install it on have it. It opens full screen with its own icon, Google
sign-in works (it is Chrome underneath), and every new version on the server
reaches the phone by itself.

1. On the phone, open `https://<your address>` in **Chrome**.
2. Menu **⋮** → **Add to home screen** (or **Install app**) → **Install**.
3. Open **闲人书屋** from the home screen and sign in once with Google.

To remove it, long-press the icon → **Uninstall**. After a server update, close
and reopen the app (or pull down to reload) to get the new version.

## Android app (Capacitor)

The same `public/` folder is packaged as an Android app with
[Capacitor](https://capacitorjs.com/). The app contains only the frontend; the
books stay in PostgreSQL behind your server, so the phone has to reach that
server (for example on the same Wi-Fi: `http://<your-PC-IP>:3000`).

Requires Android Studio (with the Android SDK).

```sh
npm install
npm run android:add     # first time only: creates the android/ project
npm run android:sync    # after every change in public/
npm run android:open    # opens Android Studio; Run ▶ on a device or emulator
```

Then, in the app, tap ⚙ and enter the server address. To ship the address
inside the app instead, set `apiBaseUrl` in `public/js/config.js` before
`android:sync`.

Notes:

- **Sign-in does not work in the Android app yet.** Google refuses its sign-in
  page inside an app's WebView, so the app is read-only for now (it says so
  when you tap *Sign in*); use the browser to add, edit or delete books. Enabling
  it needs a native Google sign-in plugin plus an *Android* OAuth client ID
  (added to `GOOGLE_CLIENT_ID` after the web one). The server already accepts
  those tokens.
- `capacitor.config.json` serves the app from `http://localhost` and allows
  plain-HTTP requests, so a home server without HTTPS works. The server's
  `CORS_ORIGINS` must include `http://localhost` (it does by default).
- The barcode scanner (📷) needs the camera permission: add
  `<uses-permission android:name="android.permission.CAMERA" />` to
  `android/app/src/main/AndroidManifest.xml`. Android asks the first time.
- If requests still fail on the device, add
  `android:usesCleartextTraffic="true"` to the `<application>` tag in
  `android/app/src/main/AndroidManifest.xml`, and check that Windows Firewall
  lets port 3000 in.

## Deploying to a server

`deploy/` puts the app on a small Linux server (Ubuntu 22.04 or 24.04,
e.g. an Azure B1s with 1 GB of RAM) behind HTTPS, driven from Windows with
[`deploy/deploy.ps1`](deploy/deploy.ps1) over SSH:

- [`setup.sh`](deploy/setup.sh), once: a 2 GB swap file, Node.js 24,
  PostgreSQL, [Caddy](https://caddyserver.com/) (gets and renews the HTTPS
  certificate from Let's Encrypt by itself), a `bookcase` system user, the
  database with a random password, the settings file
  `/etc/bookcase/bookcase.env` (readable only by root and the app), and a daily
  database backup in `/var/backups/bookcase`, kept 14 days.
- [`update.sh`](deploy/update.sh), on every deploy: unpacks the version into
  `/opt/bookcase/releases/`, installs and builds it, updates the database,
  switches `/opt/bookcase/current` to it and restarts the service
  ([`bookcase.service`](deploy/bookcase.service)). If the new version doesn't
  answer, the previous one is put back. The last 3 versions are kept.
- The app listens only on `127.0.0.1:3000`; Caddy serves it on ports 80 and 443.

### First time

1. Create the VM: Ubuntu Server 24.04 (or 22.04), SSH key login (keep the `.pem` file),
   inbound ports **22, 80 and 443** open. Give its public IP a DNS name (Azure:
   *Public IP address → Configuration → DNS name label*), e.g.
   `bookcase-me.italynorth.cloudapp.azure.com`, or point your own domain at it.
2. Prepare the server. It asks for the web address, `GOOGLE_CLIENT_ID`,
   `ALLOWED_EMAILS` and (optional) `GOOGLE_BOOKS_API_KEY`:

   ```powershell
   .\deploy\deploy.ps1 -Server bookcase-me.italynorth.cloudapp.azure.com -Key $HOME\Downloads\bookcase_key.pem -Setup
   ```

   (Add `-User name` if the VM's user isn't `azureuser`.)
3. Deploy the app. Without `-Ref` it deploys the latest version tag (0.3.0 or
   later; older versions predate these scripts):

   ```powershell
   .\deploy\deploy.ps1 -Server bookcase-me.italynorth.cloudapp.azure.com -Key $HOME\Downloads\bookcase_key.pem
   ```

4. In Google Cloud Console, add `https://bookcase-me.italynorth.cloudapp.azure.com`
   to the OAuth client's **Authorized JavaScript origins** (otherwise sign-in
   fails there). You can also restrict the Books API key to the server's IP
   address (**Application restrictions → IP addresses**).
5. Open `https://<your address>`. The first visit may take a few seconds while
   Caddy gets the certificate.

If `ssh` refuses the key because its permissions are too open, run once:
`icacls <key.pem> /inheritance:r /grant:r "$($env:USERNAME):R"`.

### From the server itself (e.g. PuTTY)

The repository is public, so the server can also fetch a released version from
GitHub by itself, without `deploy.ps1`.

- Setup, once: copy `deploy/setup.sh` to the server, e.g.
  `pscp -i <key.ppk> deploy\setup.sh azureuser@<address>:/tmp/setup.sh`, then
  on the server run `sudo bash /tmp/setup.sh`.
- Install or update a version (set `V` to the version to install):

  ```sh
  V=v0.3.0
  rm -rf /tmp/bookcase-src && git clone --quiet --depth 1 --branch $V https://github.com/wyxlab/bookcase /tmp/bookcase-src
  git -C /tmp/bookcase-src archive --format=tar.gz -o /tmp/bookcase-$V.tar.gz HEAD
  sudo bash /tmp/bookcase-src/deploy/update.sh /tmp/bookcase-$V.tar.gz $V; rm -rf /tmp/bookcase-src
  ```

  The version has to be on GitHub first (`git push --follow-tags`).

### Afterwards

- **New version**: commit, release it (see [Versioning](#versioning):
  `npm version minor`, `git push --follow-tags`), then run `deploy.ps1` again
  without `-Ref`, or the commands above on the server. Only committed code is deployed (`git archive`).
- **Backups**: `deploy.ps1 ... -Backup` downloads the newest daily dump to
  `$HOME\bookcase-backups`. Backups on the VM don't survive losing the VM, so
  download one now and then. Restore on the server with
  `sudo -u postgres pg_restore --clean -d bookcase <file>.dump`.
- **Logs and status** (on the server, `ssh -i <key.pem> azureuser@<address>`):
  `journalctl -u bookcase -f`, `systemctl status bookcase`,
  `journalctl -u caddy`.
- **Settings**: edit `/etc/bookcase/bookcase.env` with `sudo nano`, then
  `sudo systemctl restart bookcase`. Re-running `-Setup` keeps the existing
  settings and only repeats the rest.

## Tests

`npm test` runs the unit and HTTP tests (including sign-in and permission
checks, with a fake token verifier), which need no database. The PostgreSQL
integration tests run too when `.env` has `TEST_DATABASE_NAME` (same server and
user as the app) or `TEST_DATABASE_URL`. They create the tables if needed and
**empty the `books` table on every run**, so use a database whose data you
don't need.

## Versioning

Versions follow [Semantic Versioning](https://semver.org/), `MAJOR.MINOR.PATCH`:

| Change | Bump | Example |
| --- | --- | --- |
| Bug fix, style tweak, text change | PATCH | 0.1.0 → 0.1.1 |
| New feature that keeps the API and the data compatible | MINOR | 0.1.1 → 0.2.0 |
| Change that breaks the API, or needs a manual step to upgrade | MAJOR | 0.9.0 → 1.0.0 |

**No part of the version ever ends in 4**: 4, 14, 24… are skipped, so a
patch after 0.13.3 is 0.13.5, a minor after 0.13.1 is 0.15.0, and a major
after 3.x is 5.0.0. `npm run bump` does the skipping.

While the version starts with `0.`, the app is still taking shape; go to
`1.0.0` when it is in everyday use (for example on the phone). A new database
migration is a MINOR change when `npm run migrate` applies it by itself.

- **One version for everything**: the `version` in `package.json`. The server
  reports it in `GET /api/config`; the page carries its own copy in
  `public/js/version.js` (generated, don't edit it), so the Android app knows
  which version it was built from. The bottom of the ☰ menu shows
  *Version 0.1.0*, plus *server x.y.z* if the server's version differs.
- **Every change** goes in [`CHANGELOG.md`](CHANGELOG.md) under *Unreleased*
  as you make it (Added / Changed / Fixed / Removed).
- **To release**, with everything committed: move the *Unreleased* notes under
  a new version heading with today's date, then run

  ```sh
  npm run bump -- minor     # or patch / major; skips numbers ending in 4
  git push --follow-tags
  ```

  `npm run bump` works out the next version and passes it to `npm version`,
  which sets the version in `package.json`, regenerates
  `public/js/version.js` (and the Android `versionName`/`versionCode` once
  `android/` exists), commits, and tags the commit `v0.2.0`.
- If you change `version` in `package.json` by hand, run
  `node scripts/sync-version.mjs` (`npm test` fails until you do).

## Project layout

```
deploy/              server setup (setup.sh), updates (update.sh), systemd service,
                     and deploy.ps1 to run them from Windows over SSH
migrations/          SQL migrations, applied in name order
public/              web frontend (also the Android app's content)
public/brand/        WyxLab logos (SVG): wordmark (light, dark), WL mark, app icons
                     (white, navy), favicon; public/icons/icon.svg is the navy icon
public/vendor/       browser libraries copied from node_modules (npm run vendor)
scripts/             sync-version.mjs (copies the version to the page and Android),
                     bump.mjs (next version, skipping numbers ending in 4),
                     copy-vendor.mjs (fills public/vendor)
src/
  server.ts          entry point: env, DB pool, HTTP server
  version.ts         the app version, read from package.json
  app.ts             Express app: API routes, static frontend, errors
  auth/              Google ID token verification, editor allowlist
  books/             schema/validation, repository (SQL), routes, ISBN helpers,
                     ISBN lookup (isbn-lookup.ts), cover checks and downloads (cover.ts)
  config/env.ts      environment variables
  db/                connection pool and migration runner
  http/              errors, CORS and error middleware
tests/
```
