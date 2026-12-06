-- Bibliographic ("anagraphic") data for each book on the shelves.
CREATE TABLE books (
  id               integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title            text        NOT NULL CHECK (btrim(title) <> ''),
  subtitle         text,
  authors          text[]      NOT NULL DEFAULT '{}',
  -- Always stored as ISBN-13 (ISBN-10 input is converted), so the same
  -- edition cannot be inserted twice under its two ISBN forms.
  isbn             char(13)    UNIQUE CHECK (isbn ~ '^[0-9]{13}$'),
  publisher        text,
  publication_year smallint,
  edition          text,
  language         text,
  genre            text,
  page_count       integer     CHECK (page_count > 0),
  location         text,       -- where it sits, e.g. "Living room, shelf 3"
  notes            text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX books_title_idx            ON books (lower(title));
CREATE INDEX books_first_author_idx     ON books (lower(authors[1]));
CREATE INDEX books_publication_year_idx ON books (publication_year);
