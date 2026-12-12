# Changelog

All notable changes to bookcase. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/) (see *Versioning* in the README).

## [Unreleased]

### Changed

- Version numbers never end in 4: 4, 14, 24… are skipped in the major, minor and patch numbers alike (so the next minor version is 0.15.0). `npm run bump -- major|minor|patch` works out the next version and runs `npm version` with it; `npm version` alone is refused for such a number.

## [0.13.1] - 2026-12-12

### Changed

- New icons for *Books* and *Reports* in the side menu: line drawings (books on a shelf, a report sheet with bars) instead of emoji. They take the text colour, so they follow the light or dark theme and the selected section, and look the same on every device.

## [0.13.0] - 2026-12-12

### Changed

- The book list's languages are tabs at the top instead of headings down the page: one tab per language with its number of books (the language with the most books first, no language last), then *All*. The tabs stay on one row: swipe or scroll it sideways to reach the others, and the chosen tab is always scrolled into view. The list shows the chosen tab, in the chosen order; the choice is remembered on the device. While filtering, each tab counts its matches and a language with none fades.

## [0.12.0] - 2026-12-12

### Changed

- The book list is grouped by the books' language instead of by first letter: a heading per language with its number of books, the language with the most books first, books with no language last; inside each group the chosen order (A–Z by title by default). The letter row at the top is gone. Grouped the same way in the covers view.
- One sign-in a day: after the Google sign-in the server gives a session (`POST /api/session`) that lasts until midnight on your device, at most 24 hours. It is kept on the device, so closing the browser or the installed app no longer signs you out (before, the sign-in lasted about an hour and ended with the tab). *Sign out* still ends it at once.
- New setting `SESSION_SECRET`, which signs the sessions. `deploy/update.sh` adds one to the server's settings file the first time; without it every restart signs the editors out.

## [0.11.0] - 2026-12-12

### Changed

- Book list order: books with the same title are ordered by subtitle (the one without a subtitle first) and then by date added, oldest first. The same applies when the list is sorted by author or year and two books are equal, and to `GET /api/books`.
- Reports: one report at a time, chosen with tabs at the top (Language and year, Publisher, Author, Title); the last one you opened stays chosen.
- Reports show only their chart; the tables are gone. Each bar is a button: tap, hover or focus it (screen readers read it) for its figures. Under each chart, the number of books in total.
- With more than 20 names the publisher, author and title charts show the first 20 and a *Show all* button.

## [0.10.0] - 2026-12-12

### Added

- *Books by author* report: how many books each author has; a book with more authors counts for each of them.
- *Books by title* report: how many books share each title (copies, editions).
- Both have a bar chart and a table, like the publisher report; capitals don't matter. When there are more than 20 names, the chart shows the first 20 and the table all of them (the publisher report too).
- Home-screen icons (PNG, including a maskable one) in the web app manifest, so Chrome on Android installs the page as an app with its own icon. README: how to install it on your phone.

### Fixed

- The application name at the bottom of the menu is "Bookshelv" again. The spelling is intentional: it is the app's name, not a typo, and a test now keeps it.

## [0.9.0] - 2026-12-08

### Added

- *Books by publisher* report: how many books each publisher has (capitals don't matter), most first, with the total; a bar chart above the table.

### Fixed

- In the report charts every bar starts at the same place; a longer name (such as "No year") no longer pushes its bar to the right.

## [0.8.1] - 2026-12-08

### Changed

- The *Books by language and year* report counts every language on its own (capitals don't matter), instead of Chinese against all the others. The chart gives each language its own colour; past eight, the least used share one. Books with no language have their own grey group.

## [0.8.0] - 2026-12-08

### Added

- Reports section in the menu. The first report counts the books per year of publication, split into Chinese (中文) and other languages: a stacked bar chart (hover or tap a bar for its figures) and a table with totals.

### Changed

- The letter index of the whole catalogue stays on one row; when the letters don't fit, swipe it sideways.

## [0.7.2] - 2026-12-08

### Fixed

- Filtering by ISBN finds a book from its ISBN-10 too, and from an ISBN typed with hyphens, in the filter box as well as in the ISBN filter.
- `GET /api/books` treats an empty `yearFrom` or `yearTo` as no filter; it was read as the year 0, which hid the books without a year.
- The cover notes in the form say the picture *will be* saved with the book (it is saved when you press Save).
- Italian filter labels: "Dall'anno", "Fino all'anno", "Ordine".
- The application name at the bottom of the menu reads "Bookshelf" (was "Bookshelv").
- README: *Add a book* is the + button in the top bar, not a menu item.

## [0.7.1] - 2026-12-08

### Changed

- The book list shows the edition too, after the publisher.

## [0.7.0] - 2026-12-08

### Changed

- The book list shows the subtitle, in italics under the title; the author moved above the title, so title and subtitle read together.

## [0.6.1] - 2026-12-08

### Fixed

- The publisher, edition and language suggestions now work on phones and in the Android app: while you type, a list under the field shows the values in use that contain the text (those starting with it first); tap one, or use the arrows and Enter, to pick it, or keep typing for a new value.

## [0.6.0] - 2026-12-08

### Added

- Publisher, Edition and Language in the book form offer the values already in use; a new value can still be typed.

### Changed

- "Add a book" is a + button in the top bar instead of a menu item.
- Publisher, edition and language values that differ only in capitals are the same value: a book is saved with the spelling already in the catalogue.

## [0.5.2] - 2026-12-07

### Changed

- WyxLab logos: a set in `public/brand/` (wordmark for light and dark
  backgrounds, WL mark, white and navy app icons, favicon). The app icon is
  now the navy WL icon and the browser tab shows the WyxLab favicon.
- The menu header shows only the icon and 闲人书屋 (no "My library" line).
- The bottom of the menu shows the WyxLab logo, the application name
  (Bookshelv) and the version on one row.

## [0.5.1] - 2026-12-07

### Changed

- The filter box, the filters button and the list/covers button share one
  row; the book count is a badge at the end of the box ("2/120" while
  filtering). The list/covers switch is one button.
- The filters card floats over the list and closes on a tap outside it (that
  tap doesn't open a book) or Esc.

## [0.5.0] - 2026-12-07

### Changed

- The app is called **闲人书屋**: browser tab, top bar on the books screen,
  menu and installed-app name.
- The books screen is now one list, the whole catalogue: the *Search* and
  *All books* tabs and the paged search are gone. A slim filter box above the
  list narrows it as you type; its sliders button opens the other filters and
  the order.

## [0.4.0] - 2026-12-07

### Added

- **📷** next to ISBN in the add/edit form: scan the book's barcode with the
  camera to fill in the ISBN and look it up.
- **Volumes**: how many volumes a book comes in (default 1), in the form and
  the details, and in the lists when more than one. `volumes` in the API;
  the database gets the new column on the next update (existing books: 1).

### Changed

- The language choice (🌐) moved from the ☰ menu to the top bar, next to the
  signed-in editor's initial.
- **Server** (the API address setting) is in the menu only for signed-in
  editors in the browser; the Android app still always shows it.
- On phones, *Look up online* moves below the ISBN field so all 13 digits
  stay visible.

## [0.3.0] - 2026-12-07

### Added

- Deployment to a small Linux server (`deploy/`): one-time setup (Node.js,
  PostgreSQL, Caddy with automatic HTTPS, swap, daily database backups),
  updates with automatic rollback, a systemd service, and `deploy.ps1` to run
  them from Windows over SSH (or a few commands run on the server itself).
- `HOST` setting to choose the address the server listens on (e.g. `127.0.0.1`
  behind a reverse proxy).

## [0.2.0] - 2026-12-07

### Added

- Page in English (now the default), Italian and Simplified Chinese, chosen
  from the menu (🌐) and remembered on the device.
- `GET /api/isbn/:isbn?lang=` names the book's language in the page's
  language.

### Changed

- The ISBN lookup names languages in English by default (was Italian).

### Fixed

- The search button no longer wraps onto two lines with longer labels.

## [0.1.0] - 2026-12-07

First tracked version.

### Added

- Book catalogue API (Node.js, Express, PostgreSQL): add, read, change and
  delete books; search and filter by text, title, author, publisher, genre,
  language, location, ISBN and year, with sorting and paging.
- ISBN-10 and ISBN-13 checked and stored as ISBN-13, one book per ISBN.
- Google sign-in: anyone can read; only the accounts in `ALLOWED_EMAILS` can
  add, change or delete books.
- ISBN lookup online (Open Library and Google Books) to fill in a book's details.
- Book covers: upload a photo (shrunk before upload) or use the cover found by
  the lookup; stored in the database.
- Web page (Italian), also packaged as an Android app with Capacitor: ☰ side
  menu, search with filters, *Tutti i libri* as a list or a cover grid with a
  letter index, book details, add and edit form.
- Editing controls appear only while an allowed account is signed in, and
  disappear when the sign-in expires.
- Minimal white style with dark mode.
- Version shown at the bottom of the menu.

[Unreleased]: https://github.com/wyxlab/bookcase/compare/v0.13.1...HEAD
[0.13.1]: https://github.com/wyxlab/bookcase/compare/v0.13.0...v0.13.1
[0.13.0]: https://github.com/wyxlab/bookcase/compare/v0.12.0...v0.13.0
[0.12.0]: https://github.com/wyxlab/bookcase/compare/v0.11.0...v0.12.0
[0.11.0]: https://github.com/wyxlab/bookcase/compare/v0.10.0...v0.11.0
[0.10.0]: https://github.com/wyxlab/bookcase/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/wyxlab/bookcase/compare/v0.8.1...v0.9.0
[0.8.1]: https://github.com/wyxlab/bookcase/compare/v0.8.0...v0.8.1
[0.8.0]: https://github.com/wyxlab/bookcase/compare/v0.7.2...v0.8.0
[0.7.2]: https://github.com/wyxlab/bookcase/compare/v0.7.1...v0.7.2
[0.7.1]: https://github.com/wyxlab/bookcase/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/wyxlab/bookcase/compare/v0.6.1...v0.7.0
[0.6.1]: https://github.com/wyxlab/bookcase/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/wyxlab/bookcase/compare/v0.5.2...v0.6.0
[0.5.2]: https://github.com/wyxlab/bookcase/compare/v0.5.1...v0.5.2
[0.5.1]: https://github.com/wyxlab/bookcase/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/wyxlab/bookcase/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/wyxlab/bookcase/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/wyxlab/bookcase/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/wyxlab/bookcase/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/wyxlab/bookcase/releases/tag/v0.1.0
