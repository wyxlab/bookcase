-- How many volumes the book has (e.g. a three-volume set); every existing book
-- gets 1.
ALTER TABLE books
  ADD COLUMN volumes integer NOT NULL DEFAULT 1 CHECK (volumes BETWEEN 1 AND 1000);
