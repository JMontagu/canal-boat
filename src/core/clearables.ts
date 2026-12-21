/**
 * The kinds of thing on the map that the canal's works clear away. Each kind is listed once here;
 * everything that handles them by kind uses `ByKind`, so a new kind is a type error everywhere
 * until it is handled: what is in the way, what the survey marks, and how it is drawn on paper.
 */
export const CLEARABLE_KINDS = ['trees', 'flowers'] as const;

export type ClearableKind = (typeof CLEARABLE_KINDS)[number];

/** One value for each kind of clearable thing. */
export type ByKind<T> = Readonly<Record<ClearableKind, T>>;

/** A value for each kind, made by `f`. */
export function byKind<T>(f: (kind: ClearableKind) => T): ByKind<T> {
  return Object.fromEntries(CLEARABLE_KINDS.map((k) => [k, f(k)])) as Record<ClearableKind, T>;
}
