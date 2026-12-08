/**
 * Fields whose values the form offers as a list to pick from (publisher,
 * edition, language). Values that differ only in upper/lower case are the same
 * value: "mondadori" is stored as the "Mondadori" already in the catalogue.
 */

export const CHOICE_FIELDS = ['publisher', 'edition', 'language'] as const;
export type ChoiceField = (typeof CHOICE_FIELDS)[number];
export type Choices = Record<ChoiceField, string[]>;

/** The key two values are compared by: case ignored (as PostgreSQL's lower()). */
export const choiceKey = (value: string) => value.trim().toLowerCase();

/**
 * One spelling per value, case ignored: the one used by most books (then the
 * first in alphabetical order), sorted alphabetically without regard to case.
 */
export function distinctChoices(uses: Iterable<readonly [value: string, uses: number]>): string[] {
  const best = new Map<string, { value: string; uses: number }>();
  for (const [value, count] of uses) {
    const key = choiceKey(value);
    const current = best.get(key);
    if (!current || count > current.uses || (count === current.uses && value < current.value)) {
      best.set(key, { value, uses: count });
    }
  }
  return [...best.values()].map((b) => b.value).sort((a, b) => choiceKey(a).localeCompare(choiceKey(b)));
}

/** How many times each exact spelling occurs (empty values left out). */
export function countValues(values: Iterable<string | null | undefined>): Map<string, number> {
  const uses = new Map<string, number>();
  for (const value of values) {
    if (value) uses.set(value, (uses.get(value) ?? 0) + 1);
  }
  return uses;
}

/** The catalogue's spelling of `value` if it already has it (case ignored); `value` otherwise. */
export function canonicalChoice(value: string, existing: readonly string[]): string {
  const key = choiceKey(value);
  return existing.find((e) => choiceKey(e) === key) ?? value;
}

/** Replaces the choice fields of a new or changed book with the catalogue's spelling. */
export function withCanonicalChoices<T extends Partial<Record<ChoiceField, string | null>>>(input: T, choices: Choices): T {
  const out = { ...input };
  for (const field of CHOICE_FIELDS) {
    const value = out[field];
    if (typeof value === 'string') (out as Record<ChoiceField, string | null>)[field] = canonicalChoice(value, choices[field]);
  }
  return out;
}
