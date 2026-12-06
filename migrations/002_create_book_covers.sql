-- One cover picture per book, kept apart from books so lists never load images.
CREATE TABLE book_covers (
  book_id      integer     PRIMARY KEY REFERENCES books (id) ON DELETE CASCADE,
  content_type text        NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  data         bytea       NOT NULL,
  updated_at   timestamptz NOT NULL DEFAULT now()
);
