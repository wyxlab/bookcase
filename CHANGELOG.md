# Changelog

All notable changes to bookcase. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/) (see *Versioning* in the README).

## [Unreleased]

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

[Unreleased]: https://github.com/wyxlab/bookcase/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/wyxlab/bookcase/releases/tag/v0.1.0
