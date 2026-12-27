/**
 * Something that counts its own changes. `revision` goes up every time it changes, so whatever
 * draws or caches from it compares the revision it last saw, and redoes its work only on change.
 */
export interface Revised {
  readonly revision: number;
}
